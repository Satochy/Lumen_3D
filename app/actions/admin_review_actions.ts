'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { requireAdmin } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { sendOrderReviewRequestEmail } from '@/lib/email/review_email'

export interface AdminReviewActionResponse<T = undefined> {
  success: boolean
  data?: T
  error?: string
}

const RESEND_COOLDOWN_MS = 7 * 24 * 60 * 60 * 1000

const toggleFeaturedSchema = z.object({
  reviewId: z.string().uuid('ID da avaliação inválido.'),
  isFeatured: z.boolean(),
})

const moderateVisibilitySchema = z.object({
  reviewId: z.string().uuid('ID da avaliação inválido.'),
  isHidden: z.boolean(),
  reason: z
    .string()
    .trim()
    .max(500, 'O motivo pode ter no máximo 500 caracteres.')
    .optional(),
})

const saveAdminNotesSchema = z.object({
  reviewId: z.string().uuid('ID da avaliação inválido.'),
  adminNotes: z
    .string()
    .trim()
    .max(1500, 'As notas internas podem ter no máximo 1500 caracteres.'),
})

const deleteReviewSchema = z.object({
  reviewId: z.string().uuid('ID da avaliação inválido.'),
  reason: z
    .string()
    .trim()
    .min(3, 'Informe o motivo da exclusão.')
    .max(500, 'O motivo pode ter no máximo 500 caracteres.'),
})

const resendEmailSchema = z.object({
  orderId: z.string().uuid('ID do pedido inválido.'),
})

function formatDateBR(date: Date): string {
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone: 'America/Sao_Paulo',
  }).format(date)
}

function formatDateTimeBR(date: Date): string {
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'America/Sao_Paulo',
  }).format(date)
}

function revalidateReviewRoutes(productSlug?: string | null) {
  revalidatePath('/admin/reviews')
  revalidatePath('/')
  revalidatePath('/marketplace')
  if (productSlug) {
    revalidatePath(`/marketplace/${productSlug}`)
  }
}

export async function toggleReviewFeaturedAction(
  rawInput: unknown
): Promise<AdminReviewActionResponse<{ reviewId: string; isFeatured: boolean }>> {
  await requireAdmin()

  const parsed = toggleFeaturedSchema.safeParse(rawInput)
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message ?? 'Dados inválidos para alterar destaque.',
    }
  }

  const { reviewId, isFeatured } = parsed.data

  try {
    const existing = await prisma.productReview.findUnique({
      where: { id: reviewId },
      select: {
        id: true,
        isHidden: true,
        product: {
          select: { slug: true },
        },
      },
    })

    if (!existing) {
      return { success: false, error: 'Avaliação não encontrada.' }
    }

    if (isFeatured && existing.isHidden) {
      return {
        success: false,
        error: 'Não é possível fixar como destaque uma avaliação oculta. Reexiba-a antes.',
      }
    }

    await prisma.productReview.update({
      where: { id: reviewId },
      data: { isFeatured },
    })

    revalidateReviewRoutes(existing.product?.slug)

    return {
      success: true,
      data: { reviewId, isFeatured },
    }
  } catch (error) {
    console.error('[Admin Reviews] Erro ao alternar destaque:', error)
    return {
      success: false,
      error: 'Não foi possível atualizar o destaque da avaliação.',
    }
  }
}

export async function moderateReviewVisibilityAction(
  rawInput: unknown
): Promise<
  AdminReviewActionResponse<{
    reviewId: string
    isHidden: boolean
    isFeatured: boolean
    moderationReason: string | null
    moderatedAt: string
    moderatedByUsername: string
  }>
