'use client'

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useSyncExternalStore,
} from 'react'
import { flushSync } from 'react-dom'

export type AdminTheme = 'dark' | 'light'

export interface ThemeTransitionOrigin {
  x: number
  y: number
}

export interface AdminThemeContextValue {
  theme: AdminTheme
  toggleTheme: (origin?: ThemeTransitionOrigin) => void
  setTheme: (theme: AdminTheme, origin?: ThemeTransitionOrigin) => void
  mounted: boolean
}

interface ViewTransitionLike {
  ready: Promise<void>
  finished: Promise<void>
  skipTransition?: () => void
}

type DocumentWithViewTransition = Document & {
  startViewTransition?: (updateCallback: () => void) => ViewTransitionLike
}

const STORAGE_KEY = 'lumen3d_admin_theme'
const THEME_ATTR = 'data-admin-theme'
const VT_CLASS = 'admin-theme-vt'
const VT_STYLE_ID = 'lumen-admin-vt-style'
const FALLBACK_TRANSITION_CLASS = 'admin-theme-transitioning'
const FALLBACK_TRANSITION_MS = 560

// Regras bare de ::view-transition-* injetadas SOMENTE durante os 580ms da troca no Admin:
// no Chromium, seletores compostos como `html.classe::view-transition-new(root)` não casam,
// o que fazia o navegador cair no crossfade padrão com `mix-blend-mode: plus-lighter` (250ms).
// Mantemos `view-transition-name: root` no <html> e desativamos em todos os descendentes (*)
// para garantir um único snapshot unificado de toda a página sem subcamadas fora de sincronia.
const VT_STYLE_CSS = `
html.${VT_CLASS} {
  view-transition-name: root !important;
}

html.${VT_CLASS},
html.${VT_CLASS} *,
html.${VT_CLASS} *::before,
html.${VT_CLASS} *::after {
  transition: none !important;
  animation: none !important;
}

html.${VT_CLASS} *,
html.${VT_CLASS} *::before,
html.${VT_CLASS} *::after {
  view-transition-name: none !important;
}

::view-transition-group(root) {
  animation-duration: 580ms;
  animation-timing-function: cubic-bezier(0.65, 0, 0.35, 1);
}

::view-transition-old(root) {
  animation: none !important;
  mix-blend-mode: normal !important;
  z-index: 1;
}

::view-transition-new(root) {
  animation: lumen-admin-theme-dissolve 580ms cubic-bezier(0.65, 0, 0.35, 1) both !important;
  mix-blend-mode: normal !important;
  z-index: 2;
}

@keyframes lumen-admin-theme-dissolve {
  from {
    opacity: 0;
  }
  to {
    opacity: 1;
  }
}
`

function mountViewTransitionStyle() {
  if (typeof document === 'undefined') return
  let styleEl = document.getElementById(VT_STYLE_ID) as HTMLStyleElement | null
  if (!styleEl) {
    styleEl = document.createElement('style')
    styleEl.id = VT_STYLE_ID
    styleEl.textContent = VT_STYLE_CSS
    document.head.appendChild(styleEl)
  }
}

function unmountViewTransitionStyle() {
  if (typeof document === 'undefined') return
  const styleEl = document.getElementById(VT_STYLE_ID)
  if (styleEl) {
    styleEl.remove()
  }
}

const themeListeners = new Set<() => void>()

function emitThemeChange() {
  themeListeners.forEach((listener) => listener())
}

function readStoredTheme(): AdminTheme {
  if (typeof window === 'undefined') return 'dark'
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    return raw === 'light' ? 'light' : 'dark'
  } catch {
    return 'dark'
  }
}

function persistStoredTheme(theme: AdminTheme) {
  try {
    window.localStorage.setItem(STORAGE_KEY, theme)
  } catch {
    // Ignora erro de quota ou modo privado restrito
  }
}

function applyThemeAttribute(theme: AdminTheme) {
  if (typeof document === 'undefined') return
  if (theme === 'light') {
    document.documentElement.setAttribute(THEME_ATTR, 'light')
  } else {
    document.documentElement.removeAttribute(THEME_ATTR)
  }
}

function subscribeTheme(listener: () => void): () => void {
  themeListeners.add(listener)

  const handleStorage = (event: StorageEvent) => {
    if (event.key === STORAGE_KEY || event.key === null) {
      listener()
    }
  }

  if (typeof window !== 'undefined') {
    window.addEventListener('storage', handleStorage)
  }

  return () => {
    themeListeners.delete(listener)
    if (typeof window !== 'undefined') {
      window.removeEventListener('storage', handleStorage)
    }
  }
}

function getServerThemeSnapshot(): AdminTheme {
  return 'dark'
}

function emptySubscribe(): () => void {
  return () => {}
}

function getClientMountedSnapshot(): boolean {
  return true
}

function getServerMountedSnapshot(): boolean {
  return false
}

const AdminThemeContext = createContext<AdminThemeContextValue | null>(null)

