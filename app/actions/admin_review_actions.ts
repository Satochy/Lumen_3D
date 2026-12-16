'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { requireAdmin } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { sendOrderReviewRequestEmail } from '@/lib/email/review_email'
import {
  buildFunnelExportRows,
  buildReviewExportRows,
  serializeReviewExport,
  type CustomerCohortStats,
  type ExportFunnelItemSourceRecord,
  type ExportReviewSourceRecord,
} from '@/lib/reviews/review_export_builder'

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

const exportReviewsAnalyticsSchema = z.object({
  dataset: z.enum(['reviews', 'funnel']),
  format: z.enum(['csv_ds', 'csv_excel_br', 'json']),
  includePii: z.boolean().default(false),
  scope: z.enum(['all', 'filtered']).default('all'),
  reviewIds: z
    .array(z.string().uuid('ID de avaliação inválido no filtro.'))
    .max(5000, 'Limite máximo de 5000 avaliações por exportação filtrada.')
    .optional(),
  dateFrom: z.string().trim().optional().nullable(),
  dateTo: z.string().trim().optional().nullable(),
})

function parseDateBoundary(
  rawValue: string | null | undefined,
  boundary: 'start' | 'end'
): Date | null {
  if (!rawValue) return null
  const trimmed = rawValue.trim()
  if (!trimmed) return null

  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    const suffix = boundary === 'start' ? 'T00:00:00.000-03:00' : 'T23:59:59.999-03:00'
    const parsed = new Date(`${trimmed}${suffix}`)
    return Number.isNaN(parsed.getTime()) ? null : parsed
  }

  const parsed = new Date(trimmed)
  return Number.isNaN(parsed.getTime()) ? null : parsed
}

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

export async function exportReviewsAnalyticsAction(
  rawInput: unknown
): Promise<
  AdminReviewActionResponse<{
    content: string
    filename: string
    mimeType: string
    rowCount: number
    columnCount: number
  }>
