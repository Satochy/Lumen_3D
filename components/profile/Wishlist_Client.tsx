'use client'

import { useEffect, useMemo, useState } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { ArrowLeft, ArrowRight, Box, Check, Heart, ShoppingCart } from 'lucide-react'
import type { PublicProduct } from '@/lib/product_helpers'
import { formatCurrency } from '@/lib/format_currency'
import { useCart } from '@/context/Cart_Context'
import { useWishlist } from '@/context/Wishlist_Context'

interface WishlistClientProps {
  initialProducts: PublicProduct[]
}

function getItemAvailability(item: PublicProduct) {
  const isMadeToOrder = Boolean(item.isMadeToOrder)
  const availableStock = Math.max(0, item.availableStock)
  const isMtoWithoutLeadTime =
    isMadeToOrder && (!item.productionDays || item.productionDays <= 0)
  const isSoldOut = (!isMadeToOrder && availableStock <= 0) || isMtoWithoutLeadTime

  const statusLabel = isMadeToOrder
    ? item.productionDays && item.productionDays > 0
      ? `Sob encomenda · ${item.productionDays} ${item.productionDays === 1 ? 'dia útil' : 'dias úteis'}`
      : 'Sob encomenda'
    : availableStock > 0
      ? `Pronta entrega — ${availableStock} un.`
      : 'Esgotado'

  return {
    isMadeToOrder,
    availableStock,
    isMtoWithoutLeadTime,
    isSoldOut,
    statusLabel,
  }
}

