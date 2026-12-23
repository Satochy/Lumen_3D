'use server'

import { z } from 'zod'
import { Prisma, type SensitiveProfileField } from '@prisma/client'
import { revalidatePath } from 'next/cache'
import { createClient as createSupabaseServerClient } from '@/utils/supabase/server'
import { createClient as createSupabaseAdminClient } from '@supabase/supabase-js'
import { prisma } from '@/lib/prisma'
import { getCurrentUser } from '@/lib/auth'
import {
  areSensitiveValuesEqual,
  maskEmail,
  SENSITIVE_FIELD_META,
  validateAndNormalizeSensitiveValue,
  type SensitiveProfileFieldKey,
} from '@/lib/profile/sensitive_profile'
import {
  generateSixDigitCode,
  hashProfileChangeCode,
  verifyProfileChangeCode,
} from '@/lib/profile/profile_change_crypto'
import { sendProfileChangeCodeEmail } from '@/lib/email/profile_change_email'
import {
  checkRateLimit,
  formatRetryMessage,
  RATE_LIMIT_DEGRADED_MESSAGE,
  RATE_LIMIT_POLICIES,
} from '@/lib/security/rate_limit'
import { recordSecurityAuditLog } from '@/lib/security/audit_log'

export type ActionResponse<T = undefined> = {
  success: boolean
  data?: T
  error?: string | null
}

const MAX_AVATAR_BYTES = 5 * 1024 * 1024 // 5 MB
const ALLOWED_MIME = ['image/jpeg', 'image/png', 'image/webp']
const OTP_EXPIRATION_MINUTES = 15
const OTP_COOLDOWN_MS = 60 * 1000
const OTP_HOURLY_LIMIT = 10
const OTP_MAX_ATTEMPTS = 5

const usernameSchema = z
  .string()
  .trim()
  .min(3, 'O username deve ter pelo menos 3 caracteres.')
  .max(30, 'O username deve ter no máximo 30 caracteres.')

const addressSchema = z.object({
  street: z.string().trim().min(2, 'Informe a rua/logradouro.'),
  number: z.string().trim().min(1, 'Informe o número.'),
  complement: z.string().trim().optional().nullable(),
  neighborhood: z.string().trim().min(2, 'Informe o bairro.'),
  city: z.string().trim().min(2, 'Informe a cidade.'),
  state: z.string().trim().length(2, 'Informe a UF com 2 letras (ex: SP).'),
  zipCode: z
    .string()
    .transform((v) => v.replace(/\D/g, ''))
    .refine((v) => v.length === 8, 'O CEP deve ter 8 dígitos.'),
  isDefault: z.boolean().optional(),
})

const requestSensitiveChangeSchema = z.object({
  field: z.enum(['NAME', 'EMAIL', 'BIRTH_DATE', 'PHONE', 'CPF']),
  newValue: z.string().trim().min(1, 'Informe o novo valor desejado.').max(180),
})

const confirmSensitiveChangeSchema = z.object({
  requestId: z.string().uuid('Solicitação inválida.'),
  code: z
    .string()
    .trim()
    .transform((v) => v.replace(/\D/g, ''))
    .refine((v) => v.length === 6, 'Informe o código numérico de 6 dígitos.'),
})

const cancelSensitiveChangeSchema = z.object({
  requestId: z.string().uuid('Solicitação inválida.'),
})

function readSubmittedField(formData: FormData, key: string): string | null {
  if (!formData.has(key)) return null
  const raw = formData.get(key)
  if (typeof raw !== 'string') return null
  return raw.trim()
}

async function hasValidImageSignature(file: File): Promise<boolean> {
  const buffer = new Uint8Array(await file.slice(0, 12).arrayBuffer())
  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return true
  // PNG: 89 50 4E 47
  if (buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47) return true
  // WEBP: RIFF....WEBP
  if (
    buffer[0] === 0x52 &&
    buffer[1] === 0x49 &&
    buffer[2] === 0x46 &&
    buffer[3] === 0x46 &&
    buffer[8] === 0x57 &&
    buffer[9] === 0x45 &&
    buffer[10] === 0x42 &&
    buffer[11] === 0x50
  ) {
    return true
  }
  return false
}

