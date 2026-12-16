import { requireAdmin } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import Admin_Reviews_Client, {
  type AdminPendingReviewOrder,
  type AdminReviewItem,
  type CatalogThermometerData,
  type MainTabKey,
  type ProductRankingEntry,
  type ReviewFilterKey,
  type StarDistributionBucket,
} from '@/components/admin/Admin_Reviews_Client'

const VALID_TABS: ReadonlySet<MainTabKey> = new Set(['received', 'pending'])
const VALID_FILTERS: ReadonlySet<ReviewFilterKey> = new Set([
  'all',
  'visible',
  'featured',
  'attention',
  'hidden',
])

function parseInitialTab(value?: string): MainTabKey {
  if (value && VALID_TABS.has(value as MainTabKey)) {
    return value as MainTabKey
  }
  return 'received'
}

function parseInitialFilter(value?: string): ReviewFilterKey {
  if (value && VALID_FILTERS.has(value as ReviewFilterKey)) {
    return value as ReviewFilterKey
  }
  return 'all'
}

const RESEND_COOLDOWN_MS = 7 * 24 * 60 * 60 * 1000

function readSnapshotObject(snapshot: unknown): Record<string, unknown> | null {
  if (snapshot && typeof snapshot === 'object' && !Array.isArray(snapshot)) {
    return snapshot as Record<string, unknown>
  }
  return null
}

function readSnapshotString(snapshot: unknown, keys: string[]): string | null {
  const obj = readSnapshotObject(snapshot)
  if (!obj) return null
  for (const key of keys) {
    const val = obj[key]
    if (typeof val === 'string' && val.trim().length > 0) {
      return val.trim()
    }
  }
  return null
}

function extractLocation(snapshot: unknown): string {
  const obj = readSnapshotObject(snapshot)
  if (!obj) return 'Brasil'
  const city = typeof obj.city === 'string' ? obj.city.trim() : ''
  const state = typeof obj.state === 'string' ? obj.state.trim() : ''
  if (city && state) return `${city} - ${state}`
  if (city) return city
  return 'Brasil'
}

function buildCatalogThermometer(reviews: AdminReviewItem[]): CatalogThermometerData {
  const visibleReviews = reviews.filter((r) => !r.isHidden)
  const total = visibleReviews.length

  const bandDefs: Array<{ band: 5 | 4 | 3 | 2 | 1; label: string; rangeHint: string }> = [
    { band: 5, label: '5 estrelas', rangeHint: '4,5 – 5,0' },
    { band: 4, label: '4 estrelas', rangeHint: '3,5 – 4,0' },
    { band: 3, label: '3 estrelas', rangeHint: '2,5 – 3,0' },
    { band: 2, label: '2 estrelas', rangeHint: '1,5 – 2,0' },
    { band: 1, label: '1 estrela', rangeHint: '1,0' },
  ]

  const counts: Record<1 | 2 | 3 | 4 | 5, number> = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 }
  for (const rev of visibleReviews) {
    if (rev.rating >= 4.5) counts[5] += 1
    else if (rev.rating >= 3.5) counts[4] += 1
    else if (rev.rating >= 2.5) counts[3] += 1
    else if (rev.rating >= 1.5) counts[2] += 1
    else counts[1] += 1
  }

  const distribution: StarDistributionBucket[] = bandDefs.map((def) => {
    const count = counts[def.band]
    return {
      ...def,
      count,
      percentage: total > 0 ? Math.round((count / total) * 100) : 0,
    }
  })

  const byProduct = new Map<
    string,
    {
      productId: string
      productTitle: string
      productSlug: string | null
      sum: number
      minRating: number
      count: number
    }
  >()

  for (const rev of visibleReviews) {
    const existing = byProduct.get(rev.productId)
    if (!existing) {
      byProduct.set(rev.productId, {
        productId: rev.productId,
        productTitle: rev.productTitle,
        productSlug: rev.productSlug,
        sum: rev.rating,
        minRating: rev.rating,
        count: 1,
      })
    } else {
      existing.sum += rev.rating
      existing.minRating = Math.min(existing.minRating, rev.rating)
      existing.count += 1
    }
  }

  const rankings: ProductRankingEntry[] = Array.from(byProduct.values()).map((entry) => ({
    productId: entry.productId,
    productTitle: entry.productTitle,
    productSlug: entry.productSlug,
    averageRating: Math.round((entry.sum / entry.count) * 10) / 10,
    minRating: entry.minRating,
    reviewCount: entry.count,
  }))

  const topRated = rankings
    .filter((entry) => entry.averageRating > 3.5)
    .sort((a, b) => b.averageRating - a.averageRating || b.reviewCount - a.reviewCount)
    .slice(0, 3)

  const alertProducts = rankings
    .filter((entry) => entry.averageRating <= 3.5 || entry.minRating <= 3)
    .sort(
      (a, b) =>
        a.averageRating - b.averageRating ||
        a.minRating - b.minRating ||
        b.reviewCount - a.reviewCount
    )
    .slice(0, 3)

  return {
    distribution,
    topRated,
    alertProducts,
  }
}

