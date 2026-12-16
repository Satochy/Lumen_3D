import type { Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma'

const publicReviewInclude = {
  user: {
    select: {
      username: true,
      avatarUrl: true,
    },
  },
  product: {
    select: {
      title: true,
      slug: true,
    },
  },
  order: {
    select: {
      shippingAddressSnapshot: true,
    },
  },
} satisfies Prisma.ProductReviewInclude

type PublicReviewRow = Prisma.ProductReviewGetPayload<{
  include: typeof publicReviewInclude
}>

export interface PublicReviewItem {
  id: string
  authorName: string
  authorAvatarUrl?: string | null
  authorLocation: string
  rating: number
  comment: string
  productTitle?: string | null
  productSlug?: string | null
  createdAt: string
  isVerifiedPurchase: boolean
  isMock?: boolean
}

export const MOCK_REVIEWS: PublicReviewItem[] = [
  {
    id: 'mock-gabriel-hiroshi',
    authorName: 'Oikawa Hiro',
    authorAvatarUrl: null, 
    authorLocation: 'Itapetininga - SP',
    rating: 5,
    comment:
      'Pedi a impressão de uma figure do Goku ssj cheio de detalhes complexos e o resultado superou demais minhas expectativas! O acabamento é impecável e veio super bem embalado.',
    productTitle: 'Figure Goku SSJ', 
    productSlug: 'figure-goku-2',
    createdAt: '2026-11-15T14:00:00.000Z', 
    isVerifiedPurchase: true,
    isMock: true,
  },
  {
    id: 'mock-maria-clara',
    authorName: 'Madi',
    authorAvatarUrl: null, 
    authorLocation: 'Itapetininga - SP',
    rating: 5,
    comment:
      'Precisava de um protótipo sob medida para um projeto do TCC da faculdade de ADS. Atendimento rápido pelo WhatsApp e entrega grátis no mesmo dia na região!',
    productTitle: 'Pedido Personalizado',
    productSlug: null,
    createdAt: '2026-10-12T14:00:00.000Z', 
    isVerifiedPurchase: true,
    isMock: true,
  },
  {
    id: 'mock-miguel-segato',
    authorName: 'Vmike Ghost',
    authorAvatarUrl: null, 
    authorLocation: 'Sorocaba - SP',
    rating: 5,
    comment:
      'As mini figuras decorativas e suportes de headset gamer que encomendei deram outra cara pro meu setup. A qualidade do filamento é top demais. Recomendo de olhos fechados!',
    productTitle: 'Mini Figuras Decorativas',   
    productSlug: null,
    createdAt: '2026-09-27T14:00:00.000Z',
    isVerifiedPurchase: true,
    isMock: true,
  },
]

function extractAuthorLocation(shippingAddressSnapshot: unknown): string {
  if (
    shippingAddressSnapshot &&
    typeof shippingAddressSnapshot === 'object' &&
    !Array.isArray(shippingAddressSnapshot)
  ) {
    const snap = shippingAddressSnapshot as Record<string, unknown>
    const city = typeof snap.city === 'string' ? snap.city.trim() : ''
    const state = typeof snap.state === 'string' ? snap.state.trim() : ''
    if (city && state) return `${city} - ${state}`
    if (city) return city
  }
  return 'Brasil'
}

function formatAuthorName(user: { username: string | null }): string {
  const username = user.username?.trim()
  if (username) return username
  return 'Cliente Lúmen'
}

/**
 * Fonte centralizada de feedbacks públicos da Lúmen 3D (Landing Page e Marketplace).
 * Retorna avaliações reais mais recentes primeiro e complementa com `MOCK_REVIEWS`
 * caso existam menos de 3 avaliações reais no banco.
 */
export async function getPublicReviews(limit = 6): Promise<PublicReviewItem[]> {
  const safeLimit = Math.max(3, Math.min(limit, 24))

  const rows: PublicReviewRow[] = await prisma.productReview
    .findMany({
      where: { isHidden: false },
      take: safeLimit,
      orderBy: [{ isFeatured: 'desc' }, { createdAt: 'desc' }],
      include: publicReviewInclude,
    })
    .catch((error: unknown): PublicReviewRow[] => {
      console.warn('Erro ao carregar avaliações públicas:', error)
      return []
    })

  const realReviews: PublicReviewItem[] = rows.map((row: PublicReviewRow) => ({
    id: row.id,
    authorName: formatAuthorName(row.user),
    authorAvatarUrl: row.user.avatarUrl?.trim() || null,
    authorLocation: extractAuthorLocation(row.order?.shippingAddressSnapshot),
    rating: Number(row.rating),
    comment: row.comment,
    productTitle: row.product?.title ?? null,
    productSlug: row.product?.slug ?? null,
    createdAt: row.createdAt.toISOString(),
    isVerifiedPurchase: true,
    isMock: false,
  }))

  if (realReviews.length >= 3) {
    return realReviews
  }

  return [...realReviews, ...MOCK_REVIEWS]
}

/**
 * Busca avaliações reais exclusivas de um produto específico (sem mocks).
 */
export async function getProductReviews(productId: string): Promise<{
  reviews: PublicReviewItem[]
  averageRating: number
  totalCount: number
}> {
  const rows: PublicReviewRow[] = await prisma.productReview
    .findMany({
      where: { productId, isHidden: false },
      orderBy: [{ isFeatured: 'desc' }, { createdAt: 'desc' }],
      include: publicReviewInclude,
    })
    .catch((error: unknown): PublicReviewRow[] => {
      console.warn('Erro ao carregar avaliações do produto:', error)
      return []
    })

  const reviews: PublicReviewItem[] = rows.map((row: PublicReviewRow) => ({
    id: row.id,
    authorName: formatAuthorName(row.user),
    authorAvatarUrl: row.user.avatarUrl?.trim() || null,
    authorLocation: extractAuthorLocation(row.order?.shippingAddressSnapshot),
    rating: Number(row.rating),
    comment: row.comment,
    productTitle: row.product?.title ?? null,
    productSlug: row.product?.slug ?? null,
    createdAt: row.createdAt.toISOString(),
    isVerifiedPurchase: true,
    isMock: false,
  }))

  const totalCount = reviews.length
  const averageRating =
    totalCount > 0
      ? Math.round((reviews.reduce((acc, r) => acc + r.rating, 0) / totalCount) * 10) / 10
      : 0

  return {
    reviews,
    averageRating,
    totalCount,
  }
}
