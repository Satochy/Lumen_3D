import { PrismaClient } from '@prisma/client'

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined
}

export const prisma =
  globalForPrisma.prisma ||
  new PrismaClient({
    log:
      process.env.DEBUG_PRISMA === 'true'
        ? ['query', 'error', 'warn']
        : ['error', 'warn'],
  })

if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = prisma

const TRANSIENT_PRISMA_ERROR_CODES = new Set(['P1001', 'P1002', 'P1017', 'P2024'])

const TRANSIENT_ERROR_MESSAGE_PATTERNS = [
  "can't reach database server",
  'server has closed the connection',
  'connection terminated unexpectedly',
  'econnreset',
  'etimedout',
] as const

export interface TransientDbRetryOptions {
  retries?: number
  baseDelayMs?: number
}

function extractErrorCode(error: unknown): string | undefined {
  if (typeof error === 'object' && error !== null && 'code' in error) {
    const code = (error as { code?: unknown }).code
    if (typeof code === 'string') return code
  }
  return undefined
}

function extractErrorMessage(error: unknown): string {
  if (error instanceof Error) return error.message
  if (typeof error === 'object' && error !== null && 'message' in error) {
    const message = (error as { message?: unknown }).message
    if (typeof message === 'string') return message
  }
  return ''
}

function isTransientDbConnectionError(error: unknown): boolean {
  const code = extractErrorCode(error)
  if (code && TRANSIENT_PRISMA_ERROR_CODES.has(code)) {
    return true
  }

  const normalizedMessage = extractErrorMessage(error).toLowerCase()
  if (!normalizedMessage) return false

  return TRANSIENT_ERROR_MESSAGE_PATTERNS.some((pattern) =>
    normalizedMessage.includes(pattern)
  )
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

/**
 * Executa uma consulta de leitura no banco com retentativa curta e automática
 * apenas para falhas transitórias de conexão/pool (ex.: socket ocioso fechado
 * pelo Supavisor).
 *
 * Usar EXCLUSIVAMENTE em leituras idempotentes (findUnique/findFirst/findMany/count), nunca em escritas.
 */
export async function withTransientDbRetry<T>(
  operation: () => Promise<T>,
  options: TransientDbRetryOptions = {}
): Promise<T> {
  const retries = Math.max(0, options.retries ?? 2)
  const baseDelayMs = Math.max(0, options.baseDelayMs ?? 200)

  for (let attempt = 0; ; attempt++) {
    try {
      return await operation()
    } catch (error) {
      if (!isTransientDbConnectionError(error)) {
        throw error
      }

      const errorCode = extractErrorCode(error)

      if (attempt >= retries) {
        console.error(
          `[prisma] Falha de conexão persistente após ${retries} retentativa(s) (${errorCode ?? 'erro transitório'}).`,
          error
        )
        throw error
      }

      // Backoff simples: 200ms na 1ª retentativa, 500ms na 2ª (com baseDelayMs = 200)
      const delayMs =
        attempt === 0 ? baseDelayMs : Math.round(baseDelayMs * 2.5 * attempt)

      console.warn(
        `[prisma] Falha transitória de conexão (${errorCode ?? 'socket/rede'}). Retentando (${attempt + 1}/${retries}) em ${delayMs}ms...`
      )

      await sleep(delayMs)
    }
  }
}