async function loadAdminReviewsData() {
  const [rawReviews, deliveredOrders] = await Promise.all([
    prisma.productReview.findMany({
      orderBy: { createdAt: 'desc' },
      include: {
        user: {
          select: {
            id: true,
            username: true,
            name: true,
            email: true,
            phone: true,
            avatarUrl: true,
          },
        },
        product: {
          select: {
            id: true,
            title: true,
            slug: true,
            images: true,
          },
        },
        order: {
          select: {
            id: true,
            shippingAddressSnapshot: true,
            createdAt: true,
            deliveredAt: true,
          },
        },
        moderatedBy: {
          select: {
            username: true,
          },
        },
      },
    }),
    prisma.order.findMany({
      where: {
        paymentStatus: 'PAID',
        logisticsStatus: 'DELIVERED',
        items: {
          some: {
            productId: { not: null },
          },
        },
      },
      orderBy: [{ deliveredAt: 'desc' }, { updatedAt: 'desc' }],
      select: {
        id: true,
        userId: true,
        assistedSaleExpectedEmail: true,
        shippingAddressSnapshot: true,
        deliveredAt: true,
        createdAt: true,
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
          },
        },
        items: {
          select: {
            id: true,
            productId: true,
            productTitle: true,
          },
        },
        reviews: {
          select: {
            productId: true,
          },
        },
      },
    }),
  ])

  const serializedReviews: AdminReviewItem[] = rawReviews.map((review) => {
    const snapshot = review.order?.shippingAddressSnapshot
    const resolvedPhone =
      review.user.phone?.trim() ||
      readSnapshotString(snapshot, ['phone', 'whatsapp', 'telephone']) ||
      null
    const resolvedEmail =
      review.user.email?.trim() ||
      readSnapshotString(snapshot, ['email', 'expectedEmail']) ||
      null

    return {
      id: review.id,
      orderId: review.orderId,
      orderShortId: review.orderId.slice(0, 8).toUpperCase(),
      productId: review.productId,
      productTitle: review.product.title,
      productSlug: review.product.slug ?? null,
      productImage: review.product.images?.[0] ?? null,
      userId: review.userId,
      authorUsername: review.user.username?.trim() || 'cliente',
      authorFullName: review.user.name?.trim() || review.user.username?.trim() || 'Cliente Lúmen',
      authorEmail: resolvedEmail,
      authorPhone: resolvedPhone,
      authorAvatarUrl: review.user.avatarUrl?.trim() || null,
      authorLocation: extractLocation(snapshot),
      rating: Number(review.rating),
      comment: review.comment,
      isHidden: review.isHidden,
      isFeatured: review.isFeatured,
      adminNotes: review.adminNotes ?? null,
      moderationReason: review.moderationReason ?? null,
      moderatedAt: review.moderatedAt ? review.moderatedAt.toISOString() : null,
      moderatedByUsername: review.moderatedBy?.username ?? null,
      createdAt: review.createdAt.toISOString(),
      updatedAt: review.updatedAt.toISOString(),
      orderCreatedAt: review.order.createdAt.toISOString(),
      orderDeliveredAt: review.order.deliveredAt ? review.order.deliveredAt.toISOString() : null,
    }
  })

  // Índice em memória de avaliações existentes (zero N+1) para detectar itens pendentes com precisão
  const reviewedByUserAndProduct = new Set(
    rawReviews.map((r) => `${r.userId}:${r.productId}`)
  )
  const nowMs = Date.now()

  const serializedPendingOrders: AdminPendingReviewOrder[] = []

  for (const order of deliveredOrders) {
    const reviewedInOrder = new Set(order.reviews.map((r) => r.productId))
    const seenProductIds = new Set<string>()
    const pendingItems: Array<{ productId: string; productTitle: string }> = []

    for (const item of order.items) {
      if (!item.productId) continue
      if (seenProductIds.has(item.productId)) continue
      seenProductIds.add(item.productId)

      const alreadyReviewedInOrder = reviewedInOrder.has(item.productId)
      const alreadyReviewedByUser = Boolean(
        order.userId && reviewedByUserAndProduct.has(`${order.userId}:${item.productId}`)
      )

      if (!alreadyReviewedInOrder && !alreadyReviewedByUser) {
        pendingItems.push({
          productId: item.productId,
          productTitle: item.productTitle,
        })
      }
    }

    if (pendingItems.length === 0) continue

    const snapshot = order.shippingAddressSnapshot
    const resolvedEmail =
      order.user?.email?.trim() ||
      order.assistedSaleExpectedEmail?.trim() ||
      readSnapshotString(snapshot, ['email', 'expectedEmail']) ||
      null
    const resolvedPhone =
      order.user?.phone?.trim() ||
      readSnapshotString(snapshot, ['phone', 'whatsapp', 'telephone']) ||
      null
    const resolvedName =
      order.user?.name?.trim() ||
      readSnapshotString(snapshot, ['recipientName', 'name']) ||
      order.user?.username?.trim() ||
      'Cliente Lúmen'
    const resolvedUsername =
      order.user?.username?.trim() ||
      (resolvedEmail ? resolvedEmail.split('@')[0] : 'cliente')

    const nextResendMs = order.reviewEmailSentAt
      ? order.reviewEmailSentAt.getTime() + RESEND_COOLDOWN_MS
      : null
    const canResendEmail = nextResendMs === null || nowMs >= nextResendMs

    serializedPendingOrders.push({
      orderId: order.id,
      shortId: order.id.slice(0, 8).toUpperCase(),
      deliveredAt: order.deliveredAt ? order.deliveredAt.toISOString() : null,
      createdAt: order.createdAt.toISOString(),
      customerUsername: resolvedUsername,
      customerName: resolvedName,
      customerEmail: resolvedEmail,
      customerPhone: resolvedPhone,
      pendingItems,
      reviewEmailSentAt: order.reviewEmailSentAt ? order.reviewEmailSentAt.toISOString() : null,
      reviewEmailResendCount: order.reviewEmailResendCount,
      reviewPromptDismissedAt: order.reviewPromptDismissedAt
        ? order.reviewPromptDismissedAt.toISOString()
        : null,
      canResendEmail,
      nextResendAt: nextResendMs ? new Date(nextResendMs).toISOString() : null,
    })
  }

  const thermometer = buildCatalogThermometer(serializedReviews)
  const visibleRealCount = serializedReviews.filter((r) => !r.isHidden).length

  return {
    serializedReviews,
    serializedPendingOrders,
    thermometer,
    visibleRealCount,
  }
}

interface AdminReviewsPageProps {
  searchParams: Promise<{
    tab?: string
    filter?: string
  }>
}

export default async function AdminReviewsPage({ searchParams }: AdminReviewsPageProps) {
  await requireAdmin()

  const [resolvedParams, data] = await Promise.all([
    searchParams,
    loadAdminReviewsData(),
  ])

  const initialTab = parseInitialTab(resolvedParams.tab)
  const initialFilter = parseInitialFilter(resolvedParams.filter)

  return (
    <Admin_Reviews_Client
      initialReviews={data.serializedReviews}
      initialPendingOrders={data.serializedPendingOrders}
      initialThermometer={data.thermometer}
      initialVisibleRealCount={data.visibleRealCount}
      initialTab={initialTab}
      initialFilter={initialFilter}
    />
  )
}
