'use server'

import { revalidatePath } from 'next/cache'
import { Prisma } from '@prisma/client'
import { z } from 'zod'
import { getCurrentUser } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import {
  checkRateLimit,
  formatRetryMessage,
  RATE_LIMIT_POLICIES,
} from '@/lib/security/rate_limit'
import { recordSecurityAuditLog } from '@/lib/security/audit_log'

export interface SerializedUserReview {
  id: string
  userId: string
  productId: string
  orderId: string
  orderItemId: string | null
  rating: number
  comment: string
  createdAt: string
  updatedAt: string
}

export interface PendingReviewPromptItem {
  orderItemId: string
  productId: string
  productTitle: string
  productSlug: string | null
  productImage: string | null
  existingReview: SerializedUserReview | null
}

export interface PendingReviewPromptData {
  orderId: string
  shortId: string
  deliveredAt: string | null
  items: PendingReviewPromptItem[]
}

export interface ReviewActionResponse<T = undefined> {
  success: boolean
  data?: T
  error?: string | null
}

const upsertReviewSchema = z.object({
  orderId: z.string().uuid('ID do pedido inválido.'),
  productId: z.string().uuid('ID do produto inválido.'),
  orderItemId: z.string().uuid('ID do item inválido.').optional().nullable(),
  rating: z
    .number({ message: 'Selecione uma nota válida.' })
    .min(1, 'Selecione de 1 a 5 estrelas.')
    .max(5, 'A nota máxima é 5 estrelas.')
    .refine(
      (v) => Math.round(v * 2) === v * 2,
      'Use valores inteiros ou meia estrela (ex: 4.5).'
    ),
  comment: z
    .string()
    .trim()
    .min(5, 'Escreva um comentário com pelo menos 5 caracteres.')
    .max(1000, 'Comentário muito longo (máximo 1000 caracteres).'),
})

const orderIdSchema = z.string().uuid('ID do pedido inválido.')

function serializeUserReview(review: {
  id: string
  userId: string
  productId: string
  orderId: string
  orderItemId: string | null
  rating: Prisma.Decimal
  comment: string
  createdAt: Date
  updatedAt: Date
}): SerializedUserReview {
  return {
    id: review.id,
    userId: review.userId,
    productId: review.productId,
    orderId: review.orderId,
    orderItemId: review.orderItemId,
    rating: Number(review.rating),
    comment: review.comment,
    createdAt: review.createdAt.toISOString(),
    updatedAt: review.updatedAt.toISOString(),
  }
}

/**
 * Cria ou atualiza a avaliação de um produto já recebido pelo usuário autenticado.
 */
export async function upsertProductReviewAction(
  rawInput: unknown
): Promise<ReviewActionResponse<SerializedUserReview>> {
  const user = await getCurrentUser()
  if (!user) {
    return {
      success: false,
      error: 'Faça login para enviar sua avaliação.',
    }
  }

  const reviewRateLimit = await checkRateLimit({
    ...RATE_LIMIT_POLICIES.REVIEW_UPSERT,
    identifier: user.id,
  })
  if (!reviewRateLimit.allowed) {
    await recordSecurityAuditLog({
      action: 'RATE_LIMIT_BLOCKED',
      userId: user.id,
      targetType: 'ProductReview',
      metadata: { scope: RATE_LIMIT_POLICIES.REVIEW_UPSERT.scope },
    })
    return {
      success: false,
      error: formatRetryMessage(reviewRateLimit.retryAfterSeconds),
    }
  }

  const parsed = upsertReviewSchema.safeParse(rawInput)
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message ?? 'Dados de avaliação inválidos.',
    }
  }

  const { orderId, productId, orderItemId, rating, comment } = parsed.data

  try {
    const eligibleOrder = await prisma.order.findFirst({
      where: {
        id: orderId,
        userId: user.id,
        paymentStatus: 'PAID',
        logisticsStatus: 'DELIVERED',
        items: {
          some: {
            productId,
          },
        },
      },
      select: {
        id: true,
        items: {
          where: { productId },
          select: {
            id: true,
            product: {
              select: { slug: true },
            },
          },
          take: 1,
        },
      },
    })

    if (!eligibleOrder) {
      return {
        success: false,
        error: 'Apenas produtos já recebidos podem ser avaliados.',
      }
    }

    const matchedItem = eligibleOrder.items[0]
    const resolvedOrderItemId = orderItemId ?? matchedItem?.id ?? null

    const saved = await prisma.productReview.upsert({
      where: {
        userId_productId: {
          userId: user.id,
          productId,
        },
      },
      create: {
        userId: user.id,
        productId,
        orderId,
        orderItemId: resolvedOrderItemId,
        rating: new Prisma.Decimal(rating.toFixed(1)),
        comment,
      },
      update: {
        rating: new Prisma.Decimal(rating.toFixed(1)),
        comment,
        orderId,
        orderItemId: resolvedOrderItemId,
      },
    })

    await recordSecurityAuditLog({
      action: 'REVIEW_UPSERTED',
      userId: user.id,
      targetType: 'ProductReview',
      targetId: saved.id,
      metadata: {
        productId,
        orderId,
        rating: Number(saved.rating),
      },
    })

    revalidatePath('/')
    revalidatePath('/marketplace')
    revalidatePath('/profile/orders')
    if (matchedItem?.product?.slug) {
      revalidatePath(`/marketplace/${matchedItem.product.slug}`)
    }

    return {
      success: true,
      data: serializeUserReview(saved),
      error: null,
    }
  } catch (error) {
    console.error('Erro ao salvar avaliação do produto:', error)
    return {
      success: false,
      error: 'Não foi possível salvar sua avaliação. Tente novamente.',
    }
  }
}

