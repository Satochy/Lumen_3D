'use client'

import React, { useState, useTransition } from 'react'
import {
  MapPin,
  Truck,
  Loader2,
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Package,
  Mail,
  User,
  CreditCard,
} from 'lucide-react'
import { formatCurrency } from '@/lib/format_currency'
import {
  calculateAssistedSaleShippingAction,
  saveAssistedOrderShippingAction,
} from '@/app/actions/assisted_sales_actions'
import type { ShippingOption } from '@/app/actions/shipping_actions'
import { isValidCPF, formatCPF, sanitizeCEP } from '@/lib/shipping/shipping_utils'

interface AssistedShippingStepProps {
  orderId: string
  subtotal: number
  itemsSummary: Array<{
    title: string
    quantity: number
    priceUnit: number
  }>
  defaultEmail?: string | null
  defaultName?: string | null
}

export default function Assisted_Shipping_Step({
  orderId,
  subtotal,
  itemsSummary,
  defaultEmail = '',
  defaultName = '',
}: AssistedShippingStepProps) {
  const [isPending, startTransition] = useTransition()

  // Estados dos dados de contato e destinatário
  const [email, setEmail] = useState(defaultEmail || '')
  const [recipientName, setRecipientName] = useState(defaultName || '')
  const [cpf, setCpf] = useState('')

  // Estados do endereço de entrega
  const [zipCode, setZipCode] = useState('')
  const [street, setStreet] = useState('')
  const [number, setNumber] = useState('')
  const [complement, setComplement] = useState('')
  const [neighborhood, setNeighborhood] = useState('')
  const [city, setCity] = useState('')
  const [state, setState] = useState('')

  const handleCpfChange = (value: string) => {
    setCpf(formatCPF(value))
  }

  // Estados de frete
  const [shippingOptions, setShippingOptions] = useState<ShippingOption[]>([])
  const [selectedOption, setSelectedOption] = useState<ShippingOption | null>(null)
  const [isLoadingShipping, setIsLoadingShipping] = useState(false)
  const [shippingError, setShippingError] = useState<string | null>(null)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [isSuccess, setIsSuccess] = useState(false)

  const handleCepChange = async (value: string) => {
    const raw = sanitizeCEP(value)
    const formatted = raw.length > 5 ? `${raw.slice(0, 5)}-${raw.slice(5)}` : raw
    setZipCode(formatted)

    if (raw.length === 8) {
      setIsLoadingShipping(true)
      setShippingError(null)

      try {
        // Busca automática no ViaCEP
        const viaCepRes = await fetch(`https://viacep.com.br/ws/${raw}/json/`)
        if (viaCepRes.ok) {
          const viaCepData = await viaCepRes.json()
          if (!viaCepData.erro) {
            setStreet(viaCepData.logradouro || '')
            setNeighborhood(viaCepData.bairro || '')
            setCity(viaCepData.localidade || '')
            setState(viaCepData.uf || '')
          }
        }

        // Cotação de frete no servidor
        const quoteRes = await calculateAssistedSaleShippingAction(orderId, raw)
        if (quoteRes.success && quoteRes.options.length > 0) {
          setShippingOptions(quoteRes.options)
          const defaultOpt = quoteRes.options.find((o) => o.isFree) || quoteRes.options[0]
          setSelectedOption(defaultOpt)
        } else {
          setShippingOptions([])
          setSelectedOption(null)
          setShippingError(quoteRes.error || 'Nenhuma opção de frete disponível para este CEP.')
        }
      } catch {
        setShippingError('Não foi possível cotar o frete para o CEP informado.')
      } finally {
        setIsLoadingShipping(false)
      }
    } else {
      setShippingOptions([])
      setSelectedOption(null)
    }
  }

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (isPending) return

    setErrorMessage(null)

    if (!email.trim() || !email.includes('@')) {
      setErrorMessage('Por favor, informe um endereço de e-mail válido para contato e acompanhamento.')
      return
    }

    if (!recipientName.trim() || recipientName.trim().length < 3) {
      setErrorMessage('Informe o nome completo do destinatário (mínimo 3 caracteres).')
      return
    }

    if (!cpf.trim() || !isValidCPF(cpf)) {
      setErrorMessage('Por favor, informe um CPF válido para a emissão do frete.')
      return
    }

    if (!selectedOption) {
      setErrorMessage('Por favor, informe um CEP válido e selecione uma modalidade de frete.')
      return
    }

    if (!street.trim() || !number.trim() || !neighborhood.trim() || !city.trim() || !state.trim()) {
      setErrorMessage('Preencha todos os campos obrigatórios do endereço de entrega.')
      return
    }

    startTransition(async () => {
      try {
        const payload = {
          orderId,
          shippingAddress: {
            recipientName: recipientName.trim(),
            email: email.trim().toLowerCase(),
            street: street.trim(),
            number: number.trim(),
            complement: complement.trim() || null,
            neighborhood: neighborhood.trim(),
            city: city.trim(),
            state: state.trim().toUpperCase(),
            zipCode,
            cpf: cpf.trim(),
          },
          selectedShippingOption: {
            serviceId: selectedOption.serviceId,
            serviceName: selectedOption.serviceName,
            price: selectedOption.price,
            isFree: selectedOption.isFree,
            cep: zipCode.replace(/\D/g, ''),
          },
        }

        const res = await saveAssistedOrderShippingAction(payload)
        if (res.success) {
          setIsSuccess(true)
          window.location.reload()
        } else {
          setErrorMessage(res.error || 'Não foi possível salvar o endereço de entrega.')
        }
      } catch (err) {
        setErrorMessage(
          err instanceof Error
            ? err.message
            : 'Erro ao processar dados de entrega. Tente novamente.'
        )
      }
    })
  }

  const shippingCost = selectedOption?.price ?? 0
  const finalTotal = subtotal + shippingCost

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start animate-in fade-in duration-300">
      {/* Formulário de Identificação e Entrega */}
      <div className="lg:col-span-7 bg-slate-900/60 backdrop-blur-md border border-slate-800/80 rounded-2xl p-6 sm:p-8 space-y-6 shadow-2xl shadow-black/40">
        <div className="flex items-center gap-3 border-b border-slate-800/80 pb-4">
          <div className="w-10 h-10 rounded-xl bg-cyan-500/10 border border-cyan-500/30 flex items-center justify-center text-cyan-400">
            <MapPin className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base sm:text-lg font-bold text-white">
              Identificação & Endereço de Entrega
            </h2>
            <p className="text-xs text-slate-400">
              Não é necessário ter conta cadastrada. Informe os dados para calcular o frete e emitir seu pedido.
            </p>
          </div>
        </div>

        {errorMessage && (
          <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-400 flex items-start gap-2 animate-in fade-in">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{errorMessage}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-6">
          {/* Seção 1: Dados do Destinatário */}
          <div className="space-y-3.5">
            <span className="text-[11px] font-bold text-cyan-400 uppercase tracking-wider block">
              1. Identificação do Comprador
            </span>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* E-mail de Contato */}
              <div className="space-y-1.5">
                <label htmlFor="assisted-email" className="block text-xs font-semibold text-slate-300">
                  E-mail de Contato <span className="text-cyan-400">*</span>
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="assisted-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="seu@email.com"
                    disabled={isPending}
                    className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-slate-950/80 border border-slate-800 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-400 transition"
                  />
                </div>
              </div>

              {/* Nome Completo */}
              <div className="space-y-1.5">
                <label htmlFor="recipientName" className="block text-xs font-semibold text-slate-300">
                  Nome Completo <span className="text-cyan-400">*</span>
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="recipientName"
                    type="text"
                    required
                    value={recipientName}
                    onChange={(e) => setRecipientName(e.target.value)}
                    placeholder="Nome do destinatário"
                    disabled={isPending}
                    className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-slate-950/80 border border-slate-800 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-400 transition"
                  />
                </div>
              </div>
            </div>

            {/* CPF do Destinatário */}
            <div className="space-y-1.5">
              <label htmlFor="cpf" className="block text-xs font-semibold text-slate-300">
                CPF do Destinatário <span className="text-cyan-400">*</span>
              </label>
              <input
                id="cpf"
                type="text"
                required
                maxLength={14}
                value={cpf}
                onChange={(e) => handleCpfChange(e.target.value)}
                placeholder="000.000.000-00"
                disabled={isPending}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950/80 border border-slate-800 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-400 transition font-mono max-w-sm"
              />
              <p className="text-[10px] text-slate-500">
                Exigido pelos Correios / Transportadoras para emissão de frete e nota fiscal.
              </p>
            </div>
          </div>

          {/* Seção 2: Endereço de Entrega e CEP */}
          <div className="space-y-3.5 pt-4 border-t border-slate-800/80">
            <span className="text-[11px] font-bold text-cyan-400 uppercase tracking-wider block">
              2. Endereço e Cotação de Frete
            </span>

            {/* CEP com consulta */}
            <div className="space-y-1.5 max-w-sm">
              <label htmlFor="cep" className="block text-xs font-semibold text-slate-300">
                CEP de Entrega <span className="text-cyan-400">*</span>
              </label>
              <div className="relative">
                <input
                  id="cep"
                  type="text"
                  required
                  maxLength={9}
                  value={zipCode}
                  onChange={(e) => handleCepChange(e.target.value)}
                  placeholder="00000-000"
                  disabled={isPending}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950/80 border border-slate-800 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-400 transition font-mono"
                />
                {isLoadingShipping && (
                  <div className="absolute right-3 top-1/2 -translate-y-1/2">
                    <Loader2 className="w-4 h-4 text-cyan-400 animate-spin" />
                  </div>
                )}
              </div>
            </div>

            {/* Opções de Frete cotadas */}
            {isLoadingShipping && (
              <div className="p-3.5 rounded-xl bg-slate-950/60 border border-slate-800/80 text-xs text-slate-400 flex items-center gap-2">
                <Loader2 className="w-4 h-4 text-cyan-400 animate-spin" />
                <span>Calculando opções de frete disponíveis para seu CEP...</span>
              </div>
            )}

            {shippingError && (
              <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/20 text-xs text-amber-300 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{shippingError}</span>
              </div>
            )}

            {shippingOptions.length > 0 && !isLoadingShipping && (
              <div className="space-y-2 pt-1">
                <span className="block text-xs font-semibold text-slate-300">
                  Modalidade de Envio Selecionada:
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {shippingOptions.map((opt) => {
                    const isSelected = selectedOption?.serviceId === opt.serviceId
                    return (
                      <button
                        key={opt.serviceId}
                        type="button"
                        onClick={() => setSelectedOption(opt)}
                        className={`text-left p-3.5 rounded-xl border transition cursor-pointer flex items-center justify-between gap-3 ${
                          isSelected
                            ? 'border-cyan-400 bg-cyan-950/30 ring-1 ring-cyan-400/50 shadow-md shadow-cyan-950/40'
                            : 'border-slate-800 hover:border-slate-700 bg-slate-950/60'
                        }`}
                      >
                        <div className="space-y-0.5 min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <Truck className={`w-3.5 h-3.5 ${isSelected ? 'text-cyan-400' : 'text-slate-400'}`} />
                            <span className="text-xs font-bold text-white truncate">
                              {opt.serviceName}
                            </span>
                            {opt.isFree && (
                              <span className="text-[9px] bg-emerald-500/20 text-emerald-400 px-1.5 py-0.5 rounded-full font-bold uppercase">
                                Grátis
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-slate-400">
                            {opt.deliveryTime ? `Prazo: até ${opt.deliveryTime} dias úteis` : 'Entrega rápida'}
                          </p>
                        </div>

                        <div className="text-right shrink-0">
                          {opt.isFree || opt.price === 0 ? (
                            <span className="text-xs font-bold text-emerald-400 uppercase tracking-wider">
                              Grátis
                            </span>
                          ) : (
                            <span className="text-xs font-bold text-white">
                              {formatCurrency(opt.price)}
                            </span>
                          )}
                        </div>
                      </button>
                    )
                  })}
                </div>
              </div>
            )}

            {/* Logradouro e Número */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
              <div className="sm:col-span-2 space-y-1.5">
                <label htmlFor="street" className="block text-xs font-semibold text-slate-300">
                  Logradouro / Rua <span className="text-cyan-400">*</span>
                </label>
                <input
                  id="street"
                  type="text"
                  required
                  value={street}
                  onChange={(e) => setStreet(e.target.value)}
                  placeholder="Ex: Av. Principal"
                  disabled={isPending}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950/80 border border-slate-800 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-400 transition"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="number" className="block text-xs font-semibold text-slate-300">
                  Número <span className="text-cyan-400">*</span>
                </label>
                <input
                  id="number"
                  type="text"
                  required
                  value={number}
                  onChange={(e) => setNumber(e.target.value)}
                  placeholder="Ex: 123"
                  disabled={isPending}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950/80 border border-slate-800 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-400 transition"
                />
              </div>
            </div>

            {/* Complemento, Bairro, Cidade e UF */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <label htmlFor="complement" className="block text-xs font-semibold text-slate-300">
                  Complemento
                </label>
                <input
                  id="complement"
                  type="text"
                  value={complement}
                  onChange={(e) => setComplement(e.target.value)}
                  placeholder="Apto, Bloco, etc."
                  disabled={isPending}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950/80 border border-slate-800 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-400 transition"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="neighborhood" className="block text-xs font-semibold text-slate-300">
                  Bairro <span className="text-cyan-400">*</span>
                </label>
                <input
                  id="neighborhood"
                  type="text"
                  required
                  value={neighborhood}
                  onChange={(e) => setNeighborhood(e.target.value)}
                  placeholder="Bairro"
                  disabled={isPending}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950/80 border border-slate-800 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-400 transition"
                />
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div className="col-span-2 space-y-1.5">
                  <label htmlFor="city" className="block text-xs font-semibold text-slate-300">
                    Cidade <span className="text-cyan-400">*</span>
                  </label>
                  <input
                    id="city"
                    type="text"
                    required
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="Cidade"
                    disabled={isPending}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950/80 border border-slate-800 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-400 transition"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="state" className="block text-xs font-semibold text-slate-300">
                    UF <span className="text-cyan-400">*</span>
                  </label>
                  <input
                    id="state"
                    type="text"
                    required
                    maxLength={2}
                    value={state}
                    onChange={(e) => setState(e.target.value.toUpperCase())}
                    placeholder="SP"
                    disabled={isPending}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950/80 border border-slate-800 text-xs text-white placeholder-slate-500 uppercase text-center focus:outline-none focus:border-cyan-400 transition"
                  />
                </div>
              </div>
            </div>
          </div>

          <div className="pt-4 border-t border-slate-800/80 flex justify-end">
            <button
              type="submit"
              disabled={isPending || isSuccess || !selectedOption || isLoadingShipping}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-8 py-4 rounded-xl bg-cyan-600 hover:bg-cyan-500 disabled:opacity-50 text-white font-semibold text-xs sm:text-sm uppercase tracking-wider transition-all shadow-lg shadow-cyan-600/30 cursor-pointer"
            >
              {isSuccess ? (
                <>
                  <CheckCircle2 className="w-4 h-4 text-white" />
                  Dados Confirmados! Abrindo Pagamento...
                </>
              ) : isPending ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Salvando Dados...
                </>
              ) : (
                <>
                  <span>Salvar Dados e Avançar para Pagamento</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </div>
        </form>
      </div>

      {/* Coluna da Direita: Resumo do Orçamento */}
      <div className="lg:col-span-5 bg-slate-900/60 backdrop-blur-md border border-slate-800/80 rounded-2xl p-6 sm:p-8 space-y-6 shadow-2xl shadow-black/40">
        <div className="flex items-center gap-2 border-b border-slate-800/80 pb-4">
          <Package className="w-5 h-5 text-cyan-400" />
          <h3 className="text-base font-bold text-white">
            Resumo do Orçamento
          </h3>
        </div>

        <div className="divide-y divide-slate-800/70 text-xs">
          {itemsSummary.map((item, idx) => (
            <div key={idx} className="py-3 flex justify-between items-center gap-2">
              <div className="min-w-0">
                <p className="font-semibold text-slate-200 truncate">{item.title}</p>
                <p className="text-[11px] text-slate-400">Qtd: {item.quantity}</p>
              </div>
              <span className="font-mono text-slate-300 shrink-0">
                {formatCurrency(item.priceUnit * item.quantity)}
              </span>
            </div>
          ))}
        </div>

        <div className="pt-3 border-t border-slate-800/80 space-y-2.5 text-xs">
          <div className="flex justify-between text-slate-400">
            <span>Subtotal das Peças</span>
            <span className="font-mono text-slate-200">{formatCurrency(subtotal)}</span>
          </div>

          <div className="flex justify-between text-slate-400">
            <span>Frete ({selectedOption?.serviceName || 'A calcular'})</span>
            <span className="font-mono text-slate-200">
              {selectedOption
                ? selectedOption.isFree || selectedOption.price === 0
                  ? 'Grátis'
                  : formatCurrency(selectedOption.price)
                : '—'}
            </span>
          </div>

          <div className="pt-3 border-t border-slate-800/80 flex justify-between text-base font-bold text-white">
            <span>Total a Pagar</span>
            <span className="font-mono text-cyan-400 text-xl font-black">
              {formatCurrency(finalTotal)}
            </span>
          </div>
        </div>

        <div className="p-3.5 rounded-xl bg-slate-950/60 border border-slate-800/80 text-[11px] text-slate-400 space-y-1.5 leading-relaxed">
          <div className="flex items-center gap-1.5 font-semibold text-slate-300">
            <CreditCard className="w-3.5 h-3.5 text-cyan-400" />
            Pagamento Seguro via Mercado Pago
          </div>
          <p>
            Após confirmar seus dados e endereço, você poderá pagar com PIX ou Cartão de Crédito com total segurança.
          </p>
        </div>
      </div>
    </div>
  )
}
