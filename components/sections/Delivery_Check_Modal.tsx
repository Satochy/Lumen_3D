'use client'

import { useState, useEffect, useCallback } from 'react'
import { createPortal } from 'react-dom'
import { X, Loader2, CheckCircle2, Truck, AlertCircle, MapPin } from 'lucide-react'
import Region_Map, { findRegionalCity } from './Region_Map'
import { sanitizeCEP, isValidCEP } from '@/lib/shipping/shipping_utils'

interface DeliveryCheckModalProps {
  isOpen: boolean
  onClose: () => void
}

export default function Delivery_Check_Modal({ isOpen, onClose }: DeliveryCheckModalProps) {
  const [cep, setCep] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [status, setStatus] = useState<'idle' | 'success' | 'outside' | 'error'>('idle')
  const [matchedCity, setMatchedCity] = useState<string | null>(null)
  const [outsideLocation, setOutsideLocation] = useState<string | null>(null)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const handleClose = useCallback(() => {
    setCep('')
    setIsLoading(false)
    setStatus('idle')
    setMatchedCity(null)
    setOutsideLocation(null)
    setErrorMessage(null)
    onClose()
  }, [onClose])

  // Tecla Escape para fechar
  useEffect(() => {
    if (!isOpen) return
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        handleClose()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isOpen, handleClose])

  // Bloqueio do scroll do body enquanto aberto
  useEffect(() => {
    if (!isOpen) return
    const originalOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = originalOverflow
    }
  }, [isOpen])

  const handleCepChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = sanitizeCEP(e.target.value).slice(0, 8)
    if (raw.length <= 5) {
      setCep(raw)
    } else {
      setCep(`${raw.slice(0, 5)}-${raw.slice(5)}`)
    }
    if (status !== 'idle') {
      setStatus('idle')
      setErrorMessage(null)
    }
  }

  const handleSearch = async (e?: React.FormEvent) => {
    if (e) e.preventDefault()
    const cleanCep = sanitizeCEP(cep)

    if (!isValidCEP(cleanCep)) {
      setStatus('error')
      setErrorMessage('Por favor, informe um CEP válido com 8 dígitos.')
      setMatchedCity(null)
      return
    }

    setIsLoading(true)
    setErrorMessage(null)

    try {
      const response = await fetch(`https://viacep.com.br/ws/${cleanCep}/json/`)
      if (!response.ok) {
        throw new Error('Falha na requisição')
      }
      const data = await response.json()

      if (data.erro) {
        setStatus('error')
        setErrorMessage('CEP não encontrado. Por favor, confira os números digitados.')
        setMatchedCity(null)
        return
      }

      const uf = data.uf ? String(data.uf).toUpperCase() : ''
      const city = data.localidade ? String(data.localidade) : ''

      if (uf === 'SP') {
        const regionalMatch = findRegionalCity(city)
        if (regionalMatch) {
          setStatus('success')
          setMatchedCity(regionalMatch.name)
          setOutsideLocation(null)
          return
        }
      }

      // Fora da região
      setStatus('outside')
      setMatchedCity(null)
      setOutsideLocation(`${city || 'Sua localidade'} - ${uf || 'Brasil'}`)
    } catch {
      setStatus('error')
      setErrorMessage('Não foi possível verificar o CEP no momento. Verifique sua conexão e tente novamente.')
      setMatchedCity(null)
    } finally {
      setIsLoading(false)
    }
  }

  if (!isOpen || typeof document === 'undefined') return null

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      onClick={handleClose}
      className="fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-6 bg-black/75 backdrop-blur-sm animate-in fade-in duration-200"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-xl max-h-[90dvh] overflow-y-auto bg-[#0a0e1a] border border-cyan-950 rounded-2xl p-5 sm:p-6 shadow-2xl flex flex-col gap-4 text-white"
      >
        {/* Botão Fechar */}
        <button
          type="button"
          onClick={handleClose}
          aria-label="Fechar"
          className="absolute top-4 right-4 text-slate-400 hover:text-white p-1.5 rounded-lg hover:bg-cyan-950/50 transition cursor-pointer z-30"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Cabeçalho */}
        <div className="text-left pr-8">
          <div className="inline-flex items-center gap-1.5 text-cyan-400 text-[10px] font-bold tracking-wider uppercase px-2.5 py-0.5 bg-cyan-950/80 border border-cyan-800/50 rounded-full mb-1.5">
            <MapPin className="w-3 h-3" />
            <span>Consulta de Entrega</span>
          </div>
          <h3 className="text-lg sm:text-xl font-extrabold text-white">
            Consulte seu CEP na Região
          </h3>
          <p className="text-xs text-slate-400 mt-1">
            Confira se o seu município conta com entrega local/regional gratuita ou condições especiais da Lúmen 3D.
          </p>
        </div>

        {/* Mapa no topo */}
        <div className="w-full">
          <Region_Map
            interactive={false}
            lockedCity={status === 'success' ? matchedCity : null}
            isDimmed={status === 'outside' || status === 'error'}
            className="w-full max-w-md mx-auto"
          />
        </div>

        {/* Formulário com Input de CEP e Botão Consultar */}
        <form onSubmit={handleSearch} className="space-y-3">
          <div className="flex flex-col sm:flex-row gap-2.5">
            <div className="relative flex-1">
              <input
                type="text"
                value={cep}
                onChange={handleCepChange}
                placeholder="00000-000"
                maxLength={9}
                disabled={isLoading}
                autoFocus
                className="w-full bg-[#050811] border border-cyan-950 focus:border-cyan-500 rounded-xl px-4 py-2.5 text-sm text-white placeholder-slate-600 focus:outline-none focus:ring-1 focus:ring-cyan-500 transition"
              />
            </div>
            <button
              type="submit"
              disabled={isLoading || !cep}
              className="btn-fx hover-btn-bounce px-6 py-2.5 bg-cyan-500 hover:bg-cyan-400 disabled:bg-slate-800 disabled:text-slate-600 disabled:cursor-not-allowed text-slate-950 font-bold text-xs sm:text-sm rounded-xl transition flex items-center justify-center gap-2 shrink-0 cursor-pointer"
            >
              {isLoading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Consultando...</span>
                </>
              ) : (
                <span>Consultar</span>
              )}
            </button>
          </div>
        </form>

        {/* Mensagens de Feedback */}
        {status === 'success' && matchedCity && (
          <div className="p-4 rounded-xl bg-cyan-950/40 border border-cyan-500/50 flex items-start gap-3">
            <CheckCircle2 className="w-5 h-5 text-cyan-400 shrink-0 mt-0.5" />
            <div className="min-w-0">
              <span className="text-xs sm:text-sm font-bold text-white block">
                {matchedCity} - SP conta com Frete Grátis!
              </span>
              <span className="text-xs text-cyan-300/90 leading-relaxed block mt-0.5">
                Excelente notícia! Seu município faz parte da área atendida pela entrega gratuita da Lúmen 3D.
              </span>
            </div>
          </div>
        )}

        {status === 'outside' && (
          <div className="p-4 rounded-xl bg-slate-900/80 border border-slate-800 flex items-start gap-3">
            <Truck className="w-5 h-5 text-cyan-400 shrink-0 mt-0.5" />
            <div className="min-w-0">
              <span className="text-xs sm:text-sm font-bold text-white block">
                {outsideLocation} está fora da área de frete grátis regional
              </span>
              <span className="text-xs text-slate-300 leading-relaxed block mt-0.5">
                No entanto, enviamos normalmente para todo o Brasil via Correios e transportadoras parceiras, com cálculo automático no carrinho!
              </span>
            </div>
          </div>
        )}

        {status === 'error' && (
          <div className="p-3.5 rounded-xl bg-red-950/30 border border-red-900/50 flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-red-400 shrink-0 mt-0.5" />
            <div className="min-w-0">
              <span className="text-xs sm:text-sm font-medium text-red-300 block">
                {errorMessage || 'CEP inválido ou não encontrado.'}
              </span>
            </div>
          </div>
        )}
      </div>
    </div>,
    document.body
  )
}
