'use client'

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import {
  getWishlistProductIdsAction,
  removeWishlistItemAction,
  toggleWishlistItemAction,
} from '@/app/actions/wishlist_actions'

export interface ToggleWishlistResult {
  success: boolean
  isWishlisted?: boolean
  requiresAuth?: boolean
  error?: string | null
}

interface WishlistContextType {
  wishlistedIds: Set<string>
  wishlistCount: number
  isHydrated: boolean
  isWishlisted: (productId: string) => boolean
  isToggling: (productId: string) => boolean
  toggleWishlist: (productId: string) => Promise<ToggleWishlistResult>
  removeFromWishlist: (productId: string) => Promise<boolean>
  refreshWishlist: () => Promise<void>
  hydrateWishlistIds: (ids: string[]) => void
  syncSessionUser: (userId: string | null) => void
}

const WishlistContext = createContext<WishlistContextType | undefined>(undefined)

export function WishlistProvider({ children }: { children: React.ReactNode }) {
  const [wishlistedIds, setWishlistedIds] = useState<Set<string>>(() => new Set())
  const [pendingIds, setPendingIds] = useState<Set<string>>(() => new Set())
  const [isHydrated, setIsHydrated] = useState(false)
  const lastSessionUserIdRef = useRef<string | null | undefined>(undefined)

  const refreshWishlist = useCallback(async () => {
    try {
      const res = await getWishlistProductIdsAction()
      if (res.success && Array.isArray(res.data)) {
        setWishlistedIds(new Set(res.data))
      }
    } catch (error) {
      console.error('Erro ao sincronizar lista de desejos:', error)
    } finally {
      setIsHydrated(true)
    }
  }, [])

  useEffect(() => {
    let cancelled = false

    getWishlistProductIdsAction()
      .then((res) => {
        if (!cancelled && res.success && Array.isArray(res.data)) {
          setWishlistedIds(new Set(res.data))
        }
      })
      .catch((error) => {
        console.error('Erro ao sincronizar lista de desejos:', error)
      })
      .finally(() => {
        if (!cancelled) {
          setIsHydrated(true)
        }
      })

    return () => {
      cancelled = true
    }
  }, [])

  const hydrateWishlistIds = useCallback((ids: string[]) => {
    setWishlistedIds(new Set(ids))
    setIsHydrated(true)
  }, [])

  const syncSessionUser = useCallback(
    (userId: string | null) => {
      if (lastSessionUserIdRef.current === userId) {
        return
      }
      lastSessionUserIdRef.current = userId

      if (!userId) {
        setWishlistedIds(new Set())
        setIsHydrated(true)
        return
      }

      void refreshWishlist()
    },
    [refreshWishlist]
  )

  const isWishlisted = useCallback(
    (productId: string) => wishlistedIds.has(productId),
    [wishlistedIds]
  )

  const isToggling = useCallback((productId: string) => pendingIds.has(productId), [pendingIds])

  const toggleWishlist = useCallback(
    async (productId: string): Promise<ToggleWishlistResult> => {
      if (pendingIds.has(productId)) {
        return { success: false, error: null }
      }

      const previouslyWishlisted = wishlistedIds.has(productId)

      setPendingIds((prev) => {
        const next = new Set(prev)
        next.add(productId)
        return next
      })

      // Atualização otimista
      setWishlistedIds((prev) => {
        const next = new Set(prev)
        if (previouslyWishlisted) {
          next.delete(productId)
        } else {
          next.add(productId)
        }
        return next
      })

      try {
        const result = await toggleWishlistItemAction(productId)

        if (!result.success || !result.data) {
          // Reverte o estado otimista se falhar ou exigir login
          setWishlistedIds((prev) => {
            const next = new Set(prev)
            if (previouslyWishlisted) {
              next.add(productId)
            } else {
              next.delete(productId)
            }
            return next
          })

          return {
            success: false,
            requiresAuth: result.requiresAuth,
            error: result.error,
          }
        }

        const confirmedState = result.data.isWishlisted
        setWishlistedIds((prev) => {
          const next = new Set(prev)
          if (confirmedState) {
            next.add(productId)
          } else {
            next.delete(productId)
          }
          return next
        })

        return {
          success: true,
          isWishlisted: confirmedState,
          error: null,
        }
      } catch (error) {
        console.error('Erro ao alternar favorito:', error)
        setWishlistedIds((prev) => {
          const next = new Set(prev)
          if (previouslyWishlisted) {
            next.add(productId)
          } else {
            next.delete(productId)
          }
          return next
        })
        return {
          success: false,
          error: 'Erro de comunicação ao atualizar favoritos.',
        }
      } finally {
        setPendingIds((prev) => {
          const next = new Set(prev)
          next.delete(productId)
          return next
        })
      }
    },
    [pendingIds, wishlistedIds]
  )

  const removeFromWishlist = useCallback(
    async (productId: string): Promise<boolean> => {
      if (pendingIds.has(productId)) return false

      const hadItem = wishlistedIds.has(productId)
      setPendingIds((prev) => {
        const next = new Set(prev)
        next.add(productId)
        return next
      })

      setWishlistedIds((prev) => {
        const next = new Set(prev)
        next.delete(productId)
        return next
      })

      try {
        const result = await removeWishlistItemAction(productId)
        if (!result.success) {
          if (hadItem) {
            setWishlistedIds((prev) => {
              const next = new Set(prev)
              next.add(productId)
              return next
            })
          }
          return false
        }
        return true
      } catch (error) {
        console.error('Erro ao remover da lista de desejos:', error)
        if (hadItem) {
          setWishlistedIds((prev) => {
            const next = new Set(prev)
            next.add(productId)
            return next
          })
        }
        return false
      } finally {
        setPendingIds((prev) => {
          const next = new Set(prev)
          next.delete(productId)
          return next
        })
      }
    },
    [pendingIds, wishlistedIds]
  )

  const value = useMemo<WishlistContextType>(
    () => ({
      wishlistedIds,
      wishlistCount: wishlistedIds.size,
      isHydrated,
      isWishlisted,
      isToggling,
      toggleWishlist,
      removeFromWishlist,
      refreshWishlist,
      hydrateWishlistIds,
      syncSessionUser,
    }),
    [
      wishlistedIds,
      isHydrated,
      isWishlisted,
      isToggling,
      toggleWishlist,
      removeFromWishlist,
      refreshWishlist,
      hydrateWishlistIds,
      syncSessionUser,
    ]
  )

  return <WishlistContext.Provider value={value}>{children}</WishlistContext.Provider>
}

export function useWishlist(): WishlistContextType {
  const ctx = useContext(WishlistContext)
  if (!ctx) {
    throw new Error('useWishlist deve ser utilizado dentro de um WishlistProvider')
  }
  return ctx
}