async function uploadAvatarFile(userId: string, file: File): Promise<string> {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!
  const serviceKey =
    process.env.SUPABASE_SECRET_KEY || process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!
  const storageClient = createSupabaseAdminClient(supabaseUrl, serviceKey)

  const ext = file.name.split('.').pop()?.toLowerCase() || 'png'
  const safeExt = ['jpg', 'jpeg', 'png', 'webp'].includes(ext) ? ext : 'png'
  const filePath = `avatars/${userId}-${Date.now()}.${safeExt}`

  const arrayBuffer = await file.arrayBuffer()
  const { error } = await storageClient.storage
    .from('product-images')
    .upload(filePath, arrayBuffer, {
      contentType: file.type,
      upsert: true,
    })

  if (error) {
    throw new Error(`Falha no upload da imagem: ${error.message}`)
  }

  const { data } = storageClient.storage.from('product-images').getPublicUrl(filePath)
  return data.publicUrl
}

function getCurrentSensitiveValue(
  dbUser: {
    name: string
    email: string
    birthDate: Date | null
    phone: string | null
    cpf: string | null
  },
  field: SensitiveProfileFieldKey
): string | null {
  if (field === 'NAME') return dbUser.name?.trim() || null
  if (field === 'EMAIL') return dbUser.email?.trim() || null
  if (field === 'BIRTH_DATE') {
    return dbUser.birthDate ? dbUser.birthDate.toISOString().split('T')[0] : null
  }
  if (field === 'PHONE') return dbUser.phone?.trim() || null
  return dbUser.cpf?.trim() || null
}

/**
 * Atualiza o perfil do usuário com blindagem write-once no servidor:
 * - `username` e `avatarUrl` podem ser alterados livremente.
 * - `name`, `birthDate`, `phone` e `cpf` só podem ser preenchidos 1 vez neste formulário.
 * - Qualquer tentativa de sobrescrever dado sensível já preenchido (ou `email`) é bloqueada no servidor.
 */
