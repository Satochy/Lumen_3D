import crypto from 'node:crypto'

const DEV_ONLY_OTP_SECRET = 'dev-only-lumen3d-profile-change-otp-secret'
let hasWarnedMissingOtpSecret = false

function getProfileOtpSecret(): string {
  const configured = process.env.PROFILE_CHANGE_OTP_SECRET?.trim()
  if (configured) {
    return configured
  }

  if (process.env.NODE_ENV === 'production') {
    throw new Error('PROFILE_CHANGE_OTP_SECRET não configurada no ambiente de produção.')
  }

  if (!hasWarnedMissingOtpSecret) {
    hasWarnedMissingOtpSecret = true
    console.warn(
      '[Profile Security] PROFILE_CHANGE_OTP_SECRET ausente em desenvolvimento; usando segredo local de dev.'
    )
  }

  return DEV_ONLY_OTP_SECRET
}

function computeCodeHmac(code: string, userId: string, salt: string): string {
  return crypto
    .createHmac('sha256', getProfileOtpSecret())
    .update(`${userId}:${salt}:${code}`)
    .digest('hex')
}

/**
 * Gera um código numérico de 6 dígitos usando CSPRNG sem viés de módulo.
 */
export function generateSixDigitCode(): string {
  return crypto.randomInt(0, 1_000_000).toString().padStart(6, '0')
}

/**
 * Gera hash HMAC-SHA256 com salt aleatório por solicitação para armazenar no banco.
 */
export function hashProfileChangeCode(code: string, userId: string): string {
  const salt = crypto.randomBytes(16).toString('hex')
  const digest = computeCodeHmac(code, userId, salt)
  return `${salt}:${digest}`
}

/**
 * Valida o código informado em tempo constante contra o hash salvo.
 */
export function verifyProfileChangeCode(
  code: string,
  userId: string,
  storedHash: string
): boolean {
  const parts = storedHash.split(':')
  if (parts.length !== 2) return false
  const [salt, expectedHex] = parts
  if (!salt || !expectedHex || expectedHex.length !== 64) return false

  const actualHex = computeCodeHmac(code, userId, salt)
  const expectedBuf = Buffer.from(expectedHex, 'hex')
  const actualBuf = Buffer.from(actualHex, 'hex')
  if (expectedBuf.length !== actualBuf.length) return false

  return crypto.timingSafeEqual(expectedBuf, actualBuf)
}