/**
 * Retorna o pedido entregue mais recente do usuário que ainda possui produtos
 * pendentes de avaliação e cujo prompt de agradecimento ainda não foi dispensado.
 */
export async function getPendingReviewPromptAction(): Promise<
  ReviewActionResponse<PendingReviewPromptData | null>
> {
  const user = await getCurrentUser()
  if (!user) {
    return { success: true, data: null, error: null }
  }

  try {
    const [deliveredOrders, userReviews] = await Promise.all([
      prisma.order.findMany({
        where: {
          userId: user.id,
          paymentStatus: 'PAID',
          logisticsStatus: 'DELIVERED',
          reviewPromptDismissedAt: null,
        },
        orderBy: [{ deliveredAt: 'desc' }, { updatedAt: 'desc' }],
        take: 5,
        include: {
          items: {
            include: {
              product: {
                select: {
                  id: true,
                  title: true,
                  slug: true,
                  images: true,
                },
              },
            },
          },
        },
      }),
      prisma.productReview.findMany({
        where: { userId: user.id },
        select: { productId: true },
      }),
    ])

    const reviewedProductIds = new Set(userReviews.map((r) => r.productId))

    for (const order of deliveredOrders) {
      const seenProductIds = new Set<string>()
      const pendingItems: PendingReviewPromptItem[] = []

      for (const item of order.items) {
        if (!item.productId) continue
        if (seenProductIds.has(item.productId)) continue
        seenProductIds.add(item.productId)

        if (reviewedProductIds.has(item.productId)) continue

        pendingItems.push({
          orderItemId: item.id,
          productId: item.productId,
          productTitle: item.product?.title || item.productTitle,
          productSlug: item.product?.slug ?? null,
          productImage: item.product?.images?.[0] ?? null,
          existingReview: null,
        })
      }

      if (pendingItems.length > 0) {
        return {
          success: true,
          data: {
            orderId: order.id,
            shortId: order.id.slice(0, 8).toUpperCase(),
            deliveredAt: order.deliveredAt ? order.deliveredAt.toISOString() : null,
            items: pendingItems,
          },
          error: null,
        }
      }
    }

    return { success: true, data: null, error: null }
  } catch (error) {
    console.error('Erro ao buscar prompt de avaliação pendente:', error)
    return { success: true, data: null, error: null }
  }
}

/**
 * Dispensa o modal de agradecimento/avaliação para um pedido específico do usuário.
 */
export async function dismissReviewPromptAction(
  orderId: string
): Promise<ReviewActionResponse<null>> {
  const user = await getCurrentUser()
  if (!user) {
    return { success: false, error: 'Usuário não autenticado.' }
  }

  const parsed = orderIdSchema.safeParse(orderId)
  if (!parsed.success) {
    return { success: false, error: 'ID do pedido inválido.' }
  }

  try {
    await prisma.order.updateMany({
      where: {
        id: parsed.data,
        userId: user.id,
      },
      data: {
        reviewPromptDismissedAt: new Date(),
      },
    })

    return { success: true, data: null, error: null }
  } catch (error) {
    console.error('Erro ao dispensar prompt de avaliação:', error)
    return { success: false, error: 'Não foi possível atualizar a preferência.' }
  }
}
