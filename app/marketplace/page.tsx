import { Header, Footer, Header_Shop_Actions } from '@/components/layout'
import { prisma } from '@/lib/prisma'
import Marketplace_Filter_Provider from '@/components/marketplace/Marketplace_Filter_Context'
import Marketplace_Search_Bar from '@/components/marketplace/Marketplace_Search_Bar'
import Marketplace_Client, {
  type MarketplaceProduct,
} from '@/components/marketplace/Marketplace_Client'
import { activeProducts, serializeProduct } from '@/lib/product_helpers'
import { extractMarketplaceCategories } from '@/lib/marketplace_categories'
import { getPublicReviews } from '@/lib/reviews/review_service'
import { getCurrentUser } from '@/lib/auth'

export const revalidate = 60

export default async function MarketplacePage() {
  const [user, rows, salesRows, reviews] = await Promise.all([
    getCurrentUser(),
    prisma.product
      .findMany({
        where: activeProducts,
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          title: true,
          slug: true,
          description: true,
          price: true,
          stock: true,
          reservedStock: true,
          isMadeToOrder: true,
          productionDays: true,
          images: true,
          category: true,
          dimensions: true,
          weightGrams: true,
          isFeatured: true,
          archivedAt: true,
          createdAt: true,
          updatedAt: true,
        },
      })
      .catch((error) => {
        console.warn('Erro ao carregar produtos do catálogo:', error)
        return []
      }),
    prisma.orderItem
      .groupBy({
        by: ['productId'],
        where: {
          productId: { not: null },
          order: { paymentStatus: 'PAID' },
        },
        _sum: { quantity: true },
      })
      .catch((error) => {
        console.warn('Erro ao carregar contagem de vendas do catálogo:', error)
        return []
      }),
    getPublicReviews(6),
  ])

  const salesByProductId = new Map<string, number>()
  for (const entry of salesRows) {
    if (entry.productId) {
      salesByProductId.set(entry.productId, entry._sum.quantity ?? 0)
    }
  }

  const products: MarketplaceProduct[] = rows.map((row) => ({
    ...serializeProduct(row),
    salesCount: salesByProductId.get(row.id) ?? 0,
  }))
  const categories = extractMarketplaceCategories(products)

  return (
    <div className="page-root min-h-screen bg-[#050811] text-slate-100 flex flex-col font-sans">
      <Marketplace_Filter_Provider>
        {/* Header Principal + Busca Integrada */}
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

        {/* Sub-barra, Hero, Categorias, Destaques, Banners, Prova Social, CTA, Confiança e Catálogo */}
        <Marketplace_Client products={products} categories={categories} reviews={reviews} />

        {/* Footer Oficial */}
        <Footer />
      </Marketplace_Filter_Provider>
    </div>
  )
}
