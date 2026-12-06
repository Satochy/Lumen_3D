import Image from 'next/image'
import { MessageSquare } from 'lucide-react'
import { Header, Footer, Header_Shop_Actions } from '@/components/layout'
import { prisma } from '@/lib/prisma'
import { notFound } from 'next/navigation'
import { AddToCartButton } from '@/components/cart/Add_To_Cart_Button'
import Wishlist_Button from '@/components/wishlist/Wishlist_Button'
import Star_Rating from '@/components/reviews/Star_Rating'
import { serializeProduct, type PublicProduct } from '@/lib/product_helpers'
import { formatCurrency } from '@/lib/format_currency'
import { getProductReviews } from '@/lib/reviews/review_service'
import { getCurrentUser } from '@/lib/auth'

interface ProductDetailPageProps {
  params: Promise<{
    slug: string
  }>
}

export default async function ProductDetailPage({ params }: ProductDetailPageProps) {
  const { slug } = await params

  const [user, row] = await Promise.all([
    getCurrentUser(),
    prisma.product
      .findUnique({
        where: { slug },
      })
      .catch((error) => {
        console.error('Erro ao buscar produto:', error)
        return null
      }),
  ])

  // Produto arquivado se comporta como inexistente para o público
  const product: PublicProduct | null =
    row && !row.archivedAt ? serializeProduct(row) : null

  if (!product) {
    notFound()
  }

  const productReviews = await getProductReviews(product.id)

  const mainImage = product.images?.[0] || '/placeholder.png'
  const isMadeToOrder = Boolean(product.isMadeToOrder)
  const availableStock = Math.max(0, product.stock - (product.reservedStock ?? 0))

  return (
    <div className="min-h-screen bg-[#050811] text-slate-100 flex flex-col font-sans">
      <Header user={user} logoHref="/" actions={<Header_Shop_Actions userId={user?.id ?? null} />}>
        <nav className="hidden md:flex items-center gap-6 text-xs font-semibold text-slate-300"></nav>
      </Header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-12">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 items-start">
          {/* Galeria / Imagem do Produto */}
          <div className="bg-slate-900/50 border border-slate-800/80 rounded-2xl p-4 flex items-center justify-center min-h-[400px] lg:min-h-[500px] overflow-hidden relative">
            {product.images && product.images.length > 0 ? (
              <Image
                src={mainImage}
                alt={product.title}
                fill
                priority
                sizes="(max-width: 1024px) 100vw, 600px"
                className="object-cover rounded-xl"
              />
            ) : (
              <div className="text-center text-slate-600 flex flex-col items-center">
                <div className="w-16 h-16 border-2 border-cyan-500/40 rotate-45 mb-4 animate-pulse" />
                <span className="text-xs uppercase tracking-wider block font-semibold">LÚMEN_3D_MODEL</span>
              </div>
            )}
          </div>

          {/* Informações e Ações do Produto */}
          <div className="flex flex-col justify-between space-y-6">
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                <span className="bg-cyan-500/10 text-cyan-400 text-xs uppercase font-bold tracking-wider px-3 py-1 rounded-full border border-cyan-500/20">
                  {product.category || 'Geral'}
                </span>

                {isMadeToOrder ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs uppercase font-bold px-3 py-1 rounded-full border bg-amber-500/10 text-amber-400 border-amber-500/20">
                      Sob Encomenda
                    </span>
                    <span className="text-xs font-semibold px-3 py-1 rounded-full border bg-slate-900 text-slate-300 border-slate-800">
                      {product.productionDays && product.productionDays > 0
                        ? `Produção estimada: ${product.productionDays} dias úteis`
                        : 'Prazo de produção a definir (sob consulta)'}
                    </span>
                  </div>
                ) : (
                  <span
                    className={`text-xs uppercase font-bold px-3 py-1 rounded-full border ${
                      availableStock > 0
                        ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                        : 'bg-rose-500/10 text-rose-400 border-rose-500/25'
                    }`}
                  >
                    {availableStock > 0
                      ? `Pronta Entrega (${availableStock} em estoque)`
                      : 'Esgotado'}
                  </span>
                )}
              </div>

              <h1 className="text-3xl lg:text-4xl font-extrabold text-white tracking-tight">
                {product.title}
              </h1>

              {productReviews.totalCount > 0 && (
                <a
                  href="#avaliacoes-produto"
                  className="mt-3 inline-flex items-center gap-2 text-xs text-slate-300 hover:text-cyan-300 transition"
                >
                  <Star_Rating
                    value={productReviews.averageRating}
                    size="sm"
                    showValueLabel
                  />
                  <span className="text-slate-400">
                    ({productReviews.totalCount}{' '}
                    {productReviews.totalCount === 1
                      ? 'avaliação verificada'
                      : 'avaliações verificadas'}
                    )
                  </span>
                </a>
              )}

              <div className="mt-4">
                <span className="text-xs text-slate-500 uppercase font-medium block">Preço</span>
                <span className="text-3xl font-black text-cyan-400">
                  {formatCurrency(product.price)}
                </span>
              </div>

              <div className="mt-6 border-t border-slate-800/80 pt-6">
                <h3 className="text-sm font-bold text-slate-200 uppercase tracking-wider mb-2">
                  Descrição do Modelo
                </h3>
                <p className="text-sm text-slate-400 leading-relaxed">
                  {product.description || 'Peça impressa em 3D com alta precisão e acabamento exclusivo Lúmen 3D.'}
                </p>
              </div>

              {/* Especificações Técnicas */}
              <div className="mt-6 grid grid-cols-2 gap-4">
                <div className="bg-slate-900/40 border border-slate-800/80 p-3 rounded-xl">
                  <span className="text-[10px] text-slate-500 uppercase block font-medium">Tecnologia</span>
                  <span className="text-xs font-bold text-slate-200">Impressão 3D FDM / Resina</span>
                </div>
                <div className="bg-slate-900/40 border border-slate-800/80 p-3 rounded-xl">
                  <span className="text-[10px] text-slate-500 uppercase block font-medium">Acabamento</span>
                  <span className="text-xs font-bold text-slate-200">Padrão Lúmen</span>
                </div>
              </div>
            </div>

            <div className="pt-6 border-t border-slate-800/80 flex flex-wrap items-center gap-3">
              <AddToCartButton
                product={{
                  ...product,
                  stock: product.stock,
                  reservedStock: product.reservedStock,
                  isMadeToOrder: product.isMadeToOrder,
                  productionDays: product.productionDays,
                }}
              />
              <Wishlist_Button productId={product.id} variant="button" />
            </div>
          </div>
        </div>

        {/* Seção de Avaliações de Clientes */}
        <section
          id="avaliacoes-produto"
          className="mt-14 pt-10 border-t border-slate-800/80 space-y-6 scroll-mt-24"
        >
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-cyan-400 block mb-1">
                Opiniões Reais
              </span>
              <h2 className="text-xl sm:text-2xl font-extrabold text-white tracking-tight">
                Avaliações de Clientes
              </h2>
            </div>

            {productReviews.totalCount > 0 && (
              <div className="inline-flex items-center gap-3 px-4 py-2 rounded-xl bg-[#0a0e1a] border border-slate-800/80 w-fit">
                <Star_Rating
                  value={productReviews.averageRating}
                  size="sm"
                  showValueLabel
                />
                <span className="text-xs text-slate-400">
                  {productReviews.totalCount}{' '}
                  {productReviews.totalCount === 1 ? 'avaliação' : 'avaliações'}
                </span>
              </div>
            )}
          </div>

          {productReviews.reviews.length === 0 ? (
            <div className="bg-[#0a0e1a] border border-slate-800/80 rounded-2xl p-8 sm:p-10 text-center space-y-2.5">
              <div className="w-11 h-11 mx-auto rounded-xl bg-cyan-950/40 border border-cyan-900/50 text-cyan-400 flex items-center justify-center">
                <MessageSquare className="w-5 h-5" />
              </div>
              <p className="text-sm font-bold text-slate-200">
                Ainda não há avaliações para esta peça
              </p>
              <p className="text-xs text-slate-400 max-w-md mx-auto leading-relaxed">
                Assim que você receber seu pedido, poderá avaliar a qualidade da impressão e compartilhar sua experiência diretamente em Meus Pedidos.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {productReviews.reviews.map((review) => {
                const reviewDate = new Date(review.createdAt).toLocaleDateString('pt-BR', {
                  day: '2-digit',
                  month: '2-digit',
                  year: 'numeric',
                })
                return (
                  <article
                    key={review.id}
                    className="bg-[#0a0e1a] border border-slate-800/80 hover:border-cyan-500/35 rounded-2xl p-5 flex flex-col justify-between gap-4 transition-colors"
                  >
                    <div className="space-y-3">
                      <Star_Rating value={review.rating} size="sm" showValueLabel />

                      <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                        &ldquo;{review.comment}&rdquo;
                      </p>
                    </div>

                    <div className="pt-3 border-t border-slate-800/70 flex items-center justify-between gap-2 text-[11px]">
                      <div className="min-w-0">
                        <span className="font-bold text-white block truncate">
                          {review.authorName}
                        </span>
                        <span className="text-cyan-400/90 font-mono block truncate">
                          {review.authorLocation}
                        </span>
                      </div>
                      <span className="text-slate-500 shrink-0">{reviewDate}</span>
                    </div>
                  </article>
                )
              })}
            </div>
          )}
        </section>
      </main>

      <Footer />
    </div>
  )
}