export function AdminThemeProvider({ children }: { children: React.ReactNode }) {
  const fallbackTimerRef = useRef<number | null>(null)
  const activeTransitionRef = useRef<ViewTransitionLike | null>(null)
  const vtSeqRef = useRef(0)

  const theme = useSyncExternalStore(
    subscribeTheme,
    readStoredTheme,
    getServerThemeSnapshot
  )

  const mounted = useSyncExternalStore(
    emptySubscribe,
    getClientMountedSnapshot,
    getServerMountedSnapshot
  )

  const setTheme = useCallback(
    (nextTheme: AdminTheme, _origin?: ThemeTransitionOrigin) => {
      void _origin
      const safeTheme: AdminTheme = nextTheme === 'light' ? 'light' : 'dark'
      const currentTheme = readStoredTheme()

      if (currentTheme === safeTheme) {
        persistStoredTheme(safeTheme)
        applyThemeAttribute(safeTheme)
        emitThemeChange()
        return
      }

      const doc = document as DocumentWithViewTransition

      // Caminho A: Cross-dissolve unificado via View Transitions API (sempre ativo quando suportado)
      if (typeof doc.startViewTransition === 'function') {
        if (activeTransitionRef.current) {
          try {
            activeTransitionRef.current.skipTransition?.()
          } catch {
            // Ignora caso a transição anterior já tenha sido concluída
          }
          activeTransitionRef.current = null
        }

        const seq = ++vtSeqRef.current
        mountViewTransitionStyle()
        document.documentElement.classList.add(VT_CLASS)
        // Força recálculo de estilo antes da captura para congelar todas as transições CSS individuais
        void document.documentElement.offsetHeight

        let transition: ViewTransitionLike | null = null
        let callbackExecuted = false

        const cleanupVt = () => {
          if (transition && activeTransitionRef.current === transition) {
            activeTransitionRef.current = null
          }
          if (vtSeqRef.current === seq) {
            document.documentElement.classList.remove(VT_CLASS)
            unmountViewTransitionStyle()
          }
        }

        try {
          transition = doc.startViewTransition(() => {
            callbackExecuted = true
            persistStoredTheme(safeTheme)
            applyThemeAttribute(safeTheme)
            flushSync(() => {
              emitThemeChange()
            })
          })

          activeTransitionRef.current = transition
          transition.ready.catch(() => {})
          transition.finished.catch(() => {}).finally(cleanupVt)
          return
        } catch {
          cleanupVt()
          if (callbackExecuted) {
            return
          }
        }
      }

      // Caminho B: Fallback uniforme sincronizado para navegadores sem View Transitions API
      if (fallbackTimerRef.current !== null) {
        window.clearTimeout(fallbackTimerRef.current)
      }
      document.documentElement.classList.add(FALLBACK_TRANSITION_CLASS)
      persistStoredTheme(safeTheme)
      applyThemeAttribute(safeTheme)
      emitThemeChange()

      fallbackTimerRef.current = window.setTimeout(() => {
        document.documentElement.classList.remove(FALLBACK_TRANSITION_CLASS)
        fallbackTimerRef.current = null
      }, FALLBACK_TRANSITION_MS)
    },
    []
  )

  const toggleTheme = useCallback(
    (origin?: ThemeTransitionOrigin) => {
      const current = readStoredTheme()
      setTheme(current === 'light' ? 'dark' : 'light', origin)
    },
    [setTheme]
  )

  // Sincroniza o atributo no <html> sempre que o tema muda enquanto o Admin está montado
  useEffect(() => {
    applyThemeAttribute(theme)
  }, [theme])

  // Limpeza estrita na desmontagem: garante zero vazamento ao sair de /admin/*
  useEffect(() => {
    return () => {
      if (activeTransitionRef.current) {
        try {
          activeTransitionRef.current.skipTransition?.()
        } catch {
          // Ignora caso a transição já tenha sido encerrada
        }
        activeTransitionRef.current = null
      }
      if (fallbackTimerRef.current !== null) {
        window.clearTimeout(fallbackTimerRef.current)
        fallbackTimerRef.current = null
      }
      if (typeof document !== 'undefined') {
        document.documentElement.removeAttribute(THEME_ATTR)
        document.documentElement.classList.remove(VT_CLASS, FALLBACK_TRANSITION_CLASS)
        unmountViewTransitionStyle()
      }
    }
  }, [])

  const value = useMemo<AdminThemeContextValue>(
    () => ({
      theme,
      toggleTheme,
      setTheme,
      mounted,
    }),
    [theme, toggleTheme, setTheme, mounted]
  )

  return (
    <AdminThemeContext.Provider value={value}>
      {children}
    </AdminThemeContext.Provider>
  )
}

export function useAdminTheme(): AdminThemeContextValue {
  const context = useContext(AdminThemeContext)
  if (!context) {
    throw new Error('useAdminTheme deve ser usado dentro de <AdminThemeProvider>.')
  }
  return context
}

export default AdminThemeProvider
