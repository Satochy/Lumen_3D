'use client'

import { useState } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  Trash2,
  ArrowRight,
  Truck,
  ShieldCheck,
  ShoppingBag,
} from 'lucide-react'
import { useCart } from '@/context/Cart_Context'
import { formatCurrency } from '@/lib/format_currency'
import { calculateShippingAction, type ShippingOption } from '@/app/actions/shipping_actions'
import { isValidCEP, sanitizeCEP } from '@/lib/shipping/shipping_utils'

export default function Cart_Page_Client() {
  const router = useRouter()
  const {
    cart,
    removeItem,
    updateQuantity,
    clearCart,
    totalAmount,
    totalItems,
    shipping,
    setShipping,
    finalTotal,
  } = useCart()

  // Estados locais para cotação de frete no carrinho
  const [calcCep, setCalcCep] = useState(shipping?.cep || '')
  const [isCalculatingShipping, setIsCalculatingShipping] = useState(false)
  const [shippingCalcError, setShippingCalcError] = useState<string | null>(null)
  const [shippingOptions, setShippingOptions] = useState<ShippingOption[]>([])
  const [isChangingShipping, setIsChangingShipping] = useState(false)

  const handleCepInputChange = (value: string) => {
    const raw = sanitizeCEP(value)
    setCalcCep(raw)
    if (raw.length === 8) {
      setShippingCalcError(null)
    }
  }

  const handleCalculateShipping = async () => {
    const clean = sanitizeCEP(calcCep)
    if (!isValidCEP(clean)) {
      setShippingCalcError('Informe um CEP válido com 8 dígitos.')
      return
    }

    setIsCalculatingShipping(true)
    setShippingCalcError(null)

    const shippingItems = cart.map((item) => ({
      weightGrams: item.weightGrams ?? 200,
      dimensions: item.dimensions ?? '15x10x5',
      quantity: item.quantity,
    }))

    try {
      const res = await calculateShippingAction(clean, shippingItems)
      if (res.error) {
        setShippingCalcError(res.error)
        setShippingOptions([])
      } else {
        setShippingOptions(res.options)
        if (res.options.length > 0) {
          const defaultOpt = res.options.find((o) => o.isFree) || res.options[0]
          setShipping({
            serviceId: defaultOpt.serviceId,
            serviceName: defaultOpt.serviceName,
            price: defaultOpt.price,
            isFree: defaultOpt.isFree,
            cep: clean,
          })
          setIsChangingShipping(false)
        }
      }
    } catch {
      setShippingCalcError('Erro ao consultar o frete para o CEP informado.')
    } finally {
      setIsCalculatingShipping(false)
    }
  }

  const handleSelectOption = (option: ShippingOption) => {
    setShipping({
      serviceId: option.serviceId,
      serviceName: option.serviceName,
      price: option.price,
      isFree: option.isFree,
      cep: sanitizeCEP(calcCep),
    })
    setIsChangingShipping(false)
  }

  const handleProceedToDelivery = () => {
    if (cart.length === 0) return
    router.push('/marketplace/checkout')
  }

  if (cart.length === 0) {
    return (
      <div className="bg-slate-900/60 backdrop-blur-md border border-slate-800/80 rounded-2xl p-10 sm:p-14 text-center space-y-6 shadow-2xl shadow-black/40 max-w-xl mx-auto">
        <div className="w-16 h-16 mx-auto rounded-2xl bg-cyan-500/10 border border-cyan-500/30 flex items-center justify-center text-cyan-400">
          <ShoppingBag className="w-8 h-8" />
        </div>
        <div className="space-y-2">
          <h2 className="text-xl font-extrabold text-white">Seu carrinho está vazio</h2>
          <p className="text-slate-400 text-xs sm:text-sm max-w-sm mx-auto">
            Navegue pelo nosso catálogo de peças impressas em 3D e adicione seus itens favoritos.
          </p>
        </div>
        <Link
          href="/marketplace"
          className="inline-flex items-center gap-2 px-6 py-3.5 bg-cyan-600 hover:bg-cyan-500 text-white font-semibold text-xs rounded-xl transition-all shadow-lg shadow-cyan-600/30 cursor-pointer"
        >
          Explorar Catálogo
          <ArrowRight className="w-4 h-4" />
        </Link>
      </div>
    )
  }

  const displayCep = calcCep.length > 5 ? `${calcCep.slice(0, 5)}-${calcCep.slice(5)}` : calcCep

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start animate-in fade-in duration-300">
      {/* Coluna da Esquerda: Itens do Carrinho */}
      <div className="lg:col-span-7 space-y-6">
        <div className="bg-slate-900/60 backdrop-blur-md border border-slate-800/80 rounded-2xl p-6 sm:p-8 space-y-6 shadow-2xl shadow-black/40">
          <div className="flex items-center justify-between border-b border-slate-800/80 pb-4">
            <div>
              <h2 className="text-base sm:text-lg font-bold text-white flex items-center gap-2">
                <ShoppingBag className="w-5 h-5 text-cyan-400" />
                Itens Selecionados
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                {totalItems} {totalItems === 1 ? 'item no seu pedido' : 'itens no seu pedido'}
              </p>
            </div>
            <button
              type="button"
              onClick={clearCart}
              className="text-xs text-slate-400 hover:text-rose-400 transition cursor-pointer font-medium"
            >
              Esvaziar Carrinho
            </button>
          </div>

          <div className="divide-y divide-slate-800/70">
            {cart.map((item) => (
              <div
                key={`${item.productId}-${item.variantId || 'base'}`}
                className="py-5 first:pt-2 last:pb-2 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="flex items-center gap-4 min-w-0">
                  <div className="relative w-18 h-18 rounded-2xl bg-slate-950 border border-slate-800/90 overflow-hidden shrink-0 shadow-inner">
                    {item.image ? (
                      <Image
                        src={item.image}
                        alt={item.title}
                        fill
                        sizes="72px"
                        className="object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-slate-600">
                        <ShoppingBag className="w-6 h-6" />
                      </div>
                    )}
                  </div>
                  <div className="min-w-0 space-y-1">
                    <h3 className="text-sm font-bold text-white truncate">{item.title}</h3>
                    <p className="text-xs text-slate-400">
                      Unitário: {formatCurrency(item.price)}
                    </p>
                    <p className="text-sm font-black text-cyan-400">
                      {formatCurrency(item.price * item.quantity)}
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-end gap-4 shrink-0">
                  <div className="flex items-center border border-slate-800 bg-slate-950/90 rounded-xl overflow-hidden shadow-inner">
                    <button
                      type="button"
                      onClick={() =>
                        updateQuantity(item.productId, item.variantId, item.quantity - 1)
                      }
                      aria-label="Diminuir quantidade"
                      className="w-8 h-8 flex items-center justify-center text-slate-400 hover:text-white transition font-bold cursor-pointer"
                    >
                      -
                    </button>
                    <span className="w-8 text-center text-xs font-bold text-white font-mono">
                      {item.quantity}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        updateQuantity(item.productId, item.variantId, item.quantity + 1)
                      }
                      aria-label="Aumentar quantidade"
                      className="w-8 h-8 flex items-center justify-center text-slate-400 hover:text-white transition font-bold cursor-pointer"
                    >
                      +
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => removeItem(item.productId, item.variantId)}
                    className="p-2 rounded-xl text-rose-400 hover:text-rose-300 hover:bg-rose-500/10 transition cursor-pointer"
                    aria-label="Remover item"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Coluna da Direita: Resumo Financeiro & Frete */}
      <div className="lg:col-span-5 space-y-6">
        <div className="bg-slate-900/60 backdrop-blur-md border border-slate-800/80 rounded-2xl p-6 sm:p-8 space-y-6 shadow-2xl shadow-black/40">
          <h2 className="text-base font-bold text-white border-b border-slate-800/80 pb-4">
            Resumo do Pedido
          </h2>

          {/* Cálculo e seleção de frete */}
          <div className="space-y-3 p-4 rounded-xl bg-slate-950/60 border border-slate-800/80">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-300">
              <span className="flex items-center gap-1.5">
                <Truck className="w-4 h-4 text-cyan-400" />
                Entrega & Frete
              </span>
              {shipping && !isChangingShipping && (
                <span className="text-[10px] text-cyan-400 font-mono">
                  CEP {shipping.cep.slice(0, 5)}-{shipping.cep.slice(5)}
                </span>
              )}
            </div>

            {shipping && !isChangingShipping ? (
              <div className="space-y-2 pt-1">
                <div className="flex items-center justify-between text-xs p-3 rounded-xl bg-slate-900/80 border border-cyan-500/30">
                  <div>
                    <span className="text-slate-200 font-bold block">{shipping.serviceName}</span>
                    <span className="text-[10px] text-slate-400">Opção selecionada</span>
                  </div>
                  <span className="font-bold text-cyan-400">
                    {shipping.isFree || shipping.price === 0
                      ? 'Grátis'
                      : formatCurrency(shipping.price)}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setIsChangingShipping(true)}
                  className="text-[11px] text-cyan-400 hover:text-cyan-300 underline cursor-pointer"
                >
                  Alterar ou calcular outro CEP
                </button>
              </div>
            ) : (
              <div className="space-y-3 pt-1">
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={displayCep}
                    maxLength={9}
                    onChange={(e) => handleCepInputChange(e.target.value)}
                    placeholder="00000-000"
                    className="flex-1 px-3.5 py-2.5 bg-slate-900 border border-slate-800 rounded-xl text-xs text-white placeholder-slate-500 focus:border-cyan-400 focus:outline-none font-mono"
                  />
                  <button
                    type="button"
                    onClick={handleCalculateShipping}
                    disabled={isCalculatingShipping || calcCep.length !== 8}
                    className="px-4 py-2.5 bg-cyan-600 hover:bg-cyan-500 disabled:opacity-40 text-white font-semibold text-xs rounded-xl transition cursor-pointer shadow-md shadow-cyan-600/20 whitespace-nowrap"
                  >
                    {isCalculatingShipping ? 'Calculando...' : 'Calcular'}
                  </button>
                </div>

                {shippingCalcError && (
                  <p className="text-[11px] text-rose-400">{shippingCalcError}</p>
                )}

                {shippingOptions.length > 0 && (
                  <div className="space-y-2 pt-1" role="radiogroup">
                    <span className="text-[11px] font-semibold text-slate-300 block">
                      Selecione a opção desejada:
                    </span>
                    {shippingOptions.map((opt) => {
                      const isSelected = shipping?.serviceId === opt.serviceId
                      return (
                        <div
                          key={opt.serviceId}
                          onClick={() => handleSelectOption(opt)}
                          className={`flex items-center justify-between p-3 rounded-xl border transition cursor-pointer ${
                            isSelected
                              ? 'border-cyan-400 bg-cyan-950/30 ring-1 ring-cyan-400/50 shadow-md shadow-cyan-950/40'
                              : 'border-slate-800 hover:border-slate-700 bg-slate-900/60'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <input
                              type="radio"
                              name="shipping-options-cart"
                              checked={isSelected}
                              onChange={() => handleSelectOption(opt)}
                              className="w-4 h-4 text-cyan-500 border-slate-700 focus:ring-cyan-400 accent-cyan-500 shrink-0"
                            />
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="text-xs font-bold text-white truncate">
                                  {opt.serviceName}
                                </span>
                                {opt.isFree && (
                                  <span className="text-[9px] bg-emerald-500/20 text-emerald-400 px-1.5 py-0.5 rounded-full font-bold uppercase">
                                    Grátis
                                  </span>
                                )}
                              </div>
                              <p className="text-[10px] text-slate-400">
                                {opt.deliveryTime
                                  ? `Prazo: até ${opt.deliveryTime} dias úteis`
                                  : 'Entrega rápida'}
                              </p>
                            </div>
                          </div>
                          <span className="text-xs font-bold text-cyan-400 shrink-0">
                            {opt.isFree || opt.price === 0 ? 'Grátis' : formatCurrency(opt.price)}
                          </span>
                        </div>
                      )
                    })}
                  </div>
                )}

                {shipping && isChangingShipping && (
                  <button
                    type="button"
                    onClick={() => setIsChangingShipping(false)}
                    className="text-[11px] text-slate-400 hover:text-white transition"
                  >
                    Cancelar alteração
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Valores financeiros */}
          <div className="space-y-3 text-xs">
            <div className="flex justify-between text-slate-300">
              <span>Subtotal ({totalItems} itens)</span>
              <span className="font-bold text-white font-mono">{formatCurrency(totalAmount)}</span>
            </div>

            <div className="flex justify-between text-slate-300">
              <span>Frete</span>
              <span className="font-bold text-cyan-400 font-mono">
                {shipping
                  ? shipping.isFree || shipping.price === 0
                    ? 'Grátis'
                    : formatCurrency(shipping.price)
                  : 'A calcular'}
              </span>
            </div>

            <div className="pt-3 border-t border-slate-800/80 flex justify-between items-center">
              <span className="text-sm font-bold text-white">Total Previsto</span>
              <span className="text-xl font-black text-cyan-400 font-mono">
                {formatCurrency(finalTotal)}
              </span>
            </div>
          </div>

          {/* Botão Principal de Avanço para Entrega: SEMPRE ativo (exceto carrinho vazio) */}
          <button
            type="button"
            disabled={cart.length === 0}
            onClick={handleProceedToDelivery}
            className="w-full py-4 bg-cyan-600 hover:bg-cyan-500 text-white font-semibold text-xs sm:text-sm rounded-xl transition-all shadow-lg shadow-cyan-600/30 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <span>Continuar para Entrega</span>
            <ArrowRight className="w-4 h-4" />
          </button>

          <div className="flex items-center justify-center gap-2 text-[11px] text-slate-500">
            <ShieldCheck className="w-4 h-4 text-cyan-500/70" />
            <span>Ambiente criptografado • Lúmen 3D</span>
          </div>
        </div>
      </div>
    </div>
  )
}
