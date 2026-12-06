'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import {
  ArrowRight,
  ArrowUpDown,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Cpu,
  Headset,
  Layers,
  LayoutGrid,
  MessageCircle,
  Quote,
  RotateCcw,
  SearchX,
  ShieldCheck,
  Sparkles,
  Star,
  Truck,
  X,
} from 'lucide-react'
import type { PublicProduct } from '@/lib/product_helpers'
import { HERO_BANNER_SLOTS, PROMO_BANNER_SLOTS } from '@/lib/marketplace_banners'
import {
  getCategoryIcon,
  normalizeCategoryKey,
  type MarketplaceCategory,
} from '@/lib/marketplace_categories'
import { siteConfig, whatsappLink, whatsappQuoteMessage } from '@/lib/config'
import Marketplace_Banner_Slot from './Marketplace_Banner_Slot'
import Marketplace_Search_Bar from './Marketplace_Search_Bar'
import Product_Card from './Product_Card'
import {
  useMarketplaceFilters,
  type AvailabilityFilter,
  type SortOption,
} from './Marketplace_Filter_Context'

interface MarketplaceClientProps {
  products: PublicProduct[]
  categories: MarketplaceCategory[]
}

/** Depoimentos reais consolidados em `components/sections/Feedbacks_Section.tsx`. */
const REAL_TESTIMONIALS = [
  {
    id: 'daniel-felipe',
    name: 'Daniel Felipe',
    meta: 'Itapetininga - SP',
    quote:
      'Pedi a impressão de um boneco do Goku ssj4 cheio de detalhes complexos e o resultado superou demais minhas expectativas! O acabamento é impecável e veio super bem embalado.',
  },
  {
    id: 'maria-clara',
    name: 'Maria Clara',
    meta: 'Cliente Verificado',
    quote:
      'Precisava de um protótipo sob medida para um projeto do TCC da faculdade de ADS. Atendimento rápido pelo WhatsApp e entrega grátis no mesmo dia na região!',
  },
  {
    id: 'miguel-segato',
    name: 'Miguel Segato',
    meta: 'Sorocaba',
    quote:
      'Os vasos decorativos e suportes gamer que encomendei deram outra cara pro meu setup. A qualidade do filamento é top de linha. Recomendo de olhos fechados!',
  },
] as const

const TRUST_PILLARS = [
  {
    title: 'Frete Grátis Regional',
    description: 'Itapetininga e cidades vizinhas',
    icon: Truck,
    accentClass: 'text-emerald-400 bg-emerald-500/10 border-emerald-500/25',
  },
  {
    title: 'Qualidade Lúmen 3D',
    description: 'Impressão FDM e Resina de alta precisão',
    icon: Layers,
    accentClass: 'text-cyan-400 bg-cyan-500/10 border-cyan-500/25',
  },
  {
    title: 'Pagamento Seguro',
    description: 'PIX e Cartão via Mercado Pago',
    icon: ShieldCheck,
    accentClass: 'text-cyan-400 bg-cyan-500/10 border-cyan-500/25',
  },
  {
    title: 'Suporte Direto',
    description: 'Atendimento rápido para pedidos e dúvidas',
    icon: Headset,
    accentClass: 'text-cyan-400 bg-cyan-500/10 border-cyan-500/25',
  },
] as const

