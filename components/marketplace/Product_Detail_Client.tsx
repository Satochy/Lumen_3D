'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Image from 'next/image'
import { useRouter } from 'next/navigation'
import {
  ArrowRight,
  Award,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Layers,
  Lock,
  MessageCircle,
  MessageSquare,
  Minus,
  PackageCheck,
  Plus,
  Ruler,
  ShieldCheck,
  ShoppingCart,
  Truck,
} from 'lucide-react'
import { useCart } from '@/context/Cart_Context'
import { formatCurrency } from '@/lib/format_currency'
import { formatCategoryLabel } from '@/lib/marketplace_categories'
import { siteConfig, whatsappLink } from '@/lib/config'
import type { PublicProduct } from '@/lib/product_helpers'
import type { PublicReviewItem } from '@/lib/reviews/review_service'
import Wishlist_Button from '@/components/wishlist/Wishlist_Button'
import Star_Rating from '@/components/reviews/Star_Rating'
import Product_Card from '@/components/marketplace/Product_Card'
import Product_Image_Gallery from '@/components/marketplace/Product_Image_Gallery'

export interface SerializedProductVariant {
  id: string
  sku: string | null
  stock: number
  reservedStock: number
  availableStock: number
  priceOverride: number | null
  attributes: Record<string, string>
}

export interface ProductDetailData extends PublicProduct {
  variants: SerializedProductVariant[]
}

export interface ProductReviewsSummary {
  reviews: PublicReviewItem[]
  averageRating: number
  totalCount: number
}

interface ProductDetailClientProps {
  product: ProductDetailData
  productReviews: ProductReviewsSummary
  relatedProducts: PublicProduct[]
}

const TRUST_ITEMS = [
  {
    title: 'Pagamento Seguro',
    subtitle: 'PIX e Cartão via Mercado Pago',
    icon: Lock,
    accentClass: 'text-cyan-400 bg-cyan-500/10 border-cyan-500/25',
  },
  {
    title: 'Frete Grátis Regional',
    subtitle: 'Itapetininga e cidades vizinhas',
    icon: Truck,
    accentClass: 'text-emerald-400 bg-emerald-500/10 border-emerald-500/25',
  },
  {
    title: 'Compra Protegida',
    subtitle: 'Arrependimento em até 7 dias',
    icon: ShieldCheck,
    accentClass: 'text-cyan-400 bg-cyan-500/10 border-cyan-500/25',
  },
  {
    title: 'Padrão Lúmen 3D',
    subtitle: 'Inspeção peça a peça',
    icon: Award,
    accentClass: 'text-amber-400 bg-amber-500/10 border-amber-500/25',
  },
] as const

function formatRatingBR(value: number): string {
  return value.toFixed(1).replace('.', ',')
}

function formatReviewDate(isoDate: string): string {
  const parsed = new Date(isoDate)
  if (Number.isNaN(parsed.getTime())) return ''
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone: 'America/Sao_Paulo',
  }).format(parsed)
}

function formatVariantLabel(variant: SerializedProductVariant, index: number): string {
  const entries = Object.entries(variant.attributes).filter(
    ([key, val]) => key.trim().length > 0 && val.trim().length > 0
  )
  if (entries.length > 0) {
    return entries.map(([key, val]) => `${key}: ${val}`).join(' • ')
  }
  if (variant.sku && variant.sku.trim().length > 0) {
    return variant.sku.trim()
  }
  return `Opção ${index + 1}`
}

function formatWeight(weightGrams: number): string {
  if (weightGrams >= 1000) {
    const kg = (weightGrams / 1000).toFixed(2).replace('.', ',')
    return `${kg} kg`
  }
  return `${Math.round(weightGrams)}g`
}

function getInitialVariantId(
  variants: SerializedProductVariant[],
  isMadeToOrder: boolean
): string | null {
  if (variants.length === 0) return null
  if (isMadeToOrder) return variants[0].id
  const firstInStock = variants.find((v) => v.availableStock > 0)
  return (firstInStock ?? variants[0]).id
}

