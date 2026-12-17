import { flushSync } from 'react-dom'

export interface ViewTransitionLike {
  ready: Promise<void>
  finished: Promise<void>
  updateCallbackDone?: Promise<void>
  skipTransition?: () => void
}

export type DocumentWithViewTransition = Document & {
  startViewTransition?: (
    updateCallback: () => void | Promise<void>
  ) => ViewTransitionLike
}

export type PublicRouteTransitionHandler = (
  href: string,
  productImageEl?: HTMLElement | null
) => boolean

let activeRouteTransitionHandler: PublicRouteTransitionHandler | null = null

export function registerPublicRouteTransitionHandler(
  handler: PublicRouteTransitionHandler | null
): void {
  activeRouteTransitionHandler = handler
}

export function isPublicMotionActive(): boolean {
  if (typeof document === 'undefined') return false
  return document.documentElement.getAttribute('data-public-motion') === 'on'
}

export function supportsPublicViewTransition(): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') return false
  if (!isPublicMotionActive()) return false
  const doc = document as DocumentWithViewTransition
  return typeof doc.startViewTransition === 'function'
}

/**
 * Executa uma atualização de estado usando document.startViewTransition quando
 * disponível na área pública, com fallback direto fn().
 */
export function runViewTransition(fn: () => void): void {
  if (!supportsPublicViewTransition()) {
    fn()
    return
  }

  const doc = document as DocumentWithViewTransition
  let invoked = false

  try {
    const transition = doc.startViewTransition!(() => {
      invoked = true
      flushSync(() => {
        fn()
      })
    })
    transition.ready.catch(() => {})
    transition.finished.catch(() => {})
  } catch {
    if (!invoked) {
      fn()
    }
  }
}

/**
 * Dispara a navegação SPA pública pelo orquestrador de View Transitions
 * (com morph compartilhado de produto quando aplicável) e fallback direto.
 */
export function navigateWithPublicViewTransition(
  href: string,
  fallbackNavigate: () => void,
  productImageEl?: HTMLElement | null
): void {
  if (
    activeRouteTransitionHandler &&
    isPublicMotionActive() &&
    !href.startsWith('/admin')
  ) {
    const handled = activeRouteTransitionHandler(href, productImageEl)
    if (handled) return
  }
  fallbackNavigate()
}