function normalizeSearchText(text: string | null | undefined): string {
  return (text ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
}

export default function Marketplace_Client({ products, categories }: MarketplaceClientProps) {
  const {
    query,
    selectedCategory,
    availability,
    sortBy,
    hasActiveFilters,
    setQuery,
    setSelectedCategory,
    setAvailability,
    setSortBy,
    clearFilters,
    scrollToCatalog,
    scrollToFeatured,
  } = useMarketplaceFilters()

  // Estado do dropdown "Todas as Categorias"
  const [isCatMenuOpen, setIsCatMenuOpen] = useState(false)
  const catMenuRef = useRef<HTMLDivElement>(null)

  // Estado do carrossel Hero Banner
  const [heroIndex, setHeroIndex] = useState(0)
  const [isHeroPaused, setIsHeroPaused] = useState(false)
  const hasAnyFilledHeroArt = useMemo(
    () => HERO_BANNER_SLOTS.some((slot) => Boolean(slot.imageUrl)),
    []
  )

  // Controle de rolagem do carrossel "Destaques para Você"
  const featuredTrackRef = useRef<HTMLDivElement>(null)
  const [canScrollFeaturedLeft, setCanScrollFeaturedLeft] = useState(false)
  const [canScrollFeaturedRight, setCanScrollFeaturedRight] = useState(false)

  // Controle de rolagem da seção de Depoimentos
  const feedbacksTrackRef = useRef<HTMLDivElement>(null)
  const [canScrollFeedbacksLeft, setCanScrollFeedbacksLeft] = useState(false)
  const [canScrollFeedbacksRight, setCanScrollFeedbacksRight] = useState(false)
  const [highlightedFeedbackIndex, setHighlightedFeedbackIndex] = useState<number | null>(null)

  // Fecha o dropdown de categorias ao clicar fora ou pressionar Escape
  useEffect(() => {
    if (!isCatMenuOpen) return
    const handlePointerDown = (e: MouseEvent) => {
      if (catMenuRef.current && !catMenuRef.current.contains(e.target as Node)) {
        setIsCatMenuOpen(false)
      }
    }
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsCatMenuOpen(false)
    }
    document.addEventListener('mousedown', handlePointerDown)
    window.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('mousedown', handlePointerDown)
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [isCatMenuOpen])

  // Rotação suave opcional do Hero quando houver arte publicada
  useEffect(() => {
    if (!hasAnyFilledHeroArt || isHeroPaused || HERO_BANNER_SLOTS.length <= 1) return
    const timer = window.setInterval(() => {
      setHeroIndex((prev) => (prev + 1) % HERO_BANNER_SLOTS.length)
    }, 6000)
    return () => window.clearInterval(timer)
  }, [hasAnyFilledHeroArt, isHeroPaused])

  // Produtos da vitrine "Destaques para Você": prioriza `isFeatured === true` e completa com recentes
  const featuredProducts = useMemo(() => {
    if (products.length === 0) return []
    const TARGET_COUNT = 8
    const explicitFeatured = products.filter((p) => p.isFeatured)
    if (explicitFeatured.length >= TARGET_COUNT) {
      return explicitFeatured
    }
    const featuredIds = new Set(explicitFeatured.map((p) => p.id))
    const recentFill = products
      .filter((p) => !featuredIds.has(p.id))
      .slice(0, TARGET_COUNT - explicitFeatured.length)

    return [...explicitFeatured, ...recentFill]
  }, [products])

  // Categoria ativa resolvida
  const activeCategoryObj = useMemo(
    () =>
      selectedCategory ? (categories.find((c) => c.key === selectedCategory) ?? null) : null,
    [categories, selectedCategory]
  )

  // Filtragem e ordenação do catálogo completo
  const filteredProducts = useMemo(() => {
    const normalizedQuery = normalizeSearchText(query.trim())

    const filtered = products.filter((product) => {
      if (selectedCategory) {
        const prodCategoryKey = normalizeCategoryKey(product.category)
        if (prodCategoryKey !== selectedCategory) return false
      }

      if (availability === 'ready') {
        if (product.isMadeToOrder || product.availableStock <= 0) return false
      } else if (availability === 'mto') {
        if (!product.isMadeToOrder) return false
      }

      if (normalizedQuery) {
        const haystack = `${normalizeSearchText(product.title)} ${normalizeSearchText(
          product.category
        )} ${normalizeSearchText(product.description)}`
        if (!haystack.includes(normalizedQuery)) return false
      }

      return true
    })

    const sorted = [...filtered]
    if (sortBy === 'price_asc') {
      sorted.sort((a, b) => a.price - b.price)
    } else if (sortBy === 'price_desc') {
      sorted.sort((a, b) => b.price - a.price)
    } else if (sortBy === 'name_asc') {
      sorted.sort((a, b) => a.title.localeCompare(b.title, 'pt-BR', { sensitivity: 'base' }))
    } else {
      sorted.sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      )
    }

    return sorted
  }, [products, selectedCategory, availability, query, sortBy])

  // Atualiza estado das setas dos carrosséis horizontais
  const updateTrackScrollState = useCallback(
    (
      el: HTMLDivElement | null,
      setLeft: (val: boolean) => void,
      setRight: (val: boolean) => void
    ) => {
      if (!el) return
      const { scrollLeft, scrollWidth, clientWidth } = el
      setLeft(scrollLeft > 8)
      setRight(scrollLeft + clientWidth < scrollWidth - 8)
    },
    []
  )

  useEffect(() => {
    const featuredEl = featuredTrackRef.current
    const feedbacksEl = feedbacksTrackRef.current

    const syncAll = () => {
      updateTrackScrollState(
        featuredTrackRef.current,
        setCanScrollFeaturedLeft,
        setCanScrollFeaturedRight
      )
      updateTrackScrollState(
        feedbacksTrackRef.current,
        setCanScrollFeedbacksLeft,
        setCanScrollFeedbacksRight
      )
    }

    syncAll()

    const onFeaturedScroll = () =>
      updateTrackScrollState(featuredEl, setCanScrollFeaturedLeft, setCanScrollFeaturedRight)
    const onFeedbacksScroll = () =>
      updateTrackScrollState(feedbacksEl, setCanScrollFeedbacksLeft, setCanScrollFeedbacksRight)

    featuredEl?.addEventListener('scroll', onFeaturedScroll, { passive: true })
    feedbacksEl?.addEventListener('scroll', onFeedbacksScroll, { passive: true })
    window.addEventListener('resize', syncAll)

    return () => {
      featuredEl?.removeEventListener('scroll', onFeaturedScroll)
      feedbacksEl?.removeEventListener('scroll', onFeedbacksScroll)
      window.removeEventListener('resize', syncAll)
    }
  }, [featuredProducts.length, updateTrackScrollState])

  const scrollTrackBy = (el: HTMLDivElement | null, direction: 'left' | 'right') => {
    if (!el) return
    const delta = Math.max(280, Math.round(el.clientWidth * 0.75))
    el.scrollBy({
      left: direction === 'left' ? -delta : delta,
      behavior: 'smooth',
    })
  }

  const handleSelectCategory = (categoryKey: string | null) => {
    setSelectedCategory(categoryKey)
    setIsCatMenuOpen(false)
    scrollToCatalog()
  }

  const handleSelectAvailability = (mode: AvailabilityFilter) => {
    setAvailability(mode)
    scrollToCatalog()
  }

  const handleResetAllAndScroll = () => {
    clearFilters()
    scrollToCatalog()
  }

  const catalogHeading = useMemo(() => {
    const trimmedQuery = query.trim()
    if (activeCategoryObj && trimmedQuery) {
      return `${activeCategoryObj.label} — "${trimmedQuery}"`
    }
    if (activeCategoryObj) {
      return activeCategoryObj.label
    }
    if (trimmedQuery) {
      return `Resultados para "${trimmedQuery}"`
    }
    if (availability === 'ready') {
      return 'Peças a Pronta Entrega'
    }
    if (availability === 'mto') {
      return 'Produção Sob Encomenda'
    }
    return 'Explorar Catálogo'
  }, [activeCategoryObj, query, availability])

  const customWhatsappHref = whatsappLink(
    siteConfig.whatsapp.comercial.number,
    whatsappQuoteMessage
  )

  return (
    <div className="flex-1 flex flex-col w-full overflow-x-clip">
      {/* Fallback de busca visível no mobile logo abaixo do Header */}
      <div className="md:hidden bg-[#070b16]/95 border-b border-slate-800/70 px-4 py-2.5">
        <Marketplace_Search_Bar />
      </div>

      {/* 3. Sub-barra de Navegação do Marketplace */}
      <div className="bg-[#070b16]/90 border-b border-slate-800/70 backdrop-blur-md relative z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-12 flex items-center gap-3">
          {/* Botão pill "Todas as Categorias" + Dropdown (fora do overflow-x-auto para não cortar menu) */}
          <div ref={catMenuRef} className="relative shrink-0">
            <button
              type="button"
              onClick={() => setIsCatMenuOpen((prev) => !prev)}
              aria-expanded={isCatMenuOpen}
              aria-haspopup="menu"
              className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-bold border transition cursor-pointer ${
                isCatMenuOpen || selectedCategory
                  ? 'bg-cyan-500/15 text-cyan-300 border-cyan-500/50 shadow-sm shadow-cyan-500/10'
                  : 'bg-[#0a0e1a] hover:bg-slate-900 text-slate-200 border-slate-800 hover:border-cyan-500/40'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
              <span className="whitespace-nowrap">
                {activeCategoryObj ? activeCategoryObj.label : 'Todas as Categorias'}
              </span>
              <ChevronDown
                className={`w-3.5 h-3.5 text-slate-400 transition-transform duration-200 ${
                  isCatMenuOpen ? 'rotate-180 text-cyan-400' : ''
                }`}
              />
            </button>

            {isCatMenuOpen && (
              <div
                role="menu"
                aria-label="Categorias do Marketplace"
                className="absolute left-0 top-full mt-2 w-64 sm:w-72 max-h-96 overflow-y-auto rounded-2xl bg-[#0a0e1a] border border-slate-800/90 shadow-2xl shadow-black/80 p-2 z-50 space-y-1"
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => handleSelectCategory(null)}
                  className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl text-xs font-bold transition text-left ${
                    selectedCategory === null
                      ? 'bg-cyan-500/15 text-cyan-300 border border-cyan-500/30'
                      : 'text-slate-200 hover:bg-slate-900/90 hover:text-cyan-300 border border-transparent'
                  }`}
                >
                  <span className="inline-flex items-center gap-2.5">
                    <LayoutGrid className="w-4 h-4 text-cyan-400 shrink-0" />
                    <span>Ver todas</span>
                  </span>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-[#050811] text-slate-400 border border-slate-800">
                    {products.length}
                  </span>
                </button>

                {categories.length > 0 ? (
                  <>
                    <div className="h-px bg-slate-800/80 my-1" />
                    {categories.map((cat) => {
                      const Icon = getCategoryIcon(cat.iconKey)
                      const isActive = selectedCategory === cat.key
                      return (
                        <button
                          key={cat.key}
                          type="button"
                          role="menuitem"
                          onClick={() => handleSelectCategory(cat.key)}
                          className={`w-full flex items-center justify-between gap-3 px-3 py-2 rounded-xl text-xs font-semibold transition text-left ${
                            isActive
                              ? 'bg-cyan-500/15 text-cyan-300 border border-cyan-500/30'
                              : 'text-slate-300 hover:bg-slate-900/90 hover:text-white border border-transparent'
                          }`}
                        >
                          <span className="inline-flex items-center gap-2.5 min-w-0">
                            <Icon className="w-4 h-4 text-cyan-400 shrink-0" />
                            <span className="truncate">{cat.label}</span>
                          </span>
                          <span className="inline-flex items-center gap-1.5 shrink-0">
                            {isActive && <Check className="w-3.5 h-3.5 text-cyan-400" />}
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-[#050811] text-slate-400 border border-slate-800">
                              {cat.count}
                            </span>
                          </span>
                        </button>
                      )
                    })}
                  </>
                ) : (
                  <p className="px-3 py-2 text-[11px] text-slate-500">
                    Nenhuma categoria ativa cadastrada.
                  </p>
                )}
              </div>
            )}
          </div>

          <span aria-hidden="true" className="h-4 w-px bg-slate-800/90 shrink-0" />

          {/* Links rápidos navegáveis/filtráveis */}
          <nav
            aria-label="Atalhos do Marketplace"
            className="flex items-center gap-1 sm:gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden min-w-0 flex-1 py-1"
          >
            <Link
              href="/"
              className="px-3 py-1.5 rounded-full text-xs font-medium text-slate-300 hover:text-cyan-300 hover:bg-slate-900/70 transition whitespace-nowrap shrink-0"
            >
              Início
            </Link>

            <button
              type="button"
              onClick={handleResetAllAndScroll}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold transition whitespace-nowrap shrink-0 cursor-pointer ${
                !hasActiveFilters
                  ? 'text-cyan-300 bg-cyan-950/40'
                  : 'text-slate-300 hover:text-cyan-300 hover:bg-slate-900/70'
              }`}
            >
              Todos
            </button>

            <button
              type="button"
              onClick={scrollToFeatured}
              className="px-3 py-1.5 rounded-full text-xs font-medium text-slate-300 hover:text-cyan-300 hover:bg-slate-900/70 transition whitespace-nowrap shrink-0 cursor-pointer"
            >
              Destaques
            </button>

            <button
              type="button"
              onClick={() =>
                handleSelectAvailability(availability === 'ready' ? 'all' : 'ready')
              }
              className={`px-3 py-1.5 rounded-full text-xs font-semibold transition whitespace-nowrap shrink-0 cursor-pointer ${
                availability === 'ready'
                  ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                  : 'text-slate-300 hover:text-emerald-300 hover:bg-slate-900/70 border border-transparent'
              }`}
            >
              Pronta Entrega
            </button>

            <button
              type="button"
              onClick={() => handleSelectAvailability(availability === 'mto' ? 'all' : 'mto')}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold transition whitespace-nowrap shrink-0 cursor-pointer ${
                availability === 'mto'
                  ? 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                  : 'text-slate-300 hover:text-amber-300 hover:bg-slate-900/70 border border-transparent'
              }`}
            >
              Sob Encomenda
            </button>

            <Link
              href="/profile/orders"
              className="px-3 py-1.5 rounded-full text-xs font-medium text-slate-300 hover:text-cyan-300 hover:bg-slate-900/70 transition whitespace-nowrap shrink-0"
            >
              Meus Pedidos
            </Link>

            <Link
              href="/#orcamento"
              className="ml-auto px-3 py-1.5 rounded-full text-xs font-bold text-cyan-400 hover:text-cyan-300 bg-cyan-950/30 hover:bg-cyan-950/60 border border-cyan-900/50 transition whitespace-nowrap shrink-0"
            >
              Projeto Sob Medida
            </Link>
          </nav>
        </div>
      </div>

      {/* Conteúdo Principal da Vitrine */}
      <main className="max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-12 sm:space-y-14">
        {/* 4. Hero Banner (Slots Reservados para Arte) */}
        <section aria-label="Destaques principais">
          <div
            onMouseEnter={() => setIsHeroPaused(true)}
            onMouseLeave={() => setIsHeroPaused(false)}
            className="relative rounded-2xl sm:rounded-3xl overflow-hidden h-[240px] sm:h-[320px] lg:h-[400px] bg-[#0a0e1a] shadow-2xl shadow-black/40 group"
          >
            {HERO_BANNER_SLOTS.map((slot, index) => {
              const isActive = index === heroIndex
              return (
                <div
                  key={slot.id}
                  aria-hidden={!isActive}
                  className={`absolute inset-0 transition-opacity duration-500 ease-out ${
                    isActive ? 'opacity-100 z-10' : 'opacity-0 z-0 pointer-events-none'
                  }`}
                >
                  <Marketplace_Banner_Slot
                    imageUrl={slot.imageUrl}
                    mobileImageUrl={slot.mobileImageUrl}
                    alt={slot.alt}
                    href={slot.href}
                    recommendedSize={slot.recommendedSize}
                    label={slot.label}
                    priority={index === 0}
                    sizes="(max-width: 1280px) 100vw, 1280px"
                    className="rounded-2xl sm:rounded-3xl"
                  />
                </div>
              )
            })}

            {HERO_BANNER_SLOTS.length > 1 && (
              <>
                {/* Seta anterior */}
                <button
                  type="button"
                  onClick={() =>
                    setHeroIndex(
                      (prev) => (prev - 1 + HERO_BANNER_SLOTS.length) % HERO_BANNER_SLOTS.length
                    )
                  }
                  aria-label="Slide anterior"
                  className="absolute left-3 sm:left-4 top-1/2 -translate-y-1/2 z-20 w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-[#050811]/80 hover:bg-cyan-950/90 border border-slate-800/90 hover:border-cyan-500/50 text-slate-300 hover:text-cyan-300 backdrop-blur-md flex items-center justify-center transition cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4 sm:w-5 sm:h-5" />
                </button>

                {/* Seta próxima */}
                <button
                  type="button"
                  onClick={() => setHeroIndex((prev) => (prev + 1) % HERO_BANNER_SLOTS.length)}
                  aria-label="Próximo slide"
                  className="absolute right-3 sm:right-4 top-1/2 -translate-y-1/2 z-20 w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-[#050811]/80 hover:bg-cyan-950/90 border border-slate-800/90 hover:border-cyan-500/50 text-slate-300 hover:text-cyan-300 backdrop-blur-md flex items-center justify-center transition cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4 sm:w-5 sm:h-5" />
                </button>

                {/* Indicadores de Slide (Dots) */}
                <div
                  role="tablist"
                  aria-label="Selecionar banner principal"
                  className="absolute bottom-3.5 left-1/2 -translate-x-1/2 z-20 flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#050811]/80 border border-slate-800/80 backdrop-blur-md"
                >
                  {HERO_BANNER_SLOTS.map((slot, index) => {
                    const isActive = index === heroIndex
                    return (
                      <button
                        key={slot.id}
                        type="button"
                        role="tab"
                        aria-selected={isActive}
                        aria-label={`Ir para ${slot.label}`}
                        onClick={() => setHeroIndex(index)}
                        className={`h-1.5 rounded-full transition-all duration-300 cursor-pointer ${
                          isActive
                            ? 'w-6 bg-cyan-400 shadow-[0_0_8px_rgba(34,211,238,0.6)]'
                            : 'w-1.5 bg-slate-600 hover:bg-slate-400'
                        }`}
                      />
                    )
                  })}
                </div>
              </>
            )}
          </div>
        </section>

        {/* 5. Faixa Circular de Categorias Dinâmicas */}
        {categories.length > 0 && (
          <section aria-label="Navegar por categorias">
            <div className="overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden py-2">
              <div className="w-max mx-auto flex items-start gap-4 sm:gap-6 px-1">
                {categories.map((cat) => {
                  const Icon = getCategoryIcon(cat.iconKey)
                  const isActive = selectedCategory === cat.key
                  return (
                    <button
                      key={cat.key}
                      type="button"
                      onClick={() => handleSelectCategory(cat.key)}
                      className="group flex flex-col items-center gap-2.5 w-[76px] sm:w-[88px] shrink-0 cursor-pointer focus-visible:outline-none"
                    >
                      <div
                        className={`relative w-16 h-16 sm:w-[72px] sm:h-[72px] rounded-full bg-[#0a0e1a] border flex items-center justify-center transition-all duration-300 ${
                          isActive
                            ? 'border-cyan-400 bg-cyan-950/50 text-cyan-300 shadow-[0_0_24px_-4px_rgba(34,211,238,0.4)] ring-2 ring-cyan-400/20 -translate-y-0.5'
                            : 'border-cyan-950/80 text-slate-300 group-hover:border-cyan-500/50 group-hover:text-cyan-300 group-hover:bg-[#0d1424] group-hover:shadow-lg group-hover:shadow-cyan-500/10 group-hover:-translate-y-0.5'
                        }`}
                      >
                        <Icon className="w-6 h-6 sm:w-7 sm:h-7 stroke-[1.6]" />
                        <span
                          className={`absolute -top-1 -right-1 min-w-5 h-5 px-1 rounded-full text-[10px] font-bold flex items-center justify-center border transition-colors ${
                            isActive
                              ? 'bg-cyan-400 text-slate-950 border-cyan-200'
                              : 'bg-[#050811] text-slate-400 border-slate-800 group-hover:border-cyan-800 group-hover:text-cyan-300'
                          }`}
                        >
                          {cat.count}
                        </span>
                      </div>

                      <span
                        className={`text-xs font-semibold text-center leading-tight line-clamp-2 transition-colors ${
                          isActive ? 'text-cyan-300' : 'text-slate-300 group-hover:text-white'
                        }`}
                      >
                        {cat.label}
                      </span>
                    </button>
                  )
                })}

                {/* Item fixo final: "Ver Todas" */}
                <button
                  type="button"
                  onClick={() => handleSelectCategory(null)}
                  className="group flex flex-col items-center gap-2.5 w-[76px] sm:w-[88px] shrink-0 cursor-pointer focus-visible:outline-none"
                >
                  <div
                    className={`w-16 h-16 sm:w-[72px] sm:h-[72px] rounded-full bg-[#0a0e1a] border flex items-center justify-center transition-all duration-300 ${
                      selectedCategory === null
                        ? 'border-cyan-500/45 text-cyan-400 bg-cyan-950/30'
                        : 'border-cyan-950/80 text-slate-400 group-hover:border-cyan-500/50 group-hover:text-cyan-300 group-hover:bg-[#0d1424] group-hover:-translate-y-0.5'
                    }`}
                  >
                    <LayoutGrid className="w-6 h-6 sm:w-7 sm:h-7 stroke-[1.6]" />
                  </div>
                  <span
                    className={`text-xs font-semibold text-center leading-tight transition-colors ${
                      selectedCategory === null
                        ? 'text-cyan-400'
                        : 'text-slate-400 group-hover:text-white'
                    }`}
                  >
                    Ver Todas
                  </span>
                </button>
              </div>
            </div>
          </section>
        )}

        {/* 6. Seção "Destaques para Você" (Carrossel Horizontal) */}
        {featuredProducts.length > 0 && (
          <section id="destaques-marketplace" className="scroll-mt-24 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div>
                <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-cyan-400 mb-1">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Seleção Lúmen 3D</span>
                </div>
                <h2 className="text-xl sm:text-2xl font-extrabold text-white tracking-tight">
                  Destaques para Você
                </h2>
                <p className="text-xs sm:text-sm text-slate-400 mt-0.5">
                  Modelos selecionados e lançamentos recentes com acabamento de precisão.
                </p>
              </div>

              <div className="flex items-center justify-between sm:justify-end gap-3">
                <button
                  type="button"
                  onClick={scrollToCatalog}
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-cyan-400 hover:text-cyan-300 transition cursor-pointer group"
                >
                  <span>Ver catálogo completo</span>
                  <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
                </button>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => scrollTrackBy(featuredTrackRef.current, 'left')}
                    disabled={!canScrollFeaturedLeft}
                    aria-label="Rolar destaques para a esquerda"
                    className="w-9 h-9 rounded-xl bg-[#0a0e1a] border border-slate-800/80 hover:border-cyan-500/40 text-slate-300 hover:text-cyan-400 disabled:opacity-35 disabled:pointer-events-none flex items-center justify-center transition cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => scrollTrackBy(featuredTrackRef.current, 'right')}
                    disabled={!canScrollFeaturedRight}
                    aria-label="Rolar destaques para a direita"
                    className="w-9 h-9 rounded-xl bg-[#0a0e1a] border border-slate-800/80 hover:border-cyan-500/40 text-slate-300 hover:text-cyan-400 disabled:opacity-35 disabled:pointer-events-none flex items-center justify-center transition cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>

            <div
              ref={featuredTrackRef}
              className="flex gap-5 overflow-x-auto snap-x snap-mandatory scroll-smooth [scrollbar-width:none] [&::-webkit-scrollbar]:hidden pb-2"
            >
              {featuredProducts.map((product, index) => (
                <div
                  key={product.id}
                  className="snap-start shrink-0 w-[264px] sm:w-[280px] lg:w-[290px]"
                >
                  <Product_Card product={product} priority={index < 4} />
                </div>
              ))}
            </div>
          </section>
        )}

        {/* 7. Grid de 3 Banners Promocionais (Slots Reservados para Arte) */}
        <section aria-label="Banners promocionais">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {PROMO_BANNER_SLOTS.map((slot) => (
              <div key={slot.id} className="aspect-[16/9] rounded-2xl overflow-hidden">
                <Marketplace_Banner_Slot
                  imageUrl={slot.imageUrl}
                  alt={slot.alt}
                  href={slot.href}
                  recommendedSize={slot.recommendedSize}
                  label={slot.label}
                  sizes="(max-width: 768px) 100vw, 33vw"
                  className="rounded-2xl"
                />
              </div>
            ))}
          </div>
        </section>

        {/* 8. Catálogo Completo Filtrável ("Explorar Catálogo") */}
        <section id="catalogo-marketplace" className="scroll-mt-24 space-y-6">
          <div className="bg-[#0a0e1a]/80 border border-slate-800/80 rounded-2xl p-4 sm:p-5 space-y-4">
            {/* Linha superior: Título dinâmico + Contador + Ordenação */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="flex flex-wrap items-center gap-3">
                <h2 className="text-xl sm:text-2xl font-extrabold text-white tracking-tight">
                  {catalogHeading}
                </h2>
                <span className="text-xs font-medium text-slate-400 bg-[#050811] border border-slate-800 px-3 py-1 rounded-full">
                  {filteredProducts.length}{' '}
                  {filteredProducts.length === 1
                    ? 'produto encontrado'
                    : 'produtos encontrados'}
                </span>
              </div>

              <div className="flex items-center gap-2.5 self-start md:self-auto">
                <label
                  htmlFor="marketplace-sort"
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 shrink-0"
                >
                  <ArrowUpDown className="w-3.5 h-3.5 text-cyan-400" />
                  <span>Ordenar:</span>
                </label>
                <select
                  id="marketplace-sort"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as SortOption)}
                  className="h-9 px-3 rounded-xl bg-[#050811] border border-slate-800 hover:border-cyan-500/40 focus:border-cyan-500/60 focus:outline-none text-xs font-semibold text-slate-200 cursor-pointer select-text"
                >
                  <option value="recent">Mais Recentes</option>
                  <option value="price_asc">Menor Preço</option>
                  <option value="price_desc">Maior Preço</option>
                  <option value="name_asc">Nome A–Z</option>
                </select>
              </div>
            </div>

            {/* Linha inferior: Chips de modalidade + Categoria ativa + Limpar filtros */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-800/70">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setAvailability('all')}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-bold border transition cursor-pointer ${
                    availability === 'all'
                      ? 'bg-cyan-500 text-slate-950 border-cyan-400 shadow-sm shadow-cyan-500/20'
                      : 'bg-[#050811] text-slate-300 border-slate-800 hover:border-cyan-500/40 hover:text-cyan-300'
                  }`}
                >
                  Todos
                </button>

                <button
                  type="button"
                  onClick={() =>
                    setAvailability(availability === 'ready' ? 'all' : 'ready')
                  }
                  className={`px-3.5 py-1.5 rounded-full text-xs font-bold border inline-flex items-center gap-1.5 transition cursor-pointer ${
                    availability === 'ready'
                      ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/50'
                      : 'bg-[#050811] text-slate-300 border-slate-800 hover:border-emerald-500/40 hover:text-emerald-300'
                  }`}
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                  <span>Pronta Entrega</span>
                </button>

                <button
                  type="button"
                  onClick={() => setAvailability(availability === 'mto' ? 'all' : 'mto')}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-bold border inline-flex items-center gap-1.5 transition cursor-pointer ${
                    availability === 'mto'
                      ? 'bg-amber-500/20 text-amber-300 border-amber-500/50'
                      : 'bg-[#050811] text-slate-300 border-slate-800 hover:border-amber-500/40 hover:text-amber-300'
                  }`}
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
                  <span>Sob Encomenda</span>
                </button>

                {activeCategoryObj && (
                  <button
                    type="button"
                    onClick={() => setSelectedCategory(null)}
                    title="Remover filtro de categoria"
                    className="px-3 py-1.5 rounded-full text-xs font-bold bg-cyan-950/60 text-cyan-300 border border-cyan-500/40 hover:border-cyan-400 inline-flex items-center gap-1.5 transition cursor-pointer"
                  >
                    <span>Categoria: {activeCategoryObj.label}</span>
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}

                {query.trim().length > 0 && (
                  <button
                    type="button"
                    onClick={() => setQuery('')}
                    title="Remover termo de busca"
                    className="px-3 py-1.5 rounded-full text-xs font-bold bg-slate-900 text-slate-200 border border-slate-700 hover:border-cyan-500/40 inline-flex items-center gap-1.5 transition cursor-pointer"
                  >
                    <span className="max-w-[180px] truncate">Busca: &ldquo;{query.trim()}&rdquo;</span>
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={clearFilters}
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-cyan-400 hover:text-cyan-300 px-3 py-1.5 rounded-xl bg-cyan-950/30 hover:bg-cyan-950/50 border border-cyan-900/50 transition cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Limpar filtros</span>
                </button>
              )}
            </div>
          </div>

          {/* Grid ou Estado Vazio */}
          {products.length === 0 ? (
            <div className="bg-[#0a0e1a] border border-slate-800/80 rounded-2xl p-12 text-center space-y-4">
              <p className="text-slate-300 font-semibold text-sm">
                Nenhum produto cadastrado no catálogo no momento.
              </p>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Já tem um modelo 3D em mente ou arquivo STL pronto? Solicite a produção sob medida diretamente com nossa equipe.
              </p>
              <div className="pt-2">
                <Link
                  href="/#orcamento"
                  className="btn-fx inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-xs transition"
                >
                  <span>Solicitar Projeto Sob Medida</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            </div>
          ) : filteredProducts.length === 0 ? (
            <div className="bg-[#0a0e1a] border border-slate-800/80 rounded-2xl p-10 sm:p-14 text-center space-y-4">
              <div className="w-12 h-12 rounded-2xl bg-cyan-950/40 border border-cyan-900/50 text-cyan-400 flex items-center justify-center mx-auto">
                <SearchX className="w-6 h-6 stroke-[1.7]" />
              </div>
              <div className="space-y-1">
                <h3 className="text-base font-bold text-white">
                  Nenhum item encontrado com esses filtros
                </h3>
                <p className="text-xs sm:text-sm text-slate-400 max-w-md mx-auto">
                  Tente buscar por outro termo, trocar a categoria selecionada ou limpar os filtros ativos para visualizar todo o catálogo.
                </p>
              </div>
              <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={clearFilters}
                  className="btn-fx inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-xs transition cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Limpar filtros</span>
                </button>
                <Link
                  href="/#orcamento"
                  className="btn-soft inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#050811] hover:bg-slate-900 text-cyan-300 border border-cyan-900/60 hover:border-cyan-500/40 font-bold text-xs transition"
                >
                  <span>Encomendar peça personalizada</span>
                </Link>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
              {filteredProducts.map((product, index) => (
                <Product_Card key={product.id} product={product} priority={index < 4} />
              ))}
            </div>
          )}
        </section>

        {/* 9. Seção de Prova Social ("Avaliado por Quem Já Imprimiu Conosco") */}
        <section aria-label="Depoimentos de clientes" className="space-y-6 pt-2">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-cyan-400 block mb-1">
                Prova Social Verificada
              </span>
              <h2 className="text-xl sm:text-2xl font-extrabold text-white tracking-tight">
                Avaliado por Quem Já Imprimiu Conosco
              </h2>
              <p className="text-xs sm:text-sm text-slate-400 mt-0.5">
                Acabamento refinado, precisão dimensional e entrega ágil reconhecidos na prática.
              </p>
            </div>

            <div className="flex items-center gap-1.5 self-end">
              <button
                type="button"
                onClick={() => {
                  if (canScrollFeedbacksLeft || canScrollFeedbacksRight) {
                    scrollTrackBy(feedbacksTrackRef.current, 'left')
                  } else {
                    setHighlightedFeedbackIndex((prev) =>
                      prev === null
                        ? REAL_TESTIMONIALS.length - 1
                        : (prev - 1 + REAL_TESTIMONIALS.length) % REAL_TESTIMONIALS.length
                    )
                  }
                }}
                aria-label="Depoimento anterior"
                className="w-9 h-9 rounded-xl bg-[#0a0e1a] border border-slate-800/80 hover:border-cyan-500/40 text-slate-300 hover:text-cyan-400 flex items-center justify-center transition cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  if (canScrollFeedbacksLeft || canScrollFeedbacksRight) {
                    scrollTrackBy(feedbacksTrackRef.current, 'right')
                  } else {
                    setHighlightedFeedbackIndex((prev) =>
                      prev === null ? 0 : (prev + 1) % REAL_TESTIMONIALS.length
                    )
                  }
                }}
                aria-label="Próximo depoimento"
                className="w-9 h-9 rounded-xl bg-[#0a0e1a] border border-slate-800/80 hover:border-cyan-500/40 text-slate-300 hover:text-cyan-400 flex items-center justify-center transition cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div
            ref={feedbacksTrackRef}
            className="flex md:grid md:grid-cols-3 gap-5 overflow-x-auto md:overflow-visible snap-x snap-mandatory [scrollbar-width:none] [&::-webkit-scrollbar]:hidden pb-1"
          >
            {REAL_TESTIMONIALS.map((item, idx) => {
              const isHighlighted = highlightedFeedbackIndex === idx
              return (
                <div
                  key={item.id}
                  className={`snap-start shrink-0 w-[85vw] max-w-[340px] md:w-auto md:max-w-none bg-[#0a0e1a] border p-6 rounded-2xl flex flex-col justify-between gap-5 transition-all duration-300 group ${
                    isHighlighted
                      ? 'border-cyan-400/70 bg-[#0d1325] shadow-lg shadow-cyan-500/15'
                      : 'border-cyan-950/90 hover:border-cyan-500/40 hover:bg-[#0d1325] hover:shadow-lg hover:shadow-cyan-500/10'
                  }`}
                >
                  <div className="space-y-3">
                    <div
                      className="flex items-center gap-1 text-amber-400"
                      aria-label="Avaliação 5 de 5 estrelas"
                    >
                      {Array.from({ length: 5 }).map((_, starIdx) => (
                        <Star key={starIdx} className="w-4 h-4 fill-amber-400 stroke-none" />
                      ))}
                    </div>
                    <p className="text-xs sm:text-[13px] text-slate-300 leading-relaxed italic">
                      &ldquo;{item.quote}&rdquo;
                    </p>
                  </div>

                  <div className="pt-4 border-t border-cyan-950/70 flex items-center justify-between">
                    <div>
                      <span className="text-xs font-bold text-white block">{item.name}</span>
                      <span className="text-[11px] text-cyan-400 font-mono">{item.meta}</span>
                    </div>
                    <Quote
                      className={`w-6 h-6 transition-colors duration-300 shrink-0 ${
                        isHighlighted
                          ? 'text-cyan-400/60'
                          : 'text-cyan-500/20 group-hover:text-cyan-400/50'
                      }`}
                    />
                  </div>
                </div>
              )
            })}
          </div>
        </section>

        {/* 10. Faixa Horizontal de Destaque — Projeto 3D Sob Medida */}
        <section aria-label="Projetos 3D sob medida">
          <div className="relative overflow-hidden bg-gradient-to-r from-cyan-950/60 via-[#0a1324] to-[#0a0e1a] border border-cyan-800/40 hover:border-cyan-500/40 rounded-2xl p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6 transition-colors">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -right-20 -top-20 w-64 h-64 rounded-full bg-cyan-500/10 blur-3xl"
            />

            <div className="relative z-10 flex flex-col sm:flex-row sm:items-center gap-4 sm:gap-5 max-w-2xl">
              <div className="w-13 h-13 sm:w-14 sm:h-14 rounded-2xl bg-cyan-500/10 border border-cyan-400/30 text-cyan-400 flex items-center justify-center shrink-0 shadow-lg shadow-cyan-500/10">
                <Cpu className="w-6 h-6 sm:w-7 sm:h-7 stroke-[1.7]" />
              </div>
              <div className="space-y-1.5">
                <span className="text-[11px] font-bold uppercase tracking-wider text-cyan-400 block">
                  Impressão Personalizada &amp; Sob Demanda
                </span>
                <h2 className="text-lg sm:text-xl font-extrabold text-white tracking-tight">
                  Tem um arquivo STL ou ideia exclusiva? Produzimos sob medida.
                </h2>
                <p className="text-xs sm:text-sm text-slate-300/90 leading-relaxed">
                  Envie sua referência ou modelo 3D para receber análise técnica de material, acabamento e prazo diretamente dos sócios da Lúmen 3D.
                </p>
              </div>
            </div>

            <div className="relative z-10 flex flex-col sm:flex-row items-stretch sm:items-center gap-3 shrink-0">
              <Link
                href="/#orcamento"
                className="btn-fx px-5 py-3 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-xs sm:text-sm inline-flex items-center justify-center gap-2 shadow-lg shadow-cyan-500/20 transition"
              >
                <span>Solicitar Orçamento 3D</span>
                <ArrowRight className="w-4 h-4" />
              </Link>

              <a
                href={customWhatsappHref}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-soft px-5 py-3 rounded-xl bg-[#050811]/90 hover:bg-slate-900 text-cyan-300 border border-cyan-800/60 hover:border-cyan-500/50 font-bold text-xs sm:text-sm inline-flex items-center justify-center gap-2 transition"
              >
                <MessageCircle className="w-4 h-4 text-cyan-400" />
                <span>WhatsApp Comercial</span>
              </a>
            </div>
          </div>
        </section>
      </main>

      {/* 11. Barra de Benefícios / Confiança (4 Colunas acima do Footer) */}
      <section
        aria-label="Diferenciais e garantias Lúmen 3D"
        className="mt-6 border-t border-slate-800/80 bg-[#070b16]/80"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-10">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {TRUST_PILLARS.map((pillar) => {
              const Icon = pillar.icon
              return (
                <div
                  key={pillar.title}
                  className="flex items-center gap-4 p-4 rounded-2xl bg-[#0a0e1a]/80 border border-slate-800/70 hover:border-cyan-900/70 transition-colors"
                >
                  <div
                    className={`w-11 h-11 rounded-xl border flex items-center justify-center shrink-0 ${pillar.accentClass}`}
                  >
                    <Icon className="w-5 h-5 stroke-[1.8]" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-xs sm:text-sm font-bold text-white leading-snug">
                      {pillar.title}
                    </h3>
                    <p className="text-[11px] sm:text-xs text-slate-400 mt-0.5 leading-snug">
                      {pillar.description}
                    </p>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      </section>
    </div>
  )
}
