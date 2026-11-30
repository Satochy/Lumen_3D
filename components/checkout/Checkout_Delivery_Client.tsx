'use client'

import React, { useState, useEffect, useCallback, useRef } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  MapPin,
  Truck,
  Loader2,
  AlertCircle,
  ArrowRight,
  Package,
  ShieldCheck,
  CheckCircle2,
  Lock,
  ShoppingBag,
  ArrowLeft,
  Sparkles,
  Edit2,
  ExternalLink,
} from 'lucide-react'
import { useCart } from '@/context/Cart_Context'
import { formatCurrency } from '@/lib/format_currency'
import {
  calculateShippingAction,
  type ShippingOption,
} from '@/app/actions/shipping_actions'
import {
  createOrderAction,
  type OrderItemInput,
} from '@/app/actions/order_actions'
import {
  isValidCEP,
  sanitizeCEP,
  sanitizeCPF,
} from '@/lib/shipping/shipping_utils'

export interface UserSummary {
  id: string
  email: string
  name: string | null
  cpf: string | null
}

export interface DefaultAddressData {
  id: string
  street: string
  number: string
  complement: string | null
  neighborhood: string
  city: string
  state: string
  zipCode: string
}

interface CheckoutDeliveryClientProps {
  user: UserSummary | null
  defaultAddress: DefaultAddressData | null
}