export async function updateProfileAction(
  _prevState: ActionResponse,
  formData: FormData
): Promise<ActionResponse> {
  const sessionUser = await getCurrentUser()
  if (!sessionUser) {
    return { success: false, error: 'Sessão expirada. Faça login novamente.' }
  }

  const dbUser = await prisma.user.findUnique({
    where: { id: sessionUser.id },
    select: {
      id: true,
      email: true,
      username: true,
      name: true,
      birthDate: true,
      phone: true,
      cpf: true,
    },
  })

  if (!dbUser) {
    return { success: false, error: 'Usuário não encontrado.' }
  }

  const usernameParsed = usernameSchema.safeParse(formData.get('username'))
  if (!usernameParsed.success) {
    return {
      success: false,
      error: usernameParsed.error.issues[0]?.message || 'Username inválido.',
    }
  }

  // Bloqueio absoluto de alteração direta de e-mail pelo formulário comum
  const submittedEmail = readSubmittedField(formData, 'email')
  if (submittedEmail !== null && !areSensitiveValuesEqual('EMAIL', dbUser.email, submittedEmail)) {
    return {
      success: false,
      error:
        'O Endereço de E-mail está protegido. Para alterá-lo, utilize a autorização por código enviado ao seu e-mail atual.',
    }
  }

  const updateData: Prisma.UserUpdateInput = {
    username: usernameParsed.data,
  }

  // Write-once: Nome Completo
  const currentName = dbUser.name?.trim() || ''
  const isNameLocked = currentName.length > 0
  const submittedName = readSubmittedField(formData, 'name')
  if (isNameLocked) {
    if (submittedName !== null && !areSensitiveValuesEqual('NAME', currentName, submittedName)) {
      return {
        success: false,
        error:
          'O Nome Completo já foi definido e está protegido. Para alterá-lo, solicite autorização por e-mail.',
      }
    }
  } else if (submittedName !== null && submittedName.length > 0) {
    const validatedName = validateAndNormalizeSensitiveValue('NAME', submittedName)
    if (!validatedName.ok) {
      return { success: false, error: validatedName.error }
    }
    updateData.name = validatedName.normalizedValue
  }

  // Write-once: Data de Nascimento
  const currentBirthDateIso = dbUser.birthDate ? dbUser.birthDate.toISOString().split('T')[0] : null
  const isBirthDateLocked = Boolean(currentBirthDateIso)
  const submittedBirthDate = readSubmittedField(formData, 'birthDate')
  if (isBirthDateLocked) {
    if (
      submittedBirthDate !== null &&
      !areSensitiveValuesEqual('BIRTH_DATE', currentBirthDateIso, submittedBirthDate)
    ) {
      return {
        success: false,
        error:
          'A Data de Nascimento já foi preenchida e está protegida. Para alterá-la, solicite autorização por e-mail.',
      }
    }
  } else if (submittedBirthDate !== null && submittedBirthDate.length > 0) {
    const validatedBirth = validateAndNormalizeSensitiveValue('BIRTH_DATE', submittedBirthDate)
    if (!validatedBirth.ok) {
      return { success: false, error: validatedBirth.error }
    }
    updateData.birthDate = validatedBirth.dateValue ?? null
  }

  // Write-once: Telefone / WhatsApp
  const currentPhone = dbUser.phone?.trim() || null
  const isPhoneLocked = Boolean(currentPhone)
  const submittedPhone = readSubmittedField(formData, 'phone')
  if (isPhoneLocked) {
    if (submittedPhone !== null && !areSensitiveValuesEqual('PHONE', currentPhone, submittedPhone)) {
      return {
        success: false,
        error:
          'O Telefone / WhatsApp já foi preenchido e está protegido. Para alterá-lo, solicite autorização por e-mail.',
      }
    }
  } else if (submittedPhone !== null && submittedPhone.length > 0) {
    const validatedPhone = validateAndNormalizeSensitiveValue('PHONE', submittedPhone)
    if (!validatedPhone.ok) {
      return { success: false, error: validatedPhone.error }
    }
    updateData.phone = validatedPhone.normalizedValue
  }

  // Write-once: CPF
  const currentCpf = dbUser.cpf?.trim() || null
  const isCpfLocked = Boolean(currentCpf)
  const submittedCpf = readSubmittedField(formData, 'cpf')
  if (isCpfLocked) {
    if (submittedCpf !== null && !areSensitiveValuesEqual('CPF', currentCpf, submittedCpf)) {
      return {
        success: false,
        error:
          'O CPF já foi preenchido e está protegido. Para alterá-lo, solicite autorização por e-mail.',
      }
    }
  } else if (submittedCpf !== null && submittedCpf.length > 0) {
    const validatedCpf = validateAndNormalizeSensitiveValue('CPF', submittedCpf)
    if (!validatedCpf.ok) {
      return { success: false, error: validatedCpf.error }
    }

    const cpfOwner = await prisma.user.findUnique({
      where: { cpf: validatedCpf.normalizedValue },
      select: { id: true },
    })
    if (cpfOwner && cpfOwner.id !== dbUser.id) {
      return { success: false, error: 'Este CPF já está vinculado a outra conta.' }
    }

    updateData.cpf = validatedCpf.normalizedValue
  }

  // Avatar (sempre editável livremente, com validação de MIME, tamanho e magic bytes)
  const avatarFile = formData.get('avatar')
  if (avatarFile instanceof File && avatarFile.size > 0) {
    if (!ALLOWED_MIME.includes(avatarFile.type)) {
      return { success: false, error: 'Formato inválido. Use JPG, PNG ou WebP.' }
    }
    if (avatarFile.size > MAX_AVATAR_BYTES) {
      return { success: false, error: 'A imagem deve ter no máximo 5 MB.' }
    }
    const validSig = await hasValidImageSignature(avatarFile)
    if (!validSig) {
      return { success: false, error: 'O arquivo enviado não é uma imagem válida.' }
    }

    try {
      updateData.avatarUrl = await uploadAvatarFile(sessionUser.id, avatarFile)
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Erro ao enviar foto de perfil.'
      return { success: false, error: message }
    }
  }

  try {
    await prisma.user.update({
      where: { id: sessionUser.id },
      data: updateData,
    })
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      return { success: false, error: 'Este CPF já está vinculado a outra conta.' }
    }
    console.error('Erro ao atualizar perfil:', error)
    return { success: false, error: 'Erro ao salvar alterações no banco de dados.' }
  }

  revalidatePath('/', 'layout')
  revalidatePath('/profile')
  return { success: true, error: null }
}

export interface RequestSensitiveChangeData {
  requestId: string
  field: SensitiveProfileFieldKey
  maskedEmail: string
  expiresAt: string
  deliveryMode: 'resend' | 'dev_log'
  newValueDisplay: string
}