> {
  await requireAdmin()

  const parsed = exportReviewsAnalyticsSchema.safeParse(rawInput)
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message ?? 'Parâmetros inválidos para exportação.',
    }
  }

  const { dataset, format, includePii, scope, reviewIds, dateFrom, dateTo } = parsed.data

  const startDate = parseDateBoundary(dateFrom, 'start')
  const endDate = parseDateBoundary(dateTo, 'end')

  if (dateFrom && !startDate) {
    return { success: false, error: 'Data inicial inválida.' }
  }
  if (dateTo && !endDate) {
    return { success: false, error: 'Data final inválida.' }
  }
  if (startDate && endDate && startDate.getTime() > endDate.getTime()) {
    return {
      success: false,
      error: 'A data inicial não pode ser posterior à data final.',
    }
  }

  const createdAtRange =
    startDate || endDate
      ? {
          ...(startDate ? { gte: startDate } : {}),
          ...(endDate ? { lte: endDate } : {}),
        }
      : undefined

  try {
    if (dataset === 'reviews') {
      const effectiveReviewIds = scope === 'filtered' ? reviewIds ?? [] : undefined

      const rawReviews =
        effectiveReviewIds && effectiveReviewIds.length === 0
          ? []
          : await prisma.productReview.findMany({
              where: {
                ...(effectiveReviewIds ? { id: { in: effectiveReviewIds } } : {}),
                ...(createdAtRange ? { createdAt: createdAtRange } : {}),
              },
              orderBy: { createdAt: 'desc' },
              include: {
                user: {
                  select: {
                    id: true,
                    username: true,
                    name: true,
                    email: true,
                    phone: true,
                    birthDate: true,
                  },
                },
                product: {
                  select: {
                    id: true,
                    title: true,
                    slug: true,
                    category: true,
                    price: true,
                    isMadeToOrder: true,
                    productionDays: true,
                    weightGrams: true,
                    dimensions: true,
                    archivedAt: true,
                  },
                },
                order: {
                  select: {
                    id: true,
                    userId: true,
                    totalAmount: true,
                    shippingCost: true,
                    shippingAddressSnapshot: true,
                    isLocalDelivery: true,
                    isAssistedSale: true,
                    assistedSaleExpectedEmail: true,
                    adminNotes: true,
                    createdAt: true,
                    deliveredAt: true,
                    reviewEmailSentAt: true,
                    reviewEmailResendCount: true,
                    reviewPromptDismissedAt: true,
                    items: {
                      select: {
                        id: true,
                        productId: true,
                        productTitle: true,
                        quantity: true,
                        priceUnit: true,
                        isMadeToOrder: true,
                        productionDays: true,
                        variantId: true,
                        variantAttributesSnapshot: true,
                        variant: {
                          select: {
                            sku: true,
                            attributes: true,
                          },
                        },
                      },
                    },
                  },
                },
                orderItem: {
                  select: {
                    id: true,
                    productTitle: true,
                    quantity: true,
                    priceUnit: true,
                    isMadeToOrder: true,
                    productionDays: true,
                    variantId: true,
                    variantAttributesSnapshot: true,
                    variant: {
                      select: {
                        sku: true,
                        attributes: true,
                      },
                    },
                  },
                },
                moderatedBy: {
                  select: {
                    username: true,
                  },
                },
              },
            })

      const uniqueUserIds = Array.from(new Set(rawReviews.map((r) => r.userId)))
      const cohortRows =
        uniqueUserIds.length > 0
          ? await prisma.order.groupBy({
              by: ['userId'],
              where: {
                paymentStatus: 'PAID',
                userId: { in: uniqueUserIds },
              },
              _count: { _all: true },
              _sum: { totalAmount: true },
            })
          : []

      const cohortMap = new Map<string, CustomerCohortStats>()
      for (const entry of cohortRows) {
        if (!entry.userId) continue
        cohortMap.set(entry.userId, {
          ordersCount: entry._count._all,
          ltvBrl: entry._sum.totalAmount ? Number(entry._sum.totalAmount) : 0,
        })
      }

      const sourceRecords: ExportReviewSourceRecord[] = rawReviews.map((rev) => {
        const matchedOrderItem =
          rev.orderItem ??
          rev.order.items.find((item) => item.productId === rev.productId) ??
          null

        return {
          id: rev.id,
          userId: rev.userId,
          productId: rev.productId,
          orderId: rev.orderId,
          orderItemId: rev.orderItemId,
          rating: Number(rev.rating),
          comment: rev.comment,
          isHidden: rev.isHidden,
          isFeatured: rev.isFeatured,
          adminNotes: rev.adminNotes,
          moderationReason: rev.moderationReason,
          moderatedAt: rev.moderatedAt,
          moderatedByUsername: rev.moderatedBy?.username ?? null,
          createdAt: rev.createdAt,
          updatedAt: rev.updatedAt,
          user: {
            id: rev.user.id,
            username: rev.user.username,
            name: rev.user.name,
            email: rev.user.email,
            phone: rev.user.phone,
            birthDate: rev.user.birthDate,
          },
          product: {
            id: rev.product.id,
            title: rev.product.title,
            slug: rev.product.slug,
            category: rev.product.category,
            price: Number(rev.product.price),
            isMadeToOrder: rev.product.isMadeToOrder,
            productionDays: rev.product.productionDays,
            weightGrams: rev.product.weightGrams,
            dimensions: rev.product.dimensions,
            archivedAt: rev.product.archivedAt,
          },
          order: {
            id: rev.order.id,
            userId: rev.order.userId,
            totalAmount: Number(rev.order.totalAmount),
            shippingCost: Number(rev.order.shippingCost),
            shippingAddressSnapshot: rev.order.shippingAddressSnapshot,
            isLocalDelivery: rev.order.isLocalDelivery,
            isAssistedSale: rev.order.isAssistedSale,
            assistedSaleExpectedEmail: rev.order.assistedSaleExpectedEmail,
            adminNotes: rev.order.adminNotes,
            createdAt: rev.order.createdAt,
            deliveredAt: rev.order.deliveredAt,
            reviewEmailSentAt: rev.order.reviewEmailSentAt,
            reviewEmailResendCount: rev.order.reviewEmailResendCount,
            reviewPromptDismissedAt: rev.order.reviewPromptDismissedAt,
          },
          orderItem: matchedOrderItem
            ? {
                id: matchedOrderItem.id,
                productTitle: matchedOrderItem.productTitle,
                quantity: matchedOrderItem.quantity,
                priceUnit: Number(matchedOrderItem.priceUnit),
                isMadeToOrder: matchedOrderItem.isMadeToOrder,
                productionDays: matchedOrderItem.productionDays,
                variantId: matchedOrderItem.variantId,
                variantSku: matchedOrderItem.variant?.sku ?? null,
                variantAttributes: matchedOrderItem.variant?.attributes ?? null,
                variantAttributesSnapshot: matchedOrderItem.variantAttributesSnapshot,
              }
            : null,
        }
      })

      const rows = buildReviewExportRows(sourceRecords, cohortMap, includePii)
      const output = serializeReviewExport({
        dataset: 'reviews',
        format,
        includePii,
        rows,
        appliedFilters: {
          scope,
          dateFrom: dateFrom || null,
          dateTo: dateTo || null,
          filteredIdsCount: effectiveReviewIds ? effectiveReviewIds.length : null,
        },
      })

      return {
        success: true,
        data: {
          content: output.content,
          filename: output.filename,
          mimeType: output.mimeType,
          rowCount: output.rowCount,
          columnCount: output.columnCount,
        },
      }
    }

    // Dataset 2: funnel (todos os itens de catálogo entregues em pedidos PAID + DELIVERED)
    const deliveredOrders = await prisma.order.findMany({
      where: {
        paymentStatus: 'PAID',
        logisticsStatus: 'DELIVERED',
        items: {
          some: {
            productId: { not: null },
          },
        },
        ...(createdAtRange ? { createdAt: createdAtRange } : {}),
      },
      orderBy: [{ deliveredAt: 'desc' }, { createdAt: 'desc' }],
      select: {
        id: true,
        userId: true,
        totalAmount: true,
        shippingCost: true,
        shippingAddressSnapshot: true,
        isLocalDelivery: true,
        isAssistedSale: true,
        assistedSaleExpectedEmail: true,
        adminNotes: true,
        createdAt: true,
        deliveredAt: true,
        reviewEmailSentAt: true,
        reviewEmailResendCount: true,
        reviewPromptDismissedAt: true,
        user: {
          select: {
            id: true,
            username: true,
            name: true,
            email: true,
            phone: true,
            birthDate: true,
          },
        },
        items: {
          select: {
            id: true,
            productId: true,
            productTitle: true,
            quantity: true,
            priceUnit: true,
            isMadeToOrder: true,
            product: {
              select: {
                slug: true,
                category: true,
                isMadeToOrder: true,
              },
            },
          },
        },
      },
    })

    const deliveredOrderIds = deliveredOrders.map((o) => o.id)
    const uniqueUserIds = Array.from(
      new Set(deliveredOrders.map((o) => o.userId).filter((id): id is string => Boolean(id)))
    )

    const [scopedReviews, cohortRows] =
      deliveredOrderIds.length > 0
        ? await Promise.all([
            prisma.productReview.findMany({
              where: {
                OR: [
                  { orderId: { in: deliveredOrderIds } },
                  ...(uniqueUserIds.length > 0 ? [{ userId: { in: uniqueUserIds } }] : []),
                ],
              },
              select: {
                id: true,
                orderId: true,
                orderItemId: true,
                userId: true,
                productId: true,
                rating: true,
                createdAt: true,
              },
            }),
            uniqueUserIds.length > 0
              ? prisma.order.groupBy({
                  by: ['userId'],
                  where: {
                    paymentStatus: 'PAID',
                    userId: { in: uniqueUserIds },
                  },
                  _count: { _all: true },
                  _sum: { totalAmount: true },
                })
              : Promise.resolve([]),
          ])
        : [[], []]

    const cohortMap = new Map<string, CustomerCohortStats>()
    for (const entry of cohortRows) {
      if (!entry.userId) continue
      cohortMap.set(entry.userId, {
        ordersCount: entry._count._all,
        ltvBrl: entry._sum.totalAmount ? Number(entry._sum.totalAmount) : 0,
      })
    }

    type CompactReviewRef = { id: string; rating: number; createdAt: Date }
    const reviewByOrderItemId = new Map<string, CompactReviewRef>()
    const reviewByOrderAndProduct = new Map<string, CompactReviewRef>()
    const reviewByUserAndProduct = new Map<string, CompactReviewRef>()

    for (const rev of scopedReviews) {
      const ref: CompactReviewRef = {
        id: rev.id,
        rating: Number(rev.rating),
        createdAt: rev.createdAt,
      }
      if (rev.orderItemId) {
        reviewByOrderItemId.set(rev.orderItemId, ref)
      }
      reviewByOrderAndProduct.set(`${rev.orderId}:${rev.productId}`, ref)
      reviewByUserAndProduct.set(`${rev.userId}:${rev.productId}`, ref)
    }

    const funnelRecords: ExportFunnelItemSourceRecord[] = []

    for (const order of deliveredOrders) {
      const orderTotal = Number(order.totalAmount)
      const orderShipping = Number(order.shippingCost)

      for (const item of order.items) {
        if (!item.productId || !item.product) continue

        // Prioriza vínculo direto (orderItemId -> orderId+productId); fallback por usuário
        // exige rev.createdAt >= order.createdAt (e >= deliveredAt se presente) para nunca
        // atribuir avaliação antiga a pedido futuro nem gerar days_delivery_to_review negativo.
        const directMatch =
          reviewByOrderItemId.get(item.id) ??
          reviewByOrderAndProduct.get(`${order.id}:${item.productId}`)

        let matchedReview: CompactReviewRef | null = directMatch ?? null

        if (!matchedReview && order.userId) {
          const fallbackCandidate = reviewByUserAndProduct.get(
            `${order.userId}:${item.productId}`
          )
          if (
            fallbackCandidate &&
            fallbackCandidate.createdAt.getTime() >= order.createdAt.getTime() &&
            (!order.deliveredAt ||
              fallbackCandidate.createdAt.getTime() >= order.deliveredAt.getTime())
          ) {
            matchedReview = fallbackCandidate
          }
        }

        funnelRecords.push({
          orderId: order.id,
          orderItemId: item.id,
          productId: item.productId,
          productSlug: item.product.slug,
          productTitleSnapshot: item.productTitle,
          productCategory: item.product.category,
          isMadeToOrder: item.isMadeToOrder || item.product.isMadeToOrder,
          itemUnitPriceBrl: Number(item.priceUnit),
          itemQuantity: item.quantity,
          isAssistedSale: order.isAssistedSale,
          assistedSaleExpectedEmail: order.assistedSaleExpectedEmail,
          orderAdminNotes: order.adminNotes,
          isLocalDelivery: order.isLocalDelivery,
          orderTotalAmountBrl: orderTotal,
          orderShippingCostBrl: orderShipping,
          shippingAddressSnapshot: order.shippingAddressSnapshot,
          orderCreatedAt: order.createdAt,
          orderDeliveredAt: order.deliveredAt,
          reviewEmailSentAt: order.reviewEmailSentAt,
          reviewEmailResendCount: order.reviewEmailResendCount,
          reviewPromptDismissedAt: order.reviewPromptDismissedAt,
          user: order.user,
          matchedReview,
        })
      }
    }

    const rows = buildFunnelExportRows(funnelRecords, cohortMap, includePii)
    const output = serializeReviewExport({
      dataset: 'funnel',
      format,
      includePii,
      rows,
      appliedFilters: {
        scope: 'all',
        dateFrom: dateFrom || null,
        dateTo: dateTo || null,
        filteredIdsCount: null,
      },
    })

    return {
      success: true,
      data: {
        content: output.content,
        filename: output.filename,
        mimeType: output.mimeType,
        rowCount: output.rowCount,
        columnCount: output.columnCount,
      },
    }
  } catch (error) {
    console.error('[Admin Reviews] Erro ao exportar dados analíticos:', error)
    if (error instanceof Error && error.message.includes('REVIEW_EXPORT_HASH_SECRET')) {
      return {
        success: false,
        error: error.message,
      }
    }
    return {
      success: false,
      error: 'Erro interno ao gerar a exportação analítica.',
    }
  }
}