export default function Checkout_Delivery_Client({
  user,
  defaultAddress,
}: CheckoutDeliveryClientProps) {
  const router = useRouter()
  const {
    cart,
    shipping,
    setShipping,
    totalAmount,
    finalTotal,
    clearCart,
  } = useCart()

  // 1. Trava estrita contra race condition no redirecionamento para pagamento
  const isRedirectingRef = useRef(false)
  const [isRedirecting, setIsRedirecting] = useState(false)

  const [isHydrated, setIsHydrated] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  // Verifica se o usuário logado possui endereço padrão completo
  const hasDefaultAddress = Boolean(
    defaultAddress &&
      defaultAddress.street?.trim() &&
      defaultAddress.number?.trim() &&
      defaultAddress.neighborhood?.trim() &&
      defaultAddress.city?.trim() &&
      defaultAddress.state?.trim() &&
      isValidCEP(sanitizeCEP(defaultAddress.zipCode))
  )

  // Se já possui endereço padrão, começa em modo compacto de confirmação de envio
  const [isEditingAddress, setIsEditingAddress] = useState(!hasDefaultAddress)

  // Estados dos campos de endereço (usados apenas se não tiver endereço ou se clicar em "Alterar endereço")
  const initialCep = defaultAddress?.zipCode
    ? defaultAddress.zipCode.length === 8
      ? `${defaultAddress.zipCode.slice(0, 5)}-${defaultAddress.zipCode.slice(5)}`
      : defaultAddress.zipCode
    : shipping?.cep
      ? shipping.cep.length === 8
        ? `${shipping.cep.slice(0, 5)}-${shipping.cep.slice(5)}`
        : shipping.cep
      : ''

  const [zipCode, setZipCode] = useState(initialCep)
  const [street, setStreet] = useState(defaultAddress?.street || '')
  const [number, setNumber] = useState(defaultAddress?.number || '')
  const [complement, setComplement] = useState(defaultAddress?.complement || '')
  const [neighborhood, setNeighborhood] = useState(defaultAddress?.neighborhood || '')
  const [city, setCity] = useState(defaultAddress?.city || '')
  const [state, setState] = useState(defaultAddress?.state || '')

  // Estados de frete e cotação
  const [shippingOptions, setShippingOptions] = useState<ShippingOption[]>([])
  const [isLoadingShipping, setIsLoadingShipping] = useState(false)
  const [shippingError, setShippingError] = useState<string | null>(null)

  // Sinalizador de hidratação no cliente
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setIsHydrated(true)
  }, [])

  // Se o carrinho estiver vazio após a hidratação, redireciona suavemente para /marketplace/cart
  // Guarda: NUNCA redireciona se estiver em transição ativa para o pagamento
  useEffect(() => {
    if (isHydrated && cart.length === 0 && !isRedirecting && !isRedirectingRef.current) {
      router.replace('/marketplace/cart')
    }
  }, [isHydrated, cart.length, isRedirecting, router])

  // Cotação de frete no servidor
  const fetchShippingOptions = useCallback(
    async (targetCep: string) => {
      const clean = sanitizeCEP(targetCep)
      if (!isValidCEP(clean) || cart.length === 0) return

      setIsLoadingShipping(true)
      setShippingError(null)

      const shippingItems = cart.map((item) => ({
        weightGrams: item.weightGrams ?? 200,
        dimensions: item.dimensions ?? '15x10x5',
        quantity: item.quantity,
      }))

      try {
        const res = await calculateShippingAction(clean, shippingItems)
        if (res.error) {
          setShippingError(res.error)
          setShippingOptions([])
        } else if (res.options) {
          setShippingOptions(res.options)

          const matchesExisting =
            shipping &&
            sanitizeCEP(shipping.cep) === clean &&
            res.options.some((o) => o.serviceId === shipping.serviceId)

          if (!matchesExisting && res.options.length > 0) {
            const defaultOpt = res.options.find((o) => o.isFree) || res.options[0]
            setShipping({
              serviceId: defaultOpt.serviceId,
              serviceName: defaultOpt.serviceName,
              price: defaultOpt.price,
              isFree: defaultOpt.isFree,
              cep: clean,
            })
          }
        }
      } catch {
        setShippingError('Não foi possível calcular o frete para o CEP informado. Tente novamente.')
      } finally {
        setIsLoadingShipping(false)
      }
    },
    [cart, shipping, setShipping]
  )

  // Determina o CEP ativo para cotação
  const activeCep =
    !isEditingAddress && defaultAddress?.zipCode
      ? sanitizeCEP(defaultAddress.zipCode)
      : sanitizeCEP(zipCode)

  // Ao hidratar ou quando houver CEP válido inicial, busca opções de frete automaticamente
  useEffect(() => {
    if (isHydrated && cart.length > 0) {
      if (isValidCEP(activeCep)) {
        // eslint-disable-next-line react-hooks/set-state-in-effect
        fetchShippingOptions(activeCep)
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isHydrated, activeCep])

  // Manipulador de digitação do CEP com máscara e consulta automática
  const handleCepChange = async (val: string) => {
    const raw = sanitizeCEP(val).slice(0, 8)
    const formatted = raw.length > 5 ? `${raw.slice(0, 5)}-${raw.slice(5)}` : raw
    setZipCode(formatted)
    setErrorMessage(null)

    if (raw.length === 8) {
      try {
        const res = await fetch(`https://viacep.com.br/ws/${raw}/json/`)
        if (res.ok) {
          const data = await res.json()
          if (!data.erro) {
            if (data.logradouro) setStreet(data.logradouro)
            if (data.bairro) setNeighborhood(data.bairro)
            if (data.localidade) setCity(data.localidade)
            if (data.uf) setState(data.uf)
          }
        }
      } catch {
        // Ignora falha de rede do ViaCEP
      }

      fetchShippingOptions(raw)
    } else {
      setShippingOptions([])
    }
  }

  // Seleção de modalidade de frete
  const handleSelectShippingOption = (opt: ShippingOption) => {
    setShipping({
      serviceId: opt.serviceId,
      serviceName: opt.serviceName,
      price: opt.price,
      isFree: opt.isFree,
      cep: activeCep,
    })
    setErrorMessage(null)
  }

  // Finalização da Etapa 2 -> Criação do Pedido e Navegação para Etapa 3 (/marketplace/checkout/${orderId})
  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMessage(null)

    if (cart.length === 0) {
      setErrorMessage('Seu carrinho está vazio.')
      return
    }

    // Resolver endereço de envio
    let resolvedStreet = ''
    let resolvedNumber = ''
    let resolvedComplement: string | null = null
    let resolvedNeighborhood = ''
    let resolvedCity = ''
    let resolvedState = ''
    let resolvedCep = ''
    let addressIdToPass: string | undefined = undefined

    if (hasDefaultAddress && !isEditingAddress && defaultAddress) {
      resolvedStreet = defaultAddress.street.trim()
      resolvedNumber = defaultAddress.number.trim()
      resolvedComplement = defaultAddress.complement?.trim() || null
      resolvedNeighborhood = defaultAddress.neighborhood.trim()
      resolvedCity = defaultAddress.city.trim()
      resolvedState = defaultAddress.state.trim().toUpperCase()
      resolvedCep = sanitizeCEP(defaultAddress.zipCode)
      addressIdToPass = defaultAddress.id
    } else {
      resolvedCep = sanitizeCEP(zipCode)
      if (!isValidCEP(resolvedCep)) {
        setErrorMessage('Informe um CEP de entrega válido com 8 dígitos.')
        return
      }

      resolvedStreet = street.trim()
      if (resolvedStreet.length < 2) {
        setErrorMessage('Informe o logradouro / rua de entrega.')
        return
      }

      resolvedNumber = number.trim()
      if (resolvedNumber.length < 1) {
        setErrorMessage('Informe o número do endereço de entrega.')
        return
      }

      resolvedNeighborhood = neighborhood.trim()
      if (resolvedNeighborhood.length < 2) {
        setErrorMessage('Informe o bairro de entrega.')
        return
      }

      resolvedCity = city.trim()
      if (resolvedCity.length < 2) {
        setErrorMessage('Informe a cidade de entrega.')
        return
      }

      resolvedState = state.trim().toUpperCase()
      if (resolvedState.length !== 2) {
        setErrorMessage('Informe a sigla do estado com 2 letras (ex: SP).')
        return
      }

      resolvedComplement = complement.trim() || null
    }

    if (!shipping) {
      setErrorMessage('Selecione uma opção de frete antes de prosseguir para o pagamento.')
      return
    }

    if (sanitizeCEP(shipping.cep) !== resolvedCep) {
      setErrorMessage('O frete calculado diverge do CEP de entrega. Recalcule o frete para continuar.')
      return
    }

    setIsSubmitting(true)

    try {
      const orderItems: OrderItemInput[] = cart.map((item) => ({
        productId: item.productId,
        variantId: item.variantId || null,
        quantity: item.quantity,
      }))

      // Identificação vem diretamente do usuário autenticado no servidor
      const resolvedCpf = user?.cpf ? sanitizeCPF(user.cpf) : undefined

      const res = await createOrderAction({
        items: orderItems,
        selectedShippingOption: {
          serviceId: shipping.serviceId,
          serviceName: shipping.serviceName,
          companyName: shipping.serviceName,
          price: shipping.price,
          isFree: shipping.isFree,
          cep: resolvedCep,
        },
        addressId: addressIdToPass,
        shippingAddress: {
          street: resolvedStreet,
          number: resolvedNumber,
          complement: resolvedComplement,
          neighborhood: resolvedNeighborhood,
          city: resolvedCity,
          state: resolvedState,
          zipCode: resolvedCep,
          cpf: resolvedCpf,
        },
      })

      // Validação estrita do orderId retornado
      const returnedOrderId = res.orderId || res.data?.orderId

      if (res.success && returnedOrderId) {
        // 1) Ativa trava síncrona e estado de redirecionamento
        isRedirectingRef.current = true
        setIsRedirecting(true)

        // 2) Limpa o carrinho e navega para a Etapa 3
        clearCart()
        router.replace(`/marketplace/checkout/${returnedOrderId}`)
      } else {
        setErrorMessage(
          res.error || 'Não foi possível gerar o pedido. Verifique os dados e tente novamente.'
        )
        setIsSubmitting(false)
      }
    } catch (err) {
      console.error('Erro ao processar criação de pedido:', err)
      setErrorMessage('Erro de comunicação ao registrar o pedido. Tente novamente em instantes.')
      setIsSubmitting(false)
    }
  }

  // =========================================================================
  // ESTADO: REDIRECIONANDO PARA PAGAMENTO (NUNCA MOSTRA CARRINHO VAZIO)
  // =========================================================================
  if (isRedirecting) {
    return (
      <div className="bg-slate-900/60 backdrop-blur-md border border-slate-800/80 rounded-2xl p-12 text-center space-y-4 shadow-2xl shadow-black/40 max-w-xl mx-auto animate-pulse">
        <div className="w-14 h-14 mx-auto rounded-full bg-cyan-500/10 border border-cyan-500/30 flex items-center justify-center text-cyan-400">
          <Loader2 className="w-7 h-7 animate-spin" />
        </div>
        <div className="space-y-1">
          <h2 className="text-lg font-bold text-white">Pedido registrado com sucesso!</h2>
          <p className="text-slate-400 text-sm">Redirecionando para o pagamento seguro...</p>
        </div>
      </div>
    )
  }

  // =========================================================================
  // ESTADO 1: CARREGANDO / HIDRATAÇÃO
  // =========================================================================
  if (!isHydrated) {
    return (
      <div className="bg-slate-900/60 backdrop-blur-md border border-slate-800/80 rounded-2xl p-12 text-center space-y-4 shadow-2xl shadow-black/40 max-w-xl mx-auto animate-pulse">
        <div className="w-12 h-12 mx-auto rounded-full bg-cyan-500/10 border border-cyan-500/30 flex items-center justify-center text-cyan-400">
          <Loader2 className="w-6 h-6 animate-spin" />
        </div>
        <p className="text-slate-400 text-sm">Carregando dados da entrega...</p>
      </div>
    )
  }

  // =========================================================================
  // ESTADO 2: CARRINHO VAZIO (REDIRECIONAMENTO)
  // =========================================================================
  if (cart.length === 0 && !isSubmitting) {
    return (
      <div className="bg-slate-900/60 backdrop-blur-md border border-slate-800/80 rounded-2xl p-10 sm:p-14 text-center space-y-6 shadow-2xl shadow-black/40 max-w-xl mx-auto">
        <div className="w-14 h-14 mx-auto rounded-2xl bg-cyan-500/10 border border-cyan-500/30 flex items-center justify-center text-cyan-400">
          <ShoppingBag className="w-7 h-7" />
        </div>
        <div className="space-y-2">
          <h2 className="text-xl font-extrabold text-white">Seu carrinho está vazio</h2>
          <p className="text-slate-400 text-xs sm:text-sm">
            Redirecionando você de volta ao carrinho...
          </p>
        </div>
        <Link
          href="/marketplace"
          className="inline-flex items-center gap-2 px-6 py-3 bg-cyan-600 hover:bg-cyan-500 text-white font-semibold text-xs rounded-xl transition"
        >
          Explorar Catálogo
          <ArrowRight className="w-4 h-4" />
        </Link>
      </div>
    )
  }

  // =========================================================================
  // ESTADO 3: USUÁRIO NÃO AUTENTICADO (CARD NO PADRÃO DARK)
  // =========================================================================
  if (!user) {
    return (
      <div className="max-w-2xl mx-auto space-y-8 animate-in fade-in duration-300">
        <div className="bg-slate-900/60 backdrop-blur-md border border-slate-800/80 rounded-2xl p-8 sm:p-12 text-center space-y-6 shadow-2xl shadow-black/40">
          <div className="w-16 h-16 mx-auto rounded-2xl bg-cyan-500/10 border border-cyan-500/30 flex items-center justify-center text-cyan-400">
            <Lock className="w-8 h-8" />
          </div>

          <div className="space-y-2">
            <h2 className="text-2xl font-extrabold text-white">
              Identifique-se para continuar
            </h2>
            <p className="text-sm text-slate-400 max-w-md mx-auto leading-relaxed">
              Para calcular o frete com segurança, emitir a nota fiscal e associar o pedido ao seu
              histórico, faça login ou cadastre-se na Lúmen 3D.
            </p>
          </div>

          {/* Preservação visual dos itens do carrinho */}
          <div className="p-4 rounded-xl bg-slate-950/70 border border-slate-800 text-left space-y-2">
            <div className="flex items-center justify-between text-xs text-slate-300">
              <span className="flex items-center gap-2 text-cyan-400 font-semibold">
                <CheckCircle2 className="w-4 h-4" />
                Carrinho preservado ({cart.length} {cart.length === 1 ? 'item' : 'itens'})
              </span>
              <span className="font-mono font-bold text-white">
                {formatCurrency(totalAmount)}
              </span>
            </div>
            <p className="text-[11px] text-slate-500">
              Seus itens continuarão no carrinho após o login para você concluir a entrega e o pagamento.
            </p>
          </div>

          {/* Ações de Autenticação com retorno para esta rota */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
            <Link
              href="/login?redirect=/marketplace/checkout"
              className="w-full py-3.5 px-5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white font-semibold text-xs sm:text-sm transition flex items-center justify-center gap-2 shadow-lg shadow-cyan-600/30"
            >
              <span>Entrar na Minha Conta</span>
            </Link>

            <Link
              href="/register?redirect=/marketplace/checkout"
              className="w-full py-3.5 px-5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 font-semibold text-xs sm:text-sm transition flex items-center justify-center gap-2"
            >
              <Sparkles className="w-4 h-4 text-cyan-400" />
              <span>Criar Nova Conta</span>
            </Link>
          </div>

          <div className="pt-2">
            <Link
              href="/marketplace/cart"
              className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-white transition"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Voltar para o Carrinho</span>
            </Link>
          </div>
        </div>
      </div>
    )
  }

  // =========================================================================
  // ESTADO 4: USUÁRIO AUTENTICADO — ETAPA 2 (SOMENTE ENVIO E CONFIRMAÇÃO)
  // =========================================================================
  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start animate-in fade-in duration-300">
      {/* Coluna da Esquerda: Confirmação de Envio (Sem Identificação do Comprador) */}
      <div className="lg:col-span-7 space-y-6">
        <form onSubmit={handleSubmitOrder} className="space-y-6">
          <div className="bg-slate-900/60 backdrop-blur-md border border-slate-800/80 rounded-2xl p-6 sm:p-8 space-y-6 shadow-2xl shadow-black/40">
            {/* Mensagem de Erro Global */}
            {errorMessage && (
              <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-400 flex items-start gap-2.5 animate-in fade-in">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{errorMessage}</span>
              </div>
            )}

            {/* SEÇÃO DE ENDEREÇO DE ENTREGA: Compacto (Default) ou Campos de Endereço */}
            {hasDefaultAddress && !isEditingAddress ? (
              // =====================================================================
              // MODO COMPACTO (SOMENTE LEITURA): ENDEREÇO PADRÃO CADASTRADO
              // =====================================================================
              <div className="space-y-4">
                <div className="flex items-center justify-between border-b border-slate-800/80 pb-3">
                  <div className="flex items-center gap-2">
                    <MapPin className="w-4 h-4 text-cyan-400" />
                    <h2 className="text-base font-bold text-white">Endereço de Entrega</h2>
                  </div>
                  <span className="text-[10px] text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-2.5 py-0.5 rounded-full font-medium flex items-center gap-1">
                    <CheckCircle2 className="w-3 h-3" />
                    Endereço Padrão
                  </span>
                </div>

                <div className="p-4 rounded-xl bg-slate-950/70 border border-slate-800/80 space-y-1.5 text-xs">
                  <p className="text-slate-200 font-medium leading-relaxed">
                    {defaultAddress!.street}, {defaultAddress!.number}
                    {defaultAddress!.complement ? ` (${defaultAddress!.complement})` : ''}
                  </p>
                  <p className="text-slate-400">
                    {defaultAddress!.neighborhood} • {defaultAddress!.city}/{defaultAddress!.state} •{' '}
                    <span className="font-mono text-cyan-400">CEP {defaultAddress!.zipCode}</span>
                  </p>
                </div>

                {/* Ações discretas para alteração de endereço */}
                <div className="flex items-center justify-between text-xs pt-1">
                  <button
                    type="button"
                    onClick={() => setIsEditingAddress(true)}
                    className="inline-flex items-center gap-1.5 text-cyan-400 hover:text-cyan-300 font-medium transition cursor-pointer text-[11px]"
                  >
                    <Edit2 className="w-3 h-3" />
                    Alterar endereço de entrega
                  </button>

                  <Link
                    href="/profile"
                    target="_blank"
                    className="inline-flex items-center gap-1 text-slate-500 hover:text-slate-400 transition text-[11px]"
                  >
                    <span>Gerenciar no Perfil</span>
                    <ExternalLink className="w-2.5 h-2.5" />
                  </Link>
                </div>
              </div>
            ) : (
              // =====================================================================
              // MODO FORMULÁRIO: CADASTRO INICIAL OU ALTERAÇÃO DE ENDEREÇO
              // =====================================================================
              <div className="space-y-4">
                <div className="flex items-center justify-between border-b border-slate-800/80 pb-3">
                  <div className="flex items-center gap-2">
                    <MapPin className="w-4 h-4 text-cyan-400" />
                    <h2 className="text-base font-bold text-white">
                      {isEditingAddress && hasDefaultAddress
                        ? 'Informar Outro Endereço de Entrega'
                        : 'Cadastrar Endereço de Entrega'}
                    </h2>
                  </div>

                  {isEditingAddress && hasDefaultAddress && (
                    <button
                      type="button"
                      onClick={() => setIsEditingAddress(false)}
                      className="text-xs text-cyan-400 hover:text-cyan-300 font-medium transition"
                    >
                      Voltar ao endereço padrão
                    </button>
                  )}
                </div>

                {/* CEP de Entrega com Consulta Automática */}
                <div className="space-y-1.5 max-w-xs">
                  <label htmlFor="shipping-cep" className="block text-xs font-semibold text-slate-300">
                    CEP de Entrega <span className="text-cyan-400">*</span>
                  </label>
                  <div className="relative">
                    <input
                      id="shipping-cep"
                      type="text"
                      required
                      maxLength={9}
                      value={zipCode}
                      onChange={(e) => handleCepChange(e.target.value)}
                      placeholder="00000-000"
                      disabled={isSubmitting}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950/80 border border-slate-800 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-400 transition font-mono"
                    />
                    {isLoadingShipping && (
                      <div className="absolute right-3 top-1/2 -translate-y-1/2">
                        <Loader2 className="w-4 h-4 text-cyan-400 animate-spin" />
                      </div>
                    )}
                  </div>
                </div>

                {/* Logradouro e Número */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="sm:col-span-2 space-y-1.5">
                    <label htmlFor="shipping-street" className="block text-xs font-semibold text-slate-300">
                      Logradouro / Rua <span className="text-cyan-400">*</span>
                    </label>
                    <input
                      id="shipping-street"
                      type="text"
                      required
                      value={street}
                      onChange={(e) => setStreet(e.target.value)}
                      placeholder="Ex: Rua das Flores"
                      disabled={isSubmitting}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950/80 border border-slate-800 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-400 transition"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="shipping-number" className="block text-xs font-semibold text-slate-300">
                      Número <span className="text-cyan-400">*</span>
                    </label>
                    <input
                      id="shipping-number"
                      type="text"
                      required
                      value={number}
                      onChange={(e) => setNumber(e.target.value)}
                      placeholder="Ex: 123"
                      disabled={isSubmitting}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950/80 border border-slate-800 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-400 transition"
                    />
                  </div>
                </div>

                {/* Complemento e Bairro */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <label htmlFor="shipping-complement" className="block text-xs font-semibold text-slate-300">
                      Complemento <span className="text-slate-500">(opcional)</span>
                    </label>
                    <input
                      id="shipping-complement"
                      type="text"
                      value={complement}
                      onChange={(e) => setComplement(e.target.value)}
                      placeholder="Apto, Bloco, Sala..."
                      disabled={isSubmitting}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950/80 border border-slate-800 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-400 transition"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="shipping-neighborhood" className="block text-xs font-semibold text-slate-300">
                      Bairro <span className="text-cyan-400">*</span>
                    </label>
                    <input
                      id="shipping-neighborhood"
                      type="text"
                      required
                      value={neighborhood}
                      onChange={(e) => setNeighborhood(e.target.value)}
                      placeholder="Bairro"
                      disabled={isSubmitting}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950/80 border border-slate-800 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-400 transition"
                    />
                  </div>
                </div>

                {/* Cidade e UF */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="sm:col-span-2 space-y-1.5">
                    <label htmlFor="shipping-city" className="block text-xs font-semibold text-slate-300">
                      Cidade <span className="text-cyan-400">*</span>
                    </label>
                    <input
                      id="shipping-city"
                      type="text"
                      required
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      placeholder="Cidade"
                      disabled={isSubmitting}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950/80 border border-slate-800 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-400 transition"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="shipping-state" className="block text-xs font-semibold text-slate-300">
                      Estado (UF) <span className="text-cyan-400">*</span>
                    </label>
                    <input
                      id="shipping-state"
                      type="text"
                      required
                      maxLength={2}
                      value={state}
                      onChange={(e) => setState(e.target.value.toUpperCase())}
                      placeholder="SP"
                      disabled={isSubmitting}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950/80 border border-slate-800 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-400 transition uppercase font-mono"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* SEÇÃO DE FRETE: Modalidades de Envio Disponíveis */}
            <div className="space-y-3.5 pt-4 border-t border-slate-800/80">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-white flex items-center gap-2">
                  <Truck className="w-4 h-4 text-cyan-400" />
                  Opções de Envio Disponíveis
                </h2>
                {isLoadingShipping && (
                  <span className="text-[11px] text-cyan-400 flex items-center gap-1.5">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Calculando frete...
                  </span>
                )}
              </div>

              {shippingError && (
                <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/20 text-xs text-amber-300 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{shippingError}</span>
                </div>
              )}

              {/* Lista de Opções de Frete */}
              {shippingOptions.length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {shippingOptions.map((opt) => {
                    const isSelected = shipping?.serviceId === opt.serviceId
                    return (
                      <button
                        key={opt.serviceId}
                        type="button"
                        onClick={() => handleSelectShippingOption(opt)}
                        className={`text-left p-3.5 rounded-xl border transition cursor-pointer flex items-center justify-between gap-3 ${
                          isSelected
                            ? 'border-cyan-400 bg-cyan-950/30 ring-1 ring-cyan-400/50 shadow-md shadow-cyan-950/40'
                            : 'border-slate-800 hover:border-slate-700 bg-slate-950/60'
                        }`}
                      >
                        <div className="space-y-0.5 min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <Truck
                              className={`w-3.5 h-3.5 ${
                                isSelected ? 'text-cyan-400' : 'text-slate-400'
                              }`}
                            />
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
                            {opt.deliveryTime
                              ? `Prazo: até ${opt.deliveryTime} dias úteis`
                              : 'Entrega rápida'}
                          </p>
                        </div>

                        <div className="text-right shrink-0">
                          {opt.isFree || opt.price === 0 ? (
                            <span className="text-xs font-bold text-emerald-400 uppercase tracking-wider">
                              Grátis
                            </span>
                          ) : (
                            <span className="text-xs font-bold text-white font-mono">
                              {formatCurrency(opt.price)}
                            </span>
                          )}
                        </div>
                      </button>
                    )
                  })}
                </div>
              ) : (
                !isLoadingShipping && (
                  <div className="p-4 rounded-xl bg-slate-950/50 border border-slate-800/80 text-xs text-slate-400">
                    {isValidCEP(activeCep)
                      ? 'Nenhuma modalidade de envio retornada para o CEP informado. Verifique se o CEP está correto.'
                      : 'Digite um CEP de entrega válido acima para calcular as opções de frete.'}
                  </div>
                )
              )}
            </div>
          </div>
        </form>
      </div>

      {/* Coluna da Direita: Resumo do Pedido & Botão de Avanço para Pagamento */}
      <div className="lg:col-span-5 space-y-6">
        <div className="bg-slate-900/60 backdrop-blur-md border border-slate-800/80 rounded-2xl p-6 sm:p-8 space-y-6 shadow-2xl shadow-black/40 sticky top-28">
          <div className="flex items-center justify-between border-b border-slate-800/80 pb-4">
            <h2 className="text-base font-bold text-white flex items-center gap-2">
              <Package className="w-5 h-5 text-cyan-400" />
              Resumo do Pedido
            </h2>
            <Link
              href="/marketplace/cart"
              className="text-xs text-cyan-400 hover:text-cyan-300 font-semibold transition flex items-center gap-1"
            >
              <Edit2 className="w-3 h-3" />
              Editar itens
            </Link>
          </div>

          {/* Lista de itens compacta */}
          <div className="divide-y divide-slate-800/60 max-h-60 overflow-y-auto pr-1">
            {cart.map((item) => (
              <div
                key={`${item.productId}-${item.variantId || 'base'}`}
                className="py-3 first:pt-0 last:pb-0 flex items-center gap-3"
              >
                <div className="relative w-12 h-12 rounded-lg bg-slate-800 border border-slate-700 overflow-hidden shrink-0">
                  {item.image ? (
                    <Image
                      src={item.image}
                      alt={item.title}
                      fill
                      sizes="48px"
                      className="object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-slate-600">
                      <Package className="w-4 h-4" />
                    </div>
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <h3 className="text-xs font-semibold text-white truncate">{item.title}</h3>
                  <p className="text-[11px] text-slate-400">
                    Qtd: <span className="font-bold text-slate-300">{item.quantity}</span> ×{' '}
                    {formatCurrency(item.price)}
                  </p>
                </div>

                <div className="text-right shrink-0">
                  <span className="text-xs font-bold text-white font-mono">
                    {formatCurrency(item.price * item.quantity)}
                  </span>
                </div>
              </div>
            ))}
          </div>

          {/* Discriminação de Valores */}
          <div className="space-y-3 pt-3 border-t border-slate-800/80 text-xs">
            <div className="flex justify-between text-slate-300">
              <span>Subtotal dos produtos</span>
              <span className="font-bold text-white font-mono">
                {formatCurrency(totalAmount)}
              </span>
            </div>

            <div className="flex justify-between text-slate-300">
              <span>Frete ({shipping?.serviceName || 'A definir'})</span>
              <span className="font-bold text-cyan-400 font-mono">
                {shipping
                  ? shipping.isFree || shipping.price === 0
                    ? 'Grátis'
                    : formatCurrency(shipping.price)
                  : 'A calcular'}
              </span>
            </div>

            <div className="pt-3 border-t border-slate-800/80 flex justify-between items-center">
              <span className="text-sm font-bold text-white">Total a Pagar</span>
              <span className="text-xl font-black text-cyan-400 font-mono">
                {formatCurrency(finalTotal)}
              </span>
            </div>
          </div>

          {/* Botão de Finalização com Trava de Duplo Clique */}
          <button
            type="button"
            onClick={handleSubmitOrder}
            disabled={isSubmitting || cart.length === 0}
            className="w-full py-4 bg-cyan-600 hover:bg-cyan-500 text-white font-semibold text-xs sm:text-sm rounded-xl transition-all shadow-lg shadow-cyan-600/30 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Processando dados e criando pedido...</span>
              </>
            ) : (
              <>
                <span>Continuar para Pagamento</span>
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>

          <div className="flex items-center justify-center gap-2 text-[11px] text-slate-500">
            <ShieldCheck className="w-4 h-4 text-cyan-500/70" />
            <span>Transação segura e criptografada • Lúmen 3D</span>
          </div>
        </div>
      </div>
    </div>
  )
}