/**
 * Cria uma solicitação de alteração de dado sensível e envia um código OTP
 * de 6 dígitos exclusivamente para o e-mail ATUAL da conta.
 */
export async function requestSensitiveFieldChangeAction(input: {
  field: SensitiveProfileFieldKey
  newValue: string
}): Promise<ActionResponse<RequestSensitiveChangeData>> {
  const sessionUser = await getCurrentUser()
  if (!sessionUser) {
    return { success: false, error: 'Sessão expirada. Faça login novamente.' }
  }

  const parsed = requestSensitiveChangeSchema.safeParse(input)
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message || 'Dados inválidos para solicitação.',
    }
  }

  const { field, newValue } = parsed.data

  const otpRequestLimit = await checkRateLimit({
    ...RATE_LIMIT_POLICIES.PROFILE_OTP_REQUEST,
    identifier: sessionUser.id,
  })
  if (!otpRequestLimit.allowed) {
    if (otpRequestLimit.degraded) {
      return { success: false, error: RATE_LIMIT_DEGRADED_MESSAGE }
    }
    await recordSecurityAuditLog({
      action: 'RATE_LIMIT_BLOCKED',
      userId: sessionUser.id,
      targetType: 'ProfileChangeRequest',
      metadata: {
        scope: RATE_LIMIT_POLICIES.PROFILE_OTP_REQUEST.scope,
        field,
      },
    })
    return {
      success: false,
      error: formatRetryMessage(otpRequestLimit.retryAfterSeconds),
    }
  }

  const dbUser = await prisma.user.findUnique({
    where: { id: sessionUser.id },
    select: {
      id: true,
      email: true,
      username: true,
      name: true,
      birthDate: true,
      phone: true,
      cpf: true,
    },
  })

  if (!dbUser) {
    return { success: false, error: 'Usuário não encontrado.' }
  }

  const currentValue = getCurrentSensitiveValue(dbUser, field)
  if (!currentValue) {
    return {
      success: false,
      error:
        'Este campo ainda não foi preenchido. Preencha-o diretamente no formulário de perfil.',
    }
  }

  const validated = validateAndNormalizeSensitiveValue(field, newValue)
  if (!validated.ok) {
    return { success: false, error: validated.error }
  }

  if (areSensitiveValuesEqual(field, currentValue, validated.normalizedValue)) {
    return {
      success: false,
      error: `O novo valor de ${SENSITIVE_FIELD_META[field].shortLabel} é igual ao valor atual.`,
    }
  }

  // Checagem prévia de unicidade para E-mail e CPF
  if (field === 'EMAIL') {
    const emailOwner = await prisma.user.findUnique({
      where: { email: validated.normalizedValue },
      select: { id: true },
    })
    if (emailOwner && emailOwner.id !== dbUser.id) {
      return { success: false, error: 'Este endereço de e-mail já está em uso por outra conta.' }
    }
  }

  if (field === 'CPF') {
    const cpfOwner = await prisma.user.findUnique({
      where: { cpf: validated.normalizedValue },
      select: { id: true },
    })
    if (cpfOwner && cpfOwner.id !== dbUser.id) {
      return { success: false, error: 'Este CPF já está vinculado a outra conta.' }
    }
  }

  // Rate limit persistido no banco: cooldown de 60s por campo + teto de 10/hora por usuário
  const now = new Date()
  const cooldownCutoff = new Date(now.getTime() - OTP_COOLDOWN_MS)
  const hourCutoff = new Date(now.getTime() - 60 * 60 * 1000)

  const [recentSameField, hourlyCount] = await Promise.all([
    prisma.profileChangeRequest.findFirst({
      where: {
        userId: dbUser.id,
        field: field as SensitiveProfileField,
        createdAt: { gt: cooldownCutoff },
      },
      orderBy: { createdAt: 'desc' },
      select: { createdAt: true },
    }),
    prisma.profileChangeRequest.count({
      where: {
        userId: dbUser.id,
        createdAt: { gt: hourCutoff },
      },
    }),
  ])

  if (recentSameField) {
    const remainingSeconds = Math.max(
      1,
      Math.ceil((recentSameField.createdAt.getTime() + OTP_COOLDOWN_MS - now.getTime()) / 1000)
    )
    return {
      success: false,
      error: `Aguarde ${remainingSeconds}s antes de solicitar um novo código para este campo.`,
    }
  }

  if (hourlyCount >= OTP_HOURLY_LIMIT) {
    return {
      success: false,
      error: 'Muitas solicitações de alteração na última hora. Tente novamente mais tarde.',
    }
  }

  const code = generateSixDigitCode()
  let codeHash: string
  try {
    codeHash = hashProfileChangeCode(code, dbUser.id)
  } catch (error) {
    console.error('[Profile Security] Erro ao gerar hash do código OTP:', error)
    return {
      success: false,
      error: 'Serviço de autorização indisponível no momento.',
    }
  }

  const expiresAt = new Date(now.getTime() + OTP_EXPIRATION_MINUTES * 60 * 1000)

  let createdRequest: { id: string; expiresAt: Date }
  try {
    createdRequest = await prisma.$transaction(async (tx) => {
      await tx.profileChangeRequest.updateMany({
        where: {
          userId: dbUser.id,
          field: field as SensitiveProfileField,
          status: 'PENDING',
        },
        data: { status: 'CANCELLED' },
      })

      return tx.profileChangeRequest.create({
        data: {
          userId: dbUser.id,
          field: field as SensitiveProfileField,
          oldValue: currentValue,
          newValue: validated.normalizedValue,
          codeHash,
          attempts: 0,
          maxAttempts: OTP_MAX_ATTEMPTS,
          status: 'PENDING',
          expiresAt,
        },
        select: { id: true, expiresAt: true },
      })
    })
  } catch (error) {
    console.error('[Profile Security] Erro ao criar solicitação de alteração:', error)
    return { success: false, error: 'Não foi possível registrar a solicitação de alteração.' }
  }

  // Envia o código EXCLUSIVAMENTE para o e-mail ATUAL da conta
  const emailResult = await sendProfileChangeCodeEmail({
    recipientEmail: dbUser.email,
    customerName: dbUser.name?.trim() || dbUser.username,
    field,
    newValueDisplay: validated.displayValue,
    code,
    expiresMinutes: OTP_EXPIRATION_MINUTES,
  })

  if (!emailResult.sent || emailResult.mode === 'error') {
    await prisma.profileChangeRequest
      .update({
        where: { id: createdRequest.id },
        data: { status: 'CANCELLED' },
      })
      .catch((cancelErr) => {
        console.error('[Profile Security] Falha ao cancelar solicitação após erro de e-mail:', cancelErr)
      })

    return {
      success: false,
      error: emailResult.error || 'Não foi possível enviar o código de autorização por e-mail.',
    }
  }

  await recordSecurityAuditLog({
    action: 'PROFILE_SENSITIVE_CHANGE_REQUESTED',
    userId: dbUser.id,
    targetType: 'ProfileChangeRequest',
    targetId: createdRequest.id,
    metadata: { field },
  })

  return {
    success: true,
    data: {
      requestId: createdRequest.id,
      field,
      maskedEmail: maskEmail(dbUser.email),
      expiresAt: createdRequest.expiresAt.toISOString(),
      deliveryMode: emailResult.mode,
      newValueDisplay: validated.displayValue,
    },
    error: null,
  }
}

