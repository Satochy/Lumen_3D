import Link from 'next/link'
import { ChevronRight } from 'lucide-react'
import Product_Card from '@/components/marketplace/Product_Card'

interface Product {
  id: string
  title: string
  slug: string
  description: string | null
  price: number
  category: string | null
  images?: string[]
  stock?: number
  reservedStock?: number
  availableStock?: number
  isMadeToOrder?: boolean
  productionDays?: number | null
  weightGrams?: number | null
  dimensions?: string | null
}

interface CatalogSectionProps {
  products: Product[]
}

export default function Catalog_Section({ products }: CatalogSectionProps) {
  return (
    <section
      data-reveal
      id="catalogo"
      className="py-16 max-w-6xl mx-auto px-4 sm:px-6 w-full space-y-8"
    >
      {/* Cabeçalho da Seção */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-cyan-950 pb-6">
        <div>
          <span className="text-xs font-bold uppercase tracking-widest text-cyan-400 block">
            Vitrine
          </span>
          <h2 className="text-2xl md:text-3xl font-extrabold text-white">Produtos em Catálogo</h2>
        </div>
        <p className="text-xs text-slate-400 max-w-xs">
          Modelos prontos para impressão e entrega.
        </p>
      </div>

      {products.length === 0 ? (
        <div className="text-center p-12 bg-[#0a0e1a] border border-cyan-950 rounded-2xl text-slate-500">
          Nenhum produto cadastrado no catálogo ainda.
        </div>
      ) : (
        <div className="space-y-8">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
            {products.slice(0, 8).map((product, index) => (
              <div
                key={product.id}
                data-reveal
                data-reveal-delay={(index % 4) * 90}
                className="h-full"
              >
                <Product_Card
                  product={product}
                  priority={index < 4}
                  compact
                  cartButtonLabel="+ Carrinho"
                  redirectAfterAddToCart="/marketplace"
                />
              </div>
            ))}
          </div>

          {/* Botão "Ver Mais Produtos" */}
          <div className="flex justify-center pt-4">
            <Link
              href="/marketplace"
              className="btn-fx hover-btn-bounce text-center max-[380px]:px-5 px-8 py-3.5 bg-cyan-950/40 hover:bg-cyan-900/50 border border-cyan-800/60 hover:border-cyan-400/80 text-cyan-300 font-extrabold text-xs uppercase tracking-wider rounded-xl transition-all duration-300 flex items-center gap-2 group shadow-lg shadow-cyan-950/50"
            >
              <span>Ver Mais Produtos no Marketplace</span>
              <ChevronRight className="w-4 h-4 text-cyan-400 group-hover:translate-x-1 transition-transform duration-200" />
            </Link>
          </div>
        </div>
      )}
    </section>
  )
}
