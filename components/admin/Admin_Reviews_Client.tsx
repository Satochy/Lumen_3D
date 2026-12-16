'use client'

import React, { useCallback, useEffect, useMemo, useState, useTransition } from 'react'
import { createPortal } from 'react-dom'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  AlertTriangle,
  BarChart3,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  Link2,
  Loader2,
  Mail,
  Maximize2,
  MessageCircle,
  MessageSquare,
  Pin,
  PinOff,
  Save,
  Search,
  Send,
  ShieldAlert,
  Sparkles,
  Star,
  Trash2,
  TrendingUp,
  X,
} from 'lucide-react'
import { AdminMetricsAndFilterBar } from '@/components/admin/Admin_Metrics_And_Filter_Bar'
import Admin_Reviews_Export_Modal from '@/components/admin/Admin_Reviews_Export_Modal'
import Star_Rating from '@/components/reviews/Star_Rating'
import {
  deleteReviewAdminAction,
  moderateReviewVisibilityAction,
  resendOrderReviewEmailAction,
  saveReviewAdminNotesAction,
  toggleReviewFeaturedAction,
} from '@/app/actions/admin_review_actions'

export interface AdminReviewItem {
  id: string
  orderId: string
  orderShortId: string
  productId: string
  productTitle: string
  productSlug: string | null
  productImage: string | null
  userId: string
  authorUsername: string
  authorFullName: string
  authorEmail: string | null
  authorPhone: string | null
  authorAvatarUrl: string | null
  authorLocation: string
  rating: number
  comment: string
  isHidden: boolean
  isFeatured: boolean
  adminNotes: string | null
  moderationReason: string | null
  moderatedAt: string | null
  moderatedByUsername: string | null
  createdAt: string
  updatedAt: string
  orderCreatedAt: string
  orderDeliveredAt: string | null
}

export interface AdminPendingReviewOrder {
  orderId: string
  shortId: string
  deliveredAt: string | null
  createdAt: string
  customerUsername: string
  customerName: string
  customerEmail: string | null
  customerPhone: string | null
  pendingItems: Array<{
    productId: string
    productTitle: string
  }>
  reviewEmailSentAt: string | null
  reviewEmailResendCount: number
  reviewPromptDismissedAt: string | null
  canResendEmail: boolean
  nextResendAt: string | null
}

export interface StarDistributionBucket {
  band: 5 | 4 | 3 | 2 | 1
  label: string
  rangeHint: string
  count: number
  percentage: number
}

export interface ProductRankingEntry {
  productId: string
  productTitle: string
  productSlug: string | null
  averageRating: number
  minRating: number
  reviewCount: number
}

export interface CatalogThermometerData {
  distribution: StarDistributionBucket[]
  topRated: ProductRankingEntry[]
  alertProducts: ProductRankingEntry[]
}

export type MainTabKey = 'received' | 'pending'
export type ReviewFilterKey = 'all' | 'visible' | 'featured' | 'attention' | 'hidden'

interface AdminReviewsClientProps {
  initialReviews: AdminReviewItem[]
  initialPendingOrders: AdminPendingReviewOrder[]
  initialThermometer: CatalogThermometerData
  initialVisibleRealCount: number
  initialTab?: MainTabKey
  initialFilter?: ReviewFilterKey
}

const MODERATION_REASONS = [
  'Linguagem ofensiva / imprópria',
  'Spam ou avaliação de teste',
  'Conteúdo fora de contexto',
  'Solicitação do cliente',
  'Outro',
] as const

type ModerationReasonOption = (typeof MODERATION_REASONS)[number]

interface FeedbackBanner {
  type: 'success' | 'error' | 'info'
  message: string
}

interface ModerationModalState {
  mode: 'hide' | 'delete'
  review: AdminReviewItem
}

function formatDateBR(isoDate?: string | null): string {
  if (!isoDate) return '—'
  const parsed = new Date(isoDate)
  if (Number.isNaN(parsed.getTime())) return '—'
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone: 'America/Sao_Paulo',
  }).format(parsed)
}

function formatShortDateBR(isoDate?: string | null): string {
  if (!isoDate) return '—'
  const parsed = new Date(isoDate)
  if (Number.isNaN(parsed.getTime())) return '—'
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    timeZone: 'America/Sao_Paulo',
  }).format(parsed)
}

function formatDateTimeBR(isoDate?: string | null): string {
  if (!isoDate) return '—'
  const parsed = new Date(isoDate)
  if (Number.isNaN(parsed.getTime())) return '—'
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'America/Sao_Paulo',
  }).format(parsed)
}

function formatRatingBR(value: number): string {
  return value.toFixed(1).replace('.', ',')
}

function normalizeWhatsappDigits(phone?: string | null): string | null {
  if (!phone) return null
  const digits = phone.replace(/\D/g, '')
  if (digits.length < 10) return null
  if (digits.startsWith('55') && digits.length >= 12) return digits
  return `55${digits}`
}

function buildReviewWhatsappUrl(review: AdminReviewItem): string | null {
  const digits = normalizeWhatsappDigits(review.authorPhone)
  if (!digits) return null
  const customerGreeting = review.authorFullName.split(' ')[0] || review.authorUsername
  const text =
    review.rating <= 3
      ? `Olá, ${customerGreeting}! Aqui é da equipe Lúmen 3D. Vimos sua avaliação sobre "${review.productTitle}" (pedido #${review.orderShortId}) e gostaríamos muito de conversar com você para entender como podemos ajudar e melhorar sua experiência.`
      : `Olá, ${customerGreeting}! Aqui é da equipe Lúmen 3D. Passando para agradecer muito pela sua avaliação sobre "${review.productTitle}" (pedido #${review.orderShortId})! Se precisar de algo ou de novas peças em 3D, conte conosco.`
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`
}

function buildReviewMailtoUrl(review: AdminReviewItem): string | null {
  if (!review.authorEmail) return null
  const customerGreeting = review.authorFullName.split(' ')[0] || review.authorUsername
  const subject = `Lúmen 3D — Sobre sua avaliação do pedido #${review.orderShortId}`
  const body =
    review.rating <= 3
      ? `Olá, ${customerGreeting}!\n\nAgradecemos pelo seu feedback sobre "${review.productTitle}" (pedido #${review.orderShortId}).\n\nGostaríamos de entender melhor o ocorrido para oferecer o melhor suporte possível.\n\nAtenciosamente,\nEquipe Lúmen 3D`
      : `Olá, ${customerGreeting}!\n\nMuito obrigado por avaliar "${review.productTitle}" (pedido #${review.orderShortId}) na Lúmen 3D! Ficamos felizes com o seu retorno.\n\nSempre que precisar, estamos à disposição.\n\nAtenciosamente,\nEquipe Lúmen 3D`
  return `mailto:${review.authorEmail}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`
}

function buildPendingReviewUrl(orderId: string): string {
  const origin =
    typeof window !== 'undefined' && window.location.origin
      ? window.location.origin
      : ''
  return `${origin}/profile/orders?reviewOrderId=${orderId}`
}

function buildPendingWhatsappUrl(order: AdminPendingReviewOrder): string | null {
  const digits = normalizeWhatsappDigits(order.customerPhone)
  if (!digits) return null
  const customerGreeting = order.customerName.split(' ')[0] || order.customerUsername
  const reviewUrl = buildPendingReviewUrl(order.orderId)
  const itemsLabel = order.pendingItems.map((i) => i.productTitle).join(', ')
  const text = `Olá, ${customerGreeting}! Aqui é da equipe Lúmen 3D. Agradecemos pela sua compra (pedido #${order.shortId} — ${itemsLabel})! Se puder nos contar como foi sua experiência, leva menos de 1 minuto por este link direto: ${reviewUrl}`
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`
}

function buildPendingMailtoUrl(order: AdminPendingReviewOrder): string | null {
  if (!order.customerEmail) return null
  const customerGreeting = order.customerName.split(' ')[0] || order.customerUsername
  const reviewUrl = buildPendingReviewUrl(order.orderId)
  const subject = `Lúmen 3D — Conte como foi sua experiência no pedido #${order.shortId}`
  const body = `Olá, ${customerGreeting}!\n\nVimos que o seu pedido #${order.shortId} já foi entregue e esperamos que tenha gostado das suas peças em 3D!\n\nSe puder deixar uma rápida avaliação, basta acessar este link direto:\n${reviewUrl}\n\nMuito obrigado,\nEquipe Lúmen 3D`
  return `mailto:${order.customerEmail}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`
}

