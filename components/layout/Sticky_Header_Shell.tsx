'use client'

import { useEffect, useRef, useState } from 'react'
import { usePathname } from 'next/navigation'

interface StickyHeaderShellProps {
  children: React.ReactNode
  wide?: boolean
}

function isAdminPath(pathname: string | null | undefined): boolean {
  if (!pathname) return false
  return pathname === '/admin' || pathname.startsWith('/admin/')
}

export default function Sticky_Header_Shell({
  children,
  wide = false,
}: StickyHeaderShellProps) {
  const pathname = usePathname()
  const isAdmin = isAdminPath(pathname)

  const [isScrolled, setIsScrolled] = useState(false)
  const isScrolledRef = useRef(false)

  useEffect(() => {
    if (typeof window === 'undefined') return
    if (isAdmin) return

    let rafId: number | null = null
    let isRouteSync = true

    const updateFromScroll = () => {
      rafId = null
      const y = window.scrollY

      if (isRouteSync) {
        isRouteSync = false
        const nextScrolled = y > 36
        if (isScrolledRef.current !== nextScrolled) {
          isScrolledRef.current = nextScrolled
          setIsScrolled(nextScrolled)
        }
        return
      }

      if (!isScrolledRef.current && y > 36) {
        isScrolledRef.current = true
        setIsScrolled(true)
      } else if (isScrolledRef.current && y < 14) {
        isScrolledRef.current = false
        setIsScrolled(false)
      }
    }

    const scheduleUpdate = () => {
      if (rafId !== null) return
      rafId = window.requestAnimationFrame(updateFromScroll)
    }

    // Reavalia imediatamente ao montar ou trocar de rota
    scheduleUpdate()

    window.addEventListener('scroll', scheduleUpdate, { passive: true })

    return () => {
      window.removeEventListener('scroll', scheduleUpdate)
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId)
        rafId = null
      }
    }
  }, [isAdmin, pathname])

  // Guarda de isolamento: em /admin/* renderiza header neutro sem listeners
  if (isAdmin) {
    return (
      <header className="border-b border-cyan-950/40 bg-[#050811]/90 sticky top-0 z-50 w-full">
        <div className="max-w-6xl mx-auto px-6 max-[360px]:px-4 h-20 [@media(max-height:500px)]:h-16 flex items-center justify-between">
          {children}
        </div>
      </header>
    )
  }

  return (
    <header
      data-scrolled={isScrolled ? 'true' : 'false'}
      className="group/header sticky top-0 z-50 w-full vt-public-header h-20 [@media(max-height:500px)]:h-16 pointer-events-none overflow-visible"
    >
      <div
        className={`pointer-events-auto relative w-full rounded-none overflow-visible transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          isScrolled
            ? 'h-16 [@media(max-height:500px)]:h-14 bg-[#050811]/68 backdrop-blur-xl backdrop-saturate-150 border-b border-cyan-400/20 shadow-[inset_0_-1px_0_rgba(34,211,238,0.12),0_10px_30px_-14px_rgba(0,0,0,0.85)]'
            : 'h-20 [@media(max-height:500px)]:h-16 bg-[#050811]/85 backdrop-blur-md border-b border-cyan-950/40 shadow-none'
        }`}
      >
        <div
          className={`${
            wide ? 'max-w-7xl gap-4 lg:gap-6' : 'max-w-6xl gap-4'
          } mx-auto h-full px-6 max-[360px]:px-4 flex items-center justify-between`}
        >
          {children}
        </div>
      </div>
    </header>
  )
}
