'use client'

import React from 'react'
import Image from 'next/image'
import Link from 'next/link'
import {
  Sparkles,
  Package,
  ArrowRight,
  ShieldCheck,
  Clock,
  Truck,
  Layers,
} from 'lucide-react'
import { formatCurrency } from '@/lib/format_currency'

export interface SerializedAssistedItem {
  id: string
  productTitle: string
  quantity: number
  priceUnit: number
  image: string | null
  isMadeToOrder?: boolean
  productionDays?: number | null
}

interface AssistedCartPageClientProps {
  orderId: string
  clientName: string
  expectedEmail: string | null
  origin: string
  totalAmount: number
  items: SerializedAssistedItem[]
}

export default function Assisted_Cart_Page_Client({
  orderId,
  clientName,
  expectedEmail,
  origin,
  totalAmount,
  items,
}: AssistedCartPageClientProps) {
  const totalItemsCount = items.reduce((acc, i) => acc + i.quantity, 0)
  const hasMadeToOrder = items.some((i) => i.isMadeToOrder)
  const maxProductionDays = Math.max(
    0,
    ...items.map((i) => (i.isMadeToOrder && i.productionDays ? i.productionDays : 0))
  )

  return (
    <div className="space-y-8 animate-in fade-in duration-300">
      {/* Banner de Apresentação do Orçamento */}
      <div className="relative bg-gradient-to-r from-cyan-950/40 via-slate-900/60 to-slate-950/80 border border-cyan-500/30 rounded-2xl p-6 sm:p-8 shadow-2xl shadow-cyan-950/30 backdrop-blur-md">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-2">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-cyan-400 bg-cyan-950/70 border border-cyan-800/50 px-2.5 py-0.5 rounded-full">
                <Sparkles className="w-3 h-3" /> Venda Assistida Lúmen 3D
              </span>
              <span className="text-[11px] font-mono text-slate-400 bg-slate-950/80 px-2.5 py-0.5 rounded-full border border-slate-800">
                Orçamento #{orderId.slice(0, 8)}
              </span>
            </div>

            <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
              Olá, {clientName}!
            </h1>
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed max-w-2xl">
              Este é o orçamento personalizado preparado com exclusividade para você{' '}
              {origin ? `pelo nosso atendimento no ${origin}` : 'pela nossa equipe'}. Revise as
              peças abaixo para prosseguir com a entrega e pagamento.
            </p>
          </div>

          {expectedEmail && (
            <div className="sm:text-right shrink-0">
              <span className="text-[10px] uppercase tracking-wider text-slate-500 block">
                Destinado a
              </span>
              <span className="text-xs font-semibold text-cyan-400 font-mono">
                {expectedEmail}
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Grid: Lista de Peças vs Resumo */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Coluna da Esquerda: Itens do Orçamento */}
        <div className="lg:col-span-7 space-y-6">
          <div className="bg-slate-900/60 backdrop-blur-md border border-slate-800/80 rounded-2xl p-6 sm:p-8 space-y-6 shadow-2xl shadow-black/40">
            <div className="flex items-center justify-between border-b border-slate-800/80 pb-4">
              <h2 className="text-base font-bold text-white flex items-center gap-2">
                <Package className="w-5 h-5 text-cyan-400" />
                Peças no Orçamento ({totalItemsCount})
              </h2>
              {hasMadeToOrder && (
                <span className="text-[10px] bg-amber-500/10 border border-amber-500/30 text-amber-400 px-2.5 py-0.5 rounded-full font-bold uppercase tracking-wider flex items-center gap-1">
                  <Clock className="w-3 h-3" /> Sob Encomenda
                </span>
              )}
            </div>

            <div className="divide-y divide-slate-800/70">
              {items.map((item) => (
                <div
                  key={item.id}
                  className="py-5 first:pt-2 last:pb-2 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="flex items-center gap-4 min-w-0">
                    <div className="relative w-16 h-16 rounded-2xl bg-slate-950 border border-slate-800/90 overflow-hidden shrink-0 shadow-inner flex items-center justify-center">
                      {item.image ? (
                        <Image
                          src={item.image}
                          alt={item.productTitle}
                          fill
                          sizes="64px"
                          className="object-cover"
                        />
                      ) : (
                        <Layers className="w-6 h-6 text-cyan-400/70" />
                      )}
                    </div>

                    <div className="min-w-0 space-y-1">
                      <h3 className="text-sm font-bold text-white truncate">
                        {item.productTitle}
                      </h3>
                      <div className="flex items-center gap-3 text-xs text-slate-400">
                        <span>Qtd: {item.quantity} un</span>
                        <span>•</span>
                        <span>Unitário: {formatCurrency(item.priceUnit)}</span>
                      </div>
                      {item.isMadeToOrder && item.productionDays && (
                        <p className="text-[10px] text-amber-300/90 flex items-center gap-1">
                          <Clock className="w-3 h-3" /> Produção estimada:{' '}
                          {item.productionDays} dias úteis
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="sm:text-right shrink-0">
                    <span className="text-xs text-slate-500 block sm:hidden">Subtotal:</span>
                    <span className="text-sm font-black text-cyan-400">
                      {formatCurrency(item.priceUnit * item.quantity)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Coluna da Direita: Resumo Financeiro & Próximos Passos */}
        <div className="lg:col-span-5 space-y-6">
          <div className="bg-slate-900/60 backdrop-blur-md border border-slate-800/80 rounded-2xl p-6 sm:p-8 space-y-6 shadow-2xl shadow-black/40">
            <h2 className="text-base font-bold text-white border-b border-slate-800/80 pb-4">
              Resumo do Orçamento
            </h2>

            <div className="space-y-3 text-xs">
              <div className="flex justify-between text-slate-300">
                <span>Subtotal das Peças</span>
                <span className="font-bold text-white">{formatCurrency(totalAmount)}</span>
              </div>

              <div className="flex justify-between text-slate-300 items-center">
                <span>Frete</span>
                <span className="text-slate-400 italic">Calculado com seu CEP</span>
              </div>

              {hasMadeToOrder && maxProductionDays > 0 && (
                <div className="flex justify-between text-amber-400 items-center">
                  <span>Fila de Produção</span>
                  <span className="font-medium">Até {maxProductionDays} dias úteis</span>
                </div>
              )}

              <div className="pt-3 border-t border-slate-800/80 flex justify-between items-center">
                <span className="text-sm font-bold text-white">Subtotal</span>
                <span className="text-xl font-black text-cyan-400">
                  {formatCurrency(totalAmount)}
                </span>
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-slate-950/60 border border-slate-800/80 text-[11px] text-slate-400 space-y-1.5 leading-relaxed">
              <p className="flex items-center gap-1.5 font-semibold text-slate-300">
                <Truck className="w-3.5 h-3.5 text-cyan-400" />
                Entrega local ou Melhor Envio
              </p>
              <p>
                Na próxima etapa você informa seu CEP para calcular o frete e cadastrar o endereço de
                entrega. Não é necessário criar conta prévia para finalizar!
              </p>
            </div>

            {/* Botão Principal de Avanço */}
            <Link
              href={`/marketplace/checkout/${orderId}`}
              className="w-full py-4 bg-cyan-600 hover:bg-cyan-500 text-white font-semibold text-xs sm:text-sm rounded-xl transition-all shadow-lg shadow-cyan-600/30 flex items-center justify-center gap-2 cursor-pointer"
            >
              <span>Avançar para Entrega & Dados</span>
              <ArrowRight className="w-4 h-4" />
            </Link>

            <div className="flex items-center justify-center gap-2 text-[11px] text-slate-500">
              <ShieldCheck className="w-4 h-4 text-cyan-500/70" />
              <span>Garantia de Qualidade Lúmen 3D</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
