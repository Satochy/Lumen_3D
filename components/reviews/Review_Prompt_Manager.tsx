'use client'

import { useEffect, useRef, useState } from 'react'
import { usePathname } from 'next/navigation'
import {
  dismissReviewPromptAction,
  getPendingReviewPromptAction,
  type PendingReviewPromptData,
} from '@/app/actions/review_actions'
import Product_Review_Modal from './Product_Review_Modal'

const BLOCKED_PREFIXES = ['/admin', '/login', '/register', '/reset-password']

function isBlockedRoute(pathname: string): boolean {
  return BLOCKED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  )
}

export default function Review_Prompt_Manager() {
  const pathname = usePathname()
  const [promptData, setPromptData] = useState<PendingReviewPromptData | null>(null)
  const [isOpen, setIsOpen] = useState(false)
  const dismissedOrShownOrdersRef = useRef<Set<string>>(new Set())

  useEffect(() => {
    if (!pathname || isBlockedRoute(pathname)) {
      return
    }

    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search)
      if (params.has('reviewOrderId')) {
        return
      }
    }

    let cancelled = false

    getPendingReviewPromptAction()
      .then((res) => {
        if (cancelled || !res.success || !res.data) return
        if (dismissedOrShownOrdersRef.current.has(res.data.orderId)) return

        dismissedOrShownOrdersRef.current.add(res.data.orderId)
        setPromptData(res.data)
        setIsOpen(true)
      })
      .catch((error) => {
        console.error('Erro ao verificar prompt de avaliação:', error)
      })

    return () => {
      cancelled = true
    }
  }, [pathname])

  if (!promptData || !isOpen) {
    return null
  }

  return (
    <Product_Review_Modal
      key={promptData.orderId}
      isOpen={isOpen}
      onClose={() => setIsOpen(false)}
      orderId={promptData.orderId}
      shortId={promptData.shortId}
      deliveredAt={promptData.deliveredAt}
      items={promptData.items}
      initialStep="thank_you"
      onDismissPrompt={async (orderId) => {
        await dismissReviewPromptAction(orderId)
      }}
    />
  )
}
