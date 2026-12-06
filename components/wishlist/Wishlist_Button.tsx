'use client'

import { useRouter } from 'next/navigation'
import { Heart } from 'lucide-react'
import { useWishlist } from '@/context/Wishlist_Context'

interface WishlistButtonProps {
  productId: string
  variant?: 'icon' | 'button'
  onRemoved?: () => void
  className?: string
}

export default function Wishlist_Button({
  productId,
  variant = 'icon',
  onRemoved,
  className = '',
}: WishlistButtonProps) {
  const router = useRouter()
  const { isWishlisted, isToggling, toggleWishlist } = useWishlist()

  const active = isWishlisted(productId)
  const pending = isToggling(productId)

  const handleClick = async (e: React.MouseEvent<HTMLButtonElement>) => {
    e.preventDefault()
    e.stopPropagation()
    if (pending) return

    const result = await toggleWishlist(productId)
    if (result.requiresAuth) {
      router.push('/profile/wishlist')
      return
    }
    if (result.success && result.isWishlisted === false && onRemoved) {
      onRemoved()
    }
  }

  if (variant === 'button') {
    return (
      <button
        type="button"
        onClick={handleClick}
        disabled={pending}
        aria-pressed={active}
        aria-label={active ? 'Remover da Lista de Desejos' : 'Salvar na Lista de Desejos'}
        className={`min-h-10 px-4 py-2.5 rounded-lg border text-xs font-bold inline-flex items-center justify-center gap-2 transition active:scale-95 disabled:opacity-60 cursor-pointer ${
          active
            ? 'bg-rose-500/15 border-rose-500/50 text-rose-400 hover:bg-rose-500/20 shadow-sm shadow-rose-500/15'
            : 'bg-slate-900/80 border-slate-700/90 text-slate-200 hover:border-rose-500/50 hover:text-rose-300'
        } ${className}`}
      >
        <Heart
          className={`w-4 h-4 shrink-0 transition-transform ${
            active ? 'fill-rose-500 text-rose-500 scale-105' : ''
          }`}
        />
        <span>{active ? 'Salvo nos Desejos' : 'Salvar nos Desejos'}</span>
      </button>
    )
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={pending}
      aria-pressed={active}
      title={active ? 'Remover da Lista de Desejos' : 'Salvar na Lista de Desejos'}
      aria-label={active ? 'Remover da Lista de Desejos' : 'Salvar na Lista de Desejos'}
      className={`w-9 h-9 rounded-full backdrop-blur-md border flex items-center justify-center transition active:scale-90 disabled:opacity-60 cursor-pointer ${
        active
          ? 'bg-[#050811]/90 border-rose-500/60 text-rose-400 shadow-md shadow-rose-500/20 hover:bg-rose-950/70'
          : 'bg-[#050811]/85 border-slate-700/80 text-slate-300 hover:border-rose-500/50 hover:text-rose-400 hover:bg-[#0a0e1a]/95'
      } ${className}`}
    >
      <Heart
        className={`w-4 h-4 transition-transform duration-200 ${
          active ? 'fill-rose-500 text-rose-500 scale-110' : ''
        }`}
      />
    </button>
  )
}