export default function Product_Detail_Client({
  product,
  productReviews,
  relatedProducts,
}: ProductDetailClientProps) {
  const router = useRouter()
  const { addItem } = useCart()

  const validImages = useMemo(
    () => (product.images ?? []).map((img) => img.trim()).filter((img) => img.length > 0),
    [product.images]
  )

  const [selectedVariantId, setSelectedVariantId] = useState<string | null>(() =>
    getInitialVariantId(product.variants, product.isMadeToOrder)
  )
  const [quantity, setQuantity] = useState(1)
  const [justAdded, setJustAdded] = useState(false)

  // FAQ acordeão
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(null)

  // Carrossel de Produtos Relacionados
  const relatedTrackRef = useRef<HTMLDivElement>(null)
  const [hasRelatedOverflow, setHasRelatedOverflow] = useState(false)
  const [canScrollRelatedLeft, setCanScrollRelatedLeft] = useState(false)
  const [canScrollRelatedRight, setCanScrollRelatedRight] = useState(false)

  useEffect(() => {
    if (!justAdded) return
    const timer = window.setTimeout(() => setJustAdded(false), 1800)
    return () => window.clearTimeout(timer)
  }, [justAdded])

  const selectedVariantIndex = useMemo(
    () =>
      selectedVariantId
        ? product.variants.findIndex((v) => v.id === selectedVariantId)
        : -1,
    [product.variants, selectedVariantId]
  )
  const selectedVariant =
    selectedVariantIndex >= 0 ? product.variants[selectedVariantIndex] : null

  const isMadeToOrder = Boolean(product.isMadeToOrder)
  const activePrice = selectedVariant?.priceOverride ?? product.price
  const activeRawStock = selectedVariant ? selectedVariant.stock : product.stock
  const activeReservedStock = selectedVariant
    ? selectedVariant.reservedStock
    : product.reservedStock
  const activeStock = selectedVariant ? selectedVariant.availableStock : product.availableStock

  const isMtoWithoutLeadTime =
    isMadeToOrder && (!product.productionDays || product.productionDays <= 0)
  const isSoldOut = !isMadeToOrder && activeStock <= 0
  const isUnavailable = isSoldOut || isMtoWithoutLeadTime
  const maxQuantity = isMadeToOrder ? 99 : Math.max(1, activeStock)

  const categoryLabel = formatCategoryLabel(product.category)

  const handleSelectVariant = (variant: SerializedProductVariant) => {
    setSelectedVariantId(variant.id)
    const nextMax = isMadeToOrder ? 99 : Math.max(1, variant.availableStock)
    setQuantity((prev) => Math.max(1, Math.min(prev, nextMax)))
  }

  const handleDecreaseQuantity = () => {
    setQuantity((prev) => Math.max(1, prev - 1))
  }

  const handleIncreaseQuantity = () => {
    setQuantity((prev) => Math.min(maxQuantity, prev + 1))
  }

  const buildCartPayload = () => {
    const variantLabel =
      selectedVariant && selectedVariantIndex >= 0
        ? formatVariantLabel(selectedVariant, selectedVariantIndex)
        : null

    return {
      productId: product.id,
      variantId: selectedVariant?.id,
      title: variantLabel ? `${product.title} — ${variantLabel}` : product.title,
      slug: product.slug,
      price: activePrice,
      image: validImages[0] ?? '',
      quantity,
      stock: activeRawStock,
      reservedStock: activeReservedStock,
      isMadeToOrder,
      weightGrams: product.weightGrams,
      dimensions: product.dimensions,
      attributes: selectedVariant?.attributes,
    }
  }

  const handleAddToCart = () => {
    if (isUnavailable) return
    addItem(buildCartPayload())
    setJustAdded(true)
  }

  const handleBuyNow = () => {
    if (isUnavailable) return
    addItem(buildCartPayload())
    router.push('/marketplace/cart')
  }

  const updateRelatedScrollState = useCallback(() => {
    const el = relatedTrackRef.current
    if (!el) {
      setHasRelatedOverflow(false)
      setCanScrollRelatedLeft(false)
      setCanScrollRelatedRight(false)
      return
    }
    setHasRelatedOverflow(el.scrollWidth - el.clientWidth > 4)
    setCanScrollRelatedLeft(el.scrollLeft > 4)
    setCanScrollRelatedRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 4)
  }, [])

  useEffect(() => {
    updateRelatedScrollState()
    const el = relatedTrackRef.current
    if (!el) return

    el.addEventListener('scroll', updateRelatedScrollState, { passive: true })
    window.addEventListener('resize', updateRelatedScrollState)

    return () => {
      el.removeEventListener('scroll', updateRelatedScrollState)
      window.removeEventListener('resize', updateRelatedScrollState)
    }
  }, [relatedProducts.length, updateRelatedScrollState])

  const scrollRelatedBy = (direction: 'left' | 'right') => {
    const el = relatedTrackRef.current
    if (!el) return
    const delta = Math.max(280, Math.floor(el.clientWidth * 0.78))
    el.scrollBy({
      left: direction === 'left' ? -delta : delta,
      behavior: 'smooth',
    })
  }

  const customWhatsappHref = whatsappLink(
    siteConfig.whatsapp.atendimento.number,
    `Olá! Gostaria de solicitar uma personalização ou orçamento sob medida relacionado ao produto "${product.title}" na Lúmen 3D.`
  )

  const dimensionsSpecLine = useMemo(() => {
    const parts: string[] = []
    if (product.dimensions && product.dimensions.trim().length > 0) {
      parts.push(`Dimensões: ${product.dimensions.trim()}`)
    }
    if (product.weightGrams && product.weightGrams > 0) {
      parts.push(`Peso aprox.: ${formatWeight(product.weightGrams)}`)
    }
    return parts.join(' • ')
  }, [product.dimensions, product.weightGrams])

  const shippingSpecDescription = useMemo(() => {
    if (isMadeToOrder) {
      if (product.productionDays && product.productionDays > 0) {
        return `Embalagem reforçada e rastreio transparente. Produção sob encomenda em ${product.productionDays} ${product.productionDays === 1 ? 'dia útil' : 'dias úteis'}.`
      }
      return 'Embalagem reforçada e rastreio transparente. Peça sob encomenda com prazo confirmado pela equipe.'
    }
    if (activeStock > 0) {
      return 'Embalagem reforçada contra impactos e envio ágil a pronta entrega com rastreamento.'
    }
    return 'Embalagem reforçada contra impactos com rastreamento transparente em todo o Brasil.'
  }, [isMadeToOrder, product.productionDays, activeStock])

  const faqItems = useMemo(
    () => [
      {
        question: 'Qual é o prazo de entrega e como funciona o frete?',
        answer: (
          <p className="text-xs sm:text-sm text-slate-400 leading-relaxed">
            Para <strong className="text-slate-200">Itapetininga e cidades vizinhas</strong>, oferecemos{' '}
            <strong className="text-emerald-400">Frete Grátis Regional</strong> com entrega local rápida.
            Para as demais regiões do Brasil, o envio é calculado via{' '}
            <strong className="text-slate-200">Melhor Envio</strong> (Correios e transportadoras) direto
            no carrinho e no checkout. Itens de{' '}
            <strong className="text-slate-200">Pronta Entrega</strong> seguem para envio logo após a
            confirmação do pagamento; já peças <strong className="text-slate-200">Sob Encomenda</strong>{' '}
            passam pela fila de produção pelo prazo informado antes do despacho.
          </p>
        ),
      },
      {
        question: 'Quais materiais são utilizados na impressão?',
        answer: (
          <p className="text-xs sm:text-sm text-slate-400 leading-relaxed">
            Trabalhamos com filamentos selecionados de <strong className="text-slate-200">PLA</strong> e{' '}
            <strong className="text-slate-200">PETG</strong> para peças decorativas e funcionais, além de{' '}
            <strong className="text-slate-200">resina de alta definição</strong> quando o modelo exige
            nível extremo de detalhe. Todas as peças passam por acabamento e inspeção visual no padrão
            Lúmen 3D antes de serem embaladas.
          </p>
        ),
      },
      {
        question: 'Como cuidar da minha peça?',
        answer: (
          <p className="text-xs sm:text-sm text-slate-400 leading-relaxed">
            Evite exposição prolongada ao sol direto ou a fontes de calor extremo (como interior de
            veículos fechados sob sol forte), que podem deformar polímeros termoplásticos. Para limpeza,
            utilize apenas um pano macio seco ou levemente umedecido com água e sabão neutro, sem álcool,
            acetona ou produtos abrasivos.
          </p>
        ),
      },
      {
        question: 'Posso pedir personalização de cor, tamanho ou um modelo exclusivo?',
        answer: (
          <div className="space-y-3 text-xs sm:text-sm text-slate-400 leading-relaxed">
            <p>
              Sim! Produzimos projetos sob medida, ajustes de escala, cores específicas de filamento e
              impressão a partir do seu arquivo STL ou referência. Fale diretamente com a equipe da Lúmen
              3D pelo nosso WhatsApp oficial para receber um orçamento personalizado.
            </p>
            <a
              href={customWhatsappHref}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-cyan-500/10 hover:bg-cyan-500/20 border border-cyan-500/35 text-cyan-300 text-xs font-bold transition"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              <span>Solicitar personalização</span>
            </a>
          </div>
        ),
      },
    ],
    [customWhatsappHref]
  )

  return (
    <div className="max-w-7xl w-full mx-auto px-4 sm:px-6 pt-4 lg:pt-6 pb-12 sm:pb-14 space-y-12 sm:space-y-14">
      {/* Bloco 1: Hero do Produto (Galeria 1:1 + Coluna de compra compacta centralizadas acima da dobra) */}
      <section data-scroll-stage className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_minmax(0,440px)] gap-8 lg:gap-10 items-center lg:min-h-[calc(100dvh-6.5rem)] pb-8 lg:pb-12 max-w-5xl xl:max-w-[1060px] mx-auto hero-in">
        {/* Coluna Esquerda: Galeria de Imagens com Zoom e Lightbox */}
        <div className="relative z-30 w-full">
          <Product_Image_Gallery images={validImages} title={product.title} />
        </div>

        {/* Coluna Direita: Informações e Compra */}
        <div className="flex flex-col justify-center gap-3.5 w-full relative z-10">
            {/* Bloco Superior: Categoria, Título, Modalidade, Avaliação, Preço, Descrição e Variantes */}
            <div className="space-y-2.5">
              <div className="space-y-1.5">
              <span className="text-xs font-bold uppercase tracking-widest text-cyan-400 block">
                {categoryLabel}
              </span>

              <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight leading-tight">
                {product.title}
              </h1>

              {/* Tipo do produto / Disponibilidade real */}
              <div>
                {isMadeToOrder ? (
                  <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-500/10 border border-amber-500/25 text-amber-400 text-xs font-semibold">
                    <Clock className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      {product.productionDays && product.productionDays > 0
                        ? `Produção Sob Encomenda • Prazo estimado: ${product.productionDays} ${product.productionDays === 1 ? 'dia útil' : 'dias úteis'}`
                        : 'Produção Sob Encomenda • Prazo sob consulta'}
                    </span>
                  </div>
                ) : activeStock > 0 ? (
                  <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/25 text-emerald-400 text-xs font-semibold">
                    <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" />
                    <span>
                      Pronta Entrega • {activeStock}{' '}
                      {activeStock === 1 ? 'unidade em estoque' : 'unidades em estoque'}
                    </span>
                  </div>
                ) : (
                  <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-rose-500/10 border border-rose-500/25 text-rose-400 text-xs font-semibold">
                    <span className="w-2 h-2 rounded-full bg-rose-400 shrink-0" />
                    <span>Produto Esgotado</span>
                  </div>
                )}
              </div>

              {/* Avaliações */}
              {productReviews.totalCount > 0 ? (
                <div className="flex flex-wrap items-center gap-2">
                  <Star_Rating value={productReviews.averageRating} size="sm" />
                  <span className="text-xs font-bold text-amber-300 tabular-nums">
                    {formatRatingBR(productReviews.averageRating)}
                  </span>
                  <a
                    href="#avaliacoes"
                    className="text-xs text-slate-400 hover:text-cyan-300 underline-offset-4 hover:underline transition-colors"
                  >
                    ({productReviews.totalCount}{' '}
                    {productReviews.totalCount === 1 ? 'avaliação' : 'avaliações'})
                  </a>
                </div>
              ) : (
                <p className="text-xs text-slate-500">Ainda sem avaliações</p>
              )}

              {/* Preço em Destaque */}
              <div className="pt-0.5 text-3xl sm:text-[34px] font-black text-cyan-400 tracking-tight leading-none tabular-nums">
                {formatCurrency(activePrice)}
              </div>
            </div>

            {/* Descrição */}
            <p className="text-sm text-slate-300 leading-relaxed whitespace-pre-line select-text">
              {product.description?.trim() ||
                'Peça impressa em 3D com alta precisão e acabamento exclusivo Lúmen 3D.'}
            </p>

            {/* Seletor de Variantes (somente quando existem variantes) */}
            {product.variants.length > 0 && (
              <div className="space-y-2 pt-0.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-300">
                    Opções disponíveis
                  </span>
                  {selectedVariant && selectedVariantIndex >= 0 && (
                    <span className="text-xs text-cyan-400 font-medium truncate">
                      {formatVariantLabel(selectedVariant, selectedVariantIndex)}
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Selecionar variante">
                  {product.variants.map((variant, index) => {
                    const isSelected = variant.id === selectedVariant?.id
                    const variantLabel = formatVariantLabel(variant, index)
                    const variantOutOfStock = !isMadeToOrder && variant.availableStock <= 0
                    const hasCustomPrice =
                      variant.priceOverride !== null && variant.priceOverride !== product.price

                    return (
                      <button
                        key={variant.id}
                        type="button"
                        role="radio"
                        aria-checked={isSelected}
                        onClick={() => handleSelectVariant(variant)}
                        className={`px-3 py-1.5 rounded-xl border text-xs font-semibold transition-all cursor-pointer flex items-center gap-2 ${
                          isSelected
                            ? 'bg-cyan-500/15 border-cyan-400 text-white shadow-sm shadow-cyan-500/20'
                            : variantOutOfStock
                              ? 'bg-slate-900/40 border-slate-800/80 text-slate-500 hover:border-slate-700'
                              : 'bg-[#0a0e1a] border-slate-800 text-slate-300 hover:border-cyan-500/50 hover:text-white'
                        }`}
                      >
                        <span>{variantLabel}</span>
                        {hasCustomPrice && variant.priceOverride !== null && (
                          <span className="text-[11px] font-bold text-cyan-400 tabular-nums">
                            {formatCurrency(variant.priceOverride)}
                          </span>
                        )}
                        {variantOutOfStock && (
                          <span className="text-[10px] uppercase tracking-wider text-rose-400/90">
                            Esgotado
                          </span>
                        )}
                      </button>
                    )
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Bloco Inferior: Quantidade, CTAs e Quadro 2x2 de Confiança (alinhado à base da galeria) */}
          <div className="space-y-3">
            {/* Quantidade + CTAs Empilhados */}
            <div className="space-y-2.5">
              {/* Controle compacto de quantidade + Lista de Desejos */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                    Quantidade
                  </span>
                  <div className="inline-flex items-center rounded-full bg-[#0a0e1a] border border-slate-800 p-1">
                    <button
                      type="button"
                      onClick={handleDecreaseQuantity}
                      disabled={isUnavailable || quantity <= 1}
                      aria-label="Diminuir quantidade"
                      className="w-8 h-8 rounded-full flex items-center justify-center text-slate-300 hover:text-white hover:bg-slate-800/80 disabled:opacity-35 disabled:cursor-not-allowed transition cursor-pointer"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <span
                      aria-live="polite"
                      className="w-10 text-center text-sm font-bold text-white tabular-nums"
                    >
                      {quantity}
                    </span>
                    <button
                      type="button"
                      onClick={handleIncreaseQuantity}
                      disabled={isUnavailable || quantity >= maxQuantity}
                      aria-label="Aumentar quantidade"
                      className="w-8 h-8 rounded-full flex items-center justify-center text-slate-300 hover:text-white hover:bg-slate-800/80 disabled:opacity-35 disabled:cursor-not-allowed transition cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <Wishlist_Button
                  productId={product.id}
                  variant="button"
                  label="Add à lista de desejos"
                  activeLabel="Na lista de desejos"
                  tone="cyan"
                  pill
                  expandOnHover
                />
              </div>

              {/* Botão 1: Primário — Adicionar ao Carrinho */}
              <button
                type="button"
                onClick={handleAddToCart}
                disabled={isUnavailable}
                className={`w-full py-2.5 sm:py-3 px-6 rounded-full text-sm inline-flex items-center justify-center gap-2.5 transition-all cursor-pointer ${
                  isUnavailable
                    ? 'bg-slate-800/90 text-slate-500 border border-slate-800 cursor-not-allowed font-bold'
                    : justAdded
                      ? 'bg-emerald-400 text-slate-950 font-extrabold shadow-lg shadow-emerald-500/25'
                      : 'btn-fx bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-extrabold shadow-lg shadow-cyan-500/20'
                }`}
              >
                {isMtoWithoutLeadTime ? (
                  <span>Disponível Sob Consulta</span>
                ) : isSoldOut ? (
                  <span>Produto Esgotado</span>
                ) : justAdded ? (
                  <>
                    <Check className="w-4 h-4 stroke-[2.8]" />
                    <span>Adicionado ao Carrinho!</span>
                  </>
                ) : (
                  <>
                    <ShoppingCart className="w-4 h-4 stroke-[2.3]" />
                    <span>Adicionar ao Carrinho</span>
                  </>
                )}
              </button>

              {/* Botão 2: Secundário — Comprar Agora */}
              <button
                type="button"
                onClick={handleBuyNow}
                disabled={isUnavailable}
                className={`w-full py-2.5 sm:py-3 px-6 rounded-full text-sm font-bold inline-flex items-center justify-center gap-2 transition-all cursor-pointer ${
                  isUnavailable
                    ? 'bg-slate-900/50 text-slate-600 border border-slate-800/70 cursor-not-allowed'
                    : 'btn-soft bg-slate-900 hover:bg-slate-800 border border-cyan-500/40 hover:border-cyan-400/70 text-white'
                }`}
              >
                <span>Comprar Agora</span>
                <ArrowRight className="w-4 h-4 text-cyan-400" />
              </button>

              {/* Linha discreta abaixo dos botões */}
              <p className="text-[11px] sm:text-xs text-slate-400 text-center">
                Frete Grátis em Itapetininga e Região • Envio para todo o Brasil
              </p>
            </div>

            {/* Bloco 2x2 de Confiança */}
            <div className="bg-[#0a0e1a] border border-slate-800/80 rounded-2xl p-3 grid grid-cols-2 gap-2.5 text-xs">
              {TRUST_ITEMS.map((item) => {
                const Icon = item.icon
                return (
                  <div key={item.title} className="flex items-start gap-2.5 min-w-0">
                    <div
                      className={`w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 ${item.accentClass}`}
                    >
                      <Icon className="w-4 h-4 stroke-[1.9]" />
                    </div>
                    <div className="min-w-0">
                      <span className="font-bold text-white block leading-snug">
                        {item.title}
                      </span>
                      <span className="text-[11px] text-slate-400 block leading-snug mt-0.5">
                        {item.subtitle}
                      </span>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        </div>
      </section>

      {/* Bloco 2: Especificações & Diferenciais (Faixa Horizontal Enxuta em 3 Colunas) */}
      <section
        aria-labelledby="especificacoes-lumen"
        data-reveal
        data-scroll-stage
        className="pt-10 sm:pt-12 border-t border-slate-800/70 space-y-8"
      >
        <div className="text-center space-y-2 max-w-2xl mx-auto">
          <span className="text-[11px] font-bold uppercase tracking-widest text-cyan-400 block">
            Especificações &amp; Diferenciais
          </span>
          <h2
            id="especificacoes-lumen"
            className="text-xl sm:text-2xl font-extrabold text-white uppercase tracking-wide"
          >
            Por que escolher a Lúmen 3D?
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 sm:gap-8">
          {/* Item 1: Dimensões & Precisão */}
          <div className="hover-box-sway flex items-start gap-4 p-3 -m-3 rounded-2xl border border-transparent">
            <div className="w-11 h-11 rounded-full bg-[#0a0e1a] border border-cyan-500/25 text-cyan-400 flex items-center justify-center shrink-0 mt-0.5">
              <Ruler className="w-5 h-5 stroke-[1.7]" />
            </div>
            <div className="min-w-0 space-y-1">
              <h3 className="text-sm sm:text-base font-bold text-white leading-snug">
                Dimensões &amp; Precisão
              </h3>
              {dimensionsSpecLine && (
                <p className="text-[11px] font-mono text-cyan-300/90 leading-snug">
                  {dimensionsSpecLine}
                </p>
              )}
              <p className="text-xs sm:text-[13px] text-slate-400 leading-relaxed">
                Fatiamento em alta resolução para acabamento fiel e encaixes precisos.
              </p>
            </div>
          </div>

          {/* Item 2: Materiais Selecionados */}
          <div className="hover-box-sway flex items-start gap-4 p-3 -m-3 rounded-2xl border border-transparent">
            <div className="w-11 h-11 rounded-full bg-[#0a0e1a] border border-cyan-500/25 text-cyan-400 flex items-center justify-center shrink-0 mt-0.5">
              <Layers className="w-5 h-5 stroke-[1.7]" />
            </div>
            <div className="min-w-0 space-y-1">
              <h3 className="text-sm sm:text-base font-bold text-white leading-snug">
                Materiais Selecionados
              </h3>
              <p className="text-xs sm:text-[13px] text-slate-400 leading-relaxed">
                Filamentos PLA, PETG e resinas de alta durabilidade conforme a aplicação.
              </p>
            </div>
          </div>

          {/* Item 3: Envio Protegido & Prazo Claro */}
          <div className="hover-box-sway flex items-start gap-4 p-3 -m-3 rounded-2xl border border-transparent">
            <div className="w-11 h-11 rounded-full bg-[#0a0e1a] border border-cyan-500/25 text-cyan-400 flex items-center justify-center shrink-0 mt-0.5">
              <PackageCheck className="w-5 h-5 stroke-[1.7]" />
            </div>
            <div className="min-w-0 space-y-1">
              <h3 className="text-sm sm:text-base font-bold text-white leading-snug">
                Envio Protegido &amp; Prazo Claro
              </h3>
              <p className="text-xs sm:text-[13px] text-slate-400 leading-relaxed">
                {shippingSpecDescription}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Bloco 3: Avaliações de Clientes */}
      <section
        id="avaliacoes"
        aria-labelledby="titulo-avaliacoes"
        data-reveal
        data-scroll-stage
        className="pt-10 sm:pt-12 border-t border-slate-800/70 space-y-6 scroll-mt-24"
      >
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-widest text-cyan-400 block mb-1">
              Opiniões dos Compradores
            </span>
            <h2
              id="titulo-avaliacoes"
              className="text-xl sm:text-2xl font-extrabold text-white tracking-tight"
            >
              Avaliações de Clientes
            </h2>
          </div>

          {productReviews.totalCount > 0 && (
            <div className="inline-flex flex-wrap items-center gap-2.5 px-4 py-2.5 rounded-xl bg-[#0a0e1a] border border-slate-800/80 w-fit">
              <Star_Rating value={productReviews.averageRating} size="sm" />
              <span className="text-xs font-bold text-white tabular-nums">
                {formatRatingBR(productReviews.averageRating)}/5 Média
              </span>
              <span className="text-slate-600" aria-hidden="true">
                •
              </span>
              <span className="text-xs text-slate-400">
                {productReviews.totalCount}{' '}
                {productReviews.totalCount === 1 ? 'avaliação' : 'avaliações'}
              </span>
            </div>
          )}
        </div>

        {productReviews.reviews.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {productReviews.reviews.map((review) => {
              const initial = review.authorName.trim().charAt(0).toUpperCase() || 'L'
              const reviewDate = formatReviewDate(review.createdAt)
              return (
                <article
                  key={review.id}
                  className="bg-[#0a0e1a] border border-slate-800/80 hover:border-cyan-500/35 rounded-2xl p-5 flex flex-col justify-between gap-4 transition-colors"
                >
                  <div className="space-y-3.5">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="relative w-9 h-9 rounded-full bg-cyan-500/10 border border-cyan-500/30 overflow-hidden flex items-center justify-center shrink-0">
                          {review.authorAvatarUrl ? (
                            <Image
                              src={review.authorAvatarUrl}
                              alt={`Foto de perfil de ${review.authorName}`}
                              fill
                              sizes="36px"
                              className="object-cover"
                            />
                          ) : (
                            <span
                              aria-hidden="true"
                              className="text-cyan-300 text-xs font-extrabold uppercase"
                            >
                              {initial}
                            </span>
                          )}
                        </div>
                        <div className="min-w-0">
                          <span className="text-xs sm:text-sm font-bold text-white block truncate">
                            {review.authorName}
                          </span>
                          <span className="text-[11px] text-cyan-400/90 font-mono block truncate">
                            {review.authorLocation}
                          </span>
                        </div>
                      </div>
                      {reviewDate && (
                        <span className="text-[11px] text-slate-500 shrink-0 tabular-nums">
                          {reviewDate}
                        </span>
                      )}
                    </div>

                    <Star_Rating value={review.rating} size="sm" showValueLabel />

                    <p className="text-xs sm:text-sm text-slate-300 leading-relaxed select-text">
                      &ldquo;{review.comment}&rdquo;
                    </p>
                  </div>
                </article>
              )
            })}
          </div>
        ) : (
          <div className="bg-[#0a0e1a] border border-slate-800/80 rounded-2xl p-8 sm:p-10 text-center space-y-3">
            <div className="w-11 h-11 mx-auto rounded-xl bg-cyan-500/10 border border-cyan-500/25 text-cyan-400 flex items-center justify-center">
              <MessageSquare className="w-5 h-5" />
            </div>
            <p className="text-sm font-bold text-slate-200">
              Esta peça ainda não recebeu avaliações
            </p>
            <p className="text-xs sm:text-sm text-slate-400 max-w-md mx-auto leading-relaxed">
              Clientes que concluírem a entrega podem avaliar a qualidade da impressão e compartilhar
              sua experiência diretamente em <span className="text-slate-200 font-semibold">Meus Pedidos</span>.
            </p>
          </div>
        )}
      </section>

      {/* Bloco 4: Perguntas Frequentes (Acordeão Full-Width Enxuto) */}
      <section
        aria-labelledby="titulo-faq"
        data-reveal
        className="pt-10 sm:pt-4 space-y-4"
      >
        <h2
          id="titulo-faq"
          className="text-lg sm:text-xl font-extrabold text-white uppercase tracking-wide"
        >
          Perguntas Frequentes
        </h2>

        <div className="divide-y divide-slate-800/80 border-t border-b border-slate-800/80">
          {faqItems.map((item, index) => {
            const isOpen = openFaqIndex === index
            const panelId = `faq-panel-${index}`
            const buttonId = `faq-trigger-${index}`

            return (
              <div key={item.question}>
                <button
                  id={buttonId}
                  type="button"
                  aria-expanded={isOpen}
                  aria-controls={panelId}
                  onClick={() => setOpenFaqIndex((prev) => (prev === index ? null : index))}
                  className="w-full py-4 flex items-center justify-between gap-4 text-left group cursor-pointer"
                >
                  <span className="text-sm sm:text-[15px] font-semibold text-slate-100 group-hover:text-cyan-300 transition-colors">
                    {item.question}
                  </span>
                  <ChevronDown
                    className={`w-4 h-4 text-slate-400 group-hover:text-cyan-400 shrink-0 transition-transform duration-300 ${
                      isOpen ? 'rotate-180 text-cyan-400' : ''
                    }`}
                  />
                </button>

                <div
                  id={panelId}
                  role="region"
                  aria-labelledby={buttonId}
                  className={`grid transition-all duration-300 ease-out ${
                    isOpen ? 'grid-rows-[1fr] opacity-100 pb-4' : 'grid-rows-[0fr] opacity-0'
                  }`}
                >
                  <div className="overflow-hidden">{item.answer}</div>
                </div>
              </div>
            )
          })}
        </div>
      </section>

      {/* Bloco 5: Produtos Relacionados (Carrossel Horizontal) */}
      {relatedProducts.length > 0 && (
        <section
          aria-labelledby="titulo-relacionados"
          data-reveal
          className="pt-10 sm:pt-12 border-t border-slate-800/70 space-y-6"
        >
          <div>
            <span className="text-[11px] font-bold uppercase tracking-widest text-cyan-400 block mb-1">
              Continue Explorando
            </span>
            <h2
              id="titulo-relacionados"
              className="text-xl sm:text-2xl font-extrabold text-white tracking-tight"
            >
              Produtos Relacionados
            </h2>
          </div>

          <div className="relative">
            <div
              ref={relatedTrackRef}
              className="flex gap-5 overflow-x-auto snap-x snap-mandatory scroll-smooth [scrollbar-width:none] [&::-webkit-scrollbar]:hidden pt-3 pb-5 -mt-3 -mb-3 px-2 -mx-2"
            >
              {relatedProducts.map((related) => (
                <div
                  key={related.id}
                  className="snap-start shrink-0 w-[264px] sm:w-[280px] lg:w-[290px]"
                >
                  <Product_Card product={related} />
                </div>
              ))}
            </div>

            {hasRelatedOverflow && (
              <>
                <button
                  type="button"
                  onClick={() => scrollRelatedBy('left')}
                  disabled={!canScrollRelatedLeft}
                  aria-label="Ver produtos relacionados anteriores"
                  className="btn-soft absolute -left-2 sm:-left-4 top-1/2 -translate-y-1/2 z-20 w-10 h-10 rounded-full bg-[#0a0e1a]/90 border border-slate-700/80 hover:border-cyan-500/60 text-slate-200 hover:text-cyan-400 shadow-lg shadow-black/50 backdrop-blur-md flex items-center justify-center transition cursor-pointer disabled:opacity-30 disabled:pointer-events-none"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>

                <button
                  type="button"
                  onClick={() => scrollRelatedBy('right')}
                  disabled={!canScrollRelatedRight}
                  aria-label="Ver próximos produtos relacionados"
                  className="btn-soft absolute -right-2 sm:-right-4 top-1/2 -translate-y-1/2 z-20 w-10 h-10 rounded-full bg-[#0a0e1a]/90 border border-slate-700/80 hover:border-cyan-500/60 text-slate-200 hover:text-cyan-400 shadow-lg shadow-black/50 backdrop-blur-md flex items-center justify-center transition cursor-pointer disabled:opacity-30 disabled:pointer-events-none"
                >
                  <ChevronRight className="w-5 h-5" />
                </button>
              </>
            )}
          </div>
        </section>
      )}
    </div>
  )
}
