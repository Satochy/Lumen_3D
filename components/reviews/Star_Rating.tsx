'use client'

import { useState } from 'react'
import { Star } from 'lucide-react'

interface StarRatingProps {
  value: number
  interactive?: boolean
  onChange?: (value: number) => void
  size?: 'xs' | 'sm' | 'md' | 'lg'
  showValueLabel?: boolean
  className?: string
}

const SIZE_CLASSES: Record<NonNullable<StarRatingProps['size']>, string> = {
  xs: 'w-3.5 h-3.5',
  sm: 'w-4 h-4',
  md: 'w-5 h-5',
  lg: 'w-7 h-7',
}

function formatRatingBR(value: number): string {
  return value.toFixed(1).replace('.', ',')
}

export default function Star_Rating({
  value,
  interactive = false,
  onChange,
  size = 'sm',
  showValueLabel = false,
  className = '',
}: StarRatingProps) {
  const [hoverValue, setHoverValue] = useState<number | null>(null)
  const clampedValue = Math.max(0, Math.min(5, value))
  const displayValue = interactive && hoverValue !== null ? hoverValue : clampedValue
  const iconSizeClass = SIZE_CLASSES[size]

  const renderStarVisual = (starIndex: number) => {
    const isFull = displayValue >= starIndex
    const isHalf = !isFull && displayValue >= starIndex - 0.5

    return (
      <span className={`relative inline-flex items-center justify-center ${iconSizeClass}`}>
        <Star
          className={`${iconSizeClass} text-slate-700 stroke-[1.7]`}
          aria-hidden="true"
        />
        {isFull && (
          <Star
            className={`${iconSizeClass} absolute inset-0 fill-amber-400 text-amber-400 stroke-[1.7]`}
            aria-hidden="true"
          />
        )}
        {isHalf && (
          <span className="absolute inset-y-0 left-0 w-1/2 overflow-hidden pointer-events-none">
            <Star
              className={`${iconSizeClass} fill-amber-400 text-amber-400 stroke-[1.7]`}
              aria-hidden="true"
            />
          </span>
        )}
      </span>
    )
  }

  if (!interactive) {
    return (
      <div
        className={`inline-flex items-center gap-1 ${className}`}
        aria-label={`Avaliação ${formatRatingBR(clampedValue)} de 5 estrelas`}
      >
        <div className="inline-flex items-center gap-0.5">
          {[1, 2, 3, 4, 5].map((starIndex) => (
            <span key={starIndex} className="inline-flex">
              {renderStarVisual(starIndex)}
            </span>
          ))}
        </div>
        {showValueLabel && (
          <span className="text-xs font-bold text-amber-300 ml-1 tabular-nums">
            {formatRatingBR(clampedValue)}
          </span>
        )}
      </div>
    )
  }

  return (
    <div className={`inline-flex items-center gap-3 ${className}`}>
      <div
        role="radiogroup"
        aria-label="Selecionar nota de 1 a 5 estrelas"
        onMouseLeave={() => setHoverValue(null)}
        className="inline-flex items-center gap-1"
      >
        {[1, 2, 3, 4, 5].map((starIndex) => {
          const halfVal = starIndex === 1 ? 1 : starIndex - 0.5
          const fullVal = starIndex

          return (
            <div
              key={starIndex}
              className="relative inline-flex items-center justify-center p-0.5 transition-transform hover:scale-110"
            >
              {renderStarVisual(starIndex)}

              {starIndex === 1 ? (
                <button
                  type="button"
                  role="radio"
                  aria-checked={clampedValue === 1}
                  aria-label="Avaliar com 1,0 estrela"
                  onMouseEnter={() => setHoverValue(1)}
                  onFocus={() => setHoverValue(1)}
                  onBlur={() => setHoverValue(null)}
                  onClick={() => onChange?.(1)}
                  className="absolute inset-0 z-10 cursor-pointer focus-visible:outline-2 focus-visible:outline-cyan-400 rounded"
                />
              ) : (
                <>
                  <button
                    type="button"
                    role="radio"
                    aria-checked={clampedValue === halfVal}
                    aria-label={`Avaliar com ${formatRatingBR(halfVal)} estrelas`}
                    onMouseEnter={() => setHoverValue(halfVal)}
                    onFocus={() => setHoverValue(halfVal)}
                    onBlur={() => setHoverValue(null)}
                    onClick={() => onChange?.(halfVal)}
                    className="absolute inset-y-0 left-0 w-1/2 z-10 cursor-pointer focus-visible:outline-2 focus-visible:outline-cyan-400 rounded-l"
                  />
                  <button
                    type="button"
                    role="radio"
                    aria-checked={clampedValue === fullVal}
                    aria-label={`Avaliar com ${formatRatingBR(fullVal)} estrelas`}
                    onMouseEnter={() => setHoverValue(fullVal)}
                    onFocus={() => setHoverValue(fullVal)}
                    onBlur={() => setHoverValue(null)}
                    onClick={() => onChange?.(fullVal)}
                    className="absolute inset-y-0 right-0 w-1/2 z-10 cursor-pointer focus-visible:outline-2 focus-visible:outline-cyan-400 rounded-r"
                  />
                </>
              )}
            </div>
          )
        })}
      </div>

      {showValueLabel && (
        <span className="text-xs sm:text-sm font-extrabold text-amber-400 bg-amber-500/10 border border-amber-500/25 px-2.5 py-1 rounded-full tabular-nums">
          {formatRatingBR(displayValue)} / 5,0
        </span>
      )}
    </div>
  )
}
