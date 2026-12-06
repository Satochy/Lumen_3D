'use client'

import { useEffect, useState, useTransition } from 'react'
import { createPortal } from 'react-dom'
import Image from 'next/image'
import {
  AlertCircle,
  Box,
  CheckCircle2,
  Loader2,
  PackageCheck,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react'
import {
  dismissReviewPromptAction,
  upsertProductReviewAction,
  type SerializedUserReview,
} from '@/app/actions/review_actions'
import Star_Rating from './Star_Rating'

export interface ReviewModalItem {
  orderItemId: string
  productId: string
  productTitle: string
  productSlug?: string | null
  productImage?: string | null
  existingReview?: SerializedUserReview | null
}

interface ProductReviewModalProps {
  isOpen: boolean
  onClose: () => void
  orderId: string
  shortId: string
  deliveredAt?: string | null
  items: ReviewModalItem[]
  initialStep: 'thank_you' | 'review'
  initialProductId?: string | null
  onReviewSaved?: (review: SerializedUserReview) => void
  onDismissPrompt?: (orderId: string) => Promise<void> | void
}

export default function Product_Review_Modal({
  isOpen,
  onClose,
  orderId,
  shortId,
  deliveredAt = null,
  items,
  initialStep,
  initialProductId = null,
  onReviewSaved,
  onDismissPrompt,
}: ProductReviewModalProps) {
  const [step, setStep] = useState<'thank_you' | 'review'>(initialStep)
  const [reviewsByProduct, setReviewsByProduct] = useState<
    Record<string, SerializedUserReview>
  >(() => {
    const initialMap: Record<string, SerializedUserReview> = {}
    for (const item of items) {
      if (item.existingReview) {
        initialMap[item.productId] = item.existingReview
      }
    }
    return initialMap
  })

  const defaultSelectedId =
    (initialProductId && items.some((i) => i.productId === initialProductId)
      ? initialProductId
      : items.find((i) => !i.existingReview)?.productId ?? items[0]?.productId) ?? ''

  const [selectedProductId, setSelectedProductId] = useState<string>(defaultSelectedId)
  const [rating, setRating] = useState<number>(
    reviewsByProduct[defaultSelectedId]?.rating ?? 5
  )
  const [comment, setComment] = useState<string>(
    reviewsByProduct[defaultSelectedId]?.comment ?? ''
  )
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [successMessage, setSuccessMessage] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()
  const [isDismissing, setIsDismissing] = useState(false)

  // Travamento do scroll do body + fechamento por Escape
  useEffect(() => {
    if (!isOpen) return
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose()
      }
    }
    window.addEventListener('keydown', handleKeyDown)

    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [isOpen, onClose])

  if (!isOpen || typeof document === 'undefined' || items.length === 0) {
    return null
  }

  const selectedItem =
    items.find((i) => i.productId === selectedProductId) ?? items[0]
  const currentExistingReview = selectedItem
    ? (reviewsByProduct[selectedItem.productId] ?? null)
    : null
  const isEditing = Boolean(currentExistingReview)
  const trimmedCommentLength = comment.trim().length

  const selectProduct = (productId: string) => {
    setSelectedProductId(productId)
    const saved = reviewsByProduct[productId]
    setRating(saved ? saved.rating : 5)
    setComment(saved ? saved.comment : '')
    setErrorMessage(null)
    setSuccessMessage(null)
  }

  const handleDismiss = async () => {
    if (isDismissing) return
    setIsDismissing(true)
    try {
      if (onDismissPrompt) {
        await onDismissPrompt(orderId)
      } else {
        await dismissReviewPromptAction(orderId)
      }
    } finally {
      setIsDismissing(false)
      onClose()
    }
  }

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (!selectedItem) return

    setErrorMessage(null)
    setSuccessMessage(null)

    if (rating < 1 || rating > 5) {
      setErrorMessage('Selecione uma nota entre 1 e 5 estrelas.')
      return
    }
    if (trimmedCommentLength < 5) {
      setErrorMessage('Escreva um comentário com pelo menos 5 caracteres.')
      return
    }
    if (trimmedCommentLength > 1000) {
      setErrorMessage('Comentário muito longo (máximo de 1000 caracteres).')
      return
    }

    startTransition(async () => {
      const result = await upsertProductReviewAction({
        orderId,
        productId: selectedItem.productId,
        orderItemId: selectedItem.orderItemId,
        rating,
        comment: comment.trim(),
      })

      if (!result.success || !result.data) {
        setErrorMessage(result.error || 'Não foi possível salvar sua avaliação.')
        return
      }

      const savedReview = result.data
      const nextMap: Record<string, SerializedUserReview> = {
        ...reviewsByProduct,
        [selectedItem.productId]: savedReview,
      }
      setReviewsByProduct(nextMap)
      onReviewSaved?.(savedReview)

      const remainingUnreviewed = items.find(
        (item) => item.productId !== selectedItem.productId && !nextMap[item.productId]
      )

      if (remainingUnreviewed) {
        setSuccessMessage(
          isEditing
            ? 'Avaliação atualizada! Você ainda pode avaliar o próximo produto do pedido.'
            : 'Avaliação enviada com sucesso! Se quiser, avalie o próximo item do seu pedido.'
        )
        setSelectedProductId(remainingUnreviewed.productId)
        setRating(5)
        setComment('')
      } else {
        // Todos os itens avaliados: marca prompt como dispensado silenciosamente
        if (initialStep === 'thank_you') {
          void dismissReviewPromptAction(orderId)
        }
        setSuccessMessage(
          isEditing
            ? 'Sua avaliação foi atualizada com sucesso!'
            : 'Obrigado! Sua avaliação verificada já está publicada na Lúmen 3D.'
        )
      }
    })
  }

  const formattedDeliveredDate = deliveredAt
    ? new Date(deliveredAt).toLocaleDateString('pt-BR', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
      })
    : null

  const modalContent = (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={
        step === 'thank_you'
          ? `Agradecimento pela compra do pedido ${shortId}`
          : `Avaliar produtos do pedido ${shortId}`
      }
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose()
        }
      }}
      className="fixed inset-0 z-[100] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div className="relative w-full max-w-lg max-h-[90dvh] overflow-y-auto rounded-2xl bg-[#0a0e1a] border border-cyan-950/90 shadow-2xl shadow-black/80 text-slate-100">
        {/* Botão Fechar */}
        <button
          type="button"
          onClick={onClose}
          aria-label="Fechar janela"
          className="absolute top-4 right-4 z-10 w-9 h-9 rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-slate-800 text-slate-400 hover:text-white flex items-center justify-center transition cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>

        {step === 'thank_you' ? (
          <div className="p-6 sm:p-8 space-y-6">
            <div className="text-center space-y-3 pt-1">
              <div className="w-14 h-14 mx-auto rounded-2xl bg-cyan-500/10 border border-cyan-500/30 text-cyan-400 flex items-center justify-center shadow-lg shadow-cyan-500/10">
                <PackageCheck className="w-7 h-7" />
              </div>

              <div className="space-y-1.5">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-emerald-400 bg-emerald-500/10 border border-emerald-500/25 px-3 py-1 rounded-full">
                  <Sparkles className="w-3 h-3" />
                  <span>Pedido #{shortId} Entregue</span>
                </span>
                <h2 className="text-xl sm:text-2xl font-extrabold text-white tracking-tight">
                  Obrigado por comprar na Lúmen 3D!
                </h2>
                <p className="text-xs sm:text-sm text-slate-400 leading-relaxed max-w-md mx-auto">
                  Esperamos que você tenha curtido cada detalhe da sua impressão 3D. Conte para nós como foi sua experiência avaliando as peças recebidas!
                </p>
              </div>
            </div>

            {/* Resumo dos produtos entregues */}
            <div className="bg-[#050811] border border-slate-800/80 rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between text-[11px] text-slate-400">
                <span className="font-bold uppercase tracking-wider text-slate-300">
                  {items.length === 1 ? 'Peça recebida' : `Peças recebidas (${items.length})`}
                </span>
                {formattedDeliveredDate && <span>Entregue em {formattedDeliveredDate}</span>}
              </div>

              <ul className="divide-y divide-slate-800/70">
                {items.map((item) => (
                  <li key={item.productId} className="py-2.5 first:pt-0 last:pb-0 flex items-center gap-3">
                    <div className="relative w-11 h-11 rounded-lg bg-[#0a0e1a] border border-slate-800 overflow-hidden shrink-0 flex items-center justify-center">
                      {item.productImage ? (
                        <Image
                          src={item.productImage}
                          alt={item.productTitle}
                          fill
                          sizes="44px"
                          className="object-cover"
                        />
                      ) : (
                        <Box className="w-4 h-4 text-cyan-500/50" />
                      )}
                    </div>
                    <span className="text-xs sm:text-sm font-semibold text-slate-100 line-clamp-1">
                      {item.productTitle}
                    </span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => setStep('review')}
                className="btn-fx flex-1 py-3 px-5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-xs sm:text-sm transition cursor-pointer shadow-lg shadow-cyan-500/20"
              >
                Avaliar Agora
              </button>
              <button
                type="button"
                disabled={isDismissing}
                onClick={() => void handleDismiss()}
                className="btn-soft py-3 px-5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 hover:text-white font-semibold text-xs sm:text-sm transition cursor-pointer disabled:opacity-60"
              >
                {isDismissing ? 'Fechando...' : 'Avaliar Depois'}
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="p-6 sm:p-7 space-y-5">
            {/* Cabeçalho */}
            <div className="pr-10 space-y-1">
              <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-cyan-400">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                <span>Compra Verificada • Pedido #{shortId}</span>
              </div>
              <h2 className="text-lg sm:text-xl font-extrabold text-white tracking-tight">
                {isEditing ? 'Editar sua Avaliação' : 'Avaliar Produto'}
              </h2>
            </div>

            {/* Seletor em pílulas se houver múltiplos produtos no pedido */}
            {items.length > 1 && (
              <div className="space-y-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block">
                  Escolha o produto ({items.length})
                </span>
                <div className="flex flex-wrap gap-2">
                  {items.map((item) => {
                    const isSelected = item.productId === selectedItem.productId
                    const isReviewed = Boolean(reviewsByProduct[item.productId])
                    return (
                      <button
                        key={item.productId}
                        type="button"
                        onClick={() => selectProduct(item.productId)}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border transition cursor-pointer max-w-full ${
                          isSelected
                            ? 'bg-cyan-500/15 text-cyan-300 border-cyan-500/50'
                            : 'bg-[#050811] text-slate-300 border-slate-800 hover:border-slate-700 hover:text-white'
                        }`}
                      >
                        {isReviewed && (
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                        )}
                        <span className="truncate max-w-[180px]">{item.productTitle}</span>
                      </button>
                    )
                  })}
                </div>
              </div>
            )}

            {/* Produto selecionado (Miniatura + Título) */}
            {selectedItem && (
              <div className="flex items-center gap-3.5 p-3.5 rounded-xl bg-[#050811] border border-slate-800/80">
                <div className="relative w-14 h-14 rounded-xl bg-[#0a0e1a] border border-slate-800 overflow-hidden shrink-0 flex items-center justify-center">
                  {selectedItem.productImage ? (
                    <Image
                      src={selectedItem.productImage}
                      alt={selectedItem.productTitle}
                      fill
                      sizes="56px"
                      className="object-cover"
                    />
                  ) : (
                    <Box className="w-5 h-5 text-cyan-500/45" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold text-white line-clamp-2 leading-snug">
                    {selectedItem.productTitle}
                  </p>
                  {isEditing && (
                    <span className="inline-flex items-center gap-1 text-[11px] text-emerald-400 font-semibold mt-0.5">
                      <CheckCircle2 className="w-3 h-3" />
                      <span>Já avaliado — você pode editar abaixo</span>
                    </span>
                  )}
                </div>
              </div>
            )}

            {/* Seletor de Estrelas (1.0 a 5.0 com meia estrela) */}
            <div className="space-y-2">
              <label className="text-xs font-bold text-slate-200 block">
                Sua nota <span className="text-cyan-400">*</span>
              </label>
              <div className="p-3.5 rounded-xl bg-[#050811] border border-slate-800/80 flex flex-wrap items-center justify-between gap-3">
                <Star_Rating
                  value={rating}
                  interactive
                  onChange={setRating}
                  size="lg"
                  showValueLabel
                />
                <span className="text-[11px] text-slate-500">
                  Clique na metade da estrela para meia nota
                </span>
              </div>
            </div>

            {/* Comentário Obrigatório */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="review-comment" className="text-xs font-bold text-slate-200">
                  Seu comentário <span className="text-cyan-400">*</span>
                </label>
                <span
                  className={`text-[11px] font-mono ${
                    trimmedCommentLength > 1000
                      ? 'text-rose-400'
                      : trimmedCommentLength >= 5
                        ? 'text-emerald-400/90'
                        : 'text-slate-500'
                  }`}
                >
                  {trimmedCommentLength} / 1000
                </span>
              </div>

              <textarea
                id="review-comment"
                required
                minLength={5}
                maxLength={1000}
                rows={4}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="Conte o que achou do acabamento, precisão dos detalhes, embalagem e entrega..."
                className="w-full rounded-xl bg-[#050811] border border-slate-800 focus:border-cyan-500/60 focus:outline-none px-4 py-3 text-xs sm:text-sm text-slate-100 placeholder:text-slate-500 leading-relaxed resize-y select-text"
              />
              <p className="text-[11px] text-slate-500">
                Mínimo de 5 caracteres. Sua avaliação aparecerá com selo de Compra Verificada.
              </p>
            </div>

            {/* Mensagens de erro ou sucesso */}
            {errorMessage && (
              <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 flex items-center gap-2 text-xs text-rose-300">
                <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
                <span>{errorMessage}</span>
              </div>
            )}

            {successMessage && (
              <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex items-center gap-2 text-xs text-emerald-300">
                <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
                <span>{successMessage}</span>
              </div>
            )}

            {/* Botões de ação */}
            <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-end gap-2.5 pt-2 border-t border-slate-800/80">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-xs font-semibold text-slate-300 hover:text-white transition cursor-pointer"
              >
                {successMessage ? 'Concluir' : 'Cancelar'}
              </button>

              <button
                type="submit"
                disabled={isPending}
                className="btn-fx px-5 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 disabled:opacity-60 text-slate-950 text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 transition cursor-pointer shadow-lg shadow-cyan-500/20"
              >
                {isPending && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>
                  {isPending
                    ? 'Salvando...'
                    : isEditing
                      ? 'Atualizar Avaliação'
                      : 'Enviar Avaliação'}
                </span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  )

  return createPortal(modalContent, document.body)
}
