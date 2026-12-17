'use client'

import { useEffect, useRef } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import Lenis from 'lenis'
import {
  registerPublicRouteTransitionHandler,
  supportsPublicViewTransition,
  type DocumentWithViewTransition,
} from '@/lib/motion/view_transition'

const PUBLIC_MOTION_ATTR = 'data-public-motion'
const HEADER_OFFSET = 80
const DESKTOP_MIN_WIDTH = 1024
const FAST_IMPULSE_THRESHOLD = 170
const MAX_STAGE_HEIGHT_RATIO = 1.12
const MAGNETIC_RADIUS_RATIO = 0.34
const MAX_MAGNETIC_DAMPING = 0.44
const MIN_SETTLE_OFFSET = 14
const MAX_SETTLE_OFFSET_PX = 220
const MAX_SETTLE_VIEWPORT_RATIO = 0.25
const SETTLE_IDLE_DELAY_MS = 170
const SETTLE_VELOCITY_THRESHOLD = 0.38
const SETTLE_DURATION_S = 0.68
const VIEW_TRANSITION_TIMEOUT_MS = 500
const BODY_RESIZE_DEBOUNCE_MS = 120

const PRODUCT_DETAIL_PATH_REGEX = /^\/marketplace\/(?!cart(?:\/|$)|checkout(?:\/|$))[^/]+\/?$/
const SCROLL_KEYS = new Set(['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', ' ', 'Spacebar'])

function isAdminPath(pathname: string | null | undefined): boolean {
  if (!pathname) return false
  return pathname === '/admin' || pathname.startsWith('/admin/')
}

function isEditableElementFocused(): boolean {
  const active = document.activeElement
  if (!(active instanceof HTMLElement)) return false
  const tag = active.tagName
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true
  return active.isContentEditable
}

function isModalBlockingScroll(): boolean {
  if (document.body.style.overflow === 'hidden') return true
  return Boolean(document.querySelector('[role="dialog"][aria-modal="true"]'))
}

function isInsidePreventedContainer(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false
  return Boolean(target.closest('[data-lenis-prevent]'))
}

interface CachedStageGeometry {
  el: HTMLElement
  top: number
  height: number
  center: number
}

interface ClosestStageResult {
  element: HTMLElement
  distance: number
  deltaToCenter: number
}

function measureDocumentTop(el: HTMLElement): number {
  let top = 0
  let node: HTMLElement | null = el
  while (node) {
    top += node.offsetTop
    if (node !== el) {
      top += node.clientTop
    }
    node = node.offsetParent as HTMLElement | null
  }
  return top
}

function findClosestEligibleStageFromCache(
  stages: readonly CachedStageGeometry[],
  scrollY: number,
  viewportHeight: number
): ClosestStageResult | null {
  if (stages.length === 0) return null

  const usableHeight = Math.max(1, viewportHeight - HEADER_OFFSET)
  const viewportCenterDoc = scrollY + HEADER_OFFSET + usableHeight / 2
  const maxEligibleHeight = usableHeight * MAX_STAGE_HEIGHT_RATIO
  const minVisibleBottom = scrollY - usableHeight
  const maxVisibleTop = scrollY + viewportHeight + usableHeight

  let best: ClosestStageResult | null = null

  for (let i = 0; i < stages.length; i += 1) {
    const stage = stages[i]
    if (stage.height <= 0 || stage.height > maxEligibleHeight) continue
    if (stage.top + stage.height < minVisibleBottom || stage.top > maxVisibleTop) continue

    const deltaToCenter = stage.center - viewportCenterDoc
    const distance = Math.abs(deltaToCenter)

    if (!best || distance < best.distance) {
      best = {
        element: stage.el,
        distance,
        deltaToCenter,
      }
    }
  }

  return best
}

