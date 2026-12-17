'use client'

import { useEffect } from 'react'
import { createPortal } from 'react-dom'
import { CheckCircle2, FileText, X } from 'lucide-react'
import {
  TERMS_OF_USE_SECTIONS,
  TERMS_OF_USE_UPDATED_AT,
  TERMS_OF_USE_VERSION,
} from '@/lib/legal/terms_of_use'

interface TermsOfUseModalProps {
  isOpen: boolean
  onClose: () => void
  onAccept?: () => void
}

export default function Terms_Of_Use_Modal({
  isOpen,
  onClose,
  onAccept,
}: TermsOfUseModalProps) {
  // Trava o scroll da página e permite fechar com Escape enquanto o modal estiver aberto
  useEffect(() => {
    if (!isOpen) return

    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose()
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [isOpen, onClose])

  if (!isOpen || typeof document === 'undefined') return null

  const handleAccept = () => {
    onAccept?.()
    onClose()
  }

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="terms-of-use-modal-title"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose()
        }
      }}
      className="fixed inset-0 z-[100] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 sm:p-6"
    >
      <div className="bg-[#060a17] border border-slate-800/90 rounded-2xl max-w-2xl w-full max-h-[85vh] flex flex-col overflow-hidden shadow-2xl shadow-black/70">
        {/* Cabeçalho fixo */}
        <div className="shrink-0 flex items-center justify-between gap-4 px-5 sm:px-6 py-4 border-b border-slate-800/90">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-cyan-500/10 border border-cyan-500/25 flex items-center justify-center shrink-0">
              <FileText className="w-4 h-4 text-cyan-400" />
            </div>
            <div className="min-w-0">
              <h2
                id="terms-of-use-modal-title"
                className="text-sm sm:text-base font-bold text-white truncate"
              >
                Termos de Uso — Lúmen 3D
              </h2>
              {TERMS_OF_USE_UPDATED_AT && (
                <p className="text-[11px] text-slate-400">
                  Atualizado em {TERMS_OF_USE_UPDATED_AT} • {TERMS_OF_USE_VERSION}
                </p>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar Termos de Uso"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-white hover:bg-slate-800/80 transition cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Corpo rolável com data-lenis-prevent para compatibilidade com Lenis */}
        <div
          data-lenis-prevent
          className="flex-1 min-h-0 overflow-y-auto px-5 sm:px-6 py-5 space-y-6 [color-scheme:dark] [&::-webkit-scrollbar]:w-2.5 [&::-webkit-scrollbar-track]:bg-transparent [&::-webkit-scrollbar-corner]:bg-transparent [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:border-2 [&::-webkit-scrollbar-thumb]:border-solid [&::-webkit-scrollbar-thumb]:border-transparent [&::-webkit-scrollbar-thumb]:bg-clip-content [&::-webkit-scrollbar-thumb]:bg-cyan-500/25 [&::-webkit-scrollbar-thumb:hover]:bg-cyan-400/50 [&::-webkit-scrollbar-thumb:active]:bg-cyan-400/70"
        >
          {TERMS_OF_USE_SECTIONS.length > 0 ? (
            TERMS_OF_USE_SECTIONS.map((section, index) => (
              <section key={section.id} className="space-y-2.5">
                <h3 className="text-sm font-bold text-white flex items-baseline gap-2">
                  <span className="text-cyan-400 font-mono text-xs">
                    {String(index + 1).padStart(2, '0')}.
                  </span>
                  <span>{section.title}</span>
                </h3>
                <div className="space-y-2 text-xs sm:text-sm text-slate-300 leading-relaxed select-text">
                  {section.paragraphs.map((paragraph, pIndex) => (
                    <p key={`${section.id}-p-${pIndex}`}>{paragraph}</p>
                  ))}
                </div>
              </section>
            ))
          ) : (
            <div className="py-10 px-5 rounded-xl bg-slate-900/50 border border-slate-800/80 text-center space-y-2.5">
              <div className="w-10 h-10 mx-auto rounded-xl bg-cyan-500/10 border border-cyan-500/20 flex items-center justify-center">
                <FileText className="w-5 h-5 text-cyan-400/80" />
              </div>
              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed max-w-md mx-auto">
                Os Termos de Uso da Lúmen 3D serão anexados em breve neste espaço.
              </p>
            </div>
          )}
        </div>

        {/* Rodapé fixo */}
        <div className="shrink-0 flex flex-wrap items-center justify-end gap-3 px-5 sm:px-6 py-4 border-t border-slate-800/90 bg-slate-950/60">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg bg-slate-800/90 hover:bg-slate-700 text-xs font-bold text-slate-200 transition cursor-pointer"
          >
            Fechar
          </button>

          {onAccept && (
            <button
              type="button"
              onClick={handleAccept}
              className="btn-fx inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-xs font-bold text-slate-950 transition cursor-pointer"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Li e Concordo</span>
            </button>
          )}
        </div>
      </div>
    </div>,
    document.body
  )
}
