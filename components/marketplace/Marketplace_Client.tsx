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
  Quote,
  RotateCcw,
  SearchX,
  ShieldCheck,
  Sparkles,
  Truck,
  X,
} from 'lucide-react'
import type { PublicProduct } from '@/lib/product_helpers'
import {
  DEFAULT_HERO_SLIDE_DURATION_SECONDS,
  HERO_BANNER_SLOTS,
  PROMO_BANNER_SLOTS,
} from '@/lib/marketplace_banners'
import {
  getCategoryIcon,
  normalizeCategoryKey,
  type MarketplaceCategory,
} from '@/lib/marketplace_categories'
import { siteConfig, whatsappLink } from '@/lib/config'
import { runViewTransition } from '@/lib/motion/view_transition'
import { MOCK_REVIEWS, type PublicReviewItem } from '@/lib/reviews/review_service'
import Star_Rating from '@/components/reviews/Star_Rating'
import Marketplace_Banner_Slot from './Marketplace_Banner_Slot'
import Marketplace_Search_Bar from './Marketplace_Search_Bar'
import Product_Card from './Product_Card'
import {
  useMarketplaceFilters,
  type AvailabilityFilter,
  type SortOption,
} from './Marketplace_Filter_Context'

export type MarketplaceProduct = PublicProduct & {
  salesCount: number
}

interface MarketplaceClientProps {
  products: MarketplaceProduct[]
  categories: MarketplaceCategory[]
  reviews?: PublicReviewItem[]
}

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

const CUSTOM_QUOTE_WHATSAPP_MESSAGE =
  'Olá! Gostaria de solicitar um orçamento de impressão 3D personalizada pela Lúmen 3D.'

type SubbarTab = 'all' | 'ready' | 'made_to_order' | 'newest' | 'best_sellers'
type OpenDropdown = 'nav_category' | 'catalog_category' | 'catalog_sort' | null

const SORT_OPTIONS: ReadonlyArray<{ value: SortOption; label: string }> = [
  { value: 'newest', label: 'Novidades (Mais Recentes)' },
  { value: 'best_sellers', label: 'Mais Vendidos' },
  { value: 'price_asc', label: 'Menor Preço' },
  { value: 'price_desc', label: 'Maior Preço' },
  { value: 'name_asc', label: 'Nome A–Z' },
]

function normalizeSearchText(text: string | null | undefined): string {
  return (text ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
}

function formatFeedbackDate(isoDate?: string | null): string | null {
  if (!isoDate || !isoDate.trim()) return null
  const parsed = new Date(isoDate)
  if (Number.isNaN(parsed.getTime())) return null
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone: 'America/Sao_Paulo',
  }).format(parsed)
}

