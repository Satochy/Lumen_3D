'use client'

import { useEffect } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Heart } from 'lucide-react'
import { useWishlist } from '@/context/Wishlist_Context'

interface WishlistHeaderButtonProps {
  userId: string | null
}

export default function Wishlist_Header_Button({ userId }: WishlistHeaderButtonProps) {
  const pathname = usePathname()
  const { syncSessionUser } = useWishlist()

  useEffect(() => {
    syncSessionUser(userId)
  }, [userId, syncSessionUser])

  if (!userId) {
    return null
  }

  const isActive = pathname === '/profile/wishlist'

  return (
    <Link
      href="/profile/wishlist"
      title="Lista de Desejos"
      aria-label="Lista de Desejos"
      aria-current={isActive ? 'page' : undefined}
      className={`w-11 h-11 p-2.5 bg-slate-900/80 border rounded-xl transition flex items-center justify-center shrink-0 ${
        isActive
          ? 'text-cyan-400 border-cyan-500/40'
          : 'text-slate-300 hover:text-cyan-400 border-slate-800 hover:border-cyan-500/40'
      }`}
    >
      <Heart className="w-5 h-5" />
    </Link>
  )
}
