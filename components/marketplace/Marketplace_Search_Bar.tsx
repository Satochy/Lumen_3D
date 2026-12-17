'use client'

import { useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Search, X } from 'lucide-react'
import { useOptionalMarketplaceFilters } from './Marketplace_Filter_Context'

interface MarketplaceSearchBarProps {
  className?: string
  placeholder?: string
}

export default function Marketplace_Search_Bar({
  className = '',
  placeholder = 'Buscar peças 3D, figuras, decoração...',
}: MarketplaceSearchBarProps) {
  const router = useRouter()
  const filters = useOptionalMarketplaceFilters()
  const [localQuery, setLocalQuery] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)

  const query = filters ? filters.query : localQuery

  const handleChange = (value: string) => {
    if (filters) {
      filters.setQuery(value)
    } else {
      setLocalQuery(value)
    }
  }

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    inputRef.current?.blur()
    if (filters) {
      filters.scrollToCatalog()
      return
    }
    const trimmed = localQuery.trim()
    router.push(trimmed ? `/marketplace?q=${encodeURIComponent(trimmed)}` : '/marketplace')
  }

  const handleClear = () => {
    handleChange('')
    inputRef.current?.focus()
  }

  return (
    <form
      role="search"
      onSubmit={handleSubmit}
      className={`w-full min-w-0 rounded-full bg-slate-950/90 border border-slate-800/90 hover:border-slate-700 focus-within:border-cyan-500/60 focus-within:shadow-[0_0_0_3px_rgba(6,182,212,0.12)] p-1 pl-4 sm:pl-5 flex items-center gap-2 transition ${className}`}
    >
      <input
        ref={inputRef}
        type="search"
        value={query}
        onChange={(e) => handleChange(e.target.value)}
        placeholder={placeholder}
        aria-label="Buscar produtos no Marketplace"
        className="flex-1 min-w-0 bg-transparent text-xs sm:text-sm text-white placeholder:text-slate-400 focus:outline-none select-text [&::-webkit-search-cancel-button]:hidden"
      />

      {query.length > 0 && (
        <button
          type="button"
          onClick={handleClear}
          title="Limpar busca"
          aria-label="Limpar busca"
          className="w-7 h-7 rounded-full flex items-center justify-center text-slate-400 hover:text-cyan-300 hover:bg-slate-800/80 transition shrink-0 cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      )}

      <button
        type="submit"
        title="Buscar"
        aria-label="Buscar"
        className="px-4 sm:px-5 py-2 rounded-full bg-cyan-500 hover:bg-cyan-400 text-slate-950 transition flex items-center justify-center shrink-0 cursor-pointer active:scale-95"
      >
        <Search className="w-4 h-4 stroke-[2.2]" />
      </button>
    </form>
  )
}