> {
  const admin = await requireAdmin()

  const parsed = moderateVisibilitySchema.safeParse(rawInput)
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message ?? 'Dados inválidos para moderação.',
    }
  }

  const { reviewId, isHidden, reason } = parsed.data

  if (isHidden && (!reason || reason.length < 3)) {
    return {
      success: false,
      error: 'Informe o motivo para ocultar a avaliação (mínimo 3 caracteres).',
    }
  }

  try {
    const existing = await prisma.productReview.findUnique({
      where: { id: reviewId },
      select: {
        id: true,
        isFeatured: true,
        product: {
          select: { slug: true },
        },
      },
    })

    if (!existing) {
      return { success: false, error: 'Avaliação não encontrada.' }
    }

    const moderatedAt = new Date()
    const resolvedReason = isHidden
      ? reason!
      : reason && reason.length >= 3
        ? reason
        : 'Reexibida pelo administrador'
    const nextIsFeatured = isHidden ? false : existing.isFeatured

    await prisma.productReview.update({
      where: { id: reviewId },
      data: {
        isHidden,
        isFeatured: nextIsFeatured,
        moderationReason: resolvedReason,
        moderatedAt,
        moderatedById: admin.id,
      },
    })

    revalidateReviewRoutes(existing.product?.slug)

    return {
      success: true,
      data: {
        reviewId,
        isHidden,
        isFeatured: nextIsFeatured,
        moderationReason: resolvedReason,
        moderatedAt: moderatedAt.toISOString(),
        moderatedByUsername: admin.username,
      },
    }
  } catch (error) {
    console.error('[Admin Reviews] Erro ao moderar visibilidade:', error)
    return {
      success: false,
      error: 'Não foi possível atualizar a visibilidade da avaliação.',
    }
  }
}

export async function saveReviewAdminNotesAction(
  rawInput: unknown
): Promise<AdminReviewActionResponse<{ reviewId: string; adminNotes: string | null }>> {
  await requireAdmin()

  const parsed = saveAdminNotesSchema.safeParse(rawInput)
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message ?? 'Notas internas inválidas.',
    }
  }

  const { reviewId, adminNotes } = parsed.data
  const normalizedNotes = adminNotes.length > 0 ? adminNotes : null

  try {
    const existing = await prisma.productReview.findUnique({
      where: { id: reviewId },
      select: { id: true },
    })

    if (!existing) {
      return { success: false, error: 'Avaliação não encontrada.' }
    }

    await prisma.productReview.update({
      where: { id: reviewId },
      data: { adminNotes: normalizedNotes },
    })

    revalidatePath('/admin/reviews')

    return {
      success: true,
      data: {
        reviewId,
        adminNotes: normalizedNotes,
      },
    }
  } catch (error) {
    console.error('[Admin Reviews] Erro ao salvar nota interna:', error)
    return {
      success: false,
      error: 'Não foi possível salvar a nota interna.',
    }
  }
}

export async function deleteReviewAdminAction(
  rawInput: unknown
): Promise<AdminReviewActionResponse<{ reviewId: string }>> {
  const admin = await requireAdmin()

  const parsed = deleteReviewSchema.safeParse(rawInput)
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message ?? 'Informe o motivo da exclusão.',
    }
  }

  const { reviewId, reason } = parsed.data

  try {
    const deletedMeta = await prisma.$transaction(async (tx) => {
      const review = await tx.productReview.findUnique({
        where: { id: reviewId },
        select: {
          id: true,
          orderId: true,
          product: {
            select: {
              title: true,
              slug: true,
            },
          },
          order: {
            select: {
              id: true,
              adminNotes: true,
            },
          },
        },
      })

      if (!review) {
        return null
      }

      const productTitle = review.product?.title || 'Produto'
      const timestamp = formatDateTimeBR(new Date())
      const auditLine = `[Moderação Avaliação] Removida avaliação de "${productTitle}" por @${admin.username} em ${timestamp} — Motivo: ${reason}`
      const nextOrderNotes = review.order.adminNotes
        ? `${review.order.adminNotes}\n${auditLine}`
        : auditLine

      await tx.order.update({
        where: { id: review.orderId },
        data: { adminNotes: nextOrderNotes },
      })

      await tx.productReview.delete({
        where: { id: review.id },
      })

      return {
        productSlug: review.product?.slug ?? null,
      }
    })

    if (!deletedMeta) {
      return { success: false, error: 'Avaliação não encontrada ou já removida.' }
    }

    revalidateReviewRoutes(deletedMeta.productSlug)
    revalidatePath('/admin/orders')

    return {
      success: true,
      data: { reviewId },
    }
  } catch (error) {
    console.error('[Admin Reviews] Erro ao excluir avaliação:', error)
    return {
      success: false,
      error: 'Não foi possível excluir a avaliação.',
    }
  }
}

