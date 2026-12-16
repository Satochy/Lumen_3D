'use client'

import {
  Suspense,
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { useSearchParams } from 'next/navigation'
import { normalizeCategoryKey } from '@/lib/marketplace_categories'

export type AvailabilityFilter = 'all' | 'ready' | 'mto'
export type SortOption = 'newest' | 'best_sellers' | 'price_asc' | 'price_desc' | 'name_asc'

interface MarketplaceFilterContextValue {
  query: string
  selectedCategory: string | null
  availability: AvailabilityFilter
  onlyFeatured: boolean
  sortBy: SortOption
  hasActiveFilters: boolean
  setQuery: (value: string) => void
  setSelectedCategory: (categoryKey: string | null) => void
  setAvailability: (mode: AvailabilityFilter) => void
  setOnlyFeatured: (value: boolean) => void
  setSortBy: (sort: SortOption) => void
  resetCatalogFilters: () => void
  clearFilters: () => void
  scrollToCatalog: () => void
  scrollToFeatured: () => void
  scrollToCustomOrder: () => void
}

const MarketplaceFilterContext = createContext<MarketplaceFilterContextValue | undefined>(undefined)

function parseAvailabilityParam(raw: string | null): AvailabilityFilter {
  if (raw === 'pronta-entrega' || raw === 'ready') return 'ready'
  if (raw === 'sob-encomenda' || raw === 'mto' || raw === 'made_to_order') return 'mto'
  return 'all'
}

function serializeAvailabilityParam(mode: AvailabilityFilter): string | null {
  if (mode === 'ready') return 'pronta-entrega'
  if (mode === 'mto') return 'sob-encomenda'
  return null
}

function parseSortParam(raw: string | null): SortOption {
  if (
    raw === 'newest' ||
    raw === 'best_sellers' ||
    raw === 'price_asc' ||
    raw === 'price_desc' ||
    raw === 'name_asc'
  ) {
    return raw
  }
  return 'newest'
}

function SearchParamsSyncer({
  onExternalParamsChange,
  lastInternalSearchRef,
}: {
  onExternalParamsChange: (params: URLSearchParams) => void
  lastInternalSearchRef: React.RefObject<string | null>
}) {
  const searchParams = useSearchParams()

  useEffect(() => {
    const current = searchParams.toString()
    if (lastInternalSearchRef.current !== null && current === lastInternalSearchRef.current) {
      return
    }
    lastInternalSearchRef.current = current
    onExternalParamsChange(new URLSearchParams(current))
  }, [searchParams, onExternalParamsChange, lastInternalSearchRef])

  return null
}

export default function Marketplace_Filter_Provider({ children }: { children: React.ReactNode }) {
  const [query, setQueryState] = useState('')
  const [selectedCategory, setSelectedCategoryState] = useState<string | null>(null)
  const [availability, setAvailabilityState] = useState<AvailabilityFilter>('all')
  const [onlyFeatured, setOnlyFeaturedState] = useState(false)
  const [sortBy, setSortByState] = useState<SortOption>('newest')
  const lastInternalSearchRef = useRef<string | null>(null)

  const syncUrl = useCallback(
    (next: {
      query: string
      selectedCategory: string | null
      availability: AvailabilityFilter
      onlyFeatured: boolean
      sortBy: SortOption
    }) => {
      if (typeof window === 'undefined') return
      const params = new URLSearchParams(window.location.search)

      const trimmedQuery = next.query.trim()
      if (trimmedQuery) {
        params.set('q', trimmedQuery)
      } else {
        params.delete('q')
      }

      if (next.selectedCategory) {
        params.set('category', next.selectedCategory)
      } else {
        params.delete('category')
      }

      const modeParam = serializeAvailabilityParam(next.availability)
      if (modeParam) {
        params.set('mode', modeParam)
      } else {
        params.delete('mode')
      }

      if (next.onlyFeatured) {
        params.set('featured', '1')
      } else {
        params.delete('featured')
      }

      if (next.sortBy !== 'newest') {
        params.set('sort', next.sortBy)
      } else {
        params.delete('sort')
      }

      const queryString = params.toString()
      lastInternalSearchRef.current = queryString
      const nextUrl = queryString
        ? `${window.location.pathname}?${queryString}${window.location.hash}`
        : `${window.location.pathname}${window.location.hash}`

      window.history.replaceState(window.history.state, '', nextUrl)
    },
    []
  )

  const applyExternalParams = useCallback((params: URLSearchParams) => {
    const urlQuery = params.get('q') ?? ''
    const rawCat = params.get('category')
    const urlCategory = rawCat && rawCat.trim() ? normalizeCategoryKey(rawCat) : null
    const urlAvailability = parseAvailabilityParam(params.get('mode'))
    const urlFeatured = params.get('featured') === '1' || params.get('featured') === 'true'
    const urlSort = parseSortParam(params.get('sort'))

    setQueryState(urlQuery)
    setSelectedCategoryState(urlCategory)
    setAvailabilityState(urlAvailability)
    setOnlyFeaturedState(urlFeatured)
    setSortByState(urlSort)
  }, [])

  useEffect(() => {
    const handlePopState = () => {
      const params = new URLSearchParams(window.location.search)
      lastInternalSearchRef.current = params.toString()
      applyExternalParams(params)
    }
    window.addEventListener('popstate', handlePopState)
    return () => window.removeEventListener('popstate', handlePopState)
  }, [applyExternalParams])

  const setQuery = useCallback(
    (value: string) => {
      setQueryState(value)
      syncUrl({ query: value, selectedCategory, availability, onlyFeatured, sortBy })
    },
    [selectedCategory, availability, onlyFeatured, sortBy, syncUrl]
  )

  const setSelectedCategory = useCallback(
    (categoryKey: string | null) => {
      const normalized = categoryKey ? normalizeCategoryKey(categoryKey) : null
      setSelectedCategoryState(normalized)
      syncUrl({ query, selectedCategory: normalized, availability, onlyFeatured, sortBy })
    },
    [query, availability, onlyFeatured, sortBy, syncUrl]
  )

  const setAvailability = useCallback(
    (mode: AvailabilityFilter) => {
      setAvailabilityState(mode)
      syncUrl({ query, selectedCategory, availability: mode, onlyFeatured, sortBy })
    },
    [query, selectedCategory, onlyFeatured, sortBy, syncUrl]
  )

  const setOnlyFeatured = useCallback(
    (value: boolean) => {
      setOnlyFeaturedState(value)
      syncUrl({ query, selectedCategory, availability, onlyFeatured: value, sortBy })
    },
    [query, selectedCategory, availability, sortBy, syncUrl]
  )

  const setSortBy = useCallback(
    (sort: SortOption) => {
      setSortByState(sort)
      syncUrl({ query, selectedCategory, availability, onlyFeatured, sortBy: sort })
    },
    [query, selectedCategory, availability, onlyFeatured, syncUrl]
  )

  const resetCatalogFilters = useCallback(() => {
    setSelectedCategoryState(null)
    setAvailabilityState('all')
    setOnlyFeaturedState(false)
    syncUrl({
      query,
      selectedCategory: null,
      availability: 'all',
      onlyFeatured: false,
      sortBy,
    })
  }, [query, sortBy, syncUrl])

  const clearFilters = useCallback(() => {
    setQueryState('')
    setSelectedCategoryState(null)
    setAvailabilityState('all')
    setOnlyFeaturedState(false)
    setSortByState('newest')
    syncUrl({
      query: '',
      selectedCategory: null,
      availability: 'all',
      onlyFeatured: false,
      sortBy: 'newest',
    })
  }, [syncUrl])

  const scrollToCatalog = useCallback(() => {
    if (typeof document === 'undefined') return
    const el = document.getElementById('catalogo-marketplace')
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }
  }, [])

  const scrollToFeatured = useCallback(() => {
    if (typeof document === 'undefined') return
    const el = document.getElementById('destaques-marketplace')
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }
  }, [])

  const scrollToCustomOrder = useCallback(() => {
    if (typeof document === 'undefined') return
    const el = document.getElementById('projeto-sob-medida')
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }
  }, [])

  const hasActiveFilters =
    query.trim().length > 0 ||
    selectedCategory !== null ||
    availability !== 'all' ||
    onlyFeatured ||
    sortBy !== 'newest'

  const value = useMemo<MarketplaceFilterContextValue>(
    () => ({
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
      scrollToFeatured,
      scrollToCustomOrder,
    }),
    [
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
      scrollToFeatured,
      scrollToCustomOrder,
    ]
  )

  return (
    <MarketplaceFilterContext.Provider value={value}>
      <Suspense fallback={null}>
        <SearchParamsSyncer
          onExternalParamsChange={applyExternalParams}
          lastInternalSearchRef={lastInternalSearchRef}
        />
      </Suspense>
      {children}
    </MarketplaceFilterContext.Provider>
  )
}

export function useOptionalMarketplaceFilters(): MarketplaceFilterContextValue | undefined {
  return useContext(MarketplaceFilterContext)
}

export function useMarketplaceFilters(): MarketplaceFilterContextValue {
  const ctx = useContext(MarketplaceFilterContext)
  if (!ctx) {
    throw new Error('useMarketplaceFilters deve ser usado dentro de Marketplace_Filter_Provider')
  }
  return ctx
}
