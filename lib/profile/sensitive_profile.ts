export type SensitiveProfileFieldKey = 'NAME' | 'EMAIL' | 'BIRTH_DATE' | 'PHONE' | 'CPF'

export interface SensitiveFieldMeta {
  key: SensitiveProfileFieldKey
  label: string
  shortLabel: string
  inputType: 'text' | 'email' | 'date' | 'tel'
  placeholder: string
  helperText: string
}

export const SENSITIVE_FIELD_META: Record<SensitiveProfileFieldKey, SensitiveFieldMeta> = {
  NAME: {
    key: 'NAME',
    label: 'Nome Completo',
    shortLabel: 'Nome completo',
    inputType: 'text',
    placeholder: 'Seu nome completo',
    helperText: 'Informe seu nome completo conforme documento (mínimo de 3 caracteres).',
  },
  EMAIL: {
    key: 'EMAIL',
    label: 'Endereço de E-mail',
    shortLabel: 'E-mail',
    inputType: 'email',
    placeholder: 'novoemail@exemplo.com',
    helperText: 'O código de autorização será enviado ao seu e-mail atual para confirmar a troca.',
  },
  BIRTH_DATE: {
    key: 'BIRTH_DATE',
    label: 'Data de Nascimento',
    shortLabel: 'Data de nascimento',
    inputType: 'date',
    placeholder: 'AAAA-MM-DD',
    helperText: 'Selecione uma data de nascimento válida anterior à data atual.',
  },
  PHONE: {
    key: 'PHONE',
    label: 'Telefone / WhatsApp',
    shortLabel: 'Telefone',
    inputType: 'tel',
    placeholder: '(15) 99999-9999',
    helperText: 'Informe DDD + número (10 ou 11 dígitos).',
  },
  CPF: {
    key: 'CPF',
    label: 'CPF',
    shortLabel: 'CPF',
    inputType: 'text',
    placeholder: '000.000.000-00',
    helperText: 'Informe os 11 dígitos de um CPF válido.',
  },
}

export function onlyDigits(value: string | null | undefined): string {
  return (value ?? '').replace(/\D/g, '')
}

export function isValidCpfDigits(raw: string | null | undefined): boolean {
  const digits = onlyDigits(raw)
  if (digits.length !== 11) return false
  if (/^(\d)\1{10}$/.test(digits)) return false

  let sum = 0
  for (let i = 0; i < 9; i += 1) {
    sum += Number(digits[i]) * (10 - i)
  }
  let remainder = (sum * 10) % 11
  if (remainder === 10) remainder = 0
  if (remainder !== Number(digits[9])) return false

  sum = 0
  for (let i = 0; i < 10; i += 1) {
    sum += Number(digits[i]) * (11 - i)
  }
  remainder = (sum * 10) % 11
  if (remainder === 10) remainder = 0
  return remainder === Number(digits[10])
}

export function formatCpf(value: string | null | undefined): string {
  const digits = onlyDigits(value).slice(0, 11)
  if (digits.length <= 3) return digits
  if (digits.length <= 6) return `${digits.slice(0, 3)}.${digits.slice(3)}`
  if (digits.length <= 9) {
    return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6)}`
  }
  return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6, 9)}-${digits.slice(9, 11)}`
}

