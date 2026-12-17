'use client'

import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  KeyRound,
  Loader2,
  Mail,
  RefreshCw,
  ShieldCheck,
  X,
} from 'lucide-react'
import {
  cancelSensitiveFieldChangeAction,
  confirmSensitiveFieldChangeAction,
  requestSensitiveFieldChangeAction,
  type RequestSensitiveChangeData,
} from '@/app/actions/profile_actions'
import {
  formatCpf,
  formatPhone,
  formatSensitiveValueForDisplay,
  maskEmail,
  SENSITIVE_FIELD_META,
  type SensitiveProfileFieldKey,
} from '@/lib/profile/sensitive_profile'

interface SensitiveFieldChangeModalProps {
  field: SensitiveProfileFieldKey | null
  currentValue: string | null
  currentEmail: string
  onClose: () => void
  onConfirmed: (field: SensitiveProfileFieldKey, updatedDisplayValue: string) => void
}

export default function Sensitive_Field_Change_Modal({
  field,
  currentValue,
  currentEmail,
  onClose,
  onConfirmed,
}: SensitiveFieldChangeModalProps) {
  const [step, setStep] = useState<'request' | 'confirm'>('request')
  const [newValue, setNewValue] = useState('')
  const [code, setCode] = useState('')
  const [pendingRequest, setPendingRequest] = useState<RequestSensitiveChangeData | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [resendCooldown, setResendCooldown] = useState(0)

  // Trava o scroll do body e permite fechar com Escape enquanto aberto
  useEffect(() => {
    if (!field) return
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !isSubmitting) {
        onClose()
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [field, isSubmitting, onClose])

  // Contagem regressiva para reenvio do código (alinhada ao cooldown de 60s do servidor)
  useEffect(() => {
    if (resendCooldown <= 0) return
    const timer = window.setInterval(() => {
      setResendCooldown((prev) => (prev <= 1 ? 0 : prev - 1))
    }, 1000)
    return () => window.clearInterval(timer)
  }, [resendCooldown])

  if (!field || typeof document === 'undefined') return null

  const meta = SENSITIVE_FIELD_META[field]
  const currentDisplay = formatSensitiveValueForDisplay(field, currentValue)
  const maskedCurrentEmail = maskEmail(currentEmail)

  const handleCloseSafely = () => {
    if (isSubmitting) return
    if (pendingRequest?.requestId) {
      void cancelSensitiveFieldChangeAction(pendingRequest.requestId)
    }
    onClose()
  }

  const handleValueChange = (raw: string) => {
    if (field === 'CPF') {
      setNewValue(formatCpf(raw))
    } else if (field === 'PHONE') {
      setNewValue(formatPhone(raw))
    } else {
      setNewValue(raw)
    }
    if (errorMessage) setErrorMessage(null)
  }

  const handleRequestCode = async (e?: React.FormEvent) => {
    if (e) e.preventDefault()
    if (isSubmitting) return

    setErrorMessage(null)
    setIsSubmitting(true)

    try {
      const result = await requestSensitiveFieldChangeAction({
        field,
        newValue,
      })

      if (!result.success || !result.data) {
        setErrorMessage(result.error || 'Não foi possível enviar o código de autorização.')
        return
      }

      setPendingRequest(result.data)
      setCode('')
      setStep('confirm')
      setResendCooldown(60)
    } catch {
      setErrorMessage('Erro de comunicação ao solicitar o código. Tente novamente.')
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleConfirmCode = async (e: React.FormEvent) => {
    e.preventDefault()
    if (isSubmitting || !pendingRequest) return

    setErrorMessage(null)
    setIsSubmitting(true)

    try {
      const result = await confirmSensitiveFieldChangeAction({
        requestId: pendingRequest.requestId,
        code,
      })

      if (!result.success || !result.data) {
        setErrorMessage(result.error || 'Código inválido ou expirado.')
        return
      }

      onConfirmed(result.data.field, result.data.updatedDisplayValue)
    } catch {
      setErrorMessage('Erro de comunicação ao validar o código. Tente novamente.')
    } finally {
      setIsSubmitting(false)
    }
  }

  const modalContent = (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Alterar ${meta.label} com autorização por e-mail`}
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          handleCloseSafely()
        }
      }}
      className="fixed inset-0 z-[100] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div
        data-lenis-prevent
        className="relative w-full max-w-md max-h-[90dvh] overflow-y-auto rounded-2xl bg-[#0a0e1a] border border-cyan-950/90 shadow-2xl shadow-black/80 text-slate-100"
      >
        <button
          type="button"
          onClick={handleCloseSafely}
          disabled={isSubmitting}
          aria-label="Fechar janela"
          className="absolute top-4 right-4 z-10 w-8 h-8 rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-slate-800 text-slate-400 hover:text-white flex items-center justify-center transition cursor-pointer disabled:opacity-50"
        >
          <X className="w-4 h-4" />
        </button>

        {step === 'request' ? (
          <form onSubmit={handleRequestCode} className="p-6 space-y-5">
            <div className="pr-8 space-y-1.5">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-cyan-400">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Autorização por E-mail</span>
              </span>
              <h2 className="text-lg font-extrabold text-white tracking-tight">
                Alterar {meta.label}
              </h2>
              <p className="text-xs text-slate-400 leading-relaxed">
                {meta.helperText}
              </p>
            </div>

            <div className="p-3.5 rounded-xl bg-[#050811] border border-slate-800/80 space-y-1">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
                Valor atual protegido
              </span>
              <p className="text-sm font-semibold text-slate-200 break-all">
                {currentDisplay}
              </p>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="sensitive-new-value" className="block text-xs font-bold text-slate-200">
                Novo {meta.shortLabel}
              </label>
              <input
                id="sensitive-new-value"
                type={meta.inputType}
                required
                autoFocus
                value={newValue}
                onChange={(e) => handleValueChange(e.target.value)}
                placeholder={meta.placeholder}
                disabled={isSubmitting}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#050811] border border-slate-800 focus:border-cyan-400 focus:outline-none text-sm text-white placeholder:text-slate-500 transition select-text"
              />
            </div>

            <div className="p-3.5 rounded-xl bg-cyan-950/25 border border-cyan-500/25 flex items-start gap-2.5 text-xs text-cyan-200/90 leading-relaxed">
              <Mail className="w-4 h-4 text-cyan-400 shrink-0 mt-0.5" />
              <span>
                Enviaremos um código de 6 dígitos para o seu e-mail atual{' '}
                <strong className="text-white">{maskedCurrentEmail}</strong>.
                {field === 'EMAIL' && ' Por segurança, o código vai para o e-mail atual, não para o novo.'}
              </span>
            </div>

            {errorMessage && (
              <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 flex items-start gap-2 text-xs text-rose-300">
                <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                <span>{errorMessage}</span>
              </div>
            )}

            <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-end gap-2.5 pt-2 border-t border-slate-800/80">
              <button
                type="button"
                onClick={handleCloseSafely}
                disabled={isSubmitting}
                className="px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-xs font-semibold text-slate-300 hover:text-white transition cursor-pointer disabled:opacity-50"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={isSubmitting || !newValue.trim()}
                className="btn-fx px-5 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 disabled:opacity-50 text-slate-950 text-xs font-bold inline-flex items-center justify-center gap-2 transition cursor-pointer shadow-lg shadow-cyan-500/20"
              >
                {isSubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{isSubmitting ? 'Enviando código...' : 'Enviar código para meu e-mail'}</span>
              </button>
            </div>
          </form>
        ) : (
          <form onSubmit={handleConfirmCode} className="p-6 space-y-5">
            <div className="pr-8 space-y-1.5">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-emerald-400">
                <KeyRound className="w-3.5 h-3.5" />
                <span>Etapa 2 de 2 • Verificação</span>
              </span>
              <h2 className="text-lg font-extrabold text-white tracking-tight">
                Digite o código de autorização
              </h2>
              <p className="text-xs text-slate-400 leading-relaxed">
                Enviamos um código de 6 dígitos para{' '}
                <strong className="text-slate-200">
                  {pendingRequest?.maskedEmail ?? maskedCurrentEmail}
                </strong>
                . Ele expira em 15 minutos.
              </p>
            </div>

            {pendingRequest?.deliveryMode === 'dev_log' && (
              <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-[11px] text-amber-200 leading-relaxed">
                Modo desenvolvimento sem <code className="font-mono text-amber-300">RESEND_API_KEY</code>:
                verifique o código de 6 dígitos impresso no terminal do servidor.
              </div>
            )}

            <div className="p-3.5 rounded-xl bg-[#050811] border border-slate-800/80 flex items-center justify-between gap-3 text-xs">
              <span className="text-slate-400">{meta.label}:</span>
              <span className="font-bold text-cyan-300 truncate">
                {pendingRequest?.newValueDisplay ?? newValue}
              </span>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="sensitive-otp-code" className="block text-xs font-bold text-slate-200">
                Código de 6 dígitos
              </label>
              <input
                id="sensitive-otp-code"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                required
                autoFocus
                maxLength={6}
                value={code}
                onChange={(e) => {
                  setCode(e.target.value.replace(/\D/g, '').slice(0, 6))
                  if (errorMessage) setErrorMessage(null)
                }}
                placeholder="000000"
                disabled={isSubmitting}
                className="w-full px-4 py-3 rounded-xl bg-[#050811] border border-slate-800 focus:border-cyan-400 focus:outline-none text-center text-2xl font-mono font-extrabold tracking-[0.35em] text-white placeholder:text-slate-600 transition select-text"
              />
            </div>

            {errorMessage && (
              <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 flex items-start gap-2 text-xs text-rose-300">
                <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                <span>{errorMessage}</span>
              </div>
            )}

            <div className="flex items-center justify-between gap-2 text-xs">
              <button
                type="button"
                onClick={() => {
                  setStep('request')
                  setErrorMessage(null)
                }}
                disabled={isSubmitting}
                className="inline-flex items-center gap-1 text-slate-400 hover:text-white transition cursor-pointer disabled:opacity-50"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Corrigir valor</span>
              </button>

              <button
                type="button"
                onClick={() => void handleRequestCode()}
                disabled={isSubmitting || resendCooldown > 0}
                className="inline-flex items-center gap-1.5 text-cyan-400 hover:text-cyan-300 disabled:text-slate-500 font-semibold transition cursor-pointer disabled:cursor-not-allowed"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>
                  {resendCooldown > 0 ? `Reenviar em ${resendCooldown}s` : 'Reenviar código'}
                </span>
              </button>
            </div>

            <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-end gap-2.5 pt-2 border-t border-slate-800/80">
              <button
                type="button"
                onClick={handleCloseSafely}
                disabled={isSubmitting}
                className="px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-xs font-semibold text-slate-300 hover:text-white transition cursor-pointer disabled:opacity-50"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={isSubmitting || code.length !== 6}
                className="btn-fx px-5 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 disabled:opacity-50 text-slate-950 text-xs font-bold inline-flex items-center justify-center gap-2 transition cursor-pointer shadow-lg shadow-cyan-500/20"
              >
                {isSubmitting ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <CheckCircle2 className="w-3.5 h-3.5" />
                )}
                <span>{isSubmitting ? 'Validando...' : 'Confirmar alteração'}</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  )

  return createPortal(modalContent, document.body)
}
