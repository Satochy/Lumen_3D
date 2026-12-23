import { createHash } from 'node:crypto'
import { prisma } from '@/lib/prisma'

export type RateLimitFailureMode = 'open' | 'closed'

export interface RateLimitPolicy {
  readonly scope: string
  readonly maxAttempts: number
  readonly windowSeconds: number
  readonly failureMode: RateLimitFailureMode
}

export interface RateLimitParams {
  scope: string
  identifier: string
  maxAttempts: number
  windowSeconds: number
  failureMode?: RateLimitFailureMode
}

export interface RateLimitResult {
  allowed: boolean
  remaining: number
  retryAfterSeconds: number
  degraded?: boolean
}

export const RATE_LIMIT_DEGRADED_MESSAGE =
  'Serviço temporariamente indisponível para validação de segurança. Aguarde alguns instantes e tente novamente.'

const DEGRADED_RETRY_AFTER_SECONDS = 30
const CLEANUP_PROBABILITY = 0.02

/**
 * Presets nominais de rate limiting persistente em PostgreSQL.
 *
 * Política de falha dividida por criticidade:
 * - Auth, cadastro, reset de senha e OTP: `failureMode: 'closed'` (fail-closed degradado).
 * - Ações comerciais (`ORDER_CREATE`, `REVIEW_UPSERT`): `failureMode: 'open'` (fail-open controlado).
 */
export const RATE_LIMIT_POLICIES = {
  LOGIN_BY_IP: {
    scope: 'login_ip',
    maxAttempts: 20,
    windowSeconds: 900,
    failureMode: 'closed',
  },
  LOGIN_BY_EMAIL: {
    scope: 'login_email',
    maxAttempts: 10,
    windowSeconds: 900,
    failureMode: 'closed',
  },
  REGISTER: {
    scope: 'register',
    maxAttempts: 5,
    windowSeconds: 3600,
    failureMode: 'closed',
  },
  PASSWORD_RESET_BY_IP: {
    scope: 'password_reset_ip',
    maxAttempts: 10,
    windowSeconds: 3600,
    failureMode: 'closed',
  },
  PASSWORD_RESET_BY_EMAIL: {
    scope: 'password_reset_email',
    maxAttempts: 5,
    windowSeconds: 3600,
    failureMode: 'closed',
  },
  PROFILE_OTP_REQUEST: {
    scope: 'profile_otp_req',
    maxAttempts: 5,
    windowSeconds: 900,
    failureMode: 'closed',
  },
  PROFILE_OTP_CONFIRM: {
    scope: 'profile_otp_confirm',
    maxAttempts: 10,
    windowSeconds: 900,
    failureMode: 'closed',
  },
  ORDER_CREATE: {
    scope: 'order_create',
    maxAttempts: 10,
    windowSeconds: 600,
    failureMode: 'open',
  },
  REVIEW_UPSERT: {
    scope: 'review_upsert',
    maxAttempts: 10,
    windowSeconds: 900,
    failureMode: 'open',
  },
} as const satisfies Record<string, RateLimitPolicy>

interface RateLimitRow {
  count: number
  expiresAt: Date
  remainingSeconds: number
}

function buildRateLimitKey(scope: string, identifier: string): string {
  const hash = createHash('sha256').update(identifier).digest('hex').slice(0, 32)
  return `${scope}:${hash}`
}

function handleDbFailure(
  operation: string,
  params: RateLimitParams,
  error: unknown
): RateLimitResult {
  const failureMode: RateLimitFailureMode = params.failureMode ?? 'closed'
  console.error(`[Security RateLimit] Falha no banco durante ${operation} (scope=${params.scope}, mode=${failureMode}):`, error)

  if (failureMode === 'open') {
    return {
      allowed: true,
      remaining: params.maxAttempts,
      retryAfterSeconds: 0,
      degraded: true,
    }
  }

  return {
    allowed: false,
    remaining: 0,
    retryAfterSeconds: DEGRADED_RETRY_AFTER_SECONDS,
    degraded: true,
  }
}

function maybeCleanupExpiredEntries(): void {
  if (Math.random() < CLEANUP_PROBABILITY) {
    void prisma.rateLimitEntry
      .deleteMany({
        where: { expiresAt: { lt: new Date() } },
      })
      .catch((error) => {
        console.error('[Security RateLimit] Falha na limpeza probabilística de registros expirados:', error)
      })
  }
}

async function incrementEntryAtomically(
  key: string,
  windowSeconds: number
): Promise<RateLimitRow> {
  const safeWindowSeconds = Math.max(1, Math.floor(windowSeconds))

  const rows = await prisma.$queryRaw<RateLimitRow[]>`
    INSERT INTO "rate_limit_entries" ("key", "count", "windowStart", "expiresAt", "updatedAt")
    VALUES (
      ${key},
      1,
      (NOW() AT TIME ZONE 'UTC'),
      (NOW() AT TIME ZONE 'UTC') + make_interval(secs => ${safeWindowSeconds}),
      (NOW() AT TIME ZONE 'UTC')
    )
    ON CONFLICT ("key") DO UPDATE
    SET
      "count" = CASE
        WHEN "rate_limit_entries"."expiresAt" <= (NOW() AT TIME ZONE 'UTC') THEN 1
        ELSE "rate_limit_entries"."count" + 1
      END,
      "windowStart" = CASE
        WHEN "rate_limit_entries"."expiresAt" <= (NOW() AT TIME ZONE 'UTC') THEN (NOW() AT TIME ZONE 'UTC')
        ELSE "rate_limit_entries"."windowStart"
      END,
      "expiresAt" = CASE
        WHEN "rate_limit_entries"."expiresAt" <= (NOW() AT TIME ZONE 'UTC') THEN (NOW() AT TIME ZONE 'UTC') + make_interval(secs => ${safeWindowSeconds})
        ELSE "rate_limit_entries"."expiresAt"
      END,
      "updatedAt" = (NOW() AT TIME ZONE 'UTC')
    RETURNING
      "count",
      "expiresAt",
      EXTRACT(EPOCH FROM ("expiresAt" - (NOW() AT TIME ZONE 'UTC')))::double precision AS "remainingSeconds"
  `

  const row = rows[0]
  if (!row) {
    throw new Error('Upsert de rate limit não retornou registro.')
  }

  return row
}