export function formatPhone(value: string | null | undefined): string {
  const digits = onlyDigits(value).slice(0, 11)
  if (digits.length === 0) return ''
  if (digits.length <= 2) return `(${digits}`
  if (digits.length <= 6) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`
  if (digits.length <= 10) {
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`
  }
  return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7, 11)}`
}

export function formatBirthDateBr(isoDate: string | null | undefined): string {
  if (!isoDate) return ''
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate.trim())
  if (!match) return isoDate
  return `${match[3]}/${match[2]}/${match[1]}`
}

export function maskEmail(email: string): string {
  const trimmed = email.trim()
  const atIndex = trimmed.indexOf('@')
  if (atIndex <= 1) return trimmed
  const local = trimmed.slice(0, atIndex)
  const domain = trimmed.slice(atIndex + 1)
  const visiblePrefix = local.slice(0, Math.min(2, local.length))
  return `${visiblePrefix}***@${domain}`
}

export function normalizeFullName(raw: string): string {
  return raw.trim().replace(/\s+/g, ' ')
}

export function normalizeEmail(raw: string): string {
  return raw.trim().toLowerCase()
}

export function parseBirthDateIso(
  raw: string
): { ok: true; isoDate: string; date: Date } | { ok: false; error: string } {
  const trimmed = raw.trim()
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed)
  if (!match) {
    return { ok: false, error: 'Informe uma data de nascimento válida (AAAA-MM-DD).' }
  }

  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])

  if (year < 1900 || month < 1 || month > 12 || day < 1 || day > 31) {
    return { ok: false, error: 'Informe uma data de nascimento válida.' }
  }

  const parsed = new Date(Date.UTC(year, month - 1, day, 0, 0, 0, 0))
  if (
    Number.isNaN(parsed.getTime()) ||
    parsed.getUTCFullYear() !== year ||
    parsed.getUTCMonth() !== month - 1 ||
    parsed.getUTCDate() !== day
  ) {
    return { ok: false, error: 'Informe uma data de nascimento válida.' }
  }

  const now = new Date()
  const todayUtc = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()))
  if (parsed >= todayUtc) {
    return { ok: false, error: 'A data de nascimento deve ser anterior à data atual.' }
  }

  return { ok: true, isoDate: trimmed, date: parsed }
}

export function validateAndNormalizeSensitiveValue(
  field: SensitiveProfileFieldKey,
  rawValue: string
): { ok: true; normalizedValue: string; displayValue: string; dateValue?: Date } | { ok: false; error: string } {
  if (field === 'NAME') {
    const normalized = normalizeFullName(rawValue)
    if (normalized.length < 3) {
      return { ok: false, error: 'O nome completo deve ter pelo menos 3 caracteres.' }
    }
    if (normalized.length > 120) {
      return { ok: false, error: 'O nome completo deve ter no máximo 120 caracteres.' }
    }
    return { ok: true, normalizedValue: normalized, displayValue: normalized }
  }

  if (field === 'EMAIL') {
    const normalized = normalizeEmail(rawValue)
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized) || normalized.length > 180) {
      return { ok: false, error: 'Informe um endereço de e-mail válido.' }
    }
    return { ok: true, normalizedValue: normalized, displayValue: normalized }
  }

  if (field === 'BIRTH_DATE') {
    const parsed = parseBirthDateIso(rawValue)
    if (!parsed.ok) return parsed
    return {
      ok: true,
      normalizedValue: parsed.isoDate,
      displayValue: formatBirthDateBr(parsed.isoDate),
      dateValue: parsed.date,
    }
  }

  if (field === 'PHONE') {
    const digits = onlyDigits(rawValue)
    if (digits.length < 10 || digits.length > 11) {
      return { ok: false, error: 'Informe um telefone válido com DDD (10 ou 11 dígitos).' }
    }
    const formatted = formatPhone(digits)
    return { ok: true, normalizedValue: formatted, displayValue: formatted }
  }

  // CPF
  const digits = onlyDigits(rawValue)
  if (!isValidCpfDigits(digits)) {
    return { ok: false, error: 'Informe um CPF válido com 11 dígitos.' }
  }
  return {
    ok: true,
    normalizedValue: digits,
    displayValue: formatCpf(digits),
  }
}

export function formatSensitiveValueForDisplay(
  field: SensitiveProfileFieldKey,
  value: string | null | undefined
): string {
  if (!value || !value.trim()) return 'Não informado'
  if (field === 'CPF') return formatCpf(value)
  if (field === 'PHONE') return formatPhone(value)
  if (field === 'BIRTH_DATE') return formatBirthDateBr(value)
  return value.trim()
}

export function areSensitiveValuesEqual(
  field: SensitiveProfileFieldKey,
  currentValue: string | null | undefined,
  candidateNormalizedValue: string
): boolean {
  if (!currentValue) return false
  if (field === 'CPF' || field === 'PHONE') {
    return onlyDigits(currentValue) === onlyDigits(candidateNormalizedValue)
  }
  if (field === 'EMAIL') {
    return normalizeEmail(currentValue) === normalizeEmail(candidateNormalizedValue)
  }
  if (field === 'NAME') {
    return normalizeFullName(currentValue) === normalizeFullName(candidateNormalizedValue)
  }
  return currentValue.trim() === candidateNormalizedValue.trim()
}