/**
 * Valida o código OTP em tempo constante, consome a solicitação de forma atômica
 * e aplica a alteração no banco (e no Supabase Auth quando o campo for EMAIL).
 */
export async function confirmSensitiveFieldChangeAction(input: {
  requestId: string
  code: string
}): Promise<ActionResponse<{ field: SensitiveProfileFieldKey; updatedDisplayValue: string }>> {
  const sessionUser = await getCurrentUser()
  if (!sessionUser) {
    return { success: false, error: 'Sessão expirada. Faça login novamente.' }
  }

  const parsed = confirmSensitiveChangeSchema.safeParse(input)
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message || 'Código inválido.',
    }
  }

  const { requestId, code } = parsed.data

  const otpConfirmLimit = await checkRateLimit({
    ...RATE_LIMIT_POLICIES.PROFILE_OTP_CONFIRM,
    identifier: sessionUser.id,
  })
  if (!otpConfirmLimit.allowed) {
    if (otpConfirmLimit.degraded) {
      return { success: false, error: RATE_LIMIT_DEGRADED_MESSAGE }
    }
    await recordSecurityAuditLog({
      action: 'RATE_LIMIT_BLOCKED',
      userId: sessionUser.id,
      targetType: 'ProfileChangeRequest',
      targetId: requestId,
      metadata: { scope: RATE_LIMIT_POLICIES.PROFILE_OTP_CONFIRM.scope },
    })
    return {
      success: false,
      error: formatRetryMessage(otpConfirmLimit.retryAfterSeconds),
    }
  }

  // Ownership (IDOR): busca estritamente vinculada ao sessionUser.id
  const request = await prisma.profileChangeRequest.findFirst({
    where: {
      id: requestId,
      userId: sessionUser.id,
    },
  })

  if (!request) {
    return { success: false, error: 'Solicitação não encontrada ou expirada.' }
  }

  if (request.status !== 'PENDING' || request.consumedAt) {
    return {
      success: false,
      error: 'Esta solicitação não está mais ativa. Solicite um novo código.',
    }
  }

  const now = new Date()
  if (request.expiresAt <= now) {
    await prisma.profileChangeRequest.update({
      where: { id: request.id },
      data: { status: 'EXPIRED' },
    })
    return {
      success: false,
      error: 'O código expirou. Solicite um novo código de autorização.',
    }
  }

  if (request.attempts >= request.maxAttempts) {
    await prisma.profileChangeRequest.update({
      where: { id: request.id },
      data: { status: 'CANCELLED' },
    })
    return {
      success: false,
      error: 'Número máximo de tentativas excedido. Solicite um novo código.',
    }
  }

  let isCodeValid = false
  try {
    isCodeValid = verifyProfileChangeCode(code, sessionUser.id, request.codeHash)
  } catch (error) {
    console.error('[Profile Security] Erro ao verificar hash OTP:', error)
    return { success: false, error: 'Erro interno ao validar o código.' }
  }

  if (!isCodeValid) {
    const nextAttempts = request.attempts + 1
    const reachedLimit = nextAttempts >= request.maxAttempts

    await prisma.profileChangeRequest.update({
      where: { id: request.id },
      data: {
        attempts: { increment: 1 },
        ...(reachedLimit ? { status: 'CANCELLED' } : {}),
      },
    })

    if (reachedLimit) {
      return {
        success: false,
        error: 'Código incorreto. Limite de tentativas atingido; solicite um novo código.',
      }
    }

    const remaining = request.maxAttempts - nextAttempts
    return {
      success: false,
      error: `Código incorreto. Você ainda tem ${remaining} ${remaining === 1 ? 'tentativa' : 'tentativas'}.`,
    }
  }

  const field = request.field as SensitiveProfileFieldKey
  const validated = validateAndNormalizeSensitiveValue(field, request.newValue)
  if (!validated.ok) {
    return { success: false, error: validated.error }
  }

  // Revalidação de unicidade antes de persistir
  if (field === 'EMAIL') {
    const emailOwner = await prisma.user.findUnique({
      where: { email: validated.normalizedValue },
      select: { id: true },
    })
    if (emailOwner && emailOwner.id !== sessionUser.id) {
      return { success: false, error: 'Este endereço de e-mail já está em uso por outra conta.' }
    }
  }

  if (field === 'CPF') {
    const cpfOwner = await prisma.user.findUnique({
      where: { cpf: validated.normalizedValue },
      select: { id: true },
    })
    if (cpfOwner && cpfOwner.id !== sessionUser.id) {
      return { success: false, error: 'Este CPF já está vinculado a outra conta.' }
    }
  }

  // Quando alterar EMAIL, sincroniza também no Supabase Auth via Admin SDK
  let rollbackAuthEmail: (() => Promise<void>) | null = null

  if (field === 'EMAIL') {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim()
    const serviceKey = process.env.SUPABASE_SECRET_KEY?.trim()
    if (!supabaseUrl || !serviceKey) {
      console.error('[Profile Security] SUPABASE_SECRET_KEY ausente para atualização de e-mail.')
      return {
        success: false,
        error: 'Não foi possível atualizar o e-mail de autenticação no momento.',
      }
    }

    const serverSupabase = await createSupabaseServerClient()
    const {
      data: { user: authUser },
      error: authFetchError,
    } = await serverSupabase.auth.getUser()

    if (authFetchError || !authUser) {
      return { success: false, error: 'Sessão de autenticação inválida. Faça login novamente.' }
    }

    const adminClient = createSupabaseAdminClient(supabaseUrl, serviceKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    })

    const { error: authUpdateError } = await adminClient.auth.admin.updateUserById(authUser.id, {
      email: validated.normalizedValue,
      email_confirm: true,
    })

    if (authUpdateError) {
      console.error('[Profile Security] Falha ao atualizar e-mail no Supabase Auth:', authUpdateError)
      const lowerMsg = authUpdateError.message.toLowerCase()
      if (lowerMsg.includes('already') || lowerMsg.includes('exists') || lowerMsg.includes('registered')) {
        return {
          success: false,
          error: 'Este endereço de e-mail já está cadastrado em outra conta.',
        }
      }
      return {
        success: false,
        error: 'Não foi possível atualizar seu e-mail na autenticação. Tente novamente.',
      }
    }

    const previousEmail = request.oldValue
    if (previousEmail) {
      rollbackAuthEmail = async () => {
        await adminClient.auth.admin.updateUserById(authUser.id, {
          email: previousEmail,
          email_confirm: true,
        })
      }
    }
  }

  const userUpdateData: Prisma.UserUpdateInput =
    field === 'NAME'
      ? { name: validated.normalizedValue }
      : field === 'EMAIL'
        ? { email: validated.normalizedValue }
        : field === 'BIRTH_DATE'
          ? { birthDate: validated.dateValue ?? null }
          : field === 'PHONE'
            ? { phone: validated.normalizedValue }
            : { cpf: validated.normalizedValue }

  try {
    await prisma.$transaction(async (tx) => {
      // Consumo atômico condicional (proteção anti-replay em chamadas concorrentes)
      const claimed = await tx.profileChangeRequest.updateMany({
        where: {
          id: request.id,
          userId: sessionUser.id,
          status: 'PENDING',
          consumedAt: null,
          expiresAt: { gt: new Date() },
        },
        data: {
          status: 'APPROVED',
          consumedAt: new Date(),
        },
      })

      if (claimed.count === 0) {
        throw new Error('REQUEST_ALREADY_CONSUMED')
      }

      await tx.user.update({
        where: { id: sessionUser.id },
        data: userUpdateData,
      })
    })
  } catch (error) {
    // Compensação: se o Supabase Auth já mudou o e-mail mas o banco falhou, reverte o e-mail no Auth
    if (rollbackAuthEmail) {
      await rollbackAuthEmail().catch((rollbackErr) => {
        console.error('[Profile Security] Falha crítica ao reverter e-mail no Supabase Auth:', rollbackErr)
      })
    }

    if (error instanceof Error && error.message === 'REQUEST_ALREADY_CONSUMED') {
      return {
        success: false,
        error: 'Este código já foi utilizado ou expirou. Solicite um novo código.',
      }
    }

    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      return {
        success: false,
        error:
          field === 'EMAIL'
            ? 'Este endereço de e-mail já está em uso por outra conta.'
            : 'Este CPF já está vinculado a outra conta.',
      }
    }

    console.error('[Profile Security] Erro ao aplicar alteração sensível:', error)
    return { success: false, error: 'Erro ao confirmar a alteração no banco de dados.' }
  }

  await recordSecurityAuditLog({
    action: 'PROFILE_SENSITIVE_CHANGE_CONFIRMED',
    userId: sessionUser.id,
    targetType: 'ProfileChangeRequest',
    targetId: request.id,
    metadata: { field },
  })

  revalidatePath('/', 'layout')
  revalidatePath('/profile')
  return {
    success: true,
    data: {
      field,
      updatedDisplayValue: validated.displayValue,
    },
    error: null,
  }
}

