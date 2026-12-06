import { Layers, ShieldCheck, Truck } from 'lucide-react'
import { Header, Footer } from '@/components/layout'
import { prisma } from '@/lib/prisma'
import Cart_Button from '@/components/cart/Cart_Button'
import Marketplace_Filter_Provider from '@/components/marketplace/Marketplace_Filter_Context'
import Marketplace_Search_Bar from '@/components/marketplace/Marketplace_Search_Bar'
import Marketplace_Client from '@/components/marketplace/Marketplace_Client'
import { activeProducts, serializeProduct, type PublicProduct } from '@/lib/product_helpers'
import { extractMarketplaceCategories } from '@/lib/marketplace_categories'
import { getCurrentUser } from '@/lib/auth'

export const revalidate = 60

export default async function MarketplacePage() {
  const [user, rows] = await Promise.all([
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
  ])

  const products: PublicProduct[] = rows.map(serializeProduct)
  const categories = extractMarketplaceCategories(products)

  return (
    <div className="page-root min-h-screen bg-[#050811] text-slate-100 flex flex-col font-sans">
      <Marketplace_Filter_Provider>
        {/* 1. Top Utility Strip */}
        <div className="bg-[#070b16] border-b border-slate-800/70 text-[11px] text-slate-300">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-2 flex flex-wrap items-center justify-center md:justify-between gap-x-6 gap-y-1">
            <span className="inline-flex items-center gap-1.5 font-medium text-slate-200">
              <Truck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span>Frete Grátis em Itapetininga e Região</span>
            </span>

            <span className="inline-flex items-center gap-1.5 text-slate-300">
              <Layers className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
              <span>Pronta Entrega &amp; Produção Sob Encomenda</span>
            </span>

            <span className="inline-flex items-center gap-1.5 text-slate-300">
              <ShieldCheck className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
              <span>Pagamento Seguro via Mercado Pago (PIX e Cartão)</span>
            </span>
          </div>
        </div>

        {/* 2. Header Principal + Busca Integrada */}
        <Header user={user} logoHref="/" actions={<Cart_Button />}>
          <div className="hidden md:flex flex-1 max-w-md lg:max-w-lg mx-4 lg:mx-8">
            <Marketplace_Search_Bar />
          </div>
        </Header>

        {/* 3 a 11. Sub-barra, Hero, Categorias, Destaques, Banners, Catálogo, Prova Social, CTA e Confiança */}
        <Marketplace_Client products={products} categories={categories} />

        {/* 12. Footer Oficial */}
        <Footer />
      </Marketplace_Filter_Provider>
    </div>
  )
}