export async function resendOrderReviewEmailAction(
  rawInput: unknown
): Promise<
  AdminReviewActionResponse<{
    orderId: string
    mode: 'resend' | 'dev_log' | 'skipped'
    reviewEmailSentAt: string
    reviewEmailResendCount: number
    nextResendAt: string
  }>
> {
  await requireAdmin()

  const parsed = resendEmailSchema.safeParse(rawInput)
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message ?? 'ID do pedido inválido.',
    }
  }

  const { orderId } = parsed.data

  try {
    const order = await prisma.order.findUnique({
      where: { id: orderId },
      select: {
        id: true,
        userId: true,
        paymentStatus: true,
        logisticsStatus: true,
        reviewEmailSentAt: true,
        reviewEmailResendCount: true,
        items: {
          select: {
            productId: true,
          },
        },
        reviews: {
          select: {
            productId: true,
          },
        },
      },
    })

    if (!order) {
      return { success: false, error: 'Pedido não encontrado.' }
    }

    if (order.paymentStatus !== 'PAID' || order.logisticsStatus !== 'DELIVERED') {
      return {
        success: false,
        error: 'Apenas pedidos pagos e entregues podem receber convite de avaliação.',
      }
    }

    const catalogProductIds = Array.from(
      new Set(order.items.map((item) => item.productId).filter((id): id is string => Boolean(id)))
    )

    if (catalogProductIds.length === 0) {
      return {
        success: false,
        error: 'Este pedido não possui produtos de catálogo elegíveis para avaliação.',
      }
    }

    const reviewedProductIds = new Set(order.reviews.map((r) => r.productId))

    if (order.userId) {
      const userExistingReviews = await prisma.productReview.findMany({
        where: {
          userId: order.userId,
          productId: { in: catalogProductIds },
        },
        select: { productId: true },
      })
      for (const rev of userExistingReviews) {
        reviewedProductIds.add(rev.productId)
      }
    }

    const hasPendingItem = catalogProductIds.some((pid) => !reviewedProductIds.has(pid))
    if (!hasPendingItem) {
      return {
        success: false,
        error: 'Todos os produtos deste pedido já foram avaliados pelo comprador.',
      }
    }

    // Trava de cooldown de 7 dias no servidor
    if (order.reviewEmailSentAt) {
      const nextAllowedMs = order.reviewEmailSentAt.getTime() + RESEND_COOLDOWN_MS
      if (Date.now() < nextAllowedMs) {
        const nextAllowedFormatted = formatDateBR(new Date(nextAllowedMs))
        return {
          success: false,
          error: `Aguarde 7 dias entre envios. Próximo reenvio liberado em ${nextAllowedFormatted}.`,
        }
      }
    }

    const result = await sendOrderReviewRequestEmail(order.id, { forceResend: true })

    if (!result.sent) {
      const reasonMessages: Record<string, string> = {
        missing_email: 'O cliente não possui e-mail cadastrado neste pedido.',
        provider_error: 'Falha ao enviar o e-mail pelo provedor (Resend). Tente novamente mais tarde.',
        no_catalog_items: 'Pedido sem itens de catálogo elegíveis.',
      }
      return {
        success: false,
        error:
          (result.reason && reasonMessages[result.reason]) ||
          'Não foi possível reenviar o e-mail de avaliação.',
      }
    }

    const refreshed = await prisma.order.findUnique({
      where: { id: order.id },
      select: {
        reviewEmailSentAt: true,
        reviewEmailResendCount: true,
      },
    })

    const sentAtDate = refreshed?.reviewEmailSentAt ?? new Date()
    const nextResendDate = new Date(sentAtDate.getTime() + RESEND_COOLDOWN_MS)

    revalidatePath('/admin/reviews')

    return {
      success: true,
      data: {
        orderId: order.id,
        mode: result.mode,
        reviewEmailSentAt: sentAtDate.toISOString(),
        reviewEmailResendCount:
          refreshed?.reviewEmailResendCount ?? order.reviewEmailResendCount + 1,
        nextResendAt: nextResendDate.toISOString(),
      },
    }
  } catch (error) {
    console.error('[Admin Reviews] Erro ao reenviar e-mail de avaliação:', error)
    return {
      success: false,
      error: 'Erro interno ao tentar reenviar o e-mail de avaliação.',
    }
  }
}
