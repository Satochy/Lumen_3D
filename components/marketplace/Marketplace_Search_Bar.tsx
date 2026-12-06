'use client'

import { useRef } from 'react'
import { Search, X } from 'lucide-react'
import { useMarketplaceFilters } from './Marketplace_Filter_Context'

interface MarketplaceSearchBarProps {
  className?: string
  placeholder?: string
}

export default function Marketplace_Search_Bar({
  className = '',
  placeholder = 'Buscar peças 3D, figuras, decoração...',
}: MarketplaceSearchBarProps) {
  const { query, setQuery, scrollToCatalog } = useMarketplaceFilters()
  const inputRef = useRef<HTMLInputElement>(null)

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    inputRef.current?.blur()
    scrollToCatalog()
  }

  const handleClear = () => {
    setQuery('')
    inputRef.current?.focus()
  }

  return (
    <form
      role="search"
      onSubmit={handleSubmit}
      className={`group flex items-center gap-2.5 w-full h-10 px-4 rounded-full bg-slate-950/90 border border-slate-800 hover:border-slate-700 focus-within:border-cyan-500/60 focus-within:shadow-[0_0_0_3px_rgba(6,182,212,0.12)] transition-all ${className}`}
    >
      <Search className="w-4 h-4 text-slate-400 group-focus-within:text-cyan-400 shrink-0 transition-colors" />

      <input
        ref={inputRef}
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder={placeholder}
        aria-label="Buscar produtos no Marketplace"
        className="w-full min-w-0 bg-transparent text-xs sm:text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none select-text [&::-webkit-search-cancel-button]:hidden"
      />

      {query.length > 0 && (
        <button
          type="button"
          onClick={handleClear}
          title="Limpar busca"
          aria-label="Limpar busca"
          className="w-6 h-6 -mr-1.5 rounded-full flex items-center justify-center text-slate-400 hover:text-cyan-300 hover:bg-slate-800/80 transition shrink-0"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      )}
    </form>
  )
}