/**
 * Incrementa atomicamente o contador da chave em PostgreSQL e valida o limite.
 * Adequado para ações onde toda tentativa conta (cadastro, reset, OTP, criação de pedido, avaliação).
 */
export async function checkRateLimit(params: RateLimitParams): Promise<RateLimitResult> {
  const normalizedIdentifier = params.identifier.trim()
  if (!normalizedIdentifier) {
    return handleDbFailure('checkRateLimit', params, new Error('Identificador de rate limit vazio.'))
  }

  const key = buildRateLimitKey(params.scope, normalizedIdentifier)

  try {
    const row = await incrementEntryAtomically(key, params.windowSeconds)
    maybeCleanupExpiredEntries()

    const count = Number(row.count)
    const allowed = count <= params.maxAttempts
    const remaining = Math.max(0, params.maxAttempts - count)
    const retryAfterSeconds = allowed
      ? 0
      : Math.max(1, Math.ceil(Number(row.remainingSeconds) || params.windowSeconds))

    return {
      allowed,
      remaining,
      retryAfterSeconds,
    }
  } catch (error) {
    return handleDbFailure('checkRateLimit', params, error)
  }
}

/**
 * Consulta o estado atual da chave SEM incrementar o contador.
 * Usado antes da autenticação para bloquear somente quando o limite de falhas já foi atingido.
 */
export async function peekRateLimit(params: RateLimitParams): Promise<RateLimitResult> {
  const normalizedIdentifier = params.identifier.trim()
  if (!normalizedIdentifier) {
    return handleDbFailure('peekRateLimit', params, new Error('Identificador de rate limit vazio.'))
  }

  const key = buildRateLimitKey(params.scope, normalizedIdentifier)

  try {
    const rows = await prisma.$queryRaw<RateLimitRow[]>`
      SELECT
        "count",
        "expiresAt",
        EXTRACT(EPOCH FROM ("expiresAt" - (NOW() AT TIME ZONE 'UTC')))::double precision AS "remainingSeconds"
      FROM "rate_limit_entries"
      WHERE "key" = ${key}
      LIMIT 1
    `

    const row = rows[0]
    if (!row || Number(row.remainingSeconds) <= 0) {
      return {
        allowed: true,
        remaining: params.maxAttempts,
        retryAfterSeconds: 0,
      }
    }

    const count = Number(row.count)
    const allowed = count < params.maxAttempts
    const remaining = Math.max(0, params.maxAttempts - count)
    const retryAfterSeconds = allowed
      ? 0
      : Math.max(1, Math.ceil(Number(row.remainingSeconds) || params.windowSeconds))

    return {
      allowed,
      remaining,
      retryAfterSeconds,
    }
  } catch (error) {
    return handleDbFailure('peekRateLimit', params, error)
  }
}

/**
 * Registra uma falha de autenticação (incremento atômico na janela atual).
 */
export async function recordRateLimitFailure(params: RateLimitParams): Promise<RateLimitResult> {
  const normalizedIdentifier = params.identifier.trim()
  if (!normalizedIdentifier) {
    return handleDbFailure(
      'recordRateLimitFailure',
      params,
      new Error('Identificador de rate limit vazio.')
    )
  }

  const key = buildRateLimitKey(params.scope, normalizedIdentifier)

  try {
    const row = await incrementEntryAtomically(key, params.windowSeconds)
    maybeCleanupExpiredEntries()

    const count = Number(row.count)
    const allowed = count < params.maxAttempts
    const remaining = Math.max(0, params.maxAttempts - count)
    const retryAfterSeconds = allowed
      ? 0
      : Math.max(1, Math.ceil(Number(row.remainingSeconds) || params.windowSeconds))

    return {
      allowed,
      remaining,
      retryAfterSeconds,
    }
  } catch (error) {
    return handleDbFailure('recordRateLimitFailure', params, error)
  }
}

/**
 * Zera/remove a chave de rate limit (ex.: contador por e-mail após login bem-sucedido).
 */
export async function resetRateLimit(
  params: Pick<RateLimitParams, 'scope' | 'identifier'>
): Promise<void> {
  const normalizedIdentifier = params.identifier.trim()
  if (!normalizedIdentifier) return

  const key = buildRateLimitKey(params.scope, normalizedIdentifier)

  try {
    await prisma.rateLimitEntry.deleteMany({
      where: { key },
    })
  } catch (error) {
    console.error(`[Security RateLimit] Falha ao resetar chave (scope=${params.scope}):`, error)
  }
}

/**
 * Formata uma mensagem amigável em pt-BR com o tempo restante de bloqueio.
 */
export function formatRetryMessage(retryAfterSeconds: number): string {
  const safeSeconds = Math.max(1, Math.ceil(retryAfterSeconds))
  if (safeSeconds < 60) {
    return `Muitas tentativas. Tente novamente em ${safeSeconds} ${
      safeSeconds === 1 ? 'segundo' : 'segundos'
    }.`
  }

  const minutes = Math.ceil(safeSeconds / 60)
  return `Muitas tentativas. Tente novamente em ${minutes} ${
    minutes === 1 ? 'minuto' : 'minutos'
  }.`
}