function computeThermometerFromReviews(reviews: AdminReviewItem[]): CatalogThermometerData {
  const visibleReviews = reviews.filter((r) => !r.isHidden)
  const total = visibleReviews.length

  const bandDefs: Array<{ band: 5 | 4 | 3 | 2 | 1; label: string; rangeHint: string }> = [
    { band: 5, label: '5 estrelas', rangeHint: '4,5 – 5,0' },
    { band: 4, label: '4 estrelas', rangeHint: '3,5 – 4,0' },
    { band: 3, label: '3 estrelas', rangeHint: '2,5 – 3,0' },
    { band: 2, label: '2 estrelas', rangeHint: '1,5 – 2,0' },
    { band: 1, label: '1 estrela', rangeHint: '1,0' },
  ]

  const bandCounts: Record<1 | 2 | 3 | 4 | 5, number> = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 }
  for (const rev of visibleReviews) {
    if (rev.rating >= 4.5) bandCounts[5] += 1
    else if (rev.rating >= 3.5) bandCounts[4] += 1
    else if (rev.rating >= 2.5) bandCounts[3] += 1
    else if (rev.rating >= 1.5) bandCounts[2] += 1
    else bandCounts[1] += 1
  }

  const distribution: StarDistributionBucket[] = bandDefs.map((def) => {
    const count = bandCounts[def.band]
    return {
      ...def,
      count,
      percentage: total > 0 ? Math.round((count / total) * 100) : 0,
    }
  })

  const byProduct = new Map<
    string,
    {
      productId: string
      productTitle: string
      productSlug: string | null
      sum: number
      minRating: number
      count: number
    }
  >()

  for (const rev of visibleReviews) {
    const existing = byProduct.get(rev.productId)
    if (!existing) {
      byProduct.set(rev.productId, {
        productId: rev.productId,
        productTitle: rev.productTitle,
        productSlug: rev.productSlug,
        sum: rev.rating,
        minRating: rev.rating,
        count: 1,
      })
    } else {
      existing.sum += rev.rating
      existing.minRating = Math.min(existing.minRating, rev.rating)
      existing.count += 1
    }
  }

  const entries: ProductRankingEntry[] = Array.from(byProduct.values()).map((p) => ({
    productId: p.productId,
    productTitle: p.productTitle,
    productSlug: p.productSlug,
    averageRating: Math.round((p.sum / p.count) * 10) / 10,
    minRating: p.minRating,
    reviewCount: p.count,
  }))

  const topRated = entries
    .filter((e) => e.averageRating > 3.5)
    .sort((a, b) => b.averageRating - a.averageRating || b.reviewCount - a.reviewCount)
    .slice(0, 3)

  const alertProducts = entries
    .filter((e) => e.averageRating <= 3.5 || e.minRating <= 3)
    .sort(
      (a, b) =>
        a.averageRating - b.averageRating ||
        a.minRating - b.minRating ||
        b.reviewCount - a.reviewCount
    )
    .slice(0, 3)

  return { distribution, topRated, alertProducts }
}