export default function Wishlist_Client({ initialProducts }: WishlistClientProps) {
  const [items, setItems] = useState<PublicProduct[]>(initialProducts)
  const [recentlyAddedId, setRecentlyAddedId] = useState<string | null>(null)
  const [addedAllFeedback, setAddedAllFeedback] = useState(false)
  const [removingId, setRemovingId] = useState<string | null>(null)

  const { addItem } = useCart()
  const { hydrateWishlistIds, removeFromWishlist } = useWishlist()

  useEffect(() => {
    hydrateWishlistIds(initialProducts.map((item) => item.id))
  }, [initialProducts, hydrateWishlistIds])

  useEffect(() => {
    if (!recentlyAddedId) return
    const timer = window.setTimeout(() => setRecentlyAddedId(null), 1300)
    return () => window.clearTimeout(timer)
  }, [recentlyAddedId])

  useEffect(() => {
    if (!addedAllFeedback) return
    const timer = window.setTimeout(() => setAddedAllFeedback(false), 1600)
    return () => window.clearTimeout(timer)
  }, [addedAllFeedback])

  const eligibleItems = useMemo(
    () => items.filter((item) => !getItemAvailability(item).isSoldOut),
    [items]
  )

  const handleAddSingleToCart = (item: PublicProduct) => {
    const { isMadeToOrder, isSoldOut } = getItemAvailability(item)
    if (isSoldOut) return

    addItem({
      productId: item.id,
      title: item.title,
      slug: item.slug,
      price: item.price,
      image: item.images?.[0]?.trim() || '',
      stock: item.stock,
      reservedStock: item.reservedStock,
      isMadeToOrder,
      weightGrams: item.weightGrams,
      dimensions: item.dimensions,
    })
    setRecentlyAddedId(item.id)
  }

  const handleAddAllToCart = () => {
    if (eligibleItems.length === 0) return

    for (const item of eligibleItems) {
      addItem({
        productId: item.id,
        title: item.title,
        slug: item.slug,
        price: item.price,
        image: item.images?.[0]?.trim() || '',
        stock: item.stock,
        reservedStock: item.reservedStock,
        isMadeToOrder: Boolean(item.isMadeToOrder),
        weightGrams: item.weightGrams,
        dimensions: item.dimensions,
      })
    }

    setAddedAllFeedback(true)
  }

  const handleRemoveItem = async (productId: string) => {
    if (removingId === productId) return
    const previousItems = items
    setRemovingId(productId)
    setItems((prev) => prev.filter((item) => item.id !== productId))

    const ok = await removeFromWishlist(productId)
    if (!ok) {
      setItems(previousItems)
    }
    setRemovingId(null)
  }

  if (items.length === 0) {
    return (
      <div className="bg-[#0a0e1a] border border-slate-800/80 rounded-2xl p-10 sm:p-14 text-center space-y-5">
        <div className="w-14 h-14 rounded-2xl bg-slate-900 border border-slate-800 text-cyan-400 flex items-center justify-center mx-auto">
          <Heart className="w-7 h-7 stroke-[1.7]" />
        </div>
        <div className="space-y-1.5">
          <h2 className="text-lg font-extrabold text-white">Sua lista de desejos está vazia</h2>
          <p className="text-xs sm:text-sm text-slate-400 max-w-md mx-auto leading-relaxed">
            Salve suas peças favoritas no Marketplace para acompanhar disponibilidade e adicionar ao carrinho quando quiser.
          </p>
        </div>
        <div className="pt-1">
          <Link
            href="/marketplace"
            className="btn-fx inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-xs sm:text-sm transition"
          >
            <span>Explorar Marketplace</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </div>
    )
  }

  return (
    <div>
      {/* Lista Horizontal Editorial */}
      <div className="divide-y divide-slate-800/80 border-t border-b border-slate-800/80">
        {items.map((item, index) => {
          const detailHref = `/marketplace/${item.slug}`
          const mainImage = item.images?.[0]?.trim() || ''
          const categoryLabel = item.category?.trim() || 'Geral'
          const { isMtoWithoutLeadTime, isSoldOut, statusLabel } = getItemAvailability(item)
          const isAdded = recentlyAddedId === item.id
          const isRemoving = removingId === item.id

          return (
            <article
              key={item.id}
              className="py-6 flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-6"
            >
              {/* Coluna da Esquerda: Informações e Ações */}
              <div className="flex-1 min-w-0 space-y-3">
                <div className="space-y-1">
                  <h2 className="leading-snug">
                    <Link
                      href={detailHref}
                      className="text-base sm:text-lg font-bold text-white hover:text-cyan-400 transition"
                    >
                      {item.title}
                    </Link>
                  </h2>

                  <p className="text-sm sm:text-base font-extrabold text-cyan-400">
                    {formatCurrency(item.price)}
                  </p>

                  <p className="text-xs text-slate-400 flex flex-wrap items-center gap-x-2 gap-y-0.5 pt-0.5">
                    <span>{categoryLabel}</span>
                    <span aria-hidden="true" className="text-slate-600">
                      •
                    </span>
                    <span
                      className={
                        isSoldOut ? 'text-rose-400/90' : 'text-slate-400'
                      }
                    >
                      {statusLabel}
                    </span>
                  </p>
                </div>

                <div className="pt-1">
                  <button
                    type="button"
                    disabled={isSoldOut}
                    onClick={() => handleAddSingleToCart(item)}
                    className={`w-full sm:w-56 py-2.5 px-4 rounded-xl font-bold text-xs transition inline-flex items-center justify-center gap-2 ${
                      isSoldOut
                        ? 'bg-slate-800/90 text-slate-500 border border-slate-800 cursor-not-allowed'
                        : isAdded
                          ? 'bg-emerald-400 text-slate-950'
                          : 'bg-cyan-500 hover:bg-cyan-400 text-slate-950 cursor-pointer active:scale-[0.98]'
                    }`}
                  >
                    {isMtoWithoutLeadTime ? (
                      'Sob Consulta'
                    ) : isSoldOut ? (
                      'Esgotado'
                    ) : isAdded ? (
                      <>
                        <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                        <span>Adicionado ao Carrinho</span>
                      </>
                    ) : (
                      <>
                        <ShoppingCart className="w-3.5 h-3.5 stroke-[2.2]" />
                        <span>Adicionar ao Carrinho</span>
                      </>
                    )}
                  </button>

                  <div className="flex items-center gap-5 pt-2 text-xs text-slate-400">
                    <Link
                      href={detailHref}
                      className="hover:text-cyan-400 transition"
                    >
                      Ver detalhes
                    </Link>

                    <button
                      type="button"
                      disabled={isRemoving}
                      onClick={() => void handleRemoveItem(item.id)}
                      className="hover:text-rose-400 transition cursor-pointer disabled:opacity-50"
                    >
                      {isRemoving ? 'Removendo...' : 'Remover item'}
                    </button>
                  </div>
                </div>
              </div>

              {/* Coluna da Direita: Miniatura Quadrada */}
              <Link
                href={detailHref}
                aria-label={`Ver detalhes de ${item.title}`}
                className="group relative w-24 h-24 sm:w-32 sm:h-32 shrink-0 rounded-xl bg-[#050811] border border-slate-800/80 hover:border-cyan-500/40 overflow-hidden flex flex-col items-center justify-center transition"
              >
                {mainImage ? (
                  <Image
                    src={mainImage}
                    alt={item.title}
                    fill
                    priority={index < 4}
                    sizes="(max-width: 640px) 96px, 128px"
                    className="object-cover group-hover:scale-105 transition-transform duration-300"
                  />
                ) : (
                  <div className="flex flex-col items-center justify-center text-cyan-500/40 group-hover:text-cyan-400 transition-colors px-2 text-center select-none">
                    <Box className="w-7 h-7 stroke-[1.5]" />
                    <span className="text-[9px] font-mono mt-1.5 text-slate-500 tracking-wider">
                      LÚMEN_3D_MODEL
                    </span>
                  </div>
                )}
              </Link>
            </article>
          )
        })}
      </div>

      {/* Rodapé da Lista */}
      <div className="pt-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <Link
          href="/marketplace"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-400 hover:text-cyan-400 transition w-fit"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Continuar explorando</span>
        </Link>

        <button
          type="button"
          disabled={eligibleItems.length === 0}
          onClick={handleAddAllToCart}
          className={`w-full sm:w-auto px-5 py-2.5 rounded-xl font-bold text-xs transition inline-flex items-center justify-center gap-2 ${
            eligibleItems.length === 0
              ? 'bg-slate-900 text-slate-500 border border-slate-800 cursor-not-allowed'
              : addedAllFeedback
                ? 'bg-emerald-400 text-slate-950'
                : 'btn-soft bg-slate-900 hover:bg-slate-800 text-cyan-400 border border-cyan-500/40 hover:border-cyan-400 cursor-pointer'
          }`}
        >
          {addedAllFeedback ? (
            <>
              <Check className="w-3.5 h-3.5 stroke-[2.5]" />
              <span>Itens adicionados ao carrinho</span>
            </>
          ) : (
            <>
              <ShoppingCart className="w-3.5 h-3.5" />
              <span>Adicionar tudo ao carrinho</span>
            </>
          )}
        </button>
      </div>
    </div>
  )
}
