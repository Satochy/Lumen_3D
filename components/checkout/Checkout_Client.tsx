'use client'

import Image from 'next/image'
import Link from 'next/link'
import {
  ShieldCheck,
  Package,
  Truck,
  CheckCircle2,
  Clock,
  ArrowLeft,
  ArrowRight,
  Sparkles,
} from 'lucide-react'
import { formatCurrency } from '@/lib/format_currency'
import { formatCEP, sanitizeCEP } from '@/lib/shipping/shipping_utils'
import MercadoPagoBrick from '@/components/checkout/MercadoPagoBrick'

export interface SerializedCheckoutItem {
  id: string
  productId: string
  productTitle: string
  quantity: number
  priceUnit: number
  image: string | null
  slug: string | null
}

export interface ShippingSnapshotData {
  street?: string
  number?: string
  complement?: string | null
  neighborhood?: string
  city?: string
  state?: string
  zipCode?: string
  cpf?: string | null
  recipientName?: string | null
  serviceId?: string
  serviceName?: string
  isLocalDelivery?: boolean
  shippingCost?: number
  subtotal?: number
}

export interface SerializedCheckoutOrder {
  id: string
  paymentStatus: 'PENDING' | 'PAID' | 'FAILED' | 'REFUNDED'
  logisticsStatus: string
  totalAmount: number
  shippingCost: number
  isLocalDelivery: boolean
  createdAt: string
  shippingAddressSnapshot: ShippingSnapshotData | null
  items: SerializedCheckoutItem[]
}

interface CheckoutClientProps {
  order: SerializedCheckoutOrder
  preferenceId: string | null
  payerEmail: string
  payerName: string | null
  isAssistedSale?: boolean
  isLoggedIn?: boolean
}

