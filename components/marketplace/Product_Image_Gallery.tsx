'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import Image from 'next/image'
import { Box, ChevronLeft, ChevronRight, X } from 'lucide-react'

interface ProductImageGalleryProps {
  images: string[]
  title: string
}

const ZOOM_SCALE = 2.4
const LIGHTBOX_ZOOM_SCALE = 2.2
const DESKTOP_MIN_WIDTH = 1024

interface ZoomMetrics {
  renderedWidth: number
  renderedHeight: number
  lensWidth: number
  lensHeight: number
  lensStageLeft: number
  lensStageTop: number
  lensInImgX: number
  lensInImgY: number
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value))
}

function getFallbackPanelWidth(): number {
  if (typeof window === 'undefined') return 440
  const maxVwWidth = window.innerWidth * 0.38
  const baseWidth = window.innerWidth >= 1280 ? 440 : 400
  return Math.min(baseWidth, maxVwWidth)
}

export default function Product_Image_Gallery({
  images,
  title,
}: ProductImageGalleryProps) {
  const validImages = images.map((img) => img.trim()).filter((img) => img.length > 0)
  const hasImages = validImages.length > 0

  const [selectedIndex, setSelectedIndex] = useState(0)
  const [isZooming, setIsZooming] = useState(false)
  const [zoomMetrics, setZoomMetrics] = useState<ZoomMetrics>({
    renderedWidth: 0,
    renderedHeight: 0,
    lensWidth: 0,
    lensHeight: 0,
    lensStageLeft: 0,
    lensStageTop: 0,
    lensInImgX: 0,
    lensInImgY: 0,
  })
  const [isLightboxOpen, setIsLightboxOpen] = useState(false)
  const [isLightboxZoomed, setIsLightboxZoomed] = useState(false)
  const [panOffset, setPanOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 })
  const [isDragging, setIsDragging] = useState(false)

  const stageRef = useRef<HTMLDivElement>(null)
  const imgRef = useRef<HTMLImageElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const lightboxImgRef = useRef<HTMLImageElement>(null)
  const dragStartRef = useRef({ clientX: 0, clientY: 0, startX: 0, startY: 0 })
  const hasDraggedRef = useRef(false)

  const safeIndex = hasImages ? Math.min(selectedIndex, validImages.length - 1) : 0
  const activeImage = hasImages ? validImages[safeIndex] : ''

  const resetLightboxZoom = useCallback(() => {
    setIsLightboxZoomed(false)
    setIsDragging(false)
    setPanOffset({ x: 0, y: 0 })
    hasDraggedRef.current = false
  }, [])

  const handlePrevImage = useCallback(() => {
    if (validImages.length <= 1) return
    resetLightboxZoom()
    setSelectedIndex((prev) => (prev - 1 + validImages.length) % validImages.length)
  }, [validImages.length, resetLightboxZoom])

  const handleNextImage = useCallback(() => {
    if (validImages.length <= 1) return
    resetLightboxZoom()
    setSelectedIndex((prev) => (prev + 1) % validImages.length)
  }, [validImages.length, resetLightboxZoom])

  const canUseDesktopZoom = useCallback((pointerType: string): boolean => {
    if (!hasImages || pointerType !== 'mouse') return false
    if (typeof window === 'undefined') return false
    if (window.innerWidth < DESKTOP_MIN_WIDTH) return false
    return window.matchMedia('(hover: hover) and (pointer: fine)').matches
  }, [hasImages])

  const updateLensFromPointer = useCallback((clientX: number, clientY: number): boolean => {
    const el = stageRef.current
    if (!el) return false
    const rect = el.getBoundingClientRect()
    if (rect.width <= 0 || rect.height <= 0) return false

    const imgEl = imgRef.current
    const natW = imgEl?.naturalWidth ?? 0
    const natH = imgEl?.naturalHeight ?? 0

    // Calcula a área real renderizada pela imagem dentro do container em object-contain
    const stageRatio = rect.width / rect.height
    const imgRatio = natW > 0 && natH > 0 ? natW / natH : stageRatio

    let renderedWidth = rect.width
    let renderedHeight = rect.height
    let offsetX = 0
    let offsetY = 0

    if (imgRatio > stageRatio) {
      renderedWidth = rect.width
      renderedHeight = rect.width / imgRatio
      offsetY = (rect.height - renderedHeight) / 2
    } else {
      renderedHeight = rect.height
      renderedWidth = rect.height * imgRatio
      offsetX = (rect.width - renderedWidth) / 2
    }

    const relXPx = clientX - rect.left
    const relYPx = clientY - rect.top

    // Ignora as margens vazias do object-contain fora da imagem real
    if (
      relXPx < offsetX ||
      relXPx > offsetX + renderedWidth ||
      relYPx < offsetY ||
      relYPx > offsetY + renderedHeight
    ) {
      return false
    }

    const panelEl = panelRef.current
    const panelWidth =
      panelEl && panelEl.offsetWidth > 0 ? panelEl.offsetWidth : getFallbackPanelWidth()
    const panelHeight =
      panelEl && panelEl.offsetHeight > 0 ? panelEl.offsetHeight : rect.height

    const lensWidth = Math.min(renderedWidth, panelWidth / ZOOM_SCALE)
    const lensHeight = Math.min(renderedHeight, panelHeight / ZOOM_SCALE)

    const imgRelX = relXPx - offsetX
    const imgRelY = relYPx - offsetY

    const lensInImgX = clamp(
      imgRelX - lensWidth / 2,
      0,
      Math.max(0, renderedWidth - lensWidth)
    )
    const lensInImgY = clamp(
      imgRelY - lensHeight / 2,
      0,
      Math.max(0, renderedHeight - lensHeight)
    )

    setZoomMetrics({
      renderedWidth,
      renderedHeight,
      lensWidth,
      lensHeight,
      lensStageLeft: offsetX + lensInImgX,
      lensStageTop: offsetY + lensInImgY,
      lensInImgX,
      lensInImgY,
    })

    return true
  }, [])

  const handlePointerEnter = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!canUseDesktopZoom(e.pointerType) || isLightboxOpen) return
    const insideImage = updateLensFromPointer(e.clientX, e.clientY)
    setIsZooming(insideImage)
  }

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!canUseDesktopZoom(e.pointerType) || isLightboxOpen) {
      if (isZooming) setIsZooming(false)
      return
    }
    const insideImage = updateLensFromPointer(e.clientX, e.clientY)
    setIsZooming(insideImage)
  }

  const handlePointerLeave = () => {
    setIsZooming(false)
  }

  const handleOpenLightbox = () => {
    if (!hasImages) return
    setIsZooming(false)
    resetLightboxZoom()
    setIsLightboxOpen(true)
  }

  const handleCloseLightbox = useCallback(() => {
    resetLightboxZoom()
    setIsLightboxOpen(false)
  }, [resetLightboxZoom])

  const handleLightboxBackdropClick = () => {
    if (hasDraggedRef.current) {
      hasDraggedRef.current = false
      return
    }
    handleCloseLightbox()
  }

  const getLightboxPanBounds = useCallback(() => {
    const imgEl = lightboxImgRef.current
    if (!imgEl || typeof window === 'undefined') {
      return { maxX: 0, maxY: 0 }
    }
    const baseW = imgEl.offsetWidth
    const baseH = imgEl.offsetHeight
    const scaledW = baseW * LIGHTBOX_ZOOM_SCALE
    const scaledH = baseH * LIGHTBOX_ZOOM_SCALE
    const vw = window.innerWidth
    const vh = window.innerHeight

    const maxX = Math.max(0, (scaledW - Math.min(vw, baseW)) / 2)
    const maxY = Math.max(0, (scaledH - Math.min(vh, baseH)) / 2)
    return { maxX, maxY }
  }, [])

  const handleLightboxImageClick = (e: React.MouseEvent<HTMLImageElement>) => {
    e.stopPropagation()
    if (hasDraggedRef.current) {
      hasDraggedRef.current = false
      return
    }

    if (isLightboxZoomed) {
      resetLightboxZoom()
      return
    }

    const imgEl = lightboxImgRef.current
    const { maxX, maxY } = getLightboxPanBounds()
    if (imgEl) {
      const rect = imgEl.getBoundingClientRect()
      const offsetX = e.clientX - (rect.left + rect.width / 2)
      const offsetY = e.clientY - (rect.top + rect.height / 2)
      setPanOffset({
        x: clamp(-offsetX * (LIGHTBOX_ZOOM_SCALE - 1), -maxX, maxX),
        y: clamp(-offsetY * (LIGHTBOX_ZOOM_SCALE - 1), -maxY, maxY),
      })
    } else {
      setPanOffset({ x: 0, y: 0 })
    }
    setIsLightboxZoomed(true)
  }

  const handleLightboxPointerDown = (e: React.PointerEvent<HTMLImageElement>) => {
    if (!isLightboxZoomed || e.button !== 0) return
    e.stopPropagation()
    e.currentTarget.setPointerCapture(e.pointerId)
    setIsDragging(true)
    hasDraggedRef.current = false
    dragStartRef.current = {
      clientX: e.clientX,
      clientY: e.clientY,
      startX: panOffset.x,
      startY: panOffset.y,
    }
  }

  const handleLightboxPointerMove = (e: React.PointerEvent<HTMLImageElement>) => {
    if (!isDragging) return
    const dx = e.clientX - dragStartRef.current.clientX
    const dy = e.clientY - dragStartRef.current.clientY
    if (Math.hypot(dx, dy) > 5) {
      hasDraggedRef.current = true
    }
    const { maxX, maxY } = getLightboxPanBounds()
    setPanOffset({
      x: clamp(dragStartRef.current.startX + dx, -maxX, maxX),
      y: clamp(dragStartRef.current.startY + dy, -maxY, maxY),
    })
  }

  const handleLightboxPointerUpOrCancel = (e: React.PointerEvent<HTMLImageElement>) => {
    if (isDragging) {
      setIsDragging(false)
    }
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId)
    }
  }

  // Trava o scroll do body e registra atalhos de teclado enquanto o Lightbox estiver aberto
  useEffect(() => {
    if (!isLightboxOpen) return

    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        handleCloseLightbox()
      } else if (event.key === 'ArrowLeft') {
        handlePrevImage()
      } else if (event.key === 'ArrowRight') {
        handleNextImage()
      }
    }

    window.addEventListener('keydown', handleKeyDown)

    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [isLightboxOpen, handleCloseLightbox, handlePrevImage, handleNextImage])

  const lightboxNode =
    isLightboxOpen && hasImages && typeof document !== 'undefined'
      ? createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Visualização ampliada de ${title}`}
            onClick={handleLightboxBackdropClick}
            className="fixed inset-0 z-[100] bg-black/90 backdrop-blur-sm overflow-hidden flex items-center justify-center p-4 sm:p-8"
          >
            {/* Canto superior esquerdo: pílula contadora */}
            <div
              onClick={(e) => e.stopPropagation()}
              className="absolute top-4 left-4 sm:top-6 sm:left-6 z-20 bg-slate-900/90 border border-slate-700/80 text-slate-200 text-xs font-semibold px-3 py-1.5 rounded-full tabular-nums select-none"
            >
              {safeIndex + 1} / {validImages.length}
            </div>

            {/* Canto superior direito: botão fechar */}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation()
                handleCloseLightbox()
              }}
              aria-label="Fechar visualização ampliada"
              className="absolute top-4 right-4 sm:top-6 sm:right-6 z-20 p-2.5 rounded-xl bg-slate-900/80 border border-slate-800 hover:border-cyan-500/50 text-slate-200 hover:text-cyan-400 transition cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            {/* Navegação lateral esquerda/direita (somente quando houver múltiplas fotos) */}
            {validImages.length > 1 && (
              <>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation()
                    handlePrevImage()
                  }}
                  aria-label="Foto anterior"
                  className="absolute left-3 sm:left-6 top-1/2 -translate-y-1/2 z-20 w-11 h-11 rounded-full bg-slate-900/85 border border-slate-700/80 hover:border-cyan-500/60 text-slate-200 hover:text-cyan-400 flex items-center justify-center shadow-xl transition cursor-pointer"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation()
                    handleNextImage()
                  }}
                  aria-label="Próxima foto"
                  className="absolute right-3 sm:right-6 top-1/2 -translate-y-1/2 z-20 w-11 h-11 rounded-full bg-slate-900/85 border border-slate-700/80 hover:border-cyan-500/60 text-slate-200 hover:text-cyan-400 flex items-center justify-center shadow-xl transition cursor-pointer"
                >
                  <ChevronRight className="w-5 h-5" />
                </button>
              </>
            )}

            {/* Imagem central em alta nitidez com zoom no clique + arraste (drag-to-pan) */}
            <div className="relative z-10 flex items-center justify-center max-h-[85dvh] max-w-[88vw]">
              <Image
                ref={lightboxImgRef}
                src={activeImage}
                alt={`${title} — imagem ${safeIndex + 1} de ${validImages.length}`}
                width={1600}
                height={1600}
                priority
                draggable={false}
                sizes="90vw"
                onClick={handleLightboxImageClick}
                onPointerDown={handleLightboxPointerDown}
                onPointerMove={handleLightboxPointerMove}
                onPointerUp={handleLightboxPointerUpOrCancel}
                onPointerCancel={handleLightboxPointerUpOrCancel}
                style={{
                  transform: isLightboxZoomed
                    ? `translate3d(${panOffset.x}px, ${panOffset.y}px, 0) scale(${LIGHTBOX_ZOOM_SCALE})`
                    : 'translate3d(0, 0, 0) scale(1)',
                }}
                className={`max-h-[85dvh] max-w-[88vw] w-auto h-auto object-contain rounded-xl shadow-2xl select-none will-change-transform ${
                  !isDragging ? 'transition-transform duration-200 ease-out' : ''
                } ${
                  !isLightboxZoomed
                    ? 'cursor-zoom-in'
                    : isDragging
                      ? 'cursor-grabbing touch-none'
                      : 'cursor-grab touch-none'
                }`}
              />
            </div>
          </div>,
          document.body
        )
      : null

  const visibleThumbs = validImages.slice(0, 6)
  const hasThumbnails = visibleThumbs.length > 1

  return (
    <div className="w-full lg:w-[min(100%,calc(100dvh-14rem))] lg:min-w-[400px] lg:max-w-[540px] mx-auto lg:ml-auto lg:mr-0 flex flex-col gap-2.5">
      {/* Container da imagem principal (fora do overflow-hidden para ancorar o painel lateral de zoom) */}
      <div className="w-full relative">
        <div
          ref={stageRef}
          role={hasImages ? 'button' : undefined}
          tabIndex={hasImages ? 0 : undefined}
          aria-label={hasImages ? `Ampliar imagem de ${title}` : undefined}
          onPointerEnter={hasImages ? handlePointerEnter : undefined}
          onPointerMove={hasImages ? handlePointerMove : undefined}
          onPointerLeave={hasImages ? handlePointerLeave : undefined}
          onClick={hasImages ? handleOpenLightbox : undefined}
          onKeyDown={
            hasImages
              ? (e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault()
                    handleOpenLightbox()
                  }
                }
              : undefined
          }
          className={`vt-product-hero aspect-square w-full relative overflow-hidden rounded-2xl bg-[#0a0e1a] border border-slate-800/80 shadow-2xl shadow-black/40 ${
            hasImages ? 'cursor-zoom-in' : ''
          }`}
        >
          {hasImages ? (
            <>
              {/* Camada 1: Fundo adaptativo (Ambient Blur) para eliminar faixas pretas em fotos não 1:1 */}
              <Image
                src={activeImage}
                alt=""
                fill
                aria-hidden="true"
                sizes="(max-width: 1024px) 100vw, 540px"
                className="object-cover blur-2xl scale-110 opacity-75 pointer-events-none select-none"
              />

              {/* Camada 2: Imagem principal em primeiro plano (100% sem corte) */}
              <Image
                ref={imgRef}
                src={activeImage}
                alt={title}
                fill
                priority
                sizes="(max-width: 1024px) 100vw, 540px"
                className="z-10 object-contain select-none"
              />
            </>
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center text-cyan-500/40 select-none bg-[radial-gradient(circle_at_center,rgba(34,211,238,0.08),transparent_65%)]">
              <Box className="w-16 h-16 stroke-[1.4] mb-3" />
              <span className="text-xs font-mono uppercase tracking-[0.2em] text-slate-500 font-semibold">
                LÚMEN_3D_MODEL
              </span>
            </div>
          )}

          {/* Lente translúcida acompanhando o cursor em desktop */}
          {hasImages && isZooming && zoomMetrics.lensWidth > 0 && zoomMetrics.lensHeight > 0 && (
            <div
              aria-hidden="true"
              style={{
                left: `${zoomMetrics.lensStageLeft}px`,
                top: `${zoomMetrics.lensStageTop}px`,
                width: `${zoomMetrics.lensWidth}px`,
                height: `${zoomMetrics.lensHeight}px`,
              }}
              className="hidden lg:block pointer-events-none absolute z-30 bg-slate-950/35 border border-cyan-400/50 backdrop-blur-[1px] rounded-lg shadow-[0_0_0_1px_rgba(34,211,238,0.15)]"
            />
          )}

          {/* Contador discreto de fotos quando há múltiplas imagens */}
          {validImages.length > 1 && (
            <div className="pointer-events-none absolute bottom-3 left-3 z-20 px-2.5 py-1 rounded-full bg-[#050811]/80 border border-slate-700/70 backdrop-blur-md text-[11px] font-mono text-slate-300 tabular-nums">
              {safeIndex + 1} / {validImages.length}
            </div>
          )}
        </div>

        {/* Painel ampliado flutuante à direita da imagem principal (somente desktop lg+) */}
        {hasImages &&
          isZooming &&
          zoomMetrics.renderedWidth > 0 &&
          zoomMetrics.renderedHeight > 0 && (
            <div
              ref={panelRef}
              aria-hidden="true"
              className="hidden lg:block pointer-events-none absolute z-40 left-[calc(100%+1.5rem)] top-0 lg:w-[400px] xl:w-[440px] max-w-[38vw] h-full rounded-2xl bg-[#050811] border border-slate-700/80 shadow-2xl shadow-black/70 overflow-hidden"
            >
              <div
                style={{
                  width: `${zoomMetrics.renderedWidth}px`,
                  height: `${zoomMetrics.renderedHeight}px`,
                  transformOrigin: '0 0',
                  transform: `scale(${ZOOM_SCALE}) translate3d(${-zoomMetrics.lensInImgX}px, ${-zoomMetrics.lensInImgY}px, 0)`,
                }}
                className="relative will-change-transform"
              >
                <Image
                  src={activeImage}
                  alt=""
                  fill
                  sizes="(min-width: 1024px) 1600px, 100vw"
                  className="object-contain select-none"
                />
              </div>
            </div>
          )}
      </div>

      {/* Fileira horizontal única de até 6 miniaturas quadradas (1:1) abaixo da imagem principal */}
      {hasThumbnails && (
        <div
          role="listbox"
          aria-label="Galeria de fotos do produto"
          className="grid grid-cols-6 gap-2 w-full"
        >
          {visibleThumbs.map((imgUrl, index) => {
            const isSelected = index === safeIndex

            return (
              <button
                key={`${imgUrl}-${index}`}
                type="button"
                role="option"
                aria-selected={isSelected}
                aria-label={`Ver imagem ${index + 1} de ${visibleThumbs.length}`}
                onMouseEnter={() => setSelectedIndex(index)}
                onClick={() => setSelectedIndex(index)}
                className={`relative aspect-square w-full rounded-xl overflow-hidden border-2 bg-[#0a0e1a] transition cursor-pointer ${
                  isSelected
                    ? 'border-cyan-400 ring-1 ring-cyan-400/40 opacity-100'
                    : 'border-slate-800/90 opacity-75 hover:opacity-100 hover:border-slate-600'
                }`}
              >
                <Image
                  src={imgUrl}
                  alt={`${title} — miniatura ${index + 1}`}
                  fill
                  sizes="96px"
                  className="object-cover"
                />
              </button>
            )
          })}
        </div>
      )}

      {lightboxNode}
    </div>
  )
}
