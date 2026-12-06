'use client'

import { useEffect, useState } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Box, Check, Clock, ShoppingCart } from 'lucide-react'
import { useCart } from '@/context/Cart_Context'
import { formatCurrency } from '@/lib/format_currency'
import Wishlist_Button from '@/components/wishlist/Wishlist_Button'

interface ProductProps {
  id: string
  title: string
  slug: string
  description?: string | null
  price: number
  images?: string[]
  category: string | null
  stock?: number
  reservedStock?: number
  availableStock?: number
  isMadeToOrder?: boolean
  productionDays?: number | null
  weightGrams?: number | null
  dimensions?: string | null
}

interface ProductCardProps {
  product: ProductProps
  priority?: boolean
  onWishlistRemoved?: () => void
  cartButtonLabel?: string
  redirectAfterAddToCart?: string
}

export default function Product_Card({
  product,
  priority = false,
  onWishlistRemoved,
  cartButtonLabel,
  redirectAfterAddToCart,
}: ProductCardProps) {
  const router = useRouter()
  const { addItem } = useCart()
  const [justAdded, setJustAdded] = useState(false)

  useEffect(() => {
    if (!justAdded) return
    const timer = window.setTimeout(() => setJustAdded(false), 1200)
    return () => window.clearTimeout(timer)
  }, [justAdded])

  const mainImage = product.images?.[0]?.trim() || ''
  const categoryLabel = product.category?.trim() || 'Geral'
  const isMadeToOrder = Boolean(product.isMadeToOrder)
  const availableStock =
    product.availableStock !== undefined
      ? Math.max(0, product.availableStock)
      : Math.max(0, (product.stock ?? 0) - (product.reservedStock ?? 0))
  const isMtoWithoutLeadTime =
    isMadeToOrder && (!product.productionDays || product.productionDays <= 0)
  const isSoldOut = (!isMadeToOrder && availableStock <= 0) || isMtoWithoutLeadTime
  const detailHref = `/marketplace/${product.slug}`

  const handleAddToCart = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.preventDefault()
    e.stopPropagation()
    if (isSoldOut) return

    addItem({
      productId: product.id,
      title: product.title,
      slug: product.slug,
      price: product.price,
      image: mainImage,
      stock: product.stock,
      reservedStock: product.reservedStock,
      isMadeToOrder,
      weightGrams: product.weightGrams,
      dimensions: product.dimensions,
    })

    if (redirectAfterAddToCart) {
      router.push(redirectAfterAddToCart)
      return
    }

    setJustAdded(true)
  }

  return (
    <article
      onClick={() => router.push(detailHref)}
      className="hover-btn-bounce bg-[#0a0e1a] border border-slate-800/80 hover:border-cyan-500/40 hover:bg-[#0c1222] hover:shadow-xl hover:shadow-cyan-500/10 rounded-2xl overflow-hidden flex flex-col justify-between transition-all duration-300 group cursor-pointer h-full"
    >
      {/* Mídia do Produto + Badges Reais */}
      <div className="relative aspect-square w-full bg-[#050811] border-b border-slate-800/70 overflow-hidden flex flex-col items-center justify-center">
        {mainImage ? (
          <Image
            src={mainImage}
            alt={product.title}
            fill
            priority={priority}
            sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, (max-width: 1280px) 33vw, 25vw"
            className="object-cover group-hover:scale-105 transition-transform duration-500 ease-out"
          />
        ) : (
          <div className="flex flex-col items-center justify-center text-cyan-500/40 group-hover:text-cyan-400 transition-colors duration-300 select-none">
            <Box className="w-10 h-10 stroke-[1.5]" />
            <span className="text-[10px] font-mono mt-2 text-slate-500 tracking-wider">
              LÚMEN_3D_MODEL
            </span>
          </div>
        )}

        {/* Topo com Categoria + Modalidade */}
        <div className="pointer-events-none absolute top-3 inset-x-3 z-10 flex items-start justify-between gap-2">
          <span className="px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider bg-[#050811]/85 text-cyan-400 border border-cyan-500/30 backdrop-blur-md truncate max-w-[48%]">
            {categoryLabel}
          </span>

          <span
            className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider border backdrop-blur-md shrink-0 bg-[#050811]/85 ${
              isMadeToOrder
                ? 'text-amber-400 border-amber-500/35'
                : availableStock > 0
                  ? 'text-emerald-400 border-emerald-500/35'
                  : 'text-rose-400 border-rose-500/35'
            }`}
          >
            {isMadeToOrder
              ? 'Sob Encomenda'
              : availableStock > 0
                ? 'Pronta Entrega'
                : 'Esgotado'}
          </span>
        </div>

        {/* Botão Favoritar (Wishlist) com isolamento de clique */}
        <div className="absolute bottom-3 right-3 z-20">
          <Wishlist_Button
            productId={product.id}
            variant="icon"
            onRemoved={onWishlistRemoved}
          />
        </div>
      </div>

      {/* Informações e Ação */}
      <div className="p-4 flex flex-col flex-1 justify-between gap-3.5">
        <div className="space-y-1.5">
          <h3 className="text-sm sm:text-[15px] font-bold text-slate-100 group-hover:text-cyan-300 transition-colors line-clamp-1">
            <Link
              href={detailHref}
              onClick={(e) => e.stopPropagation()}
              className="focus-visible:outline-none"
            >
              {product.title}
            </Link>
          </h3>

          {product.description && product.description.trim().length > 0 && (
            <p className="text-xs text-slate-400 line-clamp-1 leading-relaxed">
              {product.description}
            </p>
          )}

          {isMadeToOrder ? (
            <p className="text-[11px] text-amber-400/90 inline-flex items-center gap-1.5 pt-0.5">
              <Clock className="w-3 h-3 shrink-0" />
              <span>
                {product.productionDays && product.productionDays > 0
                  ? `Produção: ${product.productionDays} ${product.productionDays === 1 ? 'dia útil' : 'dias úteis'}`
                  : 'Prazo sob consulta'}
              </span>
            </p>
          ) : availableStock > 0 ? (
            <p className="text-[11px] text-emerald-400/90 inline-flex items-center gap-1.5 pt-0.5">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0" />
              <span>
                {availableStock === 1
                  ? '1 unidade pronta p/ envio'
                  : `${availableStock} unidades em estoque`}
              </span>
            </p>
          ) : (
            <p className="text-[11px] text-rose-400/80 pt-0.5">Indisponível no momento</p>
          )}
        </div>

        <div className="flex items-center justify-between gap-2 pt-3 border-t border-slate-800/80">
          <div className="min-w-0">
            <span className="text-[10px] uppercase tracking-wider text-slate-500 block leading-none mb-1">
              Valor
            </span>
            <span className="text-base sm:text-lg font-black text-cyan-400 tracking-tight block truncate">
              {formatCurrency(product.price)}
            </span>
          </div>

          <button
            type="button"
            disabled={isSoldOut}
            onClick={handleAddToCart}
            className={`px-3 py-2 min-h-10 rounded-xl font-bold text-xs inline-flex items-center justify-center gap-1.5 shrink-0 transition active:scale-95 ${
              isSoldOut
                ? 'bg-slate-800/90 text-slate-500 cursor-not-allowed border border-slate-800'
                : justAdded
                  ? 'bg-emerald-400 text-slate-950 shadow-md shadow-emerald-500/20'
                  : 'btn-fx bg-cyan-500 hover:bg-cyan-400 text-slate-950 shadow-md shadow-cyan-500/15'
            }`}
          >
            {isMtoWithoutLeadTime ? (
              'Sob Consulta'
            ) : isSoldOut ? (
              'Esgotado'
            ) : justAdded ? (
              <>
                <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                <span>Adicionado</span>
              </>
            ) : (
              <>
                <ShoppingCart className="w-3.5 h-3.5 stroke-[2.2]" />
                <span>{cartButtonLabel || '+ Carrinho'}</span>
              </>
            )}
          </button>
        </div>
      </div>
    </article>
  )
}