export async function cancelSensitiveFieldChangeAction(
  requestId: string
): Promise<ActionResponse> {
  const sessionUser = await getCurrentUser()
  if (!sessionUser) {
    return { success: false, error: 'Sessão não autenticada.' }
  }

  const parsed = cancelSensitiveChangeSchema.safeParse({ requestId })
  if (!parsed.success) {
    return { success: false, error: 'Solicitação inválida.' }
  }

  try {
    await prisma.profileChangeRequest.updateMany({
      where: {
        id: parsed.data.requestId,
        userId: sessionUser.id,
        status: 'PENDING',
      },
      data: { status: 'CANCELLED' },
    })
    return { success: true, error: null }
  } catch (error) {
    console.error('[Profile Security] Erro ao cancelar solicitação:', error)
    return { success: false, error: 'Não foi possível cancelar a solicitação.' }
  }
}

export async function sendEmailVerificationAction(): Promise<ActionResponse> {
  const sessionUser = await getCurrentUser()
  if (!sessionUser) {
    return { success: false, error: 'Sessão não autenticada.' }
  }

  const supabase = await createSupabaseServerClient()
  const { error } = await supabase.auth.resend({
    type: 'signup',
    email: sessionUser.email,
  })

  if (error) {
    return { success: false, error: error.message }
  }

  return { success: true, error: null }
}

