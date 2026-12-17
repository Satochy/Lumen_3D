import { notFound } from 'next/navigation'
import type { Prisma } from '@prisma/client'
import { Header, Footer, Header_Shop_Actions } from '@/components/layout'
import Marketplace_Search_Bar from '@/components/marketplace/Marketplace_Search_Bar'
import Product_Detail_Client, {
  type ProductDetailData,
  type SerializedProductVariant,
} from '@/components/marketplace/Product_Detail_Client'
import { prisma } from '@/lib/prisma'
import { activeProducts, serializeProduct, type PublicProduct } from '@/lib/product_helpers'
import { getProductReviews } from '@/lib/reviews/review_service'
import { getCurrentUser } from '@/lib/auth'

interface ProductDetailPageProps {
  params: Promise<{
    slug: string
  }>
}

const productWithVariantsInclude = {
  variants: {
    orderBy: [{ sku: 'asc' }, { id: 'asc' }],
  },
} satisfies Prisma.ProductInclude

function parseVariantAttributes(raw: Prisma.JsonValue): Record<string, string> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {}
  }

  const normalized: Record<string, string> = {}
  for (const [key, value] of Object.entries(raw)) {
    if (value === null || value === undefined) continue
    const cleanKey = key.trim()
    const cleanValue = String(value).trim()
    if (cleanKey && cleanValue) {
      normalized[cleanKey] = cleanValue
    }
  }
  return normalized
}

export default async function ProductDetailPage({ params }: ProductDetailPageProps) {
  const { slug } = await params

  // Busca produto ativo pelo slug (com fallback por id caso o parâmetro seja UUID)
  let productRow = await prisma.product
    .findFirst({
      where: {
        slug,
        ...activeProducts,
      },
      include: productWithVariantsInclude,
    })
    .catch((error) => {
      console.error('Erro ao buscar produto por slug:', error)
      return null
    })

  if (!productRow) {
    productRow = await prisma.product
      .findFirst({
        where: {
          id: slug,
          ...activeProducts,
        },
        include: productWithVariantsInclude,
      })
      .catch(() => null)
  }

  if (!productRow) {
    notFound()
  }

  const trimmedCategory = productRow.category.trim()

  const [user, productReviews, sameCategoryRows, recentActiveRows] = await Promise.all([
    getCurrentUser(),
    getProductReviews(productRow.id),
    trimmedCategory
      ? prisma.product
          .findMany({
            where: {
              ...activeProducts,
              id: { not: productRow.id },
              category: {
                equals: trimmedCategory,
                mode: 'insensitive',
              },
            },
            orderBy: { createdAt: 'desc' },
            take: 8,
          })
          .catch((error) => {
            console.warn('Erro ao buscar produtos relacionados por categoria:', error)
            return []
          })
      : Promise.resolve([]),
    prisma.product
      .findMany({
        where: {
          ...activeProducts,
          id: { not: productRow.id },
        },
        orderBy: { createdAt: 'desc' },
        take: 12,
      })
      .catch((error) => {
        console.warn('Erro ao buscar produtos relacionados recentes:', error)
        return []
      }),
  ])

  const { variants: rawVariants, ...baseProductRow } = productRow

  const serializedVariants: SerializedProductVariant[] = rawVariants.map((variant) => {
    const reservedStock = variant.reservedStock ?? 0
    return {
      id: variant.id,
      sku: variant.sku ?? null,
      stock: variant.stock,
      reservedStock,
      availableStock: Math.max(0, variant.stock - reservedStock),
      priceOverride: variant.priceOverride !== null ? variant.priceOverride.toNumber() : null,
      attributes: parseVariantAttributes(variant.attributes),
    }
  })

  const serializedProduct: ProductDetailData = {
    ...serializeProduct(baseProductRow),
    variants: serializedVariants,
  }

  // Prioriza até 8 da mesma categoria; completa com mais recentes se houver menos de 4 na categoria
  const relatedSelection = [...sameCategoryRows]
  if (relatedSelection.length < 4) {
    const existingIds = new Set(relatedSelection.map((item) => item.id))
    for (const candidate of recentActiveRows) {
      if (relatedSelection.length >= 8) break
      if (!existingIds.has(candidate.id)) {
        existingIds.add(candidate.id)
        relatedSelection.push(candidate)
      }
    }
  }

  const relatedProducts: PublicProduct[] = relatedSelection
    .slice(0, 8)
    .map((item) => serializeProduct(item))

  return (
    <div className="page-root min-h-screen bg-[#050811] text-slate-100 flex flex-col font-sans">
      <Header
        user={user}
        logoHref="/"
        logoVariant="lettering"
        wide
        actions={<Header_Shop_Actions userId={user?.id ?? null} />}
      >
        <div className="hidden md:flex flex-1 min-w-0 max-w-3xl mx-2 lg:mx-6">
          <Marketplace_Search_Bar />
        </div>
      </Header>

      <main className="flex-1">
        <Product_Detail_Client
          product={serializedProduct}
          productReviews={productReviews}
          relatedProducts={relatedProducts}
        />
      </main>

      <Footer />
    </div>
  )
}