export default function Checkout_Client({
  order,
  preferenceId,
  payerEmail,
  payerName,
  isAssistedSale = false,
  isLoggedIn = false,
}: CheckoutClientProps) {
  const itemsSubtotal = order.items.reduce(
    (acc, item) => acc + item.priceUnit * item.quantity,
    0
  )

  const snapshot = order.shippingAddressSnapshot
  const formattedCep = snapshot?.zipCode
    ? formatCEP(sanitizeCEP(snapshot.zipCode)) || snapshot.zipCode
    : null

  // =========================================================================
  // TELA DE SUCESSO (PÓS-PAGAMENTO)
  // =========================================================================
  if (order.paymentStatus === 'PAID') {
    return (
      <div className="max-w-3xl mx-auto space-y-8 animate-in fade-in duration-300">
        <div className="bg-slate-900/60 backdrop-blur-md border border-emerald-500/30 rounded-2xl p-8 sm:p-12 text-center space-y-6 shadow-2xl shadow-emerald-950/40">
          <div className="w-18 h-18 mx-auto rounded-2xl bg-emerald-500/15 border border-emerald-500/40 flex items-center justify-center text-emerald-400 shadow-[0_0_24px_rgba(16,185,129,0.35)]">
            <CheckCircle2 className="w-10 h-10 stroke-[2.5]" />
          </div>

          <div className="space-y-2">
            <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-emerald-400 bg-emerald-950/60 border border-emerald-800/40 px-3 py-1 rounded-full">
              Pedido #{order.id.slice(0, 8)} • Pagamento Aprovado
            </span>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
              Pagamento Confirmado com Sucesso!
            </h2>
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed max-w-lg mx-auto">
              Recebemos seu pagamento no valor de{' '}
              <strong className="text-cyan-400 font-bold">{formatCurrency(order.totalAmount)}</strong>.
              Nossa equipe já foi notificada e suas peças estão encaminhadas para preparação e fila de produção.
            </p>
          </div>

          <div className="p-4 rounded-xl bg-slate-950/60 border border-slate-800 text-xs text-slate-400 max-w-md mx-auto space-y-1">
            <p className="font-semibold text-slate-300">Endereço de Entrega Selecionado:</p>
            {snapshot?.street ? (
              <p>
                {snapshot.street}, {snapshot.number}{' '}
                {snapshot.complement ? `(${snapshot.complement})` : ''} — {snapshot.neighborhood},{' '}
                {snapshot.city}/{snapshot.state} • CEP {formattedCep}
              </p>
            ) : (
              <p>CEP {formattedCep || 'Cadastrado no pedido'}</p>
            )}
          </div>

          {/* CTA PREMIUM PARA CRIAÇÃO DE CONTA (SE NÃO LOGADO / VENDA ASSISTIDA) */}
          {!isLoggedIn ? (
            <div className="pt-4 border-t border-slate-800/80">
              <div className="bg-gradient-to-br from-cyan-950/50 via-slate-900/70 to-slate-950/90 border border-cyan-500/40 rounded-2xl p-6 sm:p-8 text-center space-y-4 shadow-xl shadow-cyan-950/30">
                <div className="w-12 h-12 mx-auto rounded-xl bg-cyan-500/15 border border-cyan-500/40 flex items-center justify-center text-cyan-400">
                  <Sparkles className="w-6 h-6" />
                </div>

                <div className="space-y-1.5">
                  <h3 className="text-lg sm:text-xl font-bold text-white">
                    Crie uma conta para acompanhar a produção e entrega do seu pedido
                  </h3>
                  <p className="text-xs text-slate-300 max-w-md mx-auto leading-relaxed">
                    Com seu e-mail <strong className="text-cyan-400 font-mono">{payerEmail}</strong>,
                    você acessa o painel do cliente da Lúmen 3D para acompanhar o status de
                    impressão 3D, acabamento e código de rastreamento em tempo real.
                  </p>
                </div>

                <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-3">
                  <Link
                    href={`/register?email=${encodeURIComponent(payerEmail)}&redirect=/profile/orders`}
                    className="w-full sm:w-auto px-6 py-3.5 bg-cyan-600 hover:bg-cyan-500 text-white font-semibold text-xs sm:text-sm rounded-xl transition-all shadow-lg shadow-cyan-600/30 flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <span>Criar Minha Conta com este E-mail</span>
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                  <Link
                    href="/marketplace"
                    className="w-full sm:w-auto px-5 py-3.5 bg-slate-900/80 hover:bg-slate-800 border border-slate-800 text-slate-300 text-xs font-semibold rounded-xl transition text-center"
                  >
                    Voltar ao Catálogo
                  </Link>
                </div>
              </div>
            </div>
          ) : (
            <div className="pt-4 flex flex-col sm:flex-row items-center justify-center gap-3">
              <Link
                href="/profile/orders"
                className="w-full sm:w-auto px-6 py-3.5 bg-cyan-600 hover:bg-cyan-500 text-white font-semibold text-xs sm:text-sm rounded-xl transition-all shadow-lg shadow-cyan-600/30 flex items-center justify-center gap-2 cursor-pointer"
              >
                <span>Acompanhar em Meus Pedidos</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                href="/marketplace"
                className="w-full sm:w-auto px-5 py-3.5 bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 text-xs font-semibold rounded-xl transition"
              >
                Continuar Comprando
              </Link>
            </div>
          )}
        </div>
      </div>
    )
  }

  // =========================================================================
  // TELA DE CHECKOUT PENDENTE (Confirmação Rápida de Entrega OU Pagamento)
  // =========================================================================
  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start animate-in fade-in duration-300">
      {/* Coluna da Esquerda: Módulo de Pagamento Direto */}
      <div className="lg:col-span-7 space-y-6">
        <div className="bg-slate-900/60 backdrop-blur-md border border-slate-800/80 rounded-2xl p-6 sm:p-8 space-y-6 shadow-2xl shadow-black/40">
          {/* Banner superior de confirmação de entrega */}
          <div className="flex items-center justify-between p-3.5 rounded-xl bg-slate-950/80 border border-slate-800 text-xs">
            <div className="flex items-center gap-2 min-w-0">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span className="text-slate-300 truncate">
                Entrega confirmada para <strong className="text-white">{payerName}</strong>
                {snapshot?.city ? ` (${snapshot.city}/${snapshot.state})` : ''}
              </span>
            </div>
            <span className="text-[11px] text-cyan-400 font-mono font-bold shrink-0 ml-2">
              {snapshot?.serviceName || 'Frete Selecionado'}
            </span>
          </div>

          <div className="flex items-center justify-between border-b border-slate-800/80 pb-4">
            <div>
              <h2 className="text-base sm:text-lg font-bold text-white flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-cyan-400" />
                Pagamento Seguro
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Pague com PIX ou Cartão de Crédito via Mercado Pago.
              </p>
            </div>
            <div className="flex items-center gap-2">
              {isAssistedSale && (
                <span className="text-[10px] bg-cyan-950/80 border border-cyan-800/40 text-cyan-400 px-2 py-0.5 rounded-full font-bold uppercase">
                  Venda Assistida
                </span>
              )}
              <span className="font-mono text-xs text-slate-400 bg-slate-950 border border-slate-800 px-2.5 py-1 rounded-lg">
                #{order.id.slice(0, 8)}
              </span>
            </div>
          </div>

          <div className="min-h-[380px]">
            <MercadoPagoBrick
              preferenceId={preferenceId}
              orderId={order.id}
              amount={order.totalAmount}
              payerEmail={payerEmail}
              payerName={payerName}
            />
          </div>
        </div>

        <div className="flex items-center justify-between text-xs text-slate-400 px-1">
          {isLoggedIn ? (
            <Link
              href="/profile/orders"
              className="inline-flex items-center gap-1.5 text-slate-400 hover:text-cyan-400 transition font-semibold"
            >
              <ArrowLeft className="w-4 h-4" />
              Ver meus pedidos
            </Link>
          ) : (
            <Link
              href="/marketplace"
              className="inline-flex items-center gap-1.5 text-slate-400 hover:text-cyan-400 transition font-semibold"
            >
              <ArrowLeft className="w-4 h-4" />
              Voltar ao Marketplace
            </Link>
          )}
          <span>Ambiente criptografado 100% seguro • Lúmen 3D</span>
        </div>
      </div>

      {/* Coluna da Direita: Resumo do Pedido */}
      <div className="lg:col-span-5 space-y-6">
        <div className="bg-slate-900/60 backdrop-blur-md border border-slate-800/80 rounded-2xl p-6 sm:p-8 space-y-6 shadow-2xl shadow-black/40">
          <div className="flex items-center justify-between border-b border-slate-800/80 pb-4">
            <h2 className="text-base font-bold text-white flex items-center gap-2">
              <Package className="w-5 h-5 text-cyan-400" />
              Resumo do Pedido
            </h2>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-bold border bg-amber-500/10 text-amber-400 border-amber-500/20">
              <Clock className="w-3.5 h-3.5" />
              Aguardando Pagamento
            </span>
          </div>

          <ul className="divide-y divide-slate-800/70 max-h-72 overflow-y-auto pr-1">
            {order.items.map((item) => (
              <li
                key={item.id}
                className="py-3 flex items-center justify-between gap-3 text-xs"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="relative w-12 h-12 rounded-xl bg-slate-950 border border-slate-800 overflow-hidden shrink-0">
                    {item.image ? (
                      <Image
                        src={item.image}
                        alt={item.productTitle}
                        fill
                        sizes="48px"
                        className="object-cover"
                      />
                    ) : null}
                  </div>
                  <div className="min-w-0">
                    <p className="font-bold text-white truncate">{item.productTitle}</p>
                    <p className="text-slate-400 mt-0.5">
                      Qtd: {item.quantity} × {formatCurrency(item.priceUnit)}
                    </p>
                  </div>
                </div>
                <span className="font-bold text-slate-200 shrink-0 font-mono">
                  {formatCurrency(item.priceUnit * item.quantity)}
                </span>
              </li>
            ))}
          </ul>

          {/* Dados de Entrega (Snapshot) */}
          <div className="p-3.5 rounded-xl bg-slate-950/60 border border-slate-800/80 space-y-1.5 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-bold text-slate-200 flex items-center gap-1.5">
                <Truck className="w-3.5 h-3.5 text-cyan-400" />
                {snapshot?.serviceName || 'Entrega Selecionada'}
              </span>
              {order.isLocalDelivery && (
                <span className="text-[10px] bg-emerald-500/20 text-emerald-400 px-2 py-0.5 rounded-full font-bold uppercase">
                  Entrega Local Grátis
                </span>
              )}
            </div>

            {snapshot?.street ? (
              <p className="text-slate-400 leading-relaxed">
                {snapshot.street}, {snapshot.number}
                {snapshot.complement ? ` (${snapshot.complement})` : ''} —{' '}
                {snapshot.neighborhood}, {snapshot.city}/{snapshot.state}
                {formattedCep ? ` • CEP ${formattedCep}` : ''}
              </p>
            ) : (
              formattedCep && <p className="text-slate-400">CEP de destino: {formattedCep}</p>
            )}
          </div>

          {/* Totais */}
          <div className="space-y-2.5 pt-2 border-t border-slate-800/80 text-xs">
            <div className="flex justify-between text-slate-300">
              <span>Subtotal dos itens</span>
              <span className="font-semibold text-white font-mono">
                {formatCurrency(itemsSubtotal)}
              </span>
            </div>

            <div className="flex justify-between text-slate-300">
              <span>Frete</span>
              <span className="font-semibold text-cyan-400 font-mono">
                {order.shippingCost === 0
                  ? 'Grátis'
                  : formatCurrency(order.shippingCost)}
              </span>
            </div>

            <div className="pt-3 border-t border-slate-800/80 flex justify-between items-center">
              <span className="text-sm font-bold text-white">Total a Pagar</span>
              <span className="text-xl font-black text-cyan-400 font-mono">
                {formatCurrency(order.totalAmount)}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