export async function createAddressAction(
  _prevState: ActionResponse,
  formData: FormData
): Promise<ActionResponse> {
  const sessionUser = await getCurrentUser()
  if (!sessionUser) {
    return { success: false, error: 'Sessão não autenticada.' }
  }

  const parsed = addressSchema.safeParse({
    street: formData.get('street'),
    number: formData.get('number'),
    complement: formData.get('complement') || null,
    neighborhood: formData.get('neighborhood'),
    city: formData.get('city'),
    state: String(formData.get('state') ?? '').toUpperCase(),
    zipCode: formData.get('zipCode'),
    isDefault: formData.get('isDefault') === 'on',
  })

  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message || 'Dados de endereço inválidos.' }
  }

  const data = parsed.data

  try {
    const existingCount = await prisma.address.count({ where: { userId: sessionUser.id } })
    const shouldBeDefault = existingCount === 0 ? true : Boolean(data.isDefault)

    await prisma.$transaction(async (tx) => {
      if (shouldBeDefault) {
        await tx.address.updateMany({
          where: { userId: sessionUser.id, isDefault: true },
          data: { isDefault: false },
        })
      }

      await tx.address.create({
        data: {
          userId: sessionUser.id,
          street: data.street,
          number: data.number,
          complement: data.complement,
          neighborhood: data.neighborhood,
          city: data.city,
          state: data.state,
          zipCode: data.zipCode,
          isDefault: shouldBeDefault,
        },
      })
    })
  } catch (error) {
    console.error('Erro ao salvar endereço:', error)
    return { success: false, error: 'Não foi possível salvar o endereço.' }
  }

  revalidatePath('/profile')
  return { success: true, error: null }
}

