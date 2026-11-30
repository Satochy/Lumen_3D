import Link from 'next/link'
import Image from 'next/image'
import { Box, ChevronRight } from 'lucide-react'
import { AddToCartButton } from '@/components/cart/Add_To_Cart_Button'
import { formatCurrency } from '@/lib/format_currency'

interface Product {
  id: string
  title: string
  slug: string
  description: string | null
  price: number
  category: string | null
  images?: string[]
  stock?: number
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
    <section data-reveal id="catalogo" className="py-16 max-w-6xl mx-auto px-4 sm:px-6 w-full space-y-8">
      {/* Cabeçalho da Seção */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-cyan-950 pb-6">
        <div>
          <span className="text-xs font-bold uppercase tracking-widest text-cyan-400 block">Vitrine</span>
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
        <div className="space-y-10">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {products.map((product, index) => {
              const mainImage = product.images?.[0]
              const targetRoute = `/marketplace/${product.slug || product.id}`

              return (
                /* Card do Produto: <Link> no título com área expandida (HTML válido) */
                <div
                  key={product.id}
                  data-reveal
                  data-reveal-delay={(index % 3) * 120}
                  className="relative hover-btn-bounce bg-[#0a0e1a] border border-cyan-950 hover:border-cyan-500/50 hover:bg-[#0d1325] hover:shadow-lg hover:shadow-cyan-500/10 rounded-2xl p-5 flex flex-col justify-between transition-all duration-300 group"
                >
                  <div className="space-y-4">
                    {/* Imagem do Produto ou Placeholder */}
                    <div className="w-full h-48 bg-[#050811] rounded-xl border border-cyan-950 flex flex-col items-center justify-center text-cyan-500/40 group-hover:text-cyan-400 transition-colors duration-300 overflow-hidden relative">
                      {mainImage ? (
                        <Image
                          src={mainImage}
                          alt={product.title}
                          fill
                          sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
                          className="object-cover group-hover:scale-105 transition duration-300"
                        />
                      ) : (
                        <>
                          <Box className="w-10 h-10 stroke-[1.5]" />
                          <span className="text-[10px] font-mono mt-2 text-slate-600">LÚMEN_3D_MODEL</span>
                        </>
                      )}
                    </div>

                    <div>
                      <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-cyan-950 text-cyan-400 border border-cyan-900/50">
                        {product.category || 'Geral'}
                      </span>
                      <h3 className="font-bold text-lg text-white mt-2 group-hover:text-cyan-300 transition-colors duration-300 break-words line-clamp-1">
                        <Link
                          href={targetRoute}
                          className="after:absolute after:inset-0 after:content-[''] focus-visible:outline-none"
                        >
                          {product.title}
                        </Link>
                      </h3>
                      <p className="text-xs text-slate-400 line-clamp-2 mt-1">
                        {product.description || 'Peça impressa em 3D com alta precisão e acabamento exclusivo.'}
                      </p>
                    </div>
                  </div>

                  {/* Rodapé do Card */}
                  <div className="pt-4 border-t border-cyan-950 mt-5 flex items-center justify-between gap-3">
                    <div>
                      <span className="text-[10px] text-slate-500 block">Valor</span>
                      <span className="text-xl font-extrabold text-cyan-400">
                        {formatCurrency(product.price)}
                      </span>
                    </div>

                    {/* Botão Encomendar / Adicionar ao Carrinho */}
                    <div className="relative z-10">
                      <AddToCartButton
                        product={product}
                        labelOverride="Adicionar ao Carrinho"
                        redirectTo="/marketplace"
                      />
                    </div>
                  </div>
                </div>
              )
            })}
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