export default function Public_Motion_Provider() {
  const pathname = usePathname()
  const router = useRouter()

  const isAdmin = isAdminPath(pathname)
  const pathnameRef = useRef(pathname)
  const routerRef = useRef(router)
  const lenisRef = useRef<Lenis | null>(null)
  const stageCacheRef = useRef<CachedStageGeometry[]>([])
  const hasMeasuredStagesRef = useRef(false)
  const measureStagesRef = useRef<(() => void) | null>(null)
  const pendingNavResolveRef = useRef<(() => void) | null>(null)
  const cancelSettleRef = useRef<((resetLenis?: boolean) => void) | null>(null)

  useEffect(() => {
    pathnameRef.current = pathname
    routerRef.current = router
  }, [pathname, router])

  // Sincronização em trocas de rota dentro das páginas públicas
  useEffect(() => {
    if (isAdmin) return

    let frameA: number | null = null
    let frameB: number | null = null

    if (pendingNavResolveRef.current) {
      const resolvePending = pendingNavResolveRef.current
      pendingNavResolveRef.current = null
      frameA = window.requestAnimationFrame(() => {
        resolvePending()
      })
    }

    cancelSettleRef.current?.(false)
    stageCacheRef.current = []
    hasMeasuredStagesRef.current = false

    if (lenisRef.current) {
      lenisRef.current.reset()
      frameB = window.requestAnimationFrame(() => {
        lenisRef.current?.resize()
        measureStagesRef.current?.()
      })
    } else {
      frameB = window.requestAnimationFrame(() => {
        measureStagesRef.current?.()
      })
    }

    return () => {
      if (frameA !== null) window.cancelAnimationFrame(frameA)
      if (frameB !== null) window.cancelAnimationFrame(frameB)
    }
  }, [pathname, isAdmin])

  // Orquestrador principal público com isolamento absoluto do /admin/*
  useEffect(() => {
    if (typeof window === 'undefined' || typeof document === 'undefined') return

    // Guarda de isolamento imediato ao entrar em /admin/*
    if (isAdmin) {
      document.documentElement.removeAttribute(PUBLIC_MOTION_ATTR)
      registerPublicRouteTransitionHandler(null)
      stageCacheRef.current = []
      hasMeasuredStagesRef.current = false
      measureStagesRef.current = null

      if (pendingNavResolveRef.current) {
        const resolvePending = pendingNavResolveRef.current
        pendingNavResolveRef.current = null
        resolvePending()
      }

      if (lenisRef.current) {
        lenisRef.current.destroy()
        lenisRef.current = null
      }
      return
    }

    document.documentElement.setAttribute(PUBLIC_MOTION_ATTR, 'on')

    let lenis: Lenis | null = null
    let rafId: number | null = null
    let settleTimerId: number | null = null
    let resizeDebounceTimerId: number | null = null
    let bodyStyleThrottleRafId: number | null = null
    let activeNavTimeoutId: number | null = null
    let isSettling = false
    let isPointerDown = false
    let userScrolledSinceLastSettle = false
    let lastUserInputAt = 0
    let isBodyLocked = document.body.style.overflow === 'hidden'
    let cachedViewportWidth = window.innerWidth
    let cachedViewportHeight = window.innerHeight
    let activeMorphImageEl: HTMLElement | null = null
    let suppressedHeroEls: HTMLElement[] = []

    const measureStages = () => {
      cachedViewportWidth = window.innerWidth
      cachedViewportHeight = window.innerHeight
      const nodes = document.querySelectorAll<HTMLElement>('[data-scroll-stage]')
      const nextCache: CachedStageGeometry[] = []

      for (let i = 0; i < nodes.length; i += 1) {
        const el = nodes[i]
        const height = el.offsetHeight
        if (height <= 0) continue
        const top = measureDocumentTop(el)
        nextCache.push({
          el,
          top,
          height,
          center: top + height / 2,
        })
      }

      stageCacheRef.current = nextCache
      hasMeasuredStagesRef.current = true
    }
    measureStagesRef.current = measureStages

    const scheduleMeasureStages = () => {
      if (resizeDebounceTimerId !== null) {
        window.clearTimeout(resizeDebounceTimerId)
      }
      resizeDebounceTimerId = window.setTimeout(() => {
        resizeDebounceTimerId = null
        measureStages()
      }, BODY_RESIZE_DEBOUNCE_MS)
    }

    measureStages()

    const clearSettleTimer = () => {
      if (settleTimerId !== null) {
        window.clearTimeout(settleTimerId)
        settleTimerId = null
      }
    }

    const cancelSettle = (resetLenis = true) => {
      clearSettleTimer()
      if (isSettling) {
        isSettling = false
        if (resetLenis && lenis) {
          lenis.reset()
        }
      }
    }
    cancelSettleRef.current = cancelSettle

    const cleanupMorphElements = () => {
      if (activeMorphImageEl) {
        activeMorphImageEl.style.viewTransitionName = ''
        activeMorphImageEl = null
      }
      if (suppressedHeroEls.length > 0) {
        for (const el of suppressedHeroEls) {
          el.style.viewTransitionName = ''
        }
        suppressedHeroEls = []
      }
    }

    const flushPendingNav = () => {
      if (activeNavTimeoutId !== null) {
        window.clearTimeout(activeNavTimeoutId)
        activeNavTimeoutId = null
      }
      if (pendingNavResolveRef.current) {
        const resolve = pendingNavResolveRef.current
        pendingNavResolveRef.current = null
        resolve()
      }
    }

    const tryGentleCenterSettle = () => {
      settleTimerId = null

      if (!lenis || lenis.isStopped || isSettling || isPointerDown) return
      if (!userScrolledSinceLastSettle) return
      if (window.innerWidth < DESKTOP_MIN_WIDTH) return
      if (isModalBlockingScroll() || isEditableElementFocused()) return

      const idleElapsed = performance.now() - lastUserInputAt
      if (idleElapsed < SETTLE_IDLE_DELAY_MS - 10) {
        settleTimerId = window.setTimeout(
          tryGentleCenterSettle,
          Math.max(20, SETTLE_IDLE_DELAY_MS - idleElapsed)
        )
        return
      }

      if (Math.abs(lenis.velocity) > SETTLE_VELOCITY_THRESHOLD) {
        settleTimerId = window.setTimeout(tryGentleCenterSettle, 70)
        return
      }

      if (stageCacheRef.current.length === 0 && !hasMeasuredStagesRef.current) {
        measureStages()
      }

      const currentScroll = lenis.scroll
      const closest = findClosestEligibleStageFromCache(
        stageCacheRef.current,
        currentScroll,
        cachedViewportHeight
      )

      if (!closest) {
        userScrolledSinceLastSettle = false
        return
      }

      const maxSettleOffset = Math.min(
        MAX_SETTLE_OFFSET_PX,
        cachedViewportHeight * MAX_SETTLE_VIEWPORT_RATIO
      )

      if (closest.distance < MIN_SETTLE_OFFSET || closest.distance > maxSettleOffset) {
        userScrolledSinceLastSettle = false
        return
      }

      const rawTarget = currentScroll + closest.deltaToCenter
      const clampedTarget = Math.max(0, Math.min(lenis.limit, rawTarget))

      if (Math.abs(clampedTarget - currentScroll) < MIN_SETTLE_OFFSET) {
        userScrolledSinceLastSettle = false
        return
      }

      userScrolledSinceLastSettle = false
      isSettling = true

      lenis.scrollTo(clampedTarget, {
        duration: SETTLE_DURATION_S,
        easing: (t) => 1 - Math.pow(1 - t, 4),
        onComplete: () => {
          isSettling = false
          measureStages()
        },
      })
    }

    const scheduleSettleCheck = () => {
      if (!lenis || isSettling || isPointerDown || !userScrolledSinceLastSettle) return
      if (cachedViewportWidth < DESKTOP_MIN_WIDTH) return
      clearSettleTimer()
      settleTimerId = window.setTimeout(tryGentleCenterSettle, SETTLE_IDLE_DELAY_MS)
    }

    const syncLenisWithBodyOverflow = (forceInitial = false) => {
      if (!lenis) return
      const nextLocked = document.body.style.overflow === 'hidden'
      if (!forceInitial && nextLocked === isBodyLocked) return
      isBodyLocked = nextLocked

      if (isBodyLocked) {
        cancelSettle(false)
        lenis.stop()
      } else if (!forceInitial) {
        lenis.start()
      }
    }

    // Camada A: Lenis com respectReducedMotion: false (sem trava no Windows)
    lenis = new Lenis({
      lerp: 0.08,
      duration: 1.15,
      smoothWheel: true,
      wheelMultiplier: 0.95,
      syncTouch: false,
      anchors: true,
      respectReducedMotion: false,
      virtualScroll: (e) => {
        if (e.event.type !== 'wheel') {
          return true
        }

        if (isInsidePreventedContainer(e.event.target)) {
          return true
        }

        lastUserInputAt = performance.now()
        if (isSettling) {
          cancelSettle(true)
        } else {
          clearSettleTimer()
        }

        if (cachedViewportWidth < DESKTOP_MIN_WIDTH || isBodyLocked) {
          return true
        }

        userScrolledSinceLastSettle = true

        // Impulso forte/rápido atravessa em 1.0x
        if (Math.abs(e.deltaY) > FAST_IMPULSE_THRESHOLD) {
          return true
        }

        if (stageCacheRef.current.length === 0 && !hasMeasuredStagesRef.current) {
          measureStages()
        }

        const currentScrollY = lenis ? lenis.scroll : 0
        const usableHeight = Math.max(1, cachedViewportHeight - HEADER_OFFSET)
        const closest = findClosestEligibleStageFromCache(
          stageCacheRef.current,
          currentScrollY,
          cachedViewportHeight
        )

        if (!closest) {
          return true
        }

        const magneticRadius = usableHeight * MAGNETIC_RADIUS_RATIO
        if (closest.distance < magneticRadius) {
          const p = Math.max(0, Math.min(1, 1 - closest.distance / magneticRadius))
          const w = p * p * (3 - 2 * p)
          e.deltaY *= 1 - MAX_MAGNETIC_DAMPING * w
        }

        return true
      },
    })

    lenisRef.current = lenis

    lenis.on('scroll', () => {
      if (!isSettling && userScrolledSinceLastSettle) {
        if (Math.abs(lenis?.velocity ?? 0) <= SETTLE_VELOCITY_THRESHOLD) {
          scheduleSettleCheck()
        } else {
          clearSettleTimer()
        }
      }
    })

    syncLenisWithBodyOverflow(true)

    const tick = (time: number) => {
      lenis?.raf(time)
      rafId = window.requestAnimationFrame(tick)
    }
    rafId = window.requestAnimationFrame(tick)

    // Integração com Modais/Drawers via MutationObserver (somente attributeFilter: ['style'], com throttle por frame)
    const bodyStyleObserver = new MutationObserver(() => {
      if (bodyStyleThrottleRafId !== null) return
      bodyStyleThrottleRafId = window.requestAnimationFrame(() => {
        bodyStyleThrottleRafId = null
        syncLenisWithBodyOverflow(false)
      })
    })
    bodyStyleObserver.observe(document.body, {
      attributes: true,
      attributeFilter: ['style'],
    })

    // Recalcula o cache de geometria das seções quando o layout do body muda (debounce de 120ms)
    const bodyResizeObserver =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => {
            scheduleMeasureStages()
          })
        : null
    bodyResizeObserver?.observe(document.body)

    // Listeners anti-sequestro: cancelam o settle imediatamente
    const handleWheelCancel = (event: WheelEvent) => {
      if (isInsidePreventedContainer(event.target)) return
      lastUserInputAt = performance.now()
      cancelSettle(true)
    }

    const handlePointerDown = () => {
      isPointerDown = true
      lastUserInputAt = performance.now()
      cancelSettle(true)
    }

    const handlePointerUp = () => {
      isPointerDown = false
    }

    const handleTouchStart = () => {
      lastUserInputAt = performance.now()
      cancelSettle(true)
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (SCROLL_KEYS.has(event.key) || event.code === 'Space') {
        lastUserInputAt = performance.now()
        userScrolledSinceLastSettle = false
        cancelSettle(true)
      }
    }

    const handleResize = () => {
      cachedViewportWidth = window.innerWidth
      cachedViewportHeight = window.innerHeight
      clearSettleTimer()
      lenis?.resize()
      scheduleMeasureStages()
    }

    window.addEventListener('wheel', handleWheelCancel, { passive: true, capture: true })
    window.addEventListener('pointerdown', handlePointerDown, { passive: true })
    window.addEventListener('pointerup', handlePointerUp, { passive: true })
    window.addEventListener('pointercancel', handlePointerUp, { passive: true })
    window.addEventListener('touchstart', handleTouchStart, { passive: true })
    window.addEventListener('keydown', handleKeyDown, { passive: true })
    window.addEventListener('resize', handleResize, { passive: true })

    // Camada B: Transição de Rotas SPA + Shared-Element Morph de Produto
    const startRouteTransition = (
      rawHref: string,
      clickedProductImage?: HTMLElement | null
    ): boolean => {
      if (isAdminPath(pathnameRef.current)) return false

      let url: URL
      try {
        url = new URL(rawHref, window.location.href)
      } catch {
        return false
      }

      if (url.origin !== window.location.origin) return false
      if (url.protocol !== 'http:' && url.protocol !== 'https:') return false
      if (isAdminPath(url.pathname)) return false
      if (url.pathname === window.location.pathname) return false
      if (!supportsPublicViewTransition()) return false

      const targetHref = `${url.pathname}${url.search}${url.hash}`
      const doc = document as DocumentWithViewTransition

      cancelSettle(true)
      flushPendingNav()
      cleanupMorphElements()

      if (clickedProductImage && PRODUCT_DETAIL_PATH_REGEX.test(url.pathname)) {
        const existingHeroes = Array.from(
          document.querySelectorAll<HTMLElement>('.vt-product-hero')
        )
        for (const heroEl of existingHeroes) {
          if (heroEl !== clickedProductImage) {
            heroEl.style.viewTransitionName = 'none'
            suppressedHeroEls.push(heroEl)
          }
        }
        clickedProductImage.style.viewTransitionName = 'lumen-product-hero'
        activeMorphImageEl = clickedProductImage
      }

      try {
        const transition = doc.startViewTransition!(
          () =>
            new Promise<void>((resolve) => {
              let settled = false
              const finishOnce = () => {
                if (settled) return
                settled = true
                if (activeNavTimeoutId !== null) {
                  window.clearTimeout(activeNavTimeoutId)
                  activeNavTimeoutId = null
                }
                if (pendingNavResolveRef.current === finishOnce) {
                  pendingNavResolveRef.current = null
                }
                resolve()
              }

              pendingNavResolveRef.current = finishOnce
              activeNavTimeoutId = window.setTimeout(finishOnce, VIEW_TRANSITION_TIMEOUT_MS)
              routerRef.current.push(targetHref)
            })
        )

        transition.ready.catch(() => {})
        transition.finished.catch(() => {}).finally(() => {
          cleanupMorphElements()
        })

        return true
      } catch {
        cleanupMorphElements()
        flushPendingNav()
        return false
      }
    }

    registerPublicRouteTransitionHandler(startRouteTransition)

    const handleDocumentClick = (event: MouseEvent) => {
      if (isAdminPath(pathnameRef.current)) return
      if (event.defaultPrevented) return
      if (event.button !== 0) return
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return

      const target = event.target as Element | null
      const anchor = target?.closest('a[href]') as HTMLAnchorElement | null
      if (!anchor) return

      if (anchor.target && anchor.target !== '_self') return
      if (anchor.hasAttribute('download')) return

      const rawAttr = anchor.getAttribute('href')?.trim() ?? ''
      if (
        !rawAttr ||
        rawAttr.startsWith('#') ||
        rawAttr.startsWith('mailto:') ||
        rawAttr.startsWith('tel:') ||
        rawAttr.startsWith('javascript:')
      ) {
        return
      }

      const cardImage =
        anchor.querySelector<HTMLElement>('[data-vt-product-image]') ??
        anchor.closest('article')?.querySelector<HTMLElement>('[data-vt-product-image]') ??
        null

      const handled = startRouteTransition(anchor.href, cardImage)
      if (handled) {
        event.preventDefault()
      }
    }

    document.addEventListener('click', handleDocumentClick, true)

    return () => {
      document.removeEventListener('click', handleDocumentClick, true)
      registerPublicRouteTransitionHandler(null)
      cancelSettleRef.current = null

      window.removeEventListener('wheel', handleWheelCancel, true)
      window.removeEventListener('pointerdown', handlePointerDown)
      window.removeEventListener('pointerup', handlePointerUp)
      window.removeEventListener('pointercancel', handlePointerUp)
      window.removeEventListener('touchstart', handleTouchStart)
      window.removeEventListener('keydown', handleKeyDown)
      window.removeEventListener('resize', handleResize)

      bodyStyleObserver.disconnect()
      bodyResizeObserver?.disconnect()

      if (resizeDebounceTimerId !== null) {
        window.clearTimeout(resizeDebounceTimerId)
        resizeDebounceTimerId = null
      }

      if (bodyStyleThrottleRafId !== null) {
        window.cancelAnimationFrame(bodyStyleThrottleRafId)
        bodyStyleThrottleRafId = null
      }

      if (rafId !== null) {
        window.cancelAnimationFrame(rafId)
        rafId = null
      }

      measureStagesRef.current = null
      stageCacheRef.current = []
      hasMeasuredStagesRef.current = false

      flushPendingNav()
      cleanupMorphElements()
      cancelSettle(false)

      if (lenis) {
        lenis.destroy()
        lenis = null
        lenisRef.current = null
      }

      document.documentElement.removeAttribute(PUBLIC_MOTION_ATTR)
    }
  }, [isAdmin])

  return null
}
