import type { Prisma, SecurityAuditAction } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import { getRequestSecurityContext } from './request_context'

export interface RecordSecurityAuditLogParams {
  action: SecurityAuditAction
  userId?: string | null
  targetType?: string | null
  targetId?: string | null
  metadata?: Record<string, unknown> | null
}

const MAX_METADATA_DEPTH = 4
const MAX_METADATA_STRING_LENGTH = 80

/**
 * Substrings proibidas em nomes de chave de metadata (case-insensitive)
 * para garantir ausência de segredos ou PII no log de auditoria.
 */
const FORBIDDEN_KEY_SUBSTRINGS = [
  'password',
  'senha',
  'token',
  'secret',
  'hash',
  'cpf',
  'cvv',
  'card',
  'cookie',
  'authorization',
  'email',
  'e-mail',
  'phone',
  'telefone',
  'celular',
  'whatsapp',
  'address',
  'endereco',
  'street',
  'rua',
  'cep',
  'zipcode',
  'birthdate',
] as const

/**
 * Padrões de PII proibidos em valores textuais de metadata:
 * e-mail, CPF, telefone, CEP e indicadores de endereço.
 */
const PII_VALUE_PATTERNS: readonly RegExp[] = [
  /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i,
  /\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/,
  /(?:\+?\d{1,3}[\s.-]?)?(?:\(?\d{2}\)?[\s.-]?)?\d{4,5}[\s.-]?\d{4}\b/,
  /\b\d{5}-?\d{3}\b/,
  /\b(?:rua|avenida|av\.|travessa|alameda|rodovia|estrada|bairro|complemento)\b/i,
]

function isForbiddenKey(key: string): boolean {
  const lower = key.toLowerCase()
  return FORBIDDEN_KEY_SUBSTRINGS.some((forbidden) => lower.includes(forbidden))
}

function isSafeStringValue(value: string): boolean {
  const trimmed = value.trim()
  if (!trimmed || trimmed.length > MAX_METADATA_STRING_LENGTH) return false
  if (/[\r\n]/.test(trimmed)) return false
  return !PII_VALUE_PATTERNS.some((pattern) => pattern.test(trimmed))
}

function sanitizeMetadataValue(
  value: unknown,
  depth: number
): Prisma.InputJsonValue | null | undefined {
  if (depth > MAX_METADATA_DEPTH) return undefined
  if (value === null) return null
  if (typeof value === 'boolean') return value
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : undefined
  }
  if (typeof value === 'string') {
    return isSafeStringValue(value) ? value.trim() : undefined
  }
  if (Array.isArray(value)) {
    const sanitizedItems: Array<Prisma.InputJsonValue | null> = []
    for (const item of value) {
      const clean = sanitizeMetadataValue(item, depth + 1)
      if (clean !== undefined) {
        sanitizedItems.push(clean)
      }
    }
    return sanitizedItems
  }
  if (typeof value === 'object') {
    const obj: Record<string, Prisma.InputJsonValue | null> = {}
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (isForbiddenKey(k)) continue
      const clean = sanitizeMetadataValue(v, depth + 1)
      if (clean !== undefined) {
        obj[k] = clean
      }
    }
    return obj
  }
  return undefined
}

function buildSanitizedMetadata(
  raw: Record<string, unknown> | null | undefined,
  ipTrusted: boolean
): Prisma.InputJsonObject {
  const sanitized: Record<string, Prisma.InputJsonValue | null> = {
    ip_trusted: ipTrusted,
  }

  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return sanitized
  }

  for (const [key, value] of Object.entries(raw)) {
    if (key === 'ip_trusted' || isForbiddenKey(key)) continue
    const cleanValue = sanitizeMetadataValue(value, 1)
    if (cleanValue !== undefined) {
      sanitized[key] = cleanValue
    }
  }

  return sanitized
}

/**
 * Grava evento crítico/acesso na tabela `security_audit_logs` (Marco Civil Art. 15).
 *
 * - Captura automaticamente `ipAddress`, `ipTrusted` e `userAgent` via `getRequestSecurityContext()`.
 * - Sanitiza recursivamente `metadata` removendo chaves suspeitas e textos com PII.
 * - Usa o relógio do banco (`DEFAULT CURRENT_TIMESTAMP`) para `createdAt`.
 * - Nunca propaga erro para não interromper a operação principal do usuário.
 */
export async function recordSecurityAuditLog(
  params: RecordSecurityAuditLogParams
): Promise<void> {
  try {
    const ctx = await getRequestSecurityContext()
    const metadata = buildSanitizedMetadata(params.metadata, ctx.ipTrusted)

    await prisma.securityAuditLog.create({
      data: {
        userId: params.userId ?? null,
        action: params.action,
        targetType: params.targetType ?? null,
        targetId: params.targetId ?? null,
        ipAddress: ctx.ipAddress,
        userAgent: ctx.userAgent,
        metadata,
      },
    })
  } catch (error) {
    console.error('[Security Audit] Falha ao registrar evento de auditoria:', {
      action: params.action,
      targetType: params.targetType ?? null,
      error,
    })
  }
}