export async function deleteAddressAction(addressId: string): Promise<ActionResponse> {
  const sessionUser = await getCurrentUser()
  if (!sessionUser) {
    return { success: false, error: 'Sessão não autenticada.' }
  }

  try {
    await prisma.address.deleteMany({
      where: { id: addressId, userId: sessionUser.id },
    })
    revalidatePath('/profile')
    return { success: true, error: null }
  } catch (error) {
    console.error('Erro ao remover endereço:', error)
    return { success: false, error: 'Falha ao remover endereço.' }
  }
}

export async function setDefaultAddressAction(addressId: string): Promise<ActionResponse> {
  const sessionUser = await getCurrentUser()
  if (!sessionUser) {
    return { success: false, error: 'Sessão não autenticada.' }
  }

  try {
    const target = await prisma.address.findFirst({
      where: { id: addressId, userId: sessionUser.id },
    })
    if (!target) {
      return { success: false, error: 'Endereço não encontrado.' }
    }

    await prisma.$transaction([
      prisma.address.updateMany({
        where: { userId: sessionUser.id },
        data: { isDefault: false },
      }),
      prisma.address.update({
        where: { id: addressId },
        data: { isDefault: true },
      }),
    ])

    revalidatePath('/profile')
    return { success: true, error: null }
  } catch (error) {
    console.error('Erro ao definir endereço padrão:', error)
    return { success: false, error: 'Não foi possível alterar o endereço padrão.' }
  }
}

export async function getUserDefaultCepAction(): Promise<ActionResponse<{ zipCode: string | null }>> {
  const sessionUser = await getCurrentUser()
  if (!sessionUser) {
    return { success: true, data: { zipCode: null }, error: null }
  }

  try {
    const defaultAddress = await prisma.address.findFirst({
      where: { userId: sessionUser.id },
      orderBy: [{ isDefault: 'desc' }, { createdAt: 'desc' }],
      select: { zipCode: true },
    })

    return {
      success: true,
      data: { zipCode: defaultAddress?.zipCode ?? null },
      error: null,
    }
  } catch {
    return { success: false, error: 'Erro ao buscar CEP padrão.' }
  }
}