export default function Marketplace_Client({
  products,
  categories,
  reviews = MOCK_REVIEWS,
}: MarketplaceClientProps) {
  const publicReviews = reviews.length > 0 ? reviews : MOCK_REVIEWS
  const {
    query,
    selectedCategory,
    availability,
    onlyFeatured,
    sortBy,
    hasActiveFilters,
    setQuery,
    setSelectedCategory,
    setAvailability,
    setOnlyFeatured,
    setSortBy,
    resetCatalogFilters,
    clearFilters,
    scrollToCatalog,
    scrollToCustomOrder,
  } = useMarketplaceFilters()

  // Estado único do item ativo da sub-barra (nunca dois acesos simultaneamente)
  const [activeNavTab, setActiveNavTab] = useState<SubbarTab>('all')

  // Estado único para coordenar todos os dropdowns (nunca dois abertos ao mesmo tempo)
  const [openDropdown, setOpenDropdown] = useState<OpenDropdown>(null)
  const navCatMenuRef = useRef<HTMLDivElement>(null)
  const catalogCatMenuRef = useRef<HTMLDivElement>(null)
  const catalogSortMenuRef = useRef<HTMLDivElement>(null)

  const isNavCatOpen = openDropdown === 'nav_category'
  const isCatalogCatOpen = openDropdown === 'catalog_category'
  const isCatalogSortOpen = openDropdown === 'catalog_sort'

  // Estado do carrossel Hero Banner
  const [heroIndex, setHeroIndex] = useState(0)
  const [isHeroPaused, setIsHeroPaused] = useState(false)
  const hasAnyFilledHeroArt = useMemo(
    () => HERO_BANNER_SLOTS.some((slot) => Boolean(slot.imageUrl?.trim())),
    []
  )

  // Controle de rolagem do carrossel "Produtos em destaque"
  const featuredTrackRef = useRef<HTMLDivElement>(null)
  const [hasFeaturedOverflow, setHasFeaturedOverflow] = useState(false)

  // Controle de rolagem da seção de Depoimentos
  const feedbacksTrackRef = useRef<HTMLDivElement>(null)
  const [canScrollFeedbacksLeft, setCanScrollFeedbacksLeft] = useState(false)
  const [canScrollFeedbacksRight, setCanScrollFeedbacksRight] = useState(false)

  // Fecha qualquer dropdown aberto ao clicar fora ou pressionar Escape
  useEffect(() => {
    if (!openDropdown) return
    const handlePointerDown = (e: MouseEvent) => {
      const target = e.target as Node
      const insideNavCat = navCatMenuRef.current?.contains(target) ?? false
      const insideCatalogCat = catalogCatMenuRef.current?.contains(target) ?? false
      const insideCatalogSort = catalogSortMenuRef.current?.contains(target) ?? false
      if (!insideNavCat && !insideCatalogCat && !insideCatalogSort) {
        setOpenDropdown(null)
      }
    }
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenDropdown(null)
    }
    document.addEventListener('mousedown', handlePointerDown)
    window.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('mousedown', handlePointerDown)
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [openDropdown])

  // Rotação automática do Hero respeitando o tempo individual (`durationSeconds`) de cada slide
  useEffect(() => {
    if (!hasAnyFilledHeroArt || isHeroPaused || HERO_BANNER_SLOTS.length <= 1) return
    const currentSlot = HERO_BANNER_SLOTS[heroIndex]
    const durationSeconds =
      typeof currentSlot?.durationSeconds === 'number' && currentSlot.durationSeconds > 0
        ? currentSlot.durationSeconds
        : DEFAULT_HERO_SLIDE_DURATION_SECONDS
    const timer = window.setTimeout(() => {
      setHeroIndex((prev) => (prev + 1) % HERO_BANNER_SLOTS.length)
    }, durationSeconds * 1000)
    return () => window.clearTimeout(timer)
  }, [hasAnyFilledHeroArt, isHeroPaused, heroIndex])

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

      if (onlyFeatured && !product.isFeatured) {
        return false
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
    if (sortBy === 'best_sellers') {
      sorted.sort(
        (a, b) =>
          b.salesCount - a.salesCount ||
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      )
    } else if (sortBy === 'price_asc') {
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
  }, [products, selectedCategory, availability, onlyFeatured, query, sortBy])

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
    const feedbacksEl = feedbacksTrackRef.current

    const syncAll = () => {
      if (featuredTrackRef.current) {
        const { scrollWidth, clientWidth } = featuredTrackRef.current
        setHasFeaturedOverflow(scrollWidth > clientWidth + 4)
      }
      updateTrackScrollState(
        feedbacksTrackRef.current,
        setCanScrollFeedbacksLeft,
        setCanScrollFeedbacksRight
      )
    }

    syncAll()

    const onFeedbacksScroll = () =>
      updateTrackScrollState(feedbacksEl, setCanScrollFeedbacksLeft, setCanScrollFeedbacksRight)

    feedbacksEl?.addEventListener('scroll', onFeedbacksScroll, { passive: true })
    window.addEventListener('resize', syncAll)

    return () => {
      feedbacksEl?.removeEventListener('scroll', onFeedbacksScroll)
      window.removeEventListener('resize', syncAll)
    }
  }, [featuredProducts.length, publicReviews.length, updateTrackScrollState])

  const scrollTrackBy = (el: HTMLDivElement | null, direction: 'left' | 'right') => {
    if (!el) return
    const delta = Math.max(280, Math.round(el.clientWidth * 0.75))
    el.scrollBy({
      left: direction === 'left' ? -delta : delta,
      behavior: 'smooth',
    })
  }

  const handleAdvanceFeatured = () => {
    const el = featuredTrackRef.current
    if (!el) return
    if (el.scrollLeft + el.clientWidth >= el.scrollWidth - 4) {
      el.scrollTo({ left: 0, behavior: 'smooth' })
    } else {
      scrollTrackBy(el, 'right')
    }
  }

  const averageRating = useMemo(() => {
    if (publicReviews.length === 0) return 0
    const sum = publicReviews.reduce((acc, item) => acc + item.rating, 0)
    return Math.round((sum / publicReviews.length) * 10) / 10
  }, [publicReviews])

  const formattedAverageRating = averageRating.toFixed(1).replace('.', ',')
  const hasFeedbacksOverflow = canScrollFeedbacksLeft || canScrollFeedbacksRight

  const handleSelectCategory = (categoryKey: string | null) => {
    runViewTransition(() => {
      setSelectedCategory(categoryKey)
      setOpenDropdown(null)
    })
    scrollToCatalog()
  }

  const handleSelectCatalogCategory = (categoryKey: string | null) => {
    runViewTransition(() => {
      setSelectedCategory(categoryKey)
      setOpenDropdown(null)
    })
  }

  const handleSelectCatalogSort = (sort: SortOption) => {
    runViewTransition(() => {
      setSortBy(sort)
      setOpenDropdown(null)
      if (sort === 'best_sellers') {
        setActiveNavTab('best_sellers')
      } else if (activeNavTab === 'best_sellers' || activeNavTab === 'newest') {
        setActiveNavTab(
          availability === 'ready'
            ? 'ready'
            : availability === 'mto'
              ? 'made_to_order'
              : 'all'
        )
      }
    })
  }

  const handleSubbarTodos = () => {
    setActiveNavTab('all')
    resetCatalogFilters()
    scrollToCatalog()
  }

  const handleSubbarAvailability = (mode: AvailabilityFilter) => {
    const nextMode = availability === mode ? 'all' : mode
    setAvailability(nextMode)
    setActiveNavTab(
      nextMode === 'ready' ? 'ready' : nextMode === 'mto' ? 'made_to_order' : 'all'
    )
    scrollToCatalog()
  }

  const handleSubbarSort = (sort: 'newest' | 'best_sellers') => {
    runViewTransition(() => {
      setActiveNavTab(sort)
      setSortBy(sort)
    })
    scrollToCatalog()
  }

  const handleClearAllFilters = () => {
    setActiveNavTab('all')
    setOpenDropdown(null)
    clearFilters()
  }

  const activeSortLabel =
    SORT_OPTIONS.find((option) => option.value === sortBy)?.label ?? 'Novidades (Mais Recentes)'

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
    if (onlyFeatured) {
      return 'Peças em Destaque'
    }
    if (availability === 'ready') {
      return 'Peças a Pronta Entrega'
    }
    if (availability === 'mto') {
      return 'Produção Sob Encomenda'
    }
    if (sortBy === 'best_sellers') {
      return 'Mais Vendidos'
    }
    return 'Explorar Catálogo'
  }, [activeCategoryObj, query, onlyFeatured, availability, sortBy])

  const customWhatsappHref = whatsappLink(
    siteConfig.whatsapp.comercial.number,
    CUSTOM_QUOTE_WHATSAPP_MESSAGE
  )

  return (
    <div className="flex-1 flex flex-col w-full overflow-x-clip">
      {/* Fallback de busca visível no mobile logo abaixo do Header */}
      <div className="md:hidden bg-[#070b16]/95 border-b border-slate-800/70 px-4 py-2.5">
        <Marketplace_Search_Bar />
      </div>

      {/* Sub-barra de Navegação do Marketplace */}
      <div className="bg-[#070b16]/90 border-b border-slate-800/70 backdrop-blur-md relative z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-12 flex items-center gap-3">
          {/* Botão pill "Todas as Categorias" + Dropdown */}
          <div ref={navCatMenuRef} className="relative shrink-0">
            <button
              type="button"
              onClick={() =>
                setOpenDropdown((prev) => (prev === 'nav_category' ? null : 'nav_category'))
              }
              aria-expanded={isNavCatOpen}
              aria-haspopup="menu"
              className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-bold border transition cursor-pointer ${
                isNavCatOpen || selectedCategory
                  ? 'bg-cyan-500/15 text-cyan-300 border-cyan-500/50 shadow-sm shadow-cyan-500/10'
                  : 'bg-[#0a0e1a] hover:bg-slate-900 text-slate-200 border-slate-800/90 hover:border-cyan-500/50'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
              <span className="whitespace-nowrap">
                {activeCategoryObj ? activeCategoryObj.label : 'Todas as Categorias'}
              </span>
              <ChevronDown
                className={`w-3.5 h-3.5 text-slate-400 transition-transform duration-200 ${
                  isNavCatOpen ? 'rotate-180 text-cyan-400' : ''
                }`}
              />
            </button>

            {isNavCatOpen && (
              <div
                role="menu"
                aria-label="Categorias do Marketplace"
                className="absolute left-0 top-full mt-2 w-64 sm:w-72 max-h-96 overflow-y-auto rounded-2xl bg-[#0a0e1a] border border-slate-800/90 shadow-2xl shadow-black/80 p-2 z-50 space-y-1"
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => handleSelectCategory(null)}
                  className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl text-xs font-bold transition text-left cursor-pointer ${
                    selectedCategory === null
                      ? 'bg-cyan-500/15 text-cyan-300 border border-cyan-500/40'
                      : 'text-slate-300 hover:bg-slate-800/60 hover:text-white border border-transparent'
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
                          className={`w-full flex items-center justify-between gap-3 px-3 py-2 rounded-xl text-xs font-semibold transition text-left cursor-pointer ${
                            isActive
                              ? 'bg-cyan-500/15 text-cyan-300 border border-cyan-500/40'
                              : 'text-slate-300 hover:bg-slate-800/60 hover:text-white border border-transparent'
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

          {/* Atalhos de filtros com controle exclusivo de item ativo */}
          <nav
            aria-label="Filtros rápidos do Marketplace"
            className="flex items-center gap-1 sm:gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden min-w-0 flex-1 py-1"
          >
            <button
              type="button"
              onClick={handleSubbarTodos}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold transition whitespace-nowrap shrink-0 cursor-pointer ${
                activeNavTab === 'all'
                  ? 'text-cyan-300 bg-cyan-950/50 border border-cyan-500/35'
                  : 'text-slate-300 hover:text-cyan-300 hover:bg-slate-900/70 border border-transparent'
              }`}
            >
              Todos
            </button>

            <button
              type="button"
              onClick={() => handleSubbarAvailability('ready')}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold transition whitespace-nowrap shrink-0 cursor-pointer ${
                activeNavTab === 'ready'
                  ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/35'
                  : 'text-slate-300 hover:text-emerald-300 hover:bg-slate-900/70 border border-transparent'
              }`}
            >
              Pronta Entrega
            </button>

            <button
              type="button"
              onClick={() => handleSubbarAvailability('mto')}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold transition whitespace-nowrap shrink-0 cursor-pointer ${
                activeNavTab === 'made_to_order'
                  ? 'bg-amber-500/15 text-amber-300 border border-amber-500/35'
                  : 'text-slate-300 hover:text-amber-300 hover:bg-slate-900/70 border border-transparent'
              }`}
            >
              Sob Encomenda
            </button>

            <button
              type="button"
              onClick={() => handleSubbarSort('newest')}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold transition whitespace-nowrap shrink-0 cursor-pointer ${
                activeNavTab === 'newest'
                  ? 'text-cyan-300 bg-cyan-950/50 border border-cyan-500/35'
                  : 'text-slate-300 hover:text-cyan-300 hover:bg-slate-900/70 border border-transparent'
              }`}
            >
              Novidades
            </button>

            <button
              type="button"
              onClick={() => handleSubbarSort('best_sellers')}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold transition whitespace-nowrap shrink-0 cursor-pointer ${
                activeNavTab === 'best_sellers'
                  ? 'text-cyan-300 bg-cyan-950/50 border border-cyan-500/35'
                  : 'text-slate-300 hover:text-cyan-300 hover:bg-slate-900/70 border border-transparent'
              }`}
            >
              Mais Vendidos
            </button>

            <button
              type="button"
              onClick={scrollToCustomOrder}
              className="btn-soft ml-auto px-3 py-1.5 rounded-full text-xs font-bold text-cyan-400 hover:text-cyan-300 bg-cyan-950/30 hover:bg-cyan-950/60 border border-cyan-900/50 transition whitespace-nowrap shrink-0 cursor-pointer"
            >
              Projeto Sob Medida
            </button>
          </nav>
        </div>
      </div>

      {/* Conteúdo Principal da Vitrine */}
      <main className="max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-12 sm:space-y-14">
        {/* 1. Hero Banner (Slots Reservados para Arte) */}
        <section aria-label="Destaques principais" data-scroll-stage className="hero-in">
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
                    sizes="100vw"
                    allowAnimatedMedia
                    isActive={isActive}
                    className="rounded-2xl sm:rounded-3xl"
                  />
                </div>
              )
            })}

            {HERO_BANNER_SLOTS.length > 1 && (
              <>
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

                <button
                  type="button"
                  onClick={() => setHeroIndex((prev) => (prev + 1) % HERO_BANNER_SLOTS.length)}
                  aria-label="Próximo slide"
                  className="absolute right-3 sm:right-4 top-1/2 -translate-y-1/2 z-20 w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-[#050811]/80 hover:bg-cyan-950/90 border border-slate-800/90 hover:border-cyan-500/50 text-slate-300 hover:text-cyan-300 backdrop-blur-md flex items-center justify-center transition cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4 sm:w-5 sm:h-5" />
                </button>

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

        {/* 2. Faixa Circular de Categorias Dinâmicas (sem bolinhas de contagem) */}
        {categories.length > 0 && (
          <section aria-label="Navegar por categorias" className="hero-in hero-in-2">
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
                      className="hover-btn-bounce group flex flex-col items-center gap-2.5 w-[76px] sm:w-[88px] shrink-0 cursor-pointer focus-visible:outline-none"
                    >
                      <div
                        className={`w-16 h-16 sm:w-[72px] sm:h-[72px] rounded-full bg-[#0a0e1a] border flex items-center justify-center transition-all duration-300 ${
                          isActive
                            ? 'border-cyan-400 bg-cyan-950/50 text-cyan-300 shadow-[0_0_24px_-4px_rgba(34,211,238,0.4)] ring-2 ring-cyan-400/20 -translate-y-0.5'
                            : 'border-cyan-950/80 text-slate-300 group-hover:border-cyan-500/50 group-hover:text-cyan-300 group-hover:bg-[#0d1424] group-hover:shadow-lg group-hover:shadow-cyan-500/10 group-hover:-translate-y-0.5'
                        }`}
                      >
                        <Icon className="w-6 h-6 sm:w-7 sm:h-7 stroke-[1.6]" />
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
                  className="hover-btn-bounce group flex flex-col items-center gap-2.5 w-[76px] sm:w-[88px] shrink-0 cursor-pointer focus-visible:outline-none"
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

        {/* 3. Seção "Destaques para Você" (Carrossel Horizontal) */}
        {featuredProducts.length > 0 && (
          <section id="destaques-marketplace" data-reveal data-scroll-stage className="scroll-mt-24 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div>
                <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-cyan-400 mb-1">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Seleção Lúmen 3D</span>
                </div>
                <h2 className="text-xl sm:text-2xl font-extrabold text-white tracking-tight">
                  Produtos em destaque
                </h2>
                <p className="text-xs sm:text-sm text-slate-400 mt-0.5">
                  Produtos selecionados e lançamentos recentes com acabamento de precisão.
                </p>
              </div>

              <div className="flex items-center justify-end">
                <button
                  type="button"
                  onClick={scrollToCatalog}
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-cyan-400 hover:text-cyan-300 transition cursor-pointer group"
                >
                  <span>Ver catálogo completo</span>
                  <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
                </button>
              </div>
            </div>

            <div className="relative">
              <div
                ref={featuredTrackRef}
                className="flex gap-5 overflow-x-auto snap-x snap-mandatory scroll-smooth [scrollbar-width:none] [&::-webkit-scrollbar]:hidden pt-3 pb-5 -mt-3 -mb-3 px-2 -mx-2"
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

              {hasFeaturedOverflow && (
                <button
                  type="button"
                  onClick={handleAdvanceFeatured}
                  aria-label="Avançar produtos em destaque"
                  className="btn-soft absolute -right-2 sm:-right-4 top-1/2 -translate-y-1/2 z-20 w-10 h-10 rounded-full bg-[#0a0e1a]/90 border border-slate-700/80 hover:border-cyan-500/60 text-slate-200 hover:text-cyan-400 shadow-lg shadow-black/50 backdrop-blur-md flex items-center justify-center transition cursor-pointer"
                >
                  <ChevronRight className="w-5 h-5" />
                </button>
              )}
            </div>
          </section>
        )}

        {/* 4. Grid de 3 Banners Promocionais (Slots Reservados para Arte) */}
        <section aria-label="Banners promocionais" data-reveal>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {PROMO_BANNER_SLOTS.map((slot, index) => (
              <div
                key={slot.id}
                data-reveal
                data-reveal-delay={index * 120}
                className="lift transition-transform duration-300 aspect-[16/9] rounded-2xl overflow-hidden"
              >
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

        {/* 5. Seção de Prova Social */}
        <section aria-label="Depoimentos de clientes" data-reveal data-scroll-stage className="space-y-6 pt-2">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-cyan-400 block mb-1">
                Feedbacks dos clientes
              </span>
              <h2 className="text-xl sm:text-2xl font-extrabold text-white tracking-tight">
                Avaliado por Quem Já Imprimiu Conosco
              </h2>
              <p className="text-xs sm:text-sm text-slate-400 mt-0.5">
                Depoimentos reais de clientes que adquiriram nossos produtos.
              </p>
            </div>

            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-xs bg-[#0a0e1a] border border-cyan-950/90 w-fit shrink-0">
             <span className="font-semibold text-slate-400">Avaliação Média:</span>
             <span className="text-xs sm:text-sm font-extrabold text-white tabular-nums">
                {formattedAverageRating}/5{' '}
             </span>
             <Star_Rating value={averageRating} size="sm" />
            </div>
          </div>

          <div className="relative">
            <div
              ref={feedbacksTrackRef}
              className="flex gap-6 overflow-x-auto scroll-smooth snap-x snap-mandatory [scrollbar-width:none] [&::-webkit-scrollbar]:hidden pt-3 pb-5 -mt-3 -mb-3 px-2 -mx-2"
            >
              {publicReviews.map((item) => {
                const avatarUrl = item.authorAvatarUrl?.trim() || null
                const authorInitial = item.authorName.trim().charAt(0).toUpperCase() || 'L'
                const reviewDate = formatFeedbackDate(item.createdAt)

                return (
                  <div
                    key={item.id}
                    className="lift w-full md:w-[calc((100%-1.5rem)/2)] lg:w-[calc((100%-3rem)/3)] shrink-0 snap-start bg-[#0a0e1a] border border-cyan-950/90 hover:border-cyan-500/40 hover:bg-[#0d1325] hover:shadow-lg hover:shadow-cyan-500/10 p-6 rounded-2xl flex flex-col justify-between gap-5 transition-all duration-300 group"
                  >
                    <div className="space-y-3">
                      <Star_Rating value={item.rating} size="sm" />
                      <p className="text-xs sm:text-[13px] text-slate-300 leading-relaxed italic">
                        &ldquo;{item.comment}&rdquo;
                      </p>
                      {(item.productTitle || reviewDate) && (
                        <div className="pt-0.5 flex items-center gap-1.5 text-[11px] min-w-0">
                          {item.productTitle && (
                            <div className="min-w-0">
                              {item.productSlug ? (
                                <Link
                                  href={`/marketplace/${item.productSlug}`}
                                  className="font-semibold text-cyan-400/90 hover:text-cyan-300 transition truncate block"
                                >
                                  Produto: {item.productTitle}
                                </Link>
                              ) : (
                                <span className="font-semibold text-slate-400 truncate block">
                                  Produto: {item.productTitle}
                                </span>
                              )}
                            </div>
                          )}

                          {item.productTitle && reviewDate && (
                            <span aria-hidden="true" className="text-slate-600 shrink-0">
                              •
                            </span>
                          )}

                          {reviewDate && (
                            <span className="text-slate-500 tabular-nums shrink-0">
                              {reviewDate}
                            </span>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="pt-4 border-t border-cyan-950/70 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-10 h-10 rounded-full shrink-0 overflow-hidden border border-slate-700/80 bg-[#050811]">
                          {avatarUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={avatarUrl}
                              alt={item.authorName}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <div
                              aria-hidden="true"
                              className="w-full h-full bg-cyan-950/60 text-cyan-300 font-bold text-sm flex items-center justify-center uppercase"
                            >
                              {authorInitial}
                            </div>
                          )}
                        </div>

                        <div className="min-w-0">
                          <span className="text-xs font-bold text-white block truncate">
                            {item.authorName}
                          </span>
                          <span className="text-[11px] text-cyan-400 font-mono block truncate">
                            {item.authorLocation}
                          </span>
                        </div>
                      </div>
                      <Quote className="w-6 h-6 text-cyan-500/20 group-hover:text-cyan-400/50 transition-colors duration-300 shrink-0" />
                    </div>
                  </div>
                )
              })}
            </div>

            {hasFeedbacksOverflow && (
              <>
                <button
                  type="button"
                  onClick={() => scrollTrackBy(feedbacksTrackRef.current, 'left')}
                  disabled={!canScrollFeedbacksLeft}
                  aria-label="Ver feedbacks anteriores"
                  className="btn-soft absolute -left-2 sm:-left-4 top-1/2 -translate-y-1/2 z-20 w-10 h-10 rounded-full bg-[#0a0e1a]/90 border border-slate-700/80 hover:border-cyan-500/60 text-slate-200 hover:text-cyan-400 shadow-lg shadow-black/50 backdrop-blur-md flex items-center justify-center transition cursor-pointer disabled:opacity-30 disabled:pointer-events-none"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>

                <button
                  type="button"
                  onClick={() => scrollTrackBy(feedbacksTrackRef.current, 'right')}
                  disabled={!canScrollFeedbacksRight}
                  aria-label="Ver próximos feedbacks"
                  className="btn-soft absolute -right-2 sm:-right-4 top-1/2 -translate-y-1/2 z-20 w-10 h-10 rounded-full bg-[#0a0e1a]/90 border border-slate-700/80 hover:border-cyan-500/60 text-slate-200 hover:text-cyan-400 shadow-lg shadow-black/50 backdrop-blur-md flex items-center justify-center transition cursor-pointer disabled:opacity-30 disabled:pointer-events-none"
                >
                  <ChevronRight className="w-5 h-5" />
                </button>
              </>
            )}
          </div>
        </section>

        {/* 6. Faixa Horizontal de Destaque — Projeto 3D Sob Medida */}
        <section
          id="projeto-sob-medida"
          aria-label="Projetos 3D sob medida"
          data-reveal
          data-scroll-stage
          className="scroll-mt-24"
        >
          <div className="relative overflow-hidden bg-gradient-to-r from-cyan-950/60 via-[#0a1324] to-[#0a0e1a] border border-cyan-800/40 hover:border-cyan-500/40 rounded-2xl p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6 transition-colors">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -right-20 -top-20 w-64 h-64 rounded-full bg-cyan-500/10 blur-3xl"
            />

            <div className="relative z-10 flex flex-col sm:flex-row sm:items-center gap-4 sm:gap-5 max-w-2xl">
              <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-cyan-500/10 border border-cyan-400/30 text-cyan-400 flex items-center justify-center shrink-0 shadow-lg shadow-cyan-500/10">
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
                  Envie sua referência ou modelo 3D para receber análise técnica de material, acabamento e prazo diretamente da nossa equipe comercial.
                </p>
              </div>
            </div>

            <div className="relative z-10 flex items-stretch sm:items-center shrink-0">
              <a
                href={customWhatsappHref}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-fx w-full sm:w-auto px-6 py-3 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-xs sm:text-sm inline-flex items-center justify-center gap-2 shadow-lg shadow-cyan-500/20 transition"
              >
                <span>Solicitar Orçamento</span>
                <ArrowRight className="w-4 h-4" />
              </a>
            </div>
          </div>
        </section>

        {/* 7. Barra de Benefícios / Confiança (4 Colunas) */}
        <section aria-label="Diferenciais e garantias Lúmen 3D">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {TRUST_PILLARS.map((pillar, index) => {
              const Icon = pillar.icon
              return (
                <div
                  key={pillar.title}
                  data-reveal
                  data-reveal-delay={index * 100}
                  className="hover-box-sway flex items-center gap-4 p-4 rounded-2xl bg-[#0a0e1a]/80 border border-slate-800/70 hover:border-cyan-900/70 transition-colors"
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
        </section>

        {/* 8. Catálogo Completo Filtrável ("Explorar Catálogo" — Último bloco antes do Footer) */}
        <section id="catalogo-marketplace" className="scroll-mt-24 space-y-6 pb-6">
          <div className="relative z-20 bg-[#0a0e1a]/80 border border-slate-800/80 rounded-2xl p-4 sm:p-5 space-y-4">
            {/* Linha superior: Título dinâmico + Contador + Seletor de Categoria + Ordenação */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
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

              <div className="flex flex-wrap items-center gap-3">
                {/* Dropdown customizado de Categoria */}
                {categories.length > 0 && (
                  <div ref={catalogCatMenuRef} className="relative flex items-center gap-2">
                    <span className="text-xs font-medium text-slate-400 shrink-0">Categoria:</span>
                    <button
                      type="button"
                      onClick={() =>
                        setOpenDropdown((prev) =>
                          prev === 'catalog_category' ? null : 'catalog_category'
                        )
                      }
                      aria-expanded={isCatalogCatOpen}
                      aria-haspopup="menu"
                      className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-bold border transition cursor-pointer ${
                        isCatalogCatOpen || selectedCategory
                          ? 'bg-cyan-500/15 text-cyan-300 border-cyan-500/50 shadow-sm shadow-cyan-500/10'
                          : 'bg-[#0a0e1a] hover:bg-slate-900 text-slate-200 border-slate-800/90 hover:border-cyan-500/50'
                      }`}
                    >
                      <LayoutGrid className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                      <span className="whitespace-nowrap">
                        {activeCategoryObj ? activeCategoryObj.label : 'Todas as Categorias'}
                      </span>
                      <ChevronDown
                        className={`w-3.5 h-3.5 text-slate-400 transition-transform duration-200 ${
                          isCatalogCatOpen ? 'rotate-180 text-cyan-400' : ''
                        }`}
                      />
                    </button>

                    {isCatalogCatOpen && (
                      <div
                        role="menu"
                        aria-label="Filtrar catálogo por categoria"
                        className="absolute left-0 sm:left-auto sm:right-0 top-full mt-2 w-64 sm:w-72 max-h-80 overflow-y-auto rounded-2xl bg-[#0a0e1a] border border-slate-800/90 shadow-2xl shadow-black/80 p-2 z-30 space-y-1"
                      >
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => handleSelectCatalogCategory(null)}
                          className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl text-xs font-bold transition text-left cursor-pointer ${
                            selectedCategory === null
                              ? 'bg-cyan-500/15 text-cyan-300 border border-cyan-500/40'
                              : 'text-slate-300 hover:bg-slate-800/60 hover:text-white border border-transparent'
                          }`}
                        >
                          <span className="inline-flex items-center gap-2.5">
                            <LayoutGrid className="w-4 h-4 text-cyan-400 shrink-0" />
                            <span>Todas as Categorias</span>
                          </span>
                          <span className="inline-flex items-center gap-1.5 shrink-0">
                            {selectedCategory === null && (
                              <Check className="w-3.5 h-3.5 text-cyan-400" />
                            )}
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-[#050811] text-slate-400 border border-slate-800">
                              {products.length}
                            </span>
                          </span>
                        </button>

                        <div className="h-px bg-slate-800/80 my-1" />

                        {categories.map((cat) => {
                          const Icon = getCategoryIcon(cat.iconKey)
                          const isActive = selectedCategory === cat.key
                          return (
                            <button
                              key={cat.key}
                              type="button"
                              role="menuitem"
                              onClick={() => handleSelectCatalogCategory(cat.key)}
                              className={`w-full flex items-center justify-between gap-3 px-3 py-2 rounded-xl text-xs font-semibold transition text-left cursor-pointer ${
                                isActive
                                  ? 'bg-cyan-500/15 text-cyan-300 border border-cyan-500/40'
                                  : 'text-slate-300 hover:bg-slate-800/60 hover:text-white border border-transparent'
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
                      </div>
                    )}
                  </div>
                )}

                {/* Dropdown customizado de Ordenação */}
                <div ref={catalogSortMenuRef} className="relative flex items-center gap-2">
                  <span className="text-xs font-medium text-slate-400 shrink-0">Ordenar:</span>
                  <button
                    type="button"
                    onClick={() =>
                      setOpenDropdown((prev) =>
                        prev === 'catalog_sort' ? null : 'catalog_sort'
                      )
                    }
                    aria-expanded={isCatalogSortOpen}
                    aria-haspopup="menu"
                    className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-bold border transition cursor-pointer ${
                      isCatalogSortOpen || sortBy !== 'newest'
                        ? 'bg-cyan-500/15 text-cyan-300 border-cyan-500/50 shadow-sm shadow-cyan-500/10'
                        : 'bg-[#0a0e1a] hover:bg-slate-900 text-slate-200 border-slate-800/90 hover:border-cyan-500/50'
                    }`}
                  >
                    <ArrowUpDown className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                    <span className="whitespace-nowrap">{activeSortLabel}</span>
                    <ChevronDown
                      className={`w-3.5 h-3.5 text-slate-400 transition-transform duration-200 ${
                        isCatalogSortOpen ? 'rotate-180 text-cyan-400' : ''
                      }`}
                    />
                  </button>

                  {isCatalogSortOpen && (
                    <div
                      role="menu"
                      aria-label="Ordenar produtos do catálogo"
                      className="absolute right-0 top-full mt-2 w-60 sm:w-64 rounded-2xl bg-[#0a0e1a] border border-slate-800/90 shadow-2xl shadow-black/80 p-2 z-30 space-y-1"
                    >
                      {SORT_OPTIONS.map((option) => {
                        const isActive = sortBy === option.value
                        return (
                          <button
                            key={option.value}
                            type="button"
                            role="menuitem"
                            onClick={() => handleSelectCatalogSort(option.value)}
                            className={`w-full flex items-center justify-between gap-3 px-3 py-2 rounded-xl text-xs font-semibold transition text-left cursor-pointer ${
                              isActive
                                ? 'bg-cyan-500/15 text-cyan-300 border border-cyan-500/40'
                                : 'text-slate-300 hover:bg-slate-800/60 hover:text-white border border-transparent'
                            }`}
                          >
                            <span className="truncate">{option.label}</span>
                            {isActive && <Check className="w-3.5 h-3.5 text-cyan-400 shrink-0" />}
                          </button>
                        )
                      })}
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Linha inferior: Chips de modalidade + Apenas Destaques + Busca ativa + Limpar filtros */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-800/70">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setAvailability('all')
                    if (activeNavTab === 'ready' || activeNavTab === 'made_to_order') {
                      setActiveNavTab('all')
                    }
                  }}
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
                  onClick={() => {
                    const nextMode = availability === 'ready' ? 'all' : 'ready'
                    setAvailability(nextMode)
                    setActiveNavTab(nextMode === 'ready' ? 'ready' : 'all')
                  }}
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
                  onClick={() => {
                    const nextMode = availability === 'mto' ? 'all' : 'mto'
                    setAvailability(nextMode)
                    setActiveNavTab(nextMode === 'mto' ? 'made_to_order' : 'all')
                  }}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-bold border inline-flex items-center gap-1.5 transition cursor-pointer ${
                    availability === 'mto'
                      ? 'bg-amber-500/20 text-amber-300 border-amber-500/50'
                      : 'bg-[#050811] text-slate-300 border-slate-800 hover:border-amber-500/40 hover:text-amber-300'
                  }`}
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
                  <span>Sob Encomenda</span>
                </button>

                <button
                  type="button"
                  onClick={() => setOnlyFeatured(!onlyFeatured)}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-bold border inline-flex items-center gap-1.5 transition cursor-pointer ${
                    onlyFeatured
                      ? 'bg-cyan-500/20 text-cyan-300 border-cyan-400/60 shadow-sm shadow-cyan-500/15'
                      : 'bg-[#050811] text-slate-300 border-slate-800 hover:border-cyan-500/40 hover:text-cyan-300'
                  }`}
                >
                  <Sparkles className="w-3.5 h-3.5 text-cyan-400" />
                  <span>Apenas Destaques</span>
                </button>

                {query.trim().length > 0 && (
                  <button
                    type="button"
                    onClick={() => setQuery('')}
                    title="Remover termo de busca"
                    className="px-3 py-1.5 rounded-full text-xs font-bold bg-slate-900 text-slate-200 border border-slate-700 hover:border-cyan-500/40 inline-flex items-center gap-1.5 transition cursor-pointer"
                  >
                    <span className="max-w-[180px] truncate">
                      Busca: &ldquo;{query.trim()}&rdquo;
                    </span>
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={handleClearAllFilters}
                  className="btn-soft inline-flex items-center gap-1.5 text-xs font-bold text-cyan-400 hover:text-cyan-300 px-3 py-1.5 rounded-xl bg-cyan-950/30 hover:bg-cyan-950/50 border border-cyan-900/50 transition cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Limpar filtros</span>
                </button>
              )}
            </div>
          </div>

          {/* Grid ou Estado Vazio */}
          <div data-reveal>
            {products.length === 0 ? (
              <div className="bg-[#0a0e1a] border border-slate-800/80 rounded-2xl p-12 text-center space-y-4">
                <p className="text-slate-300 font-semibold text-sm">
                  Nenhum produto cadastrado no catálogo no momento.
                </p>
                <p className="text-xs text-slate-500 max-w-md mx-auto">
                  Já tem um modelo 3D em mente ou arquivo STL pronto? Solicite a produção sob medida diretamente com nossa equipe.
                </p>
                <div className="pt-2">
                  <a
                    href={customWhatsappHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn-fx inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-xs transition"
                  >
                    <span>Solicitar Projeto Sob Medida</span>
                    <ArrowRight className="w-4 h-4" />
                  </a>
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
                    onClick={handleClearAllFilters}
                    className="btn-fx inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-xs transition cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Limpar filtros</span>
                  </button>
                  <a
                    href={customWhatsappHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn-soft inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#050811] hover:bg-slate-900 text-cyan-300 border border-cyan-900/60 hover:border-cyan-500/40 font-bold text-xs transition"
                  >
                    <span>Encomendar peça personalizada</span>
                  </a>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                {filteredProducts.map((product, index) => (
                  <Product_Card key={product.id} product={product} priority={index < 4} />
                ))}
              </div>
            )}
          </div>
        </section>
      </main>
    </div>
  )
}
