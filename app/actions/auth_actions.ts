'use server'

import { createClient } from '@/utils/supabase/server'
import { prisma } from '@/lib/prisma'
import { z } from 'zod'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { headers } from 'next/headers'
import { getRequestSecurityContext } from '@/lib/security/request_context'
import {
  checkRateLimit,
  formatRetryMessage,
  peekRateLimit,
  RATE_LIMIT_DEGRADED_MESSAGE,
  RATE_LIMIT_POLICIES,
  recordRateLimitFailure,
  resetRateLimit,
} from '@/lib/security/rate_limit'
import { recordSecurityAuditLog } from '@/lib/security/audit_log'

const MIN_PASSWORD_RESET_DURATION_MS = 450
const GENERIC_REGISTER_ERROR =
  'Não foi possível concluir o cadastro com os dados informados. Verifique suas informações ou tente fazer login / recuperar sua senha.'
const GENERIC_PASSWORD_RESET_SUCCESS =
  'Se o e-mail estiver cadastrado, você receberá um link para redefinir sua senha.'

function sleepMs(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

const signInSchema = z.object({
  email: z.string().email('E-mail inválido'),
  password: z.string().min(8, 'A senha deve ter pelo menos 8 caracteres'),
  rememberMe: z.boolean().optional(),
})

const signUpSchema = z.object({
  name: z.string().trim().min(3, 'Informe seu nome completo.'),
  username: z.string().trim().min(3, 'O username deve ter pelo menos 3 caracteres.'),
  email: z.string().email('E-mail inválido.'),
  password: z.string().min(8, 'A senha deve ter pelo menos 8 caracteres.'),
  acceptedTerms: z.boolean().refine((value) => value === true, {
    message: 'Você precisa concordar com os Termos de Uso para criar sua conta.',
  }),
})

const resetRequestSchema = z.object({
  email: z.string().email('Informe um endereço de e-mail válido.'),
})

const updatePasswordSchema = z
  .object({
    password: z.string().min(8, 'A nova senha deve ter pelo menos 8 caracteres.'),
    confirmPassword: z.string().min(8, 'Confirme a nova senha.'),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'As senhas não coincidem.',
    path: ['confirmPassword'],
  })

export async function signIn(_prevState: { error: string }, formData: FormData) {
  const raw = {
    email: formData.get('email'),
    password: formData.get('password'),
    rememberMe: formData.get('rememberMe') === 'on',
  }

  const result = signInSchema.safeParse(raw)
  if (!result.success) {
    return { error: result.error.issues[0].message }
  }

  const normalizedEmail = result.data.email.trim().toLowerCase()
  const { ipAddress, ipTrusted } = await getRequestSecurityContext()
  const hasTrustedIp = ipTrusted && Boolean(ipAddress)

  if (!hasTrustedIp) {
    console.warn(
      '[Security RateLimit] signIn sem IP confiável; aplicando apenas contador por e-mail.'
    )
  }

  const [emailPeek, ipPeek] = await Promise.all([
    peekRateLimit({
      ...RATE_LIMIT_POLICIES.LOGIN_BY_EMAIL,
      identifier: normalizedEmail,
    }),
    hasTrustedIp && ipAddress
      ? peekRateLimit({
          ...RATE_LIMIT_POLICIES.LOGIN_BY_IP,
          identifier: ipAddress,
        })
      : Promise.resolve(null),
  ])

  const isEmailBlocked = !emailPeek.allowed
  const isIpBlocked = ipPeek !== null && !ipPeek.allowed

  if (isEmailBlocked || isIpBlocked) {
    if (emailPeek.degraded || ipPeek?.degraded) {
      return { error: RATE_LIMIT_DEGRADED_MESSAGE }
    }

    const retryAfterSeconds = Math.max(
      isEmailBlocked ? emailPeek.retryAfterSeconds : 0,
      isIpBlocked && ipPeek ? ipPeek.retryAfterSeconds : 0
    )

    await recordSecurityAuditLog({
      action: 'RATE_LIMIT_BLOCKED',
      targetType: 'Auth',
      metadata: { flow: 'sign_in' },
    })

    return { error: formatRetryMessage(retryAfterSeconds) }
  }

  const supabase = await createClient(Boolean(result.data.rememberMe))
  const { data, error } = await supabase.auth.signInWithPassword({
    email: normalizedEmail,
    password: result.data.password,
  })

  if (error) {
    await Promise.all([
      recordRateLimitFailure({
        ...RATE_LIMIT_POLICIES.LOGIN_BY_EMAIL,
        identifier: normalizedEmail,
      }),
      hasTrustedIp && ipAddress
        ? recordRateLimitFailure({
            ...RATE_LIMIT_POLICIES.LOGIN_BY_IP,
            identifier: ipAddress,
          })
        : Promise.resolve(null),
    ])

    await recordSecurityAuditLog({
      action: 'LOGIN_FAILED',
      targetType: 'Auth',
      metadata: {
        reason:
          error.message === 'Invalid login credentials'
            ? 'invalid_credentials'
            : 'auth_error',
      },
    })

    if (error.message === 'Invalid login credentials') {
      return { error: 'E-mail ou senha incorretos.' }
    }
    if (error.message.includes('Email not confirmed')) {
      return { error: 'Por favor, desative a confirmação de email no painel do Supabase.' }
    }
    return { error: error.message }
  }

  // Zera somente o contador do e-mail; o contador do IP permanece para não premiar força bruta distribuída
  await resetRateLimit({
    scope: RATE_LIMIT_POLICIES.LOGIN_BY_EMAIL.scope,
    identifier: normalizedEmail,
  })

  await ensureProfileInDB()

  const authenticatedUserId = data.user?.id ?? null
  await recordSecurityAuditLog({
    action: 'LOGIN_SUCCESS',
    userId: authenticatedUserId,
    targetType: 'User',
    targetId: authenticatedUserId,
  })

  const redirectTo = formData.get('redirectTo') as string | null
  const safeRedirect =
    redirectTo && redirectTo.startsWith('/') && !redirectTo.startsWith('//')
      ? redirectTo
      : '/'

  revalidatePath('/', 'layout')
  redirect(safeRedirect)
}

export async function signUp(_prevState: { error: string }, formData: FormData) {
  const acceptedTermsRaw = formData.get('acceptedTerms')
  const acceptedTerms = acceptedTermsRaw === 'on' || acceptedTermsRaw === 'true'

  if (!acceptedTerms) {
    return { error: 'Você precisa concordar com os Termos de Uso para criar sua conta.' }
  }

  const raw = {
    name: formData.get('name'),
    username: formData.get('username'),
    email: formData.get('email'),
    password: formData.get('password'),
    acceptedTerms,
  }

  const result = signUpSchema.safeParse(raw)
  if (!result.success) {
    return { error: result.error.issues[0].message }
  }

  const { name, username, email, password } = result.data
  const normalizedEmail = email.trim().toLowerCase()

  const { ipAddress, ipTrusted } = await getRequestSecurityContext()
  const hasTrustedIp = ipTrusted && Boolean(ipAddress)
  if (!hasTrustedIp) {
    console.warn(
      '[Security RateLimit] signUp sem IP confiável; aplicando identificador alternativo por e-mail.'
    )
  }

  const registerLimit = await checkRateLimit({
    ...RATE_LIMIT_POLICIES.REGISTER,
    identifier: hasTrustedIp && ipAddress ? ipAddress : normalizedEmail,
  })

  if (!registerLimit.allowed) {
    if (registerLimit.degraded) {
      return { error: RATE_LIMIT_DEGRADED_MESSAGE }
    }

    await recordSecurityAuditLog({
      action: 'RATE_LIMIT_BLOCKED',
      targetType: 'Auth',
      metadata: { scope: RATE_LIMIT_POLICIES.REGISTER.scope },
    })

    return { error: formatRetryMessage(registerLimit.retryAfterSeconds) }
  }

  const existingUser = await prisma.user.findUnique({
    where: { email: normalizedEmail },
    select: { id: true },
  })

  if (existingUser) {
    return { error: GENERIC_REGISTER_ERROR }
  }

  const supabase = await createClient(true)
  const { data, error } = await supabase.auth.signUp({
    email: normalizedEmail,
    password,
  })

  if (error || !data.user) {
    const lowerErr = (error?.message ?? '').toLowerCase()
    if (
      lowerErr.includes('already') ||
      lowerErr.includes('registered') ||
      lowerErr.includes('exists')
    ) {
      return { error: GENERIC_REGISTER_ERROR }
    }
    return { error: error?.message || 'Erro ao criar conta.' }
  }

  try {
    await prisma.user.create({
      data: {
        id: data.user.id,
        email: normalizedEmail,
        name,
        username,
        role: 'CLIENT',
      },
    })
  } catch (dbError) {
    console.error('Erro ao salvar no banco:', dbError)
  }

  await recordSecurityAuditLog({
    action: 'REGISTER',
    userId: data.user.id,
    targetType: 'User',
    targetId: data.user.id,
  })

  const redirectTo = formData.get('redirectTo') as string | null
  const safeRedirect =
    redirectTo && redirectTo.startsWith('/') && !redirectTo.startsWith('//')
      ? redirectTo
      : '/'

  revalidatePath('/', 'layout')
  redirect(safeRedirect)
}

export async function requestPasswordReset(
  _prevState: { error: string; success?: string },
  formData: FormData
): Promise<{ error: string; success?: string }> {
  const parsed = resetRequestSchema.safeParse({
    email: formData.get('email'),
  })

  if (!parsed.success) {
    return { error: parsed.error.issues[0].message }
  }

  const normalizedEmail = parsed.data.email.trim().toLowerCase()
  const { ipAddress, ipTrusted } = await getRequestSecurityContext()
  const hasTrustedIp = ipTrusted && Boolean(ipAddress)

  if (!hasTrustedIp) {
    console.warn(
      '[Security RateLimit] requestPasswordReset sem IP confiável; aplicando apenas contador por e-mail.'
    )
  }

  const [emailLimit, ipLimit] = await Promise.all([
    checkRateLimit({
      ...RATE_LIMIT_POLICIES.PASSWORD_RESET_BY_EMAIL,
      identifier: normalizedEmail,
    }),
    hasTrustedIp && ipAddress
      ? checkRateLimit({
          ...RATE_LIMIT_POLICIES.PASSWORD_RESET_BY_IP,
          identifier: ipAddress,
        })
      : Promise.resolve(null),
  ])

  const isEmailBlocked = !emailLimit.allowed
  const isIpBlocked = ipLimit !== null && !ipLimit.allowed

  if (isEmailBlocked || isIpBlocked) {
    if (emailLimit.degraded || ipLimit?.degraded) {
      return { error: RATE_LIMIT_DEGRADED_MESSAGE }
    }

    const retryAfterSeconds = Math.max(
      isEmailBlocked ? emailLimit.retryAfterSeconds : 0,
      isIpBlocked && ipLimit ? ipLimit.retryAfterSeconds : 0
    )

    await recordSecurityAuditLog({
      action: 'RATE_LIMIT_BLOCKED',
      targetType: 'Auth',
      metadata: { flow: 'password_reset' },
    })

    return { error: formatRetryMessage(retryAfterSeconds) }
  }

  const startedAt = Date.now()

  const headersList = await headers()
  const origin =
    headersList.get('origin') ||
    process.env.NEXT_PUBLIC_SITE_URL ||
    'http://localhost:3000'

  const supabase = await createClient()
  const { error } = await supabase.auth.resetPasswordForEmail(normalizedEmail, {
    redirectTo: `${origin}/auth/callback?next=/reset-password`,
  })

  if (error) {
    // Log interno sem expor ao cliente se o e-mail existe ou falhou no provedor
    console.error('[Security Auth] Falha no resetPasswordForEmail:', error.message)
  }

  await recordSecurityAuditLog({
    action: 'PASSWORD_RESET_REQUESTED',
    targetType: 'Auth',
  })

  // Equalização mínima de latência para evitar diferença óbvia de tempo entre conta existente e inexistente
  const elapsedMs = Date.now() - startedAt
  if (elapsedMs < MIN_PASSWORD_RESET_DURATION_MS) {
    await sleepMs(MIN_PASSWORD_RESET_DURATION_MS - elapsedMs)
  }

  return {
    error: '',
    success: GENERIC_PASSWORD_RESET_SUCCESS,
  }
}

export async function updatePassword(
  _prevState: { error: string },
  formData: FormData
): Promise<{ error: string }> {
  const parsed = updatePasswordSchema.safeParse({
    password: formData.get('password'),
    confirmPassword: formData.get('confirmPassword'),
  })

  if (!parsed.success) {
    return { error: parsed.error.issues[0].message }
  }

  const supabase = await createClient()
  const { data, error } = await supabase.auth.updateUser({
    password: parsed.data.password,
  })

  if (error) {
    return { error: error.message || 'Erro ao atualizar a senha.' }
  }

  const updatedUserId = data.user?.id ?? null
  await recordSecurityAuditLog({
    action: 'PASSWORD_UPDATED',
    userId: updatedUserId,
    targetType: 'User',
    targetId: updatedUserId,
  })

  revalidatePath('/', 'layout')
  redirect('/')
}

export async function signOut(redirectTo?: string) {
  const supabase = await createClient()
  await supabase.auth.signOut()
  revalidatePath('/', 'layout')
  const safeRedirect =
    redirectTo && redirectTo.startsWith('/') && !redirectTo.startsWith('//')
      ? redirectTo
      : '/'
  redirect(safeRedirect)
}

async function ensureProfileInDB() {
  const supabase = await createClient()
  const { data, error: authError } = await supabase.auth.getUser()
  const supabaseUser = data?.user
  if (authError || !supabaseUser?.email) return

  const profileExists = await prisma.user.findUnique({
    where: { email: supabaseUser.email },
  })

  if (!profileExists) {
    await prisma.user.create({
      data: {
        id: supabaseUser.id,
        email: supabaseUser.email,
        name: 'Usuário',
        username: supabaseUser.email.split('@')[0],
        role: 'CLIENT',
      },
    })
  }
}