export default function Admin_Reviews_Client({
  initialReviews,
  initialPendingOrders,
  initialThermometer,
  initialVisibleRealCount,
  initialTab = 'received',
  initialFilter = 'all',
}: AdminReviewsClientProps) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()

  const [reviews, setReviews] = useState<AdminReviewItem[]>(initialReviews)
  const [prevInitialReviews, setPrevInitialReviews] = useState(initialReviews)
  if (initialReviews !== prevInitialReviews) {
    setPrevInitialReviews(initialReviews)
    setReviews(initialReviews)
  }

  const [pendingOrders, setPendingOrders] =
    useState<AdminPendingReviewOrder[]>(initialPendingOrders)
  const [prevInitialPendingOrders, setPrevInitialPendingOrders] =
    useState(initialPendingOrders)
  if (initialPendingOrders !== prevInitialPendingOrders) {
    setPrevInitialPendingOrders(initialPendingOrders)
    setPendingOrders(initialPendingOrders)
  }

  // Navegação e filtros
  const [activeTab, setActiveTab] = useState<MainTabKey>(initialTab)
  const [prevInitialTab, setPrevInitialTab] = useState<MainTabKey>(initialTab)
  if (initialTab !== prevInitialTab) {
    setPrevInitialTab(initialTab)
    setActiveTab(initialTab)
  }

  const [searchQuery, setSearchQuery] = useState('')
  const [activeFilter, setActiveFilter] = useState<ReviewFilterKey>(initialFilter)
  const [prevInitialFilter, setPrevInitialFilter] = useState<ReviewFilterKey>(initialFilter)
  if (initialFilter !== prevInitialFilter) {
    setPrevInitialFilter(initialFilter)
    setActiveFilter(initialFilter)
  }
  const [pendingSearchQuery, setPendingSearchQuery] = useState('')
  const [isThermometerOpen, setIsThermometerOpen] = useState(true)

  // Feedbacks e estados interativos
  const [banner, setBanner] = useState<FeedbackBanner | null>(null)
  const [busyReviewId, setBusyReviewId] = useState<string | null>(null)
  const [busyOrderId, setBusyOrderId] = useState<string | null>(null)
  const [copiedKey, setCopiedKey] = useState<string | null>(null)

  // Gaveta lateral de detalhes
  const [selectedReviewId, setSelectedReviewId] = useState<string | null>(null)
  const [drawerNotesDraft, setDrawerNotesDraft] = useState('')
  const [isSavingNotes, setIsSavingNotes] = useState(false)

  // Modal de motivo (Ocultar ou Excluir) e Modal de Exportação Analítica
  const [moderationModal, setModerationModal] = useState<ModerationModalState | null>(null)
  const [isExportModalOpen, setIsExportModalOpen] = useState(false)
  const [selectedReasonOption, setSelectedReasonOption] = useState<ModerationReasonOption>(
    MODERATION_REASONS[0]
  )
  const [customReasonDetail, setCustomReasonDetail] = useState('')
  const [modalError, setModalError] = useState<string | null>(null)
  const [isSubmittingModal, setIsSubmittingModal] = useState(false)

  const selectedReview = useMemo(
    () => (selectedReviewId ? reviews.find((r) => r.id === selectedReviewId) ?? null : null),
    [reviews, selectedReviewId]
  )

  // Sincroniza rascunho de nota interna ao abrir/trocar a avaliação selecionada na gaveta
  const openDrawerForReview = useCallback((review: AdminReviewItem) => {
    setSelectedReviewId(review.id)
    setDrawerNotesDraft(review.adminNotes ?? '')
  }, [])

  const closeDrawer = useCallback(() => {
    setSelectedReviewId(null)
    setDrawerNotesDraft('')
  }, [])

  const openModerationModal = useCallback((mode: 'hide' | 'delete', review: AdminReviewItem) => {
    setModerationModal({ mode, review })
    setSelectedReasonOption(MODERATION_REASONS[0])
    setCustomReasonDetail('')
    setModalError(null)
  }, [])

  const closeModerationModal = useCallback(() => {
    if (isSubmittingModal) return
    setModerationModal(null)
    setCustomReasonDetail('')
    setModalError(null)
  }, [isSubmittingModal])

  // Auto-esconde feedback de cópia
  useEffect(() => {
    if (!copiedKey) return
    const timer = window.setTimeout(() => setCopiedKey(null), 1800)
    return () => window.clearTimeout(timer)
  }, [copiedKey])

  // Trava scroll e registra Escape para Drawer/Modal
  useEffect(() => {
    if (!selectedReview && !moderationModal) return

    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      if (moderationModal) {
        closeModerationModal()
      } else if (selectedReview) {
        closeDrawer()
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [selectedReview, moderationModal, closeDrawer, closeModerationModal])

  // KPIs e contadores reativos
  const hasLocalDiffFromInitial = reviews !== initialReviews

  const visibleReviews = useMemo(() => reviews.filter((r) => !r.isHidden), [reviews])
  const visibleRealCount = hasLocalDiffFromInitial
    ? visibleReviews.length
    : initialVisibleRealCount
  const hiddenCount = useMemo(() => reviews.filter((r) => r.isHidden).length, [reviews])
  const featuredCount = useMemo(
    () => reviews.filter((r) => !r.isHidden && r.isFeatured).length,
    [reviews]
  )
  const attentionCount = useMemo(() => reviews.filter((r) => r.rating <= 3).length, [reviews])

  const averageVisibleRating = useMemo(() => {
    if (visibleReviews.length === 0) return 0
    const sum = visibleReviews.reduce((acc, r) => acc + r.rating, 0)
    return Math.round((sum / visibleReviews.length) * 10) / 10
  }, [visibleReviews])

  const thermometer = useMemo(
    () => (hasLocalDiffFromInitial ? computeThermometerFromReviews(reviews) : initialThermometer),
    [hasLocalDiffFromInitial, reviews, initialThermometer]
  )

  const filteredReviews = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return reviews.filter((review) => {
      if (activeFilter === 'visible' && review.isHidden) return false
      if (activeFilter === 'featured' && (!review.isFeatured || review.isHidden)) return false
      if (activeFilter === 'attention' && review.rating > 3) return false
      if (activeFilter === 'hidden' && !review.isHidden) return false

      if (!q) return true
      const searchable = [
        review.authorUsername,
        review.authorFullName,
        review.productTitle,
        review.comment,
        review.orderShortId,
        `#${review.orderShortId}`,
        review.authorLocation,
      ]
        .join(' ')
        .toLowerCase()
      return searchable.includes(q)
    })
  }, [reviews, activeFilter, searchQuery])

  const filteredPendingOrders = useMemo(() => {
    const q = pendingSearchQuery.trim().toLowerCase()
    if (!q) return pendingOrders
    return pendingOrders.filter((order) => {
      const searchable = [
        order.shortId,
        `#${order.shortId}`,
        order.customerUsername,
        order.customerName,
        order.customerEmail ?? '',
        order.customerPhone ?? '',
        ...order.pendingItems.map((i) => i.productTitle),
      ]
        .join(' ')
        .toLowerCase()
      return searchable.includes(q)
    })
  }, [pendingOrders, pendingSearchQuery])

  const filteredReviewIds = useMemo(
    () => filteredReviews.map((review) => review.id),
    [filteredReviews]
  )

  const handleCopyText = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text)
      setCopiedKey(key)
    } catch {
      setBanner({
        type: 'error',
        message: 'Não foi possível copiar para a área de transferência.',
      })
    }
  }

  // Ação: Fixar / Desafixar destaque
  const handleToggleFeatured = async (review: AdminReviewItem) => {
    if (review.isHidden) {
      setBanner({
        type: 'error',
        message: 'Reexiba a avaliação antes de fixá-la como destaque.',
      })
      return
    }

    const nextFeatured = !review.isFeatured
    setBusyReviewId(review.id)
    setBanner(null)

    try {
      const res = await toggleReviewFeaturedAction({
        reviewId: review.id,
        isFeatured: nextFeatured,
      })

      if (!res.success) {
        setBanner({ type: 'error', message: res.error || 'Erro ao atualizar destaque.' })
        return
      }

      setReviews((prev) =>
        prev.map((item) =>
          item.id === review.id ? { ...item, isFeatured: nextFeatured } : item
        )
      )
      setBanner({
        type: 'success',
        message: nextFeatured
          ? `Avaliação de @${review.authorUsername} fixada em destaque na vitrine.`
          : `Destaque removido da avaliação de @${review.authorUsername}.`,
      })
      startTransition(() => router.refresh())
    } finally {
      setBusyReviewId(null)
    }
  }

  // Ação: Reexibir avaliação oculta
  const handleUnhideReview = async (review: AdminReviewItem) => {
    setBusyReviewId(review.id)
    setBanner(null)

    try {
      const res = await moderateReviewVisibilityAction({
        reviewId: review.id,
        isHidden: false,
        reason: 'Reexibida pelo administrador',
      })

      if (!res.success || !res.data) {
        setBanner({ type: 'error', message: res.error || 'Erro ao reexibir avaliação.' })
        return
      }

      const updated = res.data
      setReviews((prev) =>
        prev.map((item) =>
          item.id === review.id
            ? {
                ...item,
                isHidden: false,
                moderationReason: updated.moderationReason,
                moderatedAt: updated.moderatedAt,
                moderatedByUsername: updated.moderatedByUsername,
              }
            : item
        )
      )
      setBanner({
        type: 'success',
        message: `Avaliação de @${review.authorUsername} reexibida na vitrine pública.`,
      })
      startTransition(() => router.refresh())
    } finally {
      setBusyReviewId(null)
    }
  }

  // Ação: Confirmar Ocultação ou Exclusão no Modal de Motivo
  const handleConfirmModerationModal = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (!moderationModal) return

    const detail = customReasonDetail.trim()
    if (selectedReasonOption === 'Outro' && detail.length < 3) {
      setModalError('Descreva o motivo com pelo menos 3 caracteres.')
      return
    }

    const composedReason =
      selectedReasonOption === 'Outro'
        ? detail
        : detail.length > 0
          ? `${selectedReasonOption} — ${detail}`
          : selectedReasonOption

    setIsSubmittingModal(true)
    setModalError(null)
    setBanner(null)

    try {
      if (moderationModal.mode === 'hide') {
        const res = await moderateReviewVisibilityAction({
          reviewId: moderationModal.review.id,
          isHidden: true,
          reason: composedReason,
        })

        if (!res.success || !res.data) {
          setModalError(res.error || 'Não foi possível ocultar a avaliação.')
          return
        }

        const updated = res.data
        setReviews((prev) =>
          prev.map((item) =>
            item.id === moderationModal.review.id
              ? {
                  ...item,
                  isHidden: true,
                  isFeatured: false,
                  moderationReason: updated.moderationReason,
                  moderatedAt: updated.moderatedAt,
                  moderatedByUsername: updated.moderatedByUsername,
                }
              : item
          )
        )
        setBanner({
          type: 'success',
          message: `Avaliação de @${moderationModal.review.authorUsername} ocultada da vitrine.`,
        })
      } else {
        const res = await deleteReviewAdminAction({
          reviewId: moderationModal.review.id,
          reason: composedReason,
        })

        if (!res.success) {
          setModalError(res.error || 'Não foi possível excluir a avaliação.')
          return
        }

        const deletedId = moderationModal.review.id
        setReviews((prev) => prev.filter((item) => item.id !== deletedId))
        if (selectedReviewId === deletedId) {
          closeDrawer()
        }
        setBanner({
          type: 'success',
          message: `Avaliação de @${moderationModal.review.authorUsername} excluída e registrada na auditoria do pedido #${moderationModal.review.orderShortId}.`,
        })
      }

      setModerationModal(null)
      setCustomReasonDetail('')
      startTransition(() => router.refresh())
    } finally {
      setIsSubmittingModal(false)
    }
  }

  // Ação: Salvar nota interna na gaveta lateral
  const handleSaveAdminNotes = async () => {
    if (!selectedReview) return
    setIsSavingNotes(true)
    setBanner(null)

    try {
      const res = await saveReviewAdminNotesAction({
        reviewId: selectedReview.id,
        adminNotes: drawerNotesDraft,
      })

      if (!res.success || !res.data) {
        setBanner({ type: 'error', message: res.error || 'Erro ao salvar nota interna.' })
        return
      }

      const savedNotes = res.data.adminNotes
      setReviews((prev) =>
        prev.map((item) =>
          item.id === selectedReview.id ? { ...item, adminNotes: savedNotes } : item
        )
      )
      setDrawerNotesDraft(savedNotes ?? '')
      setBanner({
        type: 'success',
        message: 'Nota interna de pós-venda salva com sucesso.',
      })
      startTransition(() => router.refresh())
    } finally {
      setIsSavingNotes(false)
    }
  }

  // Ação: Reenviar e-mail de convite (Aba 2)
  const handleResendReviewEmail = async (order: AdminPendingReviewOrder) => {
    setBusyOrderId(order.orderId)
    setBanner(null)

    try {
      const res = await resendOrderReviewEmailAction({ orderId: order.orderId })
      if (!res.success || !res.data) {
        setBanner({
          type: 'error',
          message: res.error || 'Não foi possível reenviar o e-mail de avaliação.',
        })
        return
      }

      const updated = res.data
      setPendingOrders((prev) =>
        prev.map((item) =>
          item.orderId === order.orderId
            ? {
                ...item,
                reviewEmailSentAt: updated.reviewEmailSentAt,
                reviewEmailResendCount: updated.reviewEmailResendCount,
                canResendEmail: false,
                nextResendAt: updated.nextResendAt,
              }
            : item
        )
      )

      setBanner({
        type: updated.mode === 'dev_log' ? 'info' : 'success',
        message:
          updated.mode === 'dev_log'
            ? `Convite do pedido #${order.shortId} registrado no log do servidor (modo local sem RESEND_API_KEY).`
            : `E-mail de convite reenviado para o pedido #${order.shortId}.`,
      })
      startTransition(() => router.refresh())
    } finally {
      setBusyOrderId(null)
    }
  }

  const mockProgressPercent = Math.min(100, Math.round((visibleRealCount / 3) * 100))

  // Gaveta Lateral de Detalhes via Portal (z-[90])
  const drawerNode =
    selectedReview && typeof document !== 'undefined'
      ? createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Detalhes da avaliação de @${selectedReview.authorUsername}`}
            onClick={closeDrawer}
            className="fixed inset-0 z-[90] flex items-center justify-center p-4 sm:p-6 bg-black/75 backdrop-blur-sm"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-4xl max-h-[90vh] bg-[#060a17] border border-slate-800/90 rounded-2xl shadow-2xl shadow-black/80 flex flex-col overflow-hidden text-slate-100"
            >
              {/* Topo do Modal */}
              <div className="px-6 py-4 border-b border-slate-800/80 flex items-center justify-between gap-4 bg-[#0a0e1a]/90 shrink-0">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-[11px] font-mono uppercase tracking-wider text-cyan-400 font-bold">
                      Pedido #{selectedReview.orderShortId}
                    </span>
                    {selectedReview.isFeatured && !selectedReview.isHidden && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-cyan-500/15 text-cyan-300 border border-cyan-500/35">
                        Destaque
                      </span>
                    )}
                    {selectedReview.isHidden && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-slate-800 text-slate-300 border border-slate-700">
                        Oculta
                      </span>
                    )}
                    {selectedReview.rating <= 3 && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-rose-500/15 text-rose-300 border border-rose-500/35">
                        Requer Atenção
                      </span>
                    )}
                  </div>
                  <h3 className="text-base font-extrabold text-white truncate mt-0.5">
                    Detalhes da Avaliação
                  </h3>
                </div>

                <button
                  type="button"
                  onClick={closeDrawer}
                  aria-label="Fechar detalhes da avaliação"
                  className="p-2 rounded-xl bg-slate-900 border border-slate-800 text-slate-400 hover:text-white hover:border-slate-700 transition cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Conteúdo rolável */}
              <div className="flex-1 overflow-y-auto p-6 space-y-6">
                {/* Comentário Integral + Nota */}
                <div className="bg-[#0a0e1a] border border-slate-800/80 rounded-2xl p-5 space-y-3">
                  <div className="flex items-center justify-between gap-3 flex-wrap">
                    <Star_Rating value={selectedReview.rating} size="md" showValueLabel />
                    <span className="text-[11px] text-slate-500 font-mono">
                      Enviada em {formatDateTimeBR(selectedReview.createdAt)}
                    </span>
                  </div>
                  <p className="text-sm text-slate-200 leading-relaxed whitespace-pre-line select-text">
                    &ldquo;{selectedReview.comment}&rdquo;
                  </p>
                </div>

                {/* Dados do Cliente e do Produto/Pedido */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="bg-[#0a0e1a] border border-slate-800/80 rounded-2xl p-4 space-y-3">
                    <span className="text-[10px] uppercase tracking-wider font-bold text-slate-500 block">
                      Dados do Cliente (Uso Interno)
                    </span>
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-full overflow-hidden border border-slate-700/80 bg-[#050811] shrink-0">
                        {selectedReview.authorAvatarUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={selectedReview.authorAvatarUrl}
                            alt={selectedReview.authorUsername}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="w-full h-full bg-cyan-950/60 text-cyan-300 font-bold text-sm flex items-center justify-center uppercase">
                            {selectedReview.authorUsername.charAt(0).toUpperCase() || 'L'}
                          </div>
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-white truncate">
                          @{selectedReview.authorUsername}
                        </p>
                        <p className="text-[11px] text-slate-400 truncate">
                          {selectedReview.authorFullName}
                        </p>
                      </div>
                    </div>

                    <div className="space-y-1.5 text-xs pt-2 border-t border-slate-800/70">
                      <p className="text-slate-400 truncate">
                        <span className="text-slate-500">Cidade: </span>
                        <span className="text-cyan-300 font-mono">
                          {selectedReview.authorLocation}
                        </span>
                      </p>
                      <p className="text-slate-400 truncate select-text">
                        <span className="text-slate-500">E-mail: </span>
                        <span className="text-slate-200">
                          {selectedReview.authorEmail || 'Não informado'}
                        </span>
                      </p>
                      <p className="text-slate-400 truncate select-text">
                        <span className="text-slate-500">Telefone: </span>
                        <span className="text-slate-200">
                          {selectedReview.authorPhone || 'Não informado'}
                        </span>
                      </p>
                    </div>
                  </div>

                  <div className="bg-[#0a0e1a] border border-slate-800/80 rounded-2xl p-4 flex flex-col justify-between gap-3">
                    <div className="space-y-2.5">
                      <span className="text-[10px] uppercase tracking-wider font-bold text-slate-500 block">
                        Produto &amp; Pedido
                      </span>
                      <div className="flex items-center gap-3">
                        <div className="w-12 h-12 rounded-xl overflow-hidden border border-slate-800 bg-[#050811] shrink-0 flex items-center justify-center">
                          {selectedReview.productImage ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={selectedReview.productImage}
                              alt={selectedReview.productTitle}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <Star className="w-5 h-5 text-cyan-500/40" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-white line-clamp-2">
                            {selectedReview.productTitle}
                          </p>
                          <p className="text-[11px] text-slate-400 mt-0.5">
                            Entregue em {formatDateBR(selectedReview.orderDeliveredAt)}
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-800/70">
                      {selectedReview.productSlug && (
                        <Link
                          href={`/marketplace/${selectedReview.productSlug}`}
                          target="_blank"
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-cyan-400 hover:text-cyan-300 transition"
                        >
                          <span>Ver na Loja</span>
                          <ExternalLink className="w-3 h-3" />
                        </Link>
                      )}
                      <span className="text-slate-700">•</span>
                      <Link
                        href="/admin/orders"
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-300 hover:text-white transition"
                      >
                        <span>Pedido #{selectedReview.orderShortId}</span>
                        <ExternalLink className="w-3 h-3" />
                      </Link>
                    </div>
                  </div>
                </div>

                {/* Bloco Destacado: Contato Direto com o Cliente */}
                <div className="bg-gradient-to-br from-cyan-950/35 via-[#0a0e1a] to-emerald-950/25 border border-cyan-500/30 rounded-2xl p-5 space-y-3.5">
                  <div>
                    <span className="text-[10px] uppercase tracking-widest font-bold text-cyan-400 block">
                      Pós-venda Direto (Privado)
                    </span>
                    <h4 className="text-sm font-extrabold text-white mt-0.5">
                      Contato Direto com o Cliente
                    </h4>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Responda diretamente ao comprador pelo WhatsApp ou E-mail sem expor tratativas na vitrine pública.
                    </p>
                  </div>

                  <div className="flex flex-col sm:flex-row gap-2.5">
                    {(() => {
                      const waUrl = buildReviewWhatsappUrl(selectedReview)
                      if (waUrl) {
                        return (
                          <a
                            href={waUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs transition shadow-lg shadow-emerald-500/15"
                          >
                            <MessageCircle className="w-4 h-4 shrink-0" />
                            <span>Responder via WhatsApp</span>
                          </a>
                        )
                      }
                      return (
                        <button
                          type="button"
                          disabled
                          title="Cliente sem telefone cadastrado"
                          className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900/70 border border-slate-800 text-slate-500 font-semibold text-xs cursor-not-allowed"
                        >
                          <MessageCircle className="w-4 h-4 shrink-0" />
                          <span>Sem telefone cadastrado</span>
                        </button>
                      )
                    })()}

                    {(() => {
                      const mailUrl = buildReviewMailtoUrl(selectedReview)
                      if (mailUrl) {
                        return (
                          <div className="flex-1 flex items-center gap-1.5">
                            <a
                              href={mailUrl}
                              className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-xs transition shadow-lg shadow-cyan-500/15"
                            >
                              <Mail className="w-4 h-4 shrink-0" />
                              <span>Responder via E-mail</span>
                            </a>
                            <button
                              type="button"
                              onClick={() =>
                                handleCopyText(
                                  selectedReview.authorEmail!,
                                  `drawer-email-${selectedReview.id}`
                                )
                              }
                              title="Copiar e-mail do cliente"
                              className="px-3 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 text-xs font-semibold inline-flex items-center gap-1 transition cursor-pointer shrink-0"
                            >
                              {copiedKey === `drawer-email-${selectedReview.id}` ? (
                                <>
                                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                                  <span className="text-emerald-300">Copiado</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="w-3.5 h-3.5 text-cyan-400" />
                                  <span>Copiar</span>
                                </>
                              )}
                            </button>
                          </div>
                        )
                      }
                      return (
                        <button
                          type="button"
                          disabled
                          className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900/70 border border-slate-800 text-slate-500 font-semibold text-xs cursor-not-allowed"
                        >
                          <Mail className="w-4 h-4 shrink-0" />
                          <span>Sem e-mail cadastrado</span>
                        </button>
                      )
                    })()}
                  </div>
                </div>

                {/* Bloco: Notas Internas de Pós-Venda */}
                <div className="bg-[#0a0e1a] border border-slate-800/80 rounded-2xl p-5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-200 flex items-center gap-2">
                      <FileText className="w-4 h-4 text-cyan-400" />
                      <span>Notas Internas de Pós-Venda</span>
                    </h4>
                    <span className="text-[10px] text-slate-500 font-mono">
                      Visível apenas no Admin
                    </span>
                  </div>

                  <textarea
                    value={drawerNotesDraft}
                    onChange={(e) => setDrawerNotesDraft(e.target.value)}
                    rows={4}
                    maxLength={1500}
                    placeholder="Registre tratativas feitas pelo WhatsApp/E-mail, reimpressão de cortesia, alinhamento com o cliente..."
                    className="w-full bg-[#050811] border border-slate-800 rounded-xl p-3 text-xs sm:text-sm text-slate-200 placeholder:text-slate-500 focus:outline-none focus:border-cyan-500/60 transition resize-none select-text"
                  />

                  <div className="flex items-center justify-between gap-3">
                    <span className="text-[11px] text-slate-500 font-mono">
                      {drawerNotesDraft.length}/1500
                    </span>
                    <button
                      type="button"
                      onClick={handleSaveAdminNotes}
                      disabled={isSavingNotes}
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/40 text-cyan-300 font-bold text-xs transition disabled:opacity-50 cursor-pointer"
                    >
                      {isSavingNotes ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Save className="w-3.5 h-3.5" />
                      )}
                      <span>Salvar Nota Interna</span>
                    </button>
                  </div>
                </div>

                {/* Bloco: Curadoria & Auditoria */}
                <div className="bg-[#0a0e1a] border border-slate-800/80 rounded-2xl p-5 space-y-4">
                  <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-200 flex items-center gap-2">
                    <ShieldAlert className="w-4 h-4 text-amber-400" />
                    <span>Curadoria &amp; Auditoria</span>
                  </h4>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => handleToggleFeatured(selectedReview)}
                      disabled={busyReviewId === selectedReview.id || selectedReview.isHidden}
                      className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs font-bold transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                        selectedReview.isFeatured
                          ? 'bg-cyan-500/20 border-cyan-400/50 text-cyan-200 hover:bg-cyan-500/25'
                          : 'bg-slate-900 border-slate-700 text-slate-200 hover:border-cyan-500/50 hover:text-cyan-300'
                      }`}
                    >
                      {selectedReview.isFeatured ? (
                        <>
                          <PinOff className="w-3.5 h-3.5" />
                          <span>Desafixar Destaque</span>
                        </>
                      ) : (
                        <>
                          <Pin className="w-3.5 h-3.5" />
                          <span>Fixar como Destaque</span>
                        </>
                      )}
                    </button>

                    {selectedReview.isHidden ? (
                      <button
                        type="button"
                        onClick={() => handleUnhideReview(selectedReview)}
                        disabled={busyReviewId === selectedReview.id}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border bg-emerald-500/15 border-emerald-500/40 text-emerald-300 hover:bg-emerald-500/25 text-xs font-bold transition cursor-pointer disabled:opacity-40"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>Reexibir na Vitrine</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => openModerationModal('hide', selectedReview)}
                        disabled={busyReviewId === selectedReview.id}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border bg-amber-500/15 border-amber-500/40 text-amber-300 hover:bg-amber-500/25 text-xs font-bold transition cursor-pointer disabled:opacity-40"
                      >
                        <EyeOff className="w-3.5 h-3.5" />
                        <span>Ocultar da Vitrine</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => openModerationModal('delete', selectedReview)}
                      disabled={busyReviewId === selectedReview.id}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border bg-rose-500/10 border-rose-500/35 text-rose-300 hover:bg-rose-500/20 text-xs font-bold transition cursor-pointer disabled:opacity-40"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Excluir Definitivamente</span>
                    </button>
                  </div>

                  {/* Histórico de Moderação */}
                  <div className="pt-3 border-t border-slate-800/80 text-xs space-y-1">
                    <span className="text-[10px] uppercase tracking-wider font-bold text-slate-500 block">
                      Histórico de Moderação
                    </span>
                    {selectedReview.moderatedAt || selectedReview.moderationReason ? (
                      <div className="bg-[#050811] border border-slate-800/80 rounded-xl p-3 space-y-1">
                        <p className="text-slate-300">
                          Moderada por{' '}
                          <span className="font-bold text-cyan-300">
                            @{selectedReview.moderatedByUsername || 'admin'}
                          </span>{' '}
                          em{' '}
                          <span className="font-mono text-slate-400">
                            {formatDateTimeBR(selectedReview.moderatedAt)}
                          </span>
                        </p>
                        {selectedReview.moderationReason && (
                          <p className="text-slate-400">
                            <span className="text-slate-500">Motivo: </span>
                            {selectedReview.moderationReason}
                          </p>
                        )}
                      </div>
                    ) : (
                      <p className="text-slate-500">
                        Nenhuma ação de moderação registrada para esta avaliação.
                      </p>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )
      : null

  // Modal de Motivo de Moderação (Ocultar ou Excluir) via Portal (z-[100])
  const moderationModalNode =
    moderationModal && typeof document !== 'undefined'
      ? createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label={
              moderationModal.mode === 'delete'
                ? 'Confirmar exclusão da avaliação'
                : 'Ocultar avaliação da vitrine'
            }
            onClick={closeModerationModal}
            className="fixed inset-0 z-[100] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          >
            <form
              onClick={(e) => e.stopPropagation()}
              onSubmit={handleConfirmModerationModal}
              className="w-full max-w-md bg-[#0a0e1a] border border-slate-800 rounded-2xl shadow-2xl shadow-black/80 overflow-hidden"
            >
              <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div
                    className={`w-9 h-9 rounded-xl flex items-center justify-center border ${
                      moderationModal.mode === 'delete'
                        ? 'bg-rose-500/15 border-rose-500/40 text-rose-400'
                        : 'bg-amber-500/15 border-amber-500/40 text-amber-400'
                    }`}
                  >
                    {moderationModal.mode === 'delete' ? (
                      <Trash2 className="w-4 h-4" />
                    ) : (
                      <EyeOff className="w-4 h-4" />
                    )}
                  </div>
                  <div>
                    <h3 className="text-sm font-extrabold text-white">
                      {moderationModal.mode === 'delete'
                        ? 'Excluir Avaliação Definitivamente'
                        : 'Ocultar Avaliação da Vitrine'}
                    </h3>
                    <p className="text-[11px] text-slate-400">
                      @{moderationModal.review.authorUsername} • Pedido #
                      {moderationModal.review.orderShortId}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={closeModerationModal}
                  disabled={isSubmittingModal}
                  aria-label="Fechar modal"
                  className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 space-y-4">
                {moderationModal.mode === 'delete' && (
                  <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/35 text-xs text-rose-200 flex items-start gap-2.5">
                    <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                    <span>
                      <strong>Ação irreversível:</strong> a avaliação será removida permanentemente
                      do banco e o motivo ficará registrado na trilha de auditoria do pedido{' '}
                      <strong>#{moderationModal.review.orderShortId}</strong>.
                    </span>
                  </div>
                )}

                <div className="space-y-1.5">
                  <label
                    htmlFor="moderation-reason-select"
                    className="block text-xs font-semibold text-slate-300"
                  >
                    Motivo da moderação
                  </label>
                  <select
                    id="moderation-reason-select"
                    value={selectedReasonOption}
                    onChange={(e) => {
                      setSelectedReasonOption(e.target.value as ModerationReasonOption)
                      setModalError(null)
                    }}
                    className="w-full bg-[#050811] border border-slate-800 rounded-xl px-3.5 py-2.5 text-sm text-slate-100 focus:outline-none focus:border-cyan-500/60"
                  >
                    {MODERATION_REASONS.map((option) => (
                      <option key={option} value={option}>
                        {option}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="moderation-reason-detail"
                    className="block text-xs font-semibold text-slate-300"
                  >
                    Detalhamento{' '}
                    {selectedReasonOption === 'Outro' ? (
                      <span className="text-rose-400">(obrigatório)</span>
                    ) : (
                      <span className="text-slate-500">(opcional)</span>
                    )}
                  </label>
                  <textarea
                    id="moderation-reason-detail"
                    rows={3}
                    maxLength={400}
                    value={customReasonDetail}
                    onChange={(e) => {
                      setCustomReasonDetail(e.target.value)
                      setModalError(null)
                    }}
                    placeholder={
                      selectedReasonOption === 'Outro'
                        ? 'Descreva claramente o motivo desta ação...'
                        : 'Adicione observações extras para a trilha de auditoria (opcional)...'
                    }
                    className="w-full bg-[#050811] border border-slate-800 rounded-xl p-3 text-xs sm:text-sm text-slate-200 placeholder:text-slate-500 focus:outline-none focus:border-cyan-500/60 resize-none select-text"
                  />
                </div>

                {modalError && (
                  <p className="text-xs text-rose-400 font-medium" role="alert">
                    {modalError}
                  </p>
                )}
              </div>

              <div className="px-5 py-4 border-t border-slate-800 bg-[#050811]/60 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={closeModerationModal}
                  disabled={isSubmittingModal}
                  className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 text-xs font-bold transition cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingModal}
                  className={`px-4 py-2 rounded-xl text-xs font-extrabold inline-flex items-center gap-2 transition cursor-pointer disabled:opacity-50 ${
                    moderationModal.mode === 'delete'
                      ? 'bg-rose-500 hover:bg-rose-400 text-white shadow-lg shadow-rose-500/20'
                      : 'bg-amber-500 hover:bg-amber-400 text-slate-950 shadow-lg shadow-amber-500/20'
                  }`}
                >
                  {isSubmittingModal && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>
                    {moderationModal.mode === 'delete'
                      ? 'Confirmar Exclusão'
                      : 'Confirmar Ocultação'}
                  </span>
                </button>
              </div>
            </form>
          </div>,
          document.body
        )
      : null

  return (
    <div className="space-y-4">
      {/* Barra Superior: Contador simples de Total à esquerda + Seletor de Abas à direita */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        {/* Contador simples de total (mesmo modelo das demais páginas do painel) */}
        <div className="flex items-center gap-2 text-sm">
          <span className="text-gray-400 font-medium">Total de Avaliações</span>
          <span className="text-cyan-400 font-bold font-mono tracking-wide">
            {reviews.length}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => setIsExportModalOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#0a0e1a] hover:bg-white/5 border border-gray-800 hover:border-cyan-500/40 text-gray-200 hover:text-white font-semibold text-xs transition cursor-pointer"
          >
            <Download className="w-4 h-4 text-emerald-400" />
            <span>Exportar Dados</span>
          </button>

          <div
            role="tablist"
            aria-label="Abas de gestão de avaliações"
            className="inline-flex items-center p-1 rounded-xl bg-[#0a0e1a] border border-slate-800/80 w-fit shrink-0"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'received'}
              onClick={() => setActiveTab('received')}
              className={`px-4 py-2 rounded-lg text-xs font-bold inline-flex items-center gap-2 transition cursor-pointer ${
                activeTab === 'received'
                  ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-500/40 shadow-sm'
                  : 'text-slate-400 hover:text-white border border-transparent'
              }`}
            >
              <Star className="w-3.5 h-3.5" />
              <span>Avaliações Recebidas</span>
              <span className="px-1.5 py-0.5 rounded-full text-[10px] font-mono bg-[#050811] text-cyan-300 border border-slate-800">
                {reviews.length}
              </span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'pending'}
              onClick={() => setActiveTab('pending')}
              className={`px-4 py-2 rounded-lg text-xs font-bold inline-flex items-center gap-2 transition cursor-pointer ${
                activeTab === 'pending'
                  ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-500/40 shadow-sm'
                  : 'text-slate-400 hover:text-white border border-transparent'
              }`}
            >
              <Clock className="w-3.5 h-3.5" />
              <span>Aguardando Avaliação</span>
              <span className="px-1.5 py-0.5 rounded-full text-[10px] font-mono bg-[#050811] text-amber-300 border border-slate-800">
                {pendingOrders.length}
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* Banner de Meta / Lembrete para Retirar os Mocks */}
      {visibleRealCount < 3 ? (
        <div className="bg-[#0a0e1a] border border-cyan-500/25 rounded-2xl px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-cyan-500/15 border border-cyan-500/30 text-cyan-400 flex items-center justify-center shrink-0">
              <Sparkles className="w-4 h-4" />
            </div>
            <p className="text-xs text-slate-200 leading-snug">
              <strong className="text-cyan-300 font-extrabold tabular-nums">
                {visibleRealCount}/3 avaliações reais visíveis
              </strong>{' '}
              — faltam{' '}
              <strong className="text-white">{3 - visibleRealCount}</strong> para atingir a meta e
              retirar os depoimentos mockados.
            </p>
          </div>
          <div className="w-full sm:w-44 h-2 rounded-full bg-[#050811] border border-slate-800 overflow-hidden shrink-0">
            <div
              style={{ width: `${mockProgressPercent}%` }}
              className="h-full rounded-full bg-gradient-to-r from-cyan-500 to-emerald-400 transition-all duration-300"
            />
          </div>
        </div>
      ) : (
        <div className="bg-amber-500/10 border border-amber-500/35 rounded-2xl px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-400 flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-4 h-4" />
            </div>
            <p className="text-xs text-slate-200 leading-snug">
              <strong className="text-amber-300 font-extrabold tabular-nums">
                Meta atingida ({visibleRealCount}/3 avaliações reais visíveis)
              </strong>{' '}
              — lembrete: você já pode retirar os depoimentos mockados da vitrine.
            </p>
          </div>
          <span className="px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider font-mono bg-amber-500/15 text-amber-300 border border-amber-500/30 shrink-0 w-fit">
            Retirar Mocks
          </span>
        </div>
      )}

      {/* Feedback Banner */}
      {banner && (
        <div
          role="status"
          className={`flex items-center justify-between gap-3 px-4 py-3 rounded-xl border text-xs font-semibold ${
            banner.type === 'success'
              ? 'bg-emerald-500/10 border-emerald-500/35 text-emerald-300'
              : banner.type === 'info'
                ? 'bg-cyan-500/10 border-cyan-500/35 text-cyan-300'
                : 'bg-rose-500/10 border-rose-500/35 text-rose-300'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            {banner.type === 'error' ? (
              <AlertTriangle className="w-4 h-4 shrink-0" />
            ) : (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            )}
            <span>{banner.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setBanner(null)}
            aria-label="Fechar aviso"
            className="text-current opacity-70 hover:opacity-100 transition cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* ==================== ABA 1: AVALIAÇÕES RECEBIDAS ==================== */}
      {activeTab === 'received' && (
        <div className="space-y-4">
          {/* 1) KPIs + Barra Unificada */}
          <AdminMetricsAndFilterBar<ReviewFilterKey>
            metrics={[
              {
                id: 'avg',
                label: 'Média Real',
                value:
                  visibleReviews.length > 0 ? `${formatRatingBR(averageVisibleRating)} / 5` : '—',
                valueColorClass: 'text-amber-400',
                icon: (
                  <div className="w-10 h-10 rounded-xl bg-amber-500/10 border border-amber-500/25 flex items-center justify-center text-amber-400">
                    <Star className="w-5 h-5 fill-amber-400/25" />
                  </div>
                ),
              },
              {
                id: 'visible',
                label: 'Visíveis na Vitrine',
                value: visibleReviews.length,
                valueColorClass: 'text-emerald-400',
                icon: (
                  <div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/25 flex items-center justify-center text-emerald-400">
                    <Eye className="w-5 h-5" />
                  </div>
                ),
              },
              {
                id: 'attention',
                label: 'Requer Atenção (≤ 3★)',
                value: attentionCount,
                valueColorClass: 'text-rose-400',
                showPulseDot: attentionCount > 0,
                dotColorClass: 'bg-rose-400 animate-pulse',
                icon: (
                  <div className="w-10 h-10 rounded-xl bg-rose-500/10 border border-rose-500/25 flex items-center justify-center text-rose-400">
                    <AlertTriangle className="w-5 h-5" />
                  </div>
                ),
              },
              {
                id: 'hidden',
                label: 'Ocultas',
                value: hiddenCount,
                valueColorClass: 'text-slate-400',
                icon: (
                  <div className="w-10 h-10 rounded-xl bg-slate-800/70 border border-slate-700/70 flex items-center justify-center text-slate-400">
                    <EyeOff className="w-5 h-5" />
                  </div>
                ),
              },
            ]}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            searchPlaceholder="Buscar por @username, produto, comentário ou #pedido..."
            activeFilter={activeFilter}
            onFilterChange={setActiveFilter}
            filters={[
              {
                id: 'all',
                label: 'Todas',
                count: reviews.length,
                icon: <MessageSquare className="w-3.5 h-3.5" />,
              },
              {
                id: 'visible',
                label: 'Visíveis',
                count: visibleReviews.length,
                icon: <Eye className="w-3.5 h-3.5" />,
                activeColorClass:
                  'bg-emerald-500/15 border-emerald-500/40 text-emerald-300 shadow-sm',
              },
              {
                id: 'featured',
                label: 'Destaques',
                count: featuredCount,
                icon: <Pin className="w-3.5 h-3.5" />,
                activeColorClass: 'bg-cyan-500/15 border-cyan-500/40 text-cyan-300 shadow-sm',
              },
              {
                id: 'attention',
                label: 'Requer Atenção',
                count: attentionCount,
                icon: <AlertTriangle className="w-3.5 h-3.5" />,
                activeColorClass: 'bg-rose-500/15 border-rose-500/40 text-rose-300 shadow-sm',
              },
              {
                id: 'hidden',
                label: 'Ocultas',
                count: hiddenCount,
                icon: <EyeOff className="w-3.5 h-3.5" />,
                activeColorClass: 'bg-slate-700/60 border-slate-500/50 text-slate-200 shadow-sm',
              },
            ]}
          />

          {/* 3) Termômetro do Catálogo (recolhível, grid 2 colunas) */}
          <div className="bg-[#0a0e1a] border border-slate-800/80 rounded-2xl overflow-hidden">
            <button
              type="button"
              onClick={() => setIsThermometerOpen((prev) => !prev)}
              aria-expanded={isThermometerOpen}
              className="w-full px-5 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-slate-900/40 transition cursor-pointer"
            >
              <div className="flex items-center gap-2.5">
                <BarChart3 className="w-4 h-4 text-cyan-400" />
                <span className="text-xs sm:text-sm font-extrabold text-white">
                  Termômetro do Catálogo
                </span>
                <span className="text-[11px] text-slate-500 hidden sm:inline">
                  Distribuição de estrelas, destaques positivos e peças em alerta
                </span>
              </div>
              {isThermometerOpen ? (
                <ChevronUp className="w-4 h-4 text-slate-400" />
              ) : (
                <ChevronDown className="w-4 h-4 text-slate-400" />
              )}
            </button>

            {isThermometerOpen && (
              <div className="px-5 pb-5 pt-2 border-t border-slate-800/70 grid grid-cols-1 lg:grid-cols-12 gap-6">
                {/* Esquerda: Distribuição de Estrelas (5 faixas) */}
                <div className="lg:col-span-5 space-y-2.5">
                  <span className="text-[10px] uppercase tracking-wider font-bold text-slate-500 block">
                    Distribuição de Notas (Visíveis)
                  </span>
                  <div className="space-y-2">
                    {thermometer.distribution.map((bucket) => (
                      <div key={bucket.band} className="flex items-center gap-3 text-xs">
                        <div className="w-28 shrink-0 flex items-center justify-between gap-1">
                          <span className="font-bold text-slate-200">{bucket.band}★</span>
                          <span className="text-[10px] font-mono text-slate-500">
                            [{bucket.rangeHint}]
                          </span>
                        </div>
                        <div className="flex-1 h-2.5 rounded-full bg-[#050811] border border-slate-800/90 overflow-hidden">
                          <div
                            style={{ width: `${bucket.percentage}%` }}
                            className={`h-full rounded-full transition-all duration-300 ${
                              bucket.band >= 4
                                ? 'bg-amber-400'
                                : bucket.band === 3
                                  ? 'bg-cyan-400'
                                  : 'bg-rose-400'
                            }`}
                          />
                        </div>
                        <span className="w-16 text-right font-mono text-[11px] text-slate-400 tabular-nums shrink-0">
                          {bucket.count} ({bucket.percentage}%)
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Direita: Mais Bem Avaliados vs Peças em Alerta */}
                <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {/* Top 3 Mais Bem Avaliados */}
                  <div className="bg-[#050811]/70 border border-slate-800/80 rounded-xl p-4 space-y-3">
                    <div className="flex items-center gap-2 text-xs font-bold text-emerald-400">
                      <TrendingUp className="w-4 h-4" />
                      <span>Mais Bem Avaliados</span>
                    </div>

                    {thermometer.topRated.length === 0 ? (
                      <p className="text-xs text-slate-500">
                        Nenhum produto com média acima de 3,5★ ainda.
                      </p>
                    ) : (
                      <div className="space-y-2.5">
                        {thermometer.topRated.map((prod) => (
                          <div
                            key={prod.productId}
                            className="flex items-center justify-between gap-2 text-xs pb-2 border-b border-slate-800/60 last:border-0 last:pb-0"
                          >
                            <div className="min-w-0">
                              {prod.productSlug ? (
                                <Link
                                  href={`/marketplace/${prod.productSlug}`}
                                  target="_blank"
                                  className="font-semibold text-slate-200 hover:text-cyan-300 transition truncate block"
                                >
                                  {prod.productTitle}
                                </Link>
                              ) : (
                                <span className="font-semibold text-slate-200 truncate block">
                                  {prod.productTitle}
                                </span>
                              )}
                              <div className="flex items-center gap-1.5 mt-0.5">
                                <Star_Rating value={prod.averageRating} size="xs" />
                                <span className="text-[11px] text-amber-300 font-bold tabular-nums">
                                  {formatRatingBR(prod.averageRating)}
                                </span>
                                <span className="text-[10px] text-slate-500">
                                  ({prod.reviewCount})
                                </span>
                              </div>
                            </div>
                            {prod.productSlug && (
                              <Link
                                href={`/marketplace/${prod.productSlug}`}
                                target="_blank"
                                aria-label={`Abrir ${prod.productTitle}`}
                                className="p-1.5 rounded-lg text-slate-400 hover:text-cyan-300 hover:bg-slate-800/70 transition shrink-0"
                              >
                                <ExternalLink className="w-3.5 h-3.5" />
                              </Link>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Até 3 Peças em Alerta */}
                  <div className="bg-[#050811]/70 border border-slate-800/80 rounded-xl p-4 space-y-3">
                    <div className="flex items-center gap-2 text-xs font-bold text-rose-400">
                      <AlertTriangle className="w-4 h-4" />
                      <span>Peças em Alerta</span>
                    </div>

                    {thermometer.alertProducts.length === 0 ? (
                      <p className="text-xs text-slate-500">
                        Nenhuma peça com média ≤ 3,5★ ou nota baixa no momento.
                      </p>
                    ) : (
                      <div className="space-y-2.5">
                        {thermometer.alertProducts.map((prod) => (
                          <div
                            key={prod.productId}
                            className="flex items-center justify-between gap-2 text-xs pb-2 border-b border-slate-800/60 last:border-0 last:pb-0"
                          >
                            <div className="min-w-0">
                              {prod.productSlug ? (
                                <Link
                                  href={`/marketplace/${prod.productSlug}`}
                                  target="_blank"
                                  className="font-semibold text-slate-200 hover:text-rose-300 transition truncate block"
                                >
                                  {prod.productTitle}
                                </Link>
                              ) : (
                                <span className="font-semibold text-slate-200 truncate block">
                                  {prod.productTitle}
                                </span>
                              )}
                              <div className="flex items-center gap-1.5 mt-0.5">
                                <Star_Rating value={prod.averageRating} size="xs" />
                                <span className="text-[11px] text-rose-300 font-bold tabular-nums">
                                  {formatRatingBR(prod.averageRating)}
                                </span>
                                <span className="text-[10px] text-slate-500">
                                  ({prod.reviewCount} • mín. {formatRatingBR(prod.minRating)})
                                </span>
                              </div>
                            </div>
                            {prod.productSlug && (
                              <Link
                                href={`/marketplace/${prod.productSlug}`}
                                target="_blank"
                                aria-label={`Abrir ${prod.productTitle}`}
                                className="p-1.5 rounded-lg text-slate-400 hover:text-cyan-300 hover:bg-slate-800/70 transition shrink-0"
                              >
                                <ExternalLink className="w-3.5 h-3.5" />
                              </Link>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* 4) Tabela / Lista de Avaliações */}
          <div className="bg-[#0a0e1a] border border-slate-800/80 rounded-2xl overflow-hidden">
            {filteredReviews.length === 0 ? (
              <div className="p-10 text-center space-y-2">
                <MessageSquare className="w-8 h-8 text-slate-600 mx-auto" />
                <p className="text-sm font-bold text-slate-300">
                  Nenhuma avaliação encontrada com os filtros atuais
                </p>
                <p className="text-xs text-slate-500">
                  Ajuste a busca ou troque o filtro para visualizar outras avaliações.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-800/80 bg-[#050811]/70 text-[11px] uppercase tracking-wider text-slate-400 font-bold">
                      <th className="py-3.5 px-5">Cliente</th>
                      <th className="py-3.5 px-5">Produto &amp; Pedido</th>
                      <th className="py-3.5 px-5 text-center">Nota</th>
                      <th className="py-3.5 px-5 text-center">Status</th>
                      <th className="py-3.5 px-5 text-right">Ações Rápidas</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70 text-xs">
                    {filteredReviews.map((review) => {
                      const waUrl = buildReviewWhatsappUrl(review)
                      const mailUrl = buildReviewMailtoUrl(review)
                      const isRowBusy = busyReviewId === review.id || isPending
                      const initial = review.authorUsername.trim().charAt(0).toUpperCase() || 'L'

                      return (
                        <tr
                          key={review.id}
                          className={`hover:bg-slate-900/40 transition-colors ${
                            review.isHidden ? 'opacity-70' : ''
                          }`}
                        >
                          {/* Cliente */}
                          <td className="py-4 px-5 align-middle">
                            <div className="flex items-center gap-3 min-w-[170px]">
                              <div className="w-9 h-9 rounded-full overflow-hidden border border-slate-700/80 bg-[#050811] shrink-0">
                                {review.authorAvatarUrl ? (
                                  // eslint-disable-next-line @next/next/no-img-element
                                  <img
                                    src={review.authorAvatarUrl}
                                    alt={review.authorUsername}
                                    className="w-full h-full object-cover"
                                  />
                                ) : (
                                  <div className="w-full h-full bg-cyan-950/60 text-cyan-300 font-bold text-xs flex items-center justify-center uppercase">
                                    {initial}
                                  </div>
                                )}
                              </div>
                              <div className="min-w-0">
                                <p className="font-bold text-white truncate max-w-[160px]">
                                  @{review.authorUsername}
                                </p>
                                <p className="text-[11px] text-cyan-400/90 font-mono truncate max-w-[160px] mt-0.5">
                                  {review.authorLocation}
                                </p>
                              </div>
                            </div>
                          </td>

                          {/* Produto & Pedido */}
                          <td className="py-4 px-5 align-middle min-w-[190px] max-w-[260px]">
                            {review.productSlug ? (
                              <Link
                                href={`/marketplace/${review.productSlug}`}
                                target="_blank"
                                className="font-bold text-slate-200 hover:text-cyan-300 transition line-clamp-1"
                              >
                                {review.productTitle}
                              </Link>
                            ) : (
                              <span className="font-bold text-slate-200 line-clamp-1 block">
                                {review.productTitle}
                              </span>
                            )}
                            <div className="flex items-center gap-1.5 text-[11px] text-slate-400 mt-1 font-mono">
                              <span className="text-cyan-400/90">#{review.orderShortId}</span>
                              <span className="text-slate-600">•</span>
                              <span>{formatDateBR(review.createdAt)}</span>
                            </div>
                          </td>

                          {/* Nota */}
                          <td className="py-4 px-5 align-middle text-center min-w-[170px]">
                            <div className="inline-flex flex-col items-center justify-center gap-1.5">
                              <Star_Rating value={review.rating} size="sm" showValueLabel />
                              {(review.rating <= 3 || review.adminNotes) && (
                                <div className="flex items-center justify-center gap-1.5 flex-wrap">
                                  {review.rating <= 3 && (
                                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-500/15 text-rose-300 border border-rose-500/35">
                                      Atenção
                                    </span>
                                  )}
                                  {review.adminNotes && (
                                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-500/15 text-indigo-300 border border-indigo-500/35">
                                      Nota Interna
                                    </span>
                                  )}
                                </div>
                              )}
                            </div>
                          </td>

                          {/* Status */}
                          <td className="py-4 px-5 align-middle text-center whitespace-nowrap">
                            {review.isHidden ? (
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-slate-800/80 text-slate-300 border border-slate-700">
                                <EyeOff className="w-3 h-3" />
                                Oculta
                              </span>
                            ) : review.isFeatured ? (
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-cyan-500/15 text-cyan-300 border border-cyan-500/35">
                                <Sparkles className="w-3 h-3" />
                                Destaque
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-500/35">
                                <Eye className="w-3 h-3" />
                                Visível
                              </span>
                            )}
                          </td>

                          {/* Ações Rápidas */}
                          <td className="py-4 px-5 align-middle">
                            <div className="flex items-center justify-end gap-2">
                              {/* WhatsApp */}
                              {waUrl ? (
                                <a
                                  href={waUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  title="Responder via WhatsApp"
                                  aria-label="Responder via WhatsApp"
                                  className="p-2 rounded-lg bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/30 text-emerald-400 transition"
                                >
                                  <MessageCircle className="w-3.5 h-3.5" />
                                </a>
                              ) : (
                                <button
                                  type="button"
                                  disabled
                                  title="Cliente sem telefone cadastrado"
                                  aria-label="Cliente sem telefone cadastrado"
                                  className="p-2 rounded-lg bg-slate-900/60 border border-slate-800 text-slate-600 cursor-not-allowed"
                                >
                                  <MessageCircle className="w-3.5 h-3.5" />
                                </button>
                              )}

                              {/* E-mail */}
                              {mailUrl ? (
                                <a
                                  href={mailUrl}
                                  title="Responder via E-mail"
                                  aria-label="Responder via E-mail"
                                  className="p-2 rounded-lg bg-cyan-500/10 hover:bg-cyan-500/20 border border-cyan-500/30 text-cyan-400 transition"
                                >
                                  <Mail className="w-3.5 h-3.5" />
                                </a>
                              ) : (
                                <button
                                  type="button"
                                  disabled
                                  title="Cliente sem e-mail cadastrado"
                                  aria-label="Cliente sem e-mail cadastrado"
                                  className="p-2 rounded-lg bg-slate-900/60 border border-slate-800 text-slate-600 cursor-not-allowed"
                                >
                                  <Mail className="w-3.5 h-3.5" />
                                </button>
                              )}

                              {/* Destaque */}
                              <button
                                type="button"
                                onClick={() => handleToggleFeatured(review)}
                                disabled={isRowBusy || review.isHidden}
                                title={
                                  review.isHidden
                                    ? 'Reexiba antes de destacar'
                                    : review.isFeatured
                                      ? 'Desafixar destaque'
                                      : 'Fixar como destaque'
                                }
                                aria-label={
                                  review.isFeatured ? 'Desafixar destaque' : 'Fixar como destaque'
                                }
                                className={`p-2 rounded-lg border transition cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed ${
                                  review.isFeatured
                                    ? 'bg-cyan-500/20 border-cyan-400/50 text-cyan-300'
                                    : 'bg-slate-900/80 border-slate-800 text-slate-400 hover:border-cyan-500/40 hover:text-cyan-300'
                                }`}
                              >
                                {review.isFeatured ? (
                                  <PinOff className="w-3.5 h-3.5" />
                                ) : (
                                  <Pin className="w-3.5 h-3.5" />
                                )}
                              </button>

                              {/* Ocultar / Exibir */}
                              <button
                                type="button"
                                onClick={() =>
                                  review.isHidden
                                    ? handleUnhideReview(review)
                                    : openModerationModal('hide', review)
                                }
                                disabled={isRowBusy}
                                title={
                                  review.isHidden
                                    ? 'Reexibir na vitrine'
                                    : 'Ocultar da vitrine'
                                }
                                aria-label={
                                  review.isHidden
                                    ? 'Reexibir na vitrine'
                                    : 'Ocultar da vitrine'
                                }
                                className={`p-2 rounded-lg border transition cursor-pointer disabled:opacity-40 ${
                                  review.isHidden
                                    ? 'bg-emerald-500/10 border-emerald-500/35 text-emerald-400 hover:bg-emerald-500/20'
                                    : 'bg-slate-900/80 border-slate-800 text-slate-400 hover:border-amber-500/40 hover:text-amber-300'
                                }`}
                              >
                                {review.isHidden ? (
                                  <Eye className="w-3.5 h-3.5" />
                                ) : (
                                  <EyeOff className="w-3.5 h-3.5" />
                                )}
                              </button>

                              {/* Abrir Popup de Detalhes */}
                              <button
                                type="button"
                                onClick={() => openDrawerForReview(review)}
                                title="Abrir detalhes e pós-venda"
                                aria-label="Abrir detalhes e pós-venda"
                                className="p-2 rounded-lg bg-slate-900/80 hover:bg-slate-800 border border-slate-800 hover:border-cyan-500/40 text-slate-300 hover:text-cyan-300 transition cursor-pointer"
                              >
                                <Maximize2 className="w-3.5 h-3.5" />
                              </button>

                              {/* Excluir */}
                              <button
                                type="button"
                                onClick={() => openModerationModal('delete', review)}
                                disabled={isRowBusy}
                                title="Excluir avaliação definitivamente"
                                aria-label="Excluir avaliação definitivamente"
                                className="p-2 rounded-lg bg-slate-900/80 hover:bg-rose-500/15 border border-slate-800 hover:border-rose-500/40 text-slate-400 hover:text-rose-400 transition cursor-pointer disabled:opacity-40"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ==================== ABA 2: AGUARDANDO AVALIAÇÃO ==================== */}
      {activeTab === 'pending' && (
        <div className="space-y-4">
          {/* Busca da Aba 2 */}
          <div className="bg-[#0a0e1a] border border-slate-800/80 rounded-2xl p-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={pendingSearchQuery}
                onChange={(e) => setPendingSearchQuery(e.target.value)}
                placeholder="Buscar por cliente, e-mail, produto ou #pedido..."
                aria-label="Buscar pedidos aguardando avaliação"
                className="w-full bg-[#050811]/60 border border-slate-800/80 rounded-xl pl-9 pr-8 py-2 text-sm text-slate-200 placeholder-slate-500 focus:outline-none focus:border-cyan-800/70"
              />
              {pendingSearchQuery && (
                <button
                  type="button"
                  onClick={() => setPendingSearchQuery('')}
                  aria-label="Limpar busca"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200 transition cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            <div className="px-3 py-1.5 text-xs text-slate-400 font-mono shrink-0">
              {filteredPendingOrders.length}{' '}
              {filteredPendingOrders.length === 1 ? 'pedido pendente' : 'pedidos pendentes'}
            </div>
          </div>

          {/* Tabela de Pedidos Entregues Pendentes */}
          <div className="bg-[#0a0e1a] border border-slate-800/80 rounded-2xl overflow-hidden">
            {filteredPendingOrders.length === 0 ? (
              <div className="p-10 text-center space-y-2">
                <CheckCircle2 className="w-8 h-8 text-emerald-500/70 mx-auto" />
                <p className="text-sm font-bold text-slate-200">
                  Nenhum pedido entregue aguardando avaliação
                </p>
                <p className="text-xs text-slate-500">
                  Todos os pedidos elegíveis já foram avaliados ou não correspondem à busca.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-800/80 bg-[#050811]/70 text-[11px] uppercase tracking-wider text-slate-400 font-bold">
                      <th className="py-3.5 px-4">Pedido &amp; Entrega</th>
                      <th className="py-3.5 px-4">Cliente</th>
                      <th className="py-3.5 px-4">Produtos Pendentes</th>
                      <th className="py-3.5 px-4">Status do Convite</th>
                      <th className="py-3.5 px-4 text-right">Ações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70 text-xs">
                    {filteredPendingOrders.map((order) => {
                      const waUrl = buildPendingWhatsappUrl(order)
                      const mailUrl = buildPendingMailtoUrl(order)
                      const isSending = busyOrderId === order.orderId
                      const isCopied = copiedKey === `pending-link-${order.orderId}`

                      return (
                        <tr
                          key={order.orderId}
                          className="hover:bg-slate-900/40 transition-colors"
                        >
                          {/* Pedido & Entrega */}
                          <td className="py-3.5 px-4 align-top whitespace-nowrap">
                            <Link
                              href="/admin/orders"
                              className="font-mono font-bold text-cyan-400 hover:text-cyan-300 transition"
                            >
                              #{order.shortId}
                            </Link>
                            <p className="text-[11px] text-slate-400 mt-1">
                              Entregue em {formatDateBR(order.deliveredAt || order.createdAt)}
                            </p>
                          </td>

                          {/* Cliente */}
                          <td className="py-3.5 px-4 align-top min-w-[180px]">
                            <p className="font-bold text-white truncate max-w-[190px]">
                              @{order.customerUsername}
                            </p>
                            <p className="text-[11px] text-slate-400 truncate max-w-[190px]">
                              {order.customerName}
                            </p>
                            <p className="text-[11px] text-slate-500 truncate max-w-[190px] mt-0.5">
                              {order.customerEmail || order.customerPhone || 'Sem contato'}
                            </p>
                          </td>

                          {/* Produtos Pendentes */}
                          <td className="py-3.5 px-4 align-top min-w-[200px] max-w-[280px]">
                            <div className="flex flex-wrap gap-1.5">
                              {order.pendingItems.map((item) => (
                                <span
                                  key={item.productId}
                                  className="px-2 py-0.5 rounded-lg bg-[#050811] border border-slate-800 text-[11px] text-slate-300 line-clamp-1 max-w-[250px]"
                                >
                                  {item.productTitle}
                                </span>
                              ))}
                            </div>
                          </td>

                          {/* Status do Convite */}
                          <td className="py-3.5 px-4 align-top min-w-[180px]">
                            <div className="flex flex-col gap-1.5 items-start">
                              {order.reviewEmailSentAt ? (
                                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-cyan-500/10 text-cyan-300 border border-cyan-500/30">
                                  <Mail className="w-3 h-3 shrink-0" />
                                  <span>
                                    E-mail enviado em {formatShortDateBR(order.reviewEmailSentAt)}
                                    {order.reviewEmailResendCount > 0
                                      ? ` (+${order.reviewEmailResendCount} ${order.reviewEmailResendCount === 1 ? 'reenvio' : 'reenvios'})`
                                      : ''}
                                  </span>
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-amber-500/10 text-amber-300 border border-amber-500/30">
                                  <Clock className="w-3 h-3 shrink-0" />
                                  <span>Convite ainda não enviado</span>
                                </span>
                              )}

                              {order.reviewPromptDismissedAt && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-800 text-slate-400 border border-slate-700">
                                  Modal dispensado
                                </span>
                              )}
                            </div>
                          </td>

                          {/* Ações */}
                          <td className="py-3.5 px-4 align-top">
                            <div className="flex items-center justify-end gap-1.5 flex-wrap">
                              {/* 1) Reenviar E-mail */}
                              <button
                                type="button"
                                onClick={() => handleResendReviewEmail(order)}
                                disabled={
                                  isSending || !order.canResendEmail || !order.customerEmail
                                }
                                title={
                                  !order.customerEmail
                                    ? 'Pedido sem e-mail cadastrado'
                                    : !order.canResendEmail && order.nextResendAt
                                      ? `Cooldown de 7 dias — liberado em ${formatDateBR(order.nextResendAt)}`
                                      : 'Reenviar convite por e-mail'
                                }
                                className={`px-3 py-1.5 rounded-lg border text-[11px] font-bold inline-flex items-center gap-1.5 transition whitespace-nowrap ${
                                  !order.canResendEmail || !order.customerEmail
                                    ? 'bg-slate-900/60 border-slate-800 text-slate-500 cursor-not-allowed'
                                    : 'bg-cyan-500/15 hover:bg-cyan-500/25 border-cyan-500/40 text-cyan-300 cursor-pointer'
                                }`}
                              >
                                {isSending ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                ) : (
                                  <Send className="w-3.5 h-3.5" />
                                )}
                                <span>
                                  {!order.canResendEmail && order.nextResendAt
                                    ? `Liberado em ${formatShortDateBR(order.nextResendAt)}`
                                    : order.reviewEmailSentAt
                                      ? 'Reenviar E-mail'
                                      : 'Enviar E-mail'}
                                </span>
                              </button>

                              {/* 2) Copiar Link */}
                              <button
                                type="button"
                                onClick={() =>
                                  handleCopyText(
                                    buildPendingReviewUrl(order.orderId),
                                    `pending-link-${order.orderId}`
                                  )
                                }
                                title="Copiar link direto da avaliação"
                                className="px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 hover:border-cyan-500/40 text-slate-300 hover:text-cyan-300 text-[11px] font-bold inline-flex items-center gap-1 transition cursor-pointer whitespace-nowrap"
                              >
                                {isCopied ? (
                                  <>
                                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                                    <span className="text-emerald-300">Copiado!</span>
                                  </>
                                ) : (
                                  <>
                                    <Link2 className="w-3.5 h-3.5" />
                                    <span>Copiar Link</span>
                                  </>
                                )}
                              </button>

                              {/* 3) WhatsApp */}
                              {waUrl ? (
                                <a
                                  href={waUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  title="Enviar link via WhatsApp"
                                  aria-label="Enviar link via WhatsApp"
                                  className="p-2 rounded-lg bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/30 text-emerald-400 transition"
                                >
                                  <MessageCircle className="w-3.5 h-3.5" />
                                </a>
                              ) : (
                                <button
                                  type="button"
                                  disabled
                                  title="Cliente sem telefone cadastrado"
                                  aria-label="Cliente sem telefone cadastrado"
                                  className="p-2 rounded-lg bg-slate-900/60 border border-slate-800 text-slate-600 cursor-not-allowed"
                                >
                                  <MessageCircle className="w-3.5 h-3.5" />
                                </button>
                              )}

                              {/* 4) E-mail (mailto:) */}
                              {mailUrl ? (
                                <a
                                  href={mailUrl}
                                  title="Abrir cliente de e-mail com link"
                                  aria-label="Abrir cliente de e-mail com link"
                                  className="p-2 rounded-lg bg-cyan-500/10 hover:bg-cyan-500/20 border border-cyan-500/30 text-cyan-400 transition"
                                >
                                  <Mail className="w-3.5 h-3.5" />
                                </a>
                              ) : (
                                <button
                                  type="button"
                                  disabled
                                  title="Cliente sem e-mail cadastrado"
                                  aria-label="Cliente sem e-mail cadastrado"
                                  className="p-2 rounded-lg bg-slate-900/60 border border-slate-800 text-slate-600 cursor-not-allowed"
                                >
                                  <Mail className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {drawerNode}
      {moderationModalNode}
      <Admin_Reviews_Export_Modal
        isOpen={isExportModalOpen}
        onClose={() => setIsExportModalOpen(false)}
        totalReviewsCount={reviews.length}
        filteredReviewIds={filteredReviewIds}
        hasActiveScreenFilter={activeFilter !== 'all' || searchQuery.trim().length > 0}
        onExportComplete={(message) => setBanner({ type: 'success', message })}
      />
    </div>
  )
}
