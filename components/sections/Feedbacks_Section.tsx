import Link from 'next/link'
import { Users, Quote } from 'lucide-react'
import Star_Rating from '@/components/reviews/Star_Rating'
import { MOCK_REVIEWS, type PublicReviewItem } from '@/lib/reviews/review_service'

interface FeedbacksSectionProps {
  reviews?: PublicReviewItem[]
}

function formatFeedbackDate(isoDate?: string | null): string | null {
  if (!isoDate || !isoDate.trim()) return null
  const parsed = new Date(isoDate)
  if (Number.isNaN(parsed.getTime())) return null
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone: 'America/Sao_Paulo',
  }).format(parsed)
}

export default function Feedbacks_Section({ reviews = MOCK_REVIEWS }: FeedbacksSectionProps) {
  const items = reviews.length > 0 ? reviews : MOCK_REVIEWS
  const visibleItems = items.slice(0, 3)
  const averageRating =
    items.length > 0
      ? Math.round((items.reduce((acc, r) => acc + r.rating, 0) / items.length) * 10) / 10
      : 0
  const formattedAverage = averageRating.toFixed(1).replace('.', ',')

  return (
    <section data-reveal data-scroll-stage className="py-20 bg-[#04060d] border-t border-cyan-950 [contain:layout_style]">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 space-y-12">
        {/* Cabeçalho */}
        <div className="text-center space-y-3 max-w-xl mx-auto">
          <div className="inline-flex items-center gap-2 text-cyan-400 text-xs font-bold tracking-wider max-[420px]:text-[11px] max-[420px]:tracking-wide uppercase px-3 py-1 bg-cyan-950/80 border border-cyan-800/50 rounded-full">
            <Users className="w-3.5 h-3.5" />
            <span>Depoimentos &amp; Feedbacks</span>
          </div>
          <h2 className="text-3xl md:text-4xl font-black text-white tracking-tight">
            O que nossos clientes dizem?
          </h2>
          <p className="text-xs md:text-sm text-slate-400">
            Confira alguns feedbacks de clientes que adquiriram nossos produtos. A satisfação e a qualidade são a nossa maior prioridade!
          </p>

          <div className="pt-2 flex justify-center">
            <div className="inline-flex flex-wrap items-center justify-center gap-1 px-2.5 py-1 rounded-xl text-xs w-fit shrink-0">
              <span className="w-full flex justify-center mt-0.5">
                <Star_Rating value={averageRating} size="sm" />
              </span>
              <span className="font-semibold text-slate-400">Avaliação Média:</span>
              <span className="text-xs sm:text-sm font-extrabold text-white tabular-nums">
                {formattedAverage}/5{' '}
              </span>
            </div>
          </div>

        </div>

        {/* Grid de Depoimentos alimentado por getPublicReviews() (últimas 3 na Landing Page) */}
        <div className="grid md:grid-cols-3 gap-6">
          {visibleItems.map((review, index) => {
            const avatarUrl = review.authorAvatarUrl?.trim() || null
            const authorInitial = review.authorName.trim().charAt(0).toUpperCase() || 'L'
            const reviewDate = formatFeedbackDate(review.createdAt)

            return (
              <div
                key={review.id}
                data-reveal
                data-reveal-delay={(index % 3) * 120}
                className="h-full"
              >
                <div className="hover-btn-bounce relative h-full bg-[#0a0e1a] border border-cyan-950 hover:border-cyan-500/50 hover:bg-[#0d1325] hover:shadow-lg hover:shadow-cyan-500/10 p-6 rounded-2xl flex flex-col justify-between space-y-4 transition-all duration-300 group cursor-default">
                  <div className="space-y-3">
                    <Star_Rating value={review.rating} size="sm" />

                    <p className="text-xs text-slate-300 leading-relaxed italic">
                      &ldquo;{review.comment}&rdquo;
                    </p>

                    {(review.productTitle || reviewDate) && (
                      <div className="pt-1 flex items-center gap-1.5 text-[11px] min-w-0">
                        {review.productTitle && (
                          <div className="min-w-0">
                            {review.productSlug ? (
                              <Link
                                href={`/marketplace/${review.productSlug}`}
                                className="font-semibold text-cyan-400/90 hover:text-cyan-300 transition truncate block"
                              >
                                Produto: {review.productTitle}
                              </Link>
                            ) : (
                              <span className="font-semibold text-slate-400 truncate block">
                                Produto: {review.productTitle}
                              </span>
                            )}
                          </div>
                        )}

                        {review.productTitle && reviewDate && (
                          <span aria-hidden="true" className="text-slate-600 shrink-0">
                            •
                          </span>
                        )}

                        {reviewDate && (
                          <span className="text-slate-500 tabular-nums shrink-0">
                            {reviewDate}
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="pt-4 border-t border-cyan-950/60 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-full shrink-0 overflow-hidden border border-slate-700/80 bg-[#050811]">
                        {avatarUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={avatarUrl}
                            alt={review.authorName}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div
                            aria-hidden="true"
                            className="w-full h-full bg-cyan-950/60 text-cyan-300 font-bold text-sm flex items-center justify-center uppercase"
                          >
                            {authorInitial}
                          </div>
                        )}
                      </div>

                      <div className="min-w-0">
                        <span className="text-xs font-bold text-white block truncate">
                          {review.authorName}
                        </span>
                        <span className="text-[10px] text-cyan-400 font-mono block truncate">
                          {review.authorLocation}
                        </span>
                      </div>
                    </div>
                    <Quote className="w-6 h-6 text-cyan-500/20 group-hover:text-cyan-400/50 transition-colors duration-300 shrink-0" />
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      </div>
    </section>
  )
}
