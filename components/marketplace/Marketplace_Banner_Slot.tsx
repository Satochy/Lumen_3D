'use client'

import { useEffect, useRef } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { Image as ImageIcon } from 'lucide-react'

interface MarketplaceBannerSlotProps {
  imageUrl: string | null
  mobileImageUrl?: string | null
  alt: string
  href?: string | null
  recommendedSize: string
  label: string
  priority?: boolean
  sizes?: string
  allowAnimatedMedia?: boolean
  isActive?: boolean
  className?: string
}

function getCleanMediaPath(url: string): string {
  return url.trim().split(/[?#]/)[0].toLowerCase()
}

function isVideoMedia(url: string): boolean {
  return getCleanMediaPath(url).endsWith('.mp4')
}

function isGifMedia(url: string): boolean {
  return getCleanMediaPath(url).endsWith('.gif')
}

function BannerVideo({
  src,
  alt,
  isActive,
  className,
}: {
  src: string
  alt: string
  isActive: boolean
  className: string
}) {
  const videoRef = useRef<HTMLVideoElement>(null)

  useEffect(() => {
    const video = videoRef.current
    if (!video) return

    if (isActive) {
      if (video.readyState > 0) {
        video.currentTime = 0
      }
      const playPromise = video.play()
      if (playPromise !== undefined) {
        playPromise.catch(() => {
          // Ignora eventual bloqueio de autoplay pelo navegador
        })
      }
    } else {
      video.pause()
    }
  }, [isActive, src])

  return (
    <video
      ref={videoRef}
      src={src}
      autoPlay={isActive}
      loop
      muted
      playsInline
      preload={isActive ? 'auto' : 'metadata'}
      aria-label={alt}
      className={className}
    />
  )
}

export default function Marketplace_Banner_Slot({
  imageUrl,
  mobileImageUrl = null,
  alt,
  href = null,
  recommendedSize,
  label,
  priority = false,
  sizes = '(max-width: 768px) 100vw, 1280px',
  allowAnimatedMedia = false,
  isActive = true,
  className = '',
}: MarketplaceBannerSlotProps) {
  const resolvedImageUrl = imageUrl?.trim() || null
  const resolvedMobileImageUrl = mobileImageUrl?.trim() || null
  const resolvedAlt = alt?.trim() || label

  if (!resolvedImageUrl) {
    return (
      <div
        role="img"
        aria-label={`${label} (${recommendedSize})`}
        className={`relative w-full h-full overflow-hidden bg-gradient-to-br from-[#0a0e1a] via-[#07111f] to-[#050811] border border-dashed border-cyan-900/60 hover:border-cyan-500/35 transition-colors duration-300 flex items-center justify-center select-none ${className}`}
      >
        {/* Brilho radial sutil no centro */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_50%,rgba(34,211,238,0.05),transparent_70%)]"
        />

        {/* Marcas técnicas discretas nos cantos */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-3 left-3 w-2.5 h-2.5 border-t border-l border-cyan-500/25"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-3 right-3 w-2.5 h-2.5 border-t border-r border-cyan-500/25"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute bottom-3 left-3 w-2.5 h-2.5 border-b border-l border-cyan-500/25"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute bottom-3 right-3 w-2.5 h-2.5 border-b border-r border-cyan-500/25"
        />

        {/* Marcação técnica central minimalista */}
        <div className="relative z-10 flex flex-col items-center gap-1.5 px-4 text-center">
          <div className="w-8 h-8 rounded-xl bg-cyan-950/35 border border-cyan-900/50 flex items-center justify-center text-cyan-400/45">
            <ImageIcon className="w-4 h-4 stroke-[1.5]" />
          </div>
          <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-400/90">
            {label}
          </span>
          <span className="text-[10px] font-mono text-cyan-400/55 bg-[#050811]/70 border border-cyan-950/80 px-2.5 py-0.5 rounded-full">
            {recommendedSize}
          </span>
        </div>
      </div>
    )
  }

  const hasDedicatedMobileArt = Boolean(resolvedMobileImageUrl)
  const zoomClass =
    'group-hover/banner:scale-[1.02] transition-transform duration-500 ease-out'

  const renderMedia = (src: string, mediaSizes: string, visibilityClass = '') => {
    if (allowAnimatedMedia && isVideoMedia(src)) {
      return (
        <BannerVideo
          src={src}
          alt={resolvedAlt}
          isActive={isActive}
          className={`w-full h-full object-cover ${zoomClass}${visibilityClass ? ` ${visibilityClass}` : ''}`}
        />
      )
    }

    if (allowAnimatedMedia && isGifMedia(src)) {
      return (
        <Image
          src={src}
          alt={resolvedAlt}
          fill
          unoptimized
          priority={priority}
          sizes={mediaSizes}
          className={`object-cover ${zoomClass}${visibilityClass ? ` ${visibilityClass}` : ''}`}
        />
      )
    }

    return (
      <Image
        src={src}
        alt={resolvedAlt}
        fill
        priority={priority}
        sizes={mediaSizes}
        className={`object-cover ${zoomClass}${visibilityClass ? ` ${visibilityClass}` : ''}`}
      />
    )
  }

  const bannerMedia = (
    <div
      className={`group/banner relative w-full h-full overflow-hidden bg-[#0a0e1a] border border-slate-800/80 hover:border-cyan-500/40 transition-colors duration-300 ${className}`}
    >
      {hasDedicatedMobileArt && resolvedMobileImageUrl ? (
        <>
          {renderMedia(resolvedMobileImageUrl, '100vw', 'sm:hidden')}
          {renderMedia(resolvedImageUrl, sizes, 'hidden sm:block')}
        </>
      ) : (
        renderMedia(resolvedImageUrl, sizes)
      )}
    </div>
  )

  if (!href) {
    return bannerMedia
  }

  const isExternal = href.startsWith('http://') || href.startsWith('https://')
  if (isExternal) {
    return (
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        className="block w-full h-full focus-visible:outline-2 focus-visible:outline-cyan-400"
      >
        {bannerMedia}
      </a>
    )
  }

  return (
    <Link
      href={href}
      className="block w-full h-full focus-visible:outline-2 focus-visible:outline-cyan-400"
    >
      {bannerMedia}
    </Link>
  )
}
