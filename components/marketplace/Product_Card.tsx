'use client'

import { useEffect, useRef, useState } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Box, Check, Clock, ShoppingCart } from 'lucide-react'
import { useCart } from '@/context/Cart_Context'
import { formatCurrency } from '@/lib/format_currency'
import { navigateWithPublicViewTransition } from '@/lib/motion/view_transition'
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
  compact?: boolean
  onWishlistRemoved?: () => void
  cartButtonLabel?: string
  redirectAfterAddToCart?: string
}

export default function Product_Card({
  product,
  priority = false,
  compact = false,
  onWishlistRemoved,
  cartButtonLabel,
  redirectAfterAddToCart,
}: ProductCardProps) {
  const router = useRouter()
  const { addItem } = useCart()
  const [justAdded, setJustAdded] = useState(false)
  const imageContainerRef = useRef<HTMLDivElement>(null)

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

  const handleCardClick = (e: React.MouseEvent<HTMLElement>) => {
    if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) {
      return
    }
    const target = e.target as HTMLElement | null
    if (target?.closest('a, button, input, textarea, select, label')) {
      return
    }
    navigateWithPublicViewTransition(
      detailHref,
      () => router.push(detailHref),
      imageContainerRef.current
    )
  }

  return (
    <article
      onClick={handleCardClick}
      className="hover-btn-bounce bg-[#0a0e1a] border border-slate-800/80 hover:border-cyan-500/40 hover:bg-[#0c1222] hover:shadow-xl hover:shadow-cyan-500/10 rounded-2xl overflow-hidden flex flex-col justify-between transition-all duration-300 group cursor-pointer h-full"
    >
      {/* Mídia do Produto + Badges Reais */}
      <div
        ref={imageContainerRef}
        data-vt-product-image
        className={`relative w-full bg-[#050811] border-b border-slate-800/70 overflow-hidden flex flex-col items-center justify-center ${
          compact ? 'aspect-[5/4]' : 'aspect-square'
        }`}
      >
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
            <Box className={compact ? 'w-8 h-8 stroke-[1.5]' : 'w-10 h-10 stroke-[1.5]'} />
            <span className="text-[10px] font-mono mt-2 text-slate-500 tracking-wider">
              LÚMEN_3D_MODEL
            </span>
          </div>
        )}

        {/* Topo com Categoria + Modalidade */}
        <div
          className={`pointer-events-none absolute z-10 flex items-start justify-between gap-1.5 ${
            compact ? 'top-2 inset-x-2' : 'top-3 inset-x-3'
          }`}
        >
          <span
            className={`rounded-full font-bold uppercase tracking-wider bg-[#050811]/85 text-cyan-400 border border-cyan-500/30 backdrop-blur-md truncate max-w-[46%] ${
              compact ? 'px-2 py-0.5 text-[9px]' : 'px-2.5 py-1 text-[10px]'
            }`}
          >
            {categoryLabel}
          </span>

          <span
            className={`rounded-full font-bold uppercase tracking-wider border backdrop-blur-md shrink-0 bg-[#050811]/85 ${
              compact ? 'px-2 py-0.5 text-[9px]' : 'px-2.5 py-1 text-[10px]'
            } ${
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
        <div className={`absolute z-20 ${compact ? 'bottom-2 right-2' : 'bottom-3 right-3'}`}>
          <Wishlist_Button
            productId={product.id}
            variant="icon"
            onRemoved={onWishlistRemoved}
          />
        </div>
      </div>

      {/* Informações e Ação */}
      <div
        className={`flex flex-col flex-1 justify-between ${
          compact ? 'p-3 gap-2.5' : 'p-4 gap-3.5'
        }`}
      >
        <div className={compact ? 'space-y-1' : 'space-y-1.5'}>
          <h3
            className={`font-bold text-slate-100 group-hover:text-cyan-300 transition-colors line-clamp-1 ${
              compact ? 'text-[13px] sm:text-sm' : 'text-sm sm:text-[15px]'
            }`}
          >
            <Link
              href={detailHref}
              onClick={(e) => e.stopPropagation()}
              className="focus-visible:outline-none"
            >
              {product.title}
            </Link>
          </h3>

          {product.description && product.description.trim().length > 0 && (
            <p
              className={`text-slate-400 line-clamp-1 leading-relaxed ${
                compact ? 'text-[11px]' : 'text-xs'
              }`}
            >
              {product.description}
            </p>
          )}

          {isMadeToOrder ? (
            <p
              className={`text-amber-400/90 inline-flex items-center gap-1.5 pt-0.5 ${
                compact ? 'text-[10px]' : 'text-[11px]'
              }`}
            >
              <Clock className="w-3 h-3 shrink-0" />
              <span>
                {product.productionDays && product.productionDays > 0
                  ? `Produção: ${product.productionDays} ${product.productionDays === 1 ? 'dia útil' : 'dias úteis'}`
                  : 'Prazo sob consulta'}
              </span>
            </p>
          ) : availableStock > 0 ? (
            <p
              className={`text-emerald-400/90 inline-flex items-center gap-1.5 pt-0.5 ${
                compact ? 'text-[10px]' : 'text-[11px]'
              }`}
            >
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0" />
              <span>
                {availableStock === 1
                  ? '1 unidade pronta p/ envio'
                  : `${availableStock} unidades em estoque`}
              </span>
            </p>
          ) : (
            <p className={`text-rose-400/80 pt-0.5 ${compact ? 'text-[10px]' : 'text-[11px]'}`}>
              Indisponível no momento
            </p>
          )}
        </div>

        <div
          className={`flex items-center justify-between gap-2 border-t border-slate-800/80 ${
            compact ? 'pt-2.5' : 'pt-3'
          }`}
        >
          <div className="min-w-0">
            <span
              className={`uppercase tracking-wider text-slate-500 block leading-none mb-0.5 ${
                compact ? 'text-[9px]' : 'text-[10px] mb-1'
              }`}
            >
              Valor
            </span>
            <span
              className={`font-black text-cyan-400 tracking-tight block truncate ${
                compact ? 'text-sm sm:text-base' : 'text-base sm:text-lg'
              }`}
            >
              {formatCurrency(product.price)}
            </span>
          </div>

          <button
            type="button"
            disabled={isSoldOut}
            onClick={handleAddToCart}
            className={`rounded-xl font-bold inline-flex items-center justify-center gap-1.5 shrink-0 transition active:scale-95 ${
              compact ? 'px-2.5 py-1.5 min-h-8 text-[11px]' : 'px-3 py-2 min-h-10 text-xs'
            } ${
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
