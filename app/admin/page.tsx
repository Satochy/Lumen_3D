import Link from 'next/link'
import { prisma } from '@/lib/prisma'
import { requireAdmin } from '@/lib/auth'
import { formatCurrency } from '@/lib/format_currency'
import {
  Boxes,
  CircleDot,
  CheckCircle2,
  TrendingUp,
  ArrowRight,
  Printer,
  Truck,
  PlusCircle,
  ShoppingBag,
  ShieldAlert,
  Star,
} from 'lucide-react'
import Dashboard_Action_Shortcuts from '@/components/admin/Dashboard_Action_Shortcuts'
import Admin_Orders_Table from '@/components/admin/Admin_Orders_Table'
import Star_Rating from '@/components/reviews/Star_Rating'
import type { PresentableOrderInput } from '@/lib/order_presenter'

export default async function AdminDashboardPage() {
  await requireAdmin()

  // Coleta agregada de estatísticas reais da oficina Lúmen 3D
  const [
    totalProducts,
    madeToOrderProducts,
    readyDeliveryProducts,
    totalFilaments,
    lowFilamentsCount,
    pendingPaymentsCount,
    productionQueueCount,
    readyForShippingCount,
    shippedCount,
    openOccurrencesCount,
    paidOrdersAmount,
    recentOrders,
    lowStockProducts,
    allReviewsMeta,
    deliveredOrdersForReviews,
  ] = await Promise.all([
    prisma.product.count({ where: { archivedAt: null } }),
    prisma.product.count({ where: { isMadeToOrder: true, archivedAt: null } }),
    prisma.product.count({ where: { isMadeToOrder: false, archivedAt: null } }),
    prisma.filamentStock.count(),
    prisma.filamentStock.count({
      where: {
        remainingGrams: {
          lte: 200,
        },
      },
    }),
    prisma.order.count({ where: { paymentStatus: 'PENDING' } }),
    prisma.order.count({
      where: {
        paymentStatus: 'PAID',
        logisticsStatus: { in: ['PREPARING', 'PRODUCING', 'PRINTING', 'POST_PROCESSING'] },
      },
    }),
    prisma.order.count({ where: { logisticsStatus: 'READY_FOR_SHIPPING' } }),
    prisma.order.count({ where: { logisticsStatus: 'SHIPPED' } }),
    prisma.order.count({ where: { hasOpenOccurrence: true } }),
    prisma.order.aggregate({
      where: { paymentStatus: 'PAID' },
      _sum: { totalAmount: true },
    }),
    prisma.order.findMany({
      take: 5,
      orderBy: { createdAt: 'desc' },
      include: {
        user: {
          select: {
            name: true,
            username: true,
            email: true,
          },
        },
        items: {
          select: {
            id: true,
            productTitle: true,
            quantity: true,
            priceUnit: true,
            isMadeToOrder: true,
            productionStatus: true,
          },
        },
      },
    }),
    prisma.product.findMany({
      where: {
        isMadeToOrder: false,
        archivedAt: null,
        stock: { lte: 2 },
      },
      take: 4,
      select: {
        id: true,
        title: true,
        stock: true,
        reservedStock: true,
      },
    }),
    prisma.productReview.findMany({
      select: {
        userId: true,
        productId: true,
        rating: true,
        isHidden: true,
      },
    }),
    prisma.order.findMany({
      where: {
        paymentStatus: 'PAID',
        logisticsStatus: 'DELIVERED',
        items: {
          some: {
            productId: { not: null },
          },
        },
      },
      select: {
        id: true,
        userId: true,
        items: {
          select: {
            productId: true,
          },
        },
        reviews: {
          select: {
            productId: true,
          },
        },
      },
    }),
  ])

  const totalRevenue = paidOrdersAmount._sum.totalAmount
    ? Number(paidOrdersAmount._sum.totalAmount)
    : 0

  // Métricas de Reputação & Avaliações (mesmas regras de /admin/reviews)
  const visibleReviews = allReviewsMeta.filter((r) => !r.isHidden)
  const visibleRealCount = visibleReviews.length
  const averageRating =
    visibleRealCount > 0
      ? Math.round(
          (visibleReviews.reduce((acc, r) => acc + Number(r.rating), 0) / visibleRealCount) * 10
        ) / 10
      : 0
  const attentionCount = allReviewsMeta.filter((r) => Number(r.rating) <= 3).length
  const ratingBands: Array<{ band: 5 | 4 | 3 | 2 | 1; count: number; pct: number }> = (
    [5, 4, 3, 2, 1] as const
  ).map((band) => {
    const count = visibleReviews.filter((r) => {
      const val = Number(r.rating)
      if (band === 5) return val >= 4.5
      if (band === 4) return val >= 3.5 && val < 4.5
      if (band === 3) return val >= 2.5 && val < 3.5
      if (band === 2) return val >= 1.5 && val < 2.5
      return val < 1.5
    }).length
    return {
      band,
      count,
      pct: visibleRealCount > 0 ? Math.round((count / visibleRealCount) * 100) : 0,
    }
  })

  const reviewedByUserAndProduct = new Set(
    allReviewsMeta.map((r) => `${r.userId}:${r.productId}`)
  )
  const pendingOrdersCount = deliveredOrdersForReviews.reduce((count, order) => {
    const reviewedInOrder = new Set(order.reviews.map((r) => r.productId))
    const seenProductIds = new Set<string>()
    let hasPendingItem = false

    for (const item of order.items) {
      if (!item.productId) continue
      if (seenProductIds.has(item.productId)) continue
      seenProductIds.add(item.productId)

      const alreadyReviewedInOrder = reviewedInOrder.has(item.productId)
      const alreadyReviewedByUser = Boolean(
        order.userId && reviewedByUserAndProduct.has(`${order.userId}:${item.productId}`)
      )

      if (!alreadyReviewedInOrder && !alreadyReviewedByUser) {
        hasPendingItem = true
        break
      }
    }

    return hasPendingItem ? count + 1 : count
  }, 0)

  const serializedRecentOrders: PresentableOrderInput[] = recentOrders.map((order) => ({
    id: order.id,
    paymentStatus: order.paymentStatus,
    logisticsStatus: order.logisticsStatus,
    totalAmount: Number(order.totalAmount),
    shippingCost: Number(order.shippingCost),
    isLocalDelivery: order.isLocalDelivery,
    isAssistedSale: order.isAssistedSale,
    assistedSaleExpectedEmail: order.assistedSaleExpectedEmail,
    adminNotes: order.adminNotes,
    hasOpenOccurrence: order.hasOpenOccurrence,
    createdAt: order.createdAt.toISOString(),
    cancelledAt: order.cancelledAt ? order.cancelledAt.toISOString() : null,
    shippingAddressSnapshot:
      order.shippingAddressSnapshot &&
      typeof order.shippingAddressSnapshot === 'object' &&
      !Array.isArray(order.shippingAddressSnapshot)
        ? (order.shippingAddressSnapshot as Record<string, unknown>)
        : null,
    user: order.user,
    items: order.items.map((item) => ({
      id: item.id,
      productTitle: item.productTitle,
      quantity: item.quantity,
      priceUnit: Number(item.priceUnit),
      isMadeToOrder: item.isMadeToOrder,
      productionStatus: item.productionStatus,
    })),
  }))

  return (
    <div className="space-y-8">
      {/* Alerta de Ocorrência Aberta em Destaque Premium */}
      {openOccurrencesCount > 0 && (
        <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-r from-rose-500/15 via-rose-500/10 to-transparent border border-rose-500/30 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 shadow-xl shadow-rose-950/20 backdrop-blur-md">
          <div className="flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-rose-500/20 border border-rose-500/40 flex items-center justify-center text-rose-300 shrink-0 shadow-inner">
              <ShieldAlert className="w-5 h-5 animate-pulse text-rose-400" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="px-2 py-0.5 rounded text-[10px] font-black uppercase bg-rose-500 text-white tracking-wider">
                  Prioridade Alta
                </span>
                <p className="text-sm font-bold text-rose-200">
                  {openOccurrencesCount} {openOccurrencesCount === 1 ? 'ocorrência financeira em aberto' : 'ocorrências financeiras em aberto'}
                </p>
              </div>
              <p className="text-xs text-rose-300/80 mt-1">
                Divergências de valor/moeda, pagamentos após cancelamento ou inconsistências detectadas pelo webhook.
              </p>
            </div>
          </div>
          <Link
            href="/admin/orders?tab=ocorrencias"
            className="w-full sm:w-auto text-center px-4 py-2.5 rounded-xl bg-rose-500 hover:bg-rose-600 text-white font-bold text-xs transition shrink-0 shadow-lg shadow-rose-950/50 hover:scale-[1.02] active:scale-[0.98]"
          >
            Auditar Ocorrências &rarr;
          </Link>
        </div>
      )}

      {/* Grid Principal de KPIs (Cards com Glassmorphism e Glows Sutis) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
        {/* Receita Total Confirmada */}
        <div className="h-full flex flex-col justify-between bg-[#080d1e]/80 border border-slate-800/80 hover:border-emerald-500/40 p-5 rounded-2xl relative overflow-hidden group transition-all duration-300 shadow-lg shadow-black/40 backdrop-blur-md">
          <div>
            <div className="absolute top-0 right-0 w-32 h-32 bg-emerald-500/5 rounded-full blur-2xl pointer-events-none group-hover:bg-emerald-500/10 transition-colors" />
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-400 uppercase tracking-wider font-mono">Receita gerada</span>
              <div className="w-9 h-9 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400 shadow-sm">
                <TrendingUp className="w-4 h-4" />
              </div>
            </div>
            <p className="text-2xl sm:text-3xl font-black text-emerald-400 mt-3 font-mono tracking-tight drop-shadow-[0_0_12px_rgba(52,211,153,0.2)]">
              {formatCurrency(totalRevenue)}
            </p>
          </div>
          <div className="flex items-center justify-between mt-3 pt-3 border-t border-slate-800/60 text-[11px]">
            <span className="text-slate-500">Controle financeiro</span>
            <Link
              href="/admin/finance"
              className="text-emerald-400 hover:text-emerald-300 font-semibold inline-flex items-center gap-1 group-hover:translate-x-0.5 transition-transform"
            >
              <span>Gerenciar</span>
              <ArrowRight className="w-3 h-3" />
            </Link>
          </div>
        </div>

        {/* Fila de Produção */}
        <div className="h-full flex flex-col justify-between bg-[#080d1e]/80 border border-slate-800/80 hover:border-indigo-500/40 p-5 rounded-2xl relative overflow-hidden group transition-all duration-300 shadow-lg shadow-black/40 backdrop-blur-md">
          <div>
            <div className="absolute top-0 right-0 w-32 h-32 bg-indigo-500/5 rounded-full blur-2xl pointer-events-none group-hover:bg-indigo-500/10 transition-colors" />
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-400 uppercase tracking-wider font-mono">Fila de Produção</span>
              <div className="w-9 h-9 rounded-xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center text-indigo-400 shadow-sm">
                <Printer className="w-4 h-4" />
              </div>
            </div>
            <p className="text-3xl font-black text-indigo-300 mt-3 font-mono tracking-tight">
              {productionQueueCount}
            </p>
          </div>
          <div className="flex items-center justify-between mt-3 pt-3 border-t border-slate-800/60 text-[11px]">
            <span className="text-slate-500">Impressões ativas</span>
            <Link
              href="/admin/production"
              className="text-indigo-400 hover:text-indigo-300 font-semibold inline-flex items-center gap-1 group-hover:translate-x-0.5 transition-transform"
            >
              <span>Acessar</span>
              <ArrowRight className="w-3 h-3" />
            </Link>
          </div>
        </div>

        {/* Prontos para Envio */}
        <div className="h-full flex flex-col justify-between bg-[#080d1e]/80 border border-slate-800/80 hover:border-teal-500/40 p-5 rounded-2xl relative overflow-hidden group transition-all duration-300 shadow-lg shadow-black/40 backdrop-blur-md">
          <div>
            <div className="absolute top-0 right-0 w-32 h-32 bg-teal-500/5 rounded-full blur-2xl pointer-events-none group-hover:bg-teal-500/10 transition-colors" />
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-400 uppercase tracking-wider font-mono">Prontos p/ Envio</span>
              <div className="w-9 h-9 rounded-xl bg-teal-500/10 border border-teal-500/20 flex items-center justify-center text-teal-400 shadow-sm">
                <CheckCircle2 className="w-4 h-4" />
              </div>
            </div>
            <p className="text-3xl font-black text-teal-300 mt-3 font-mono tracking-tight">
              {readyForShippingCount}
            </p>
          </div>
          <div className="flex items-center justify-between mt-3 pt-3 border-t border-slate-800/60 text-[11px]">
            <span className="text-slate-500">Aguardando etiqueta/saída</span>
            <Link
              href="/admin/orders?tab=envio"
              className="text-teal-400 hover:text-teal-300 font-semibold inline-flex items-center gap-1 group-hover:translate-x-0.5 transition-transform"
            >
              <span>Despachar</span>
              <ArrowRight className="w-3 h-3" />
            </Link>
          </div>
        </div>

        {/* Em Transporte */}
        <div className="h-full flex flex-col justify-between bg-[#080d1e]/80 border border-slate-800/80 hover:border-cyan-500/40 p-5 rounded-2xl relative overflow-hidden group transition-all duration-300 shadow-lg shadow-black/40 backdrop-blur-md">
          <div>
            <div className="absolute top-0 right-0 w-32 h-32 bg-cyan-500/5 rounded-full blur-2xl pointer-events-none group-hover:bg-cyan-500/10 transition-colors" />
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-400 uppercase tracking-wider font-mono">Em Transporte</span>
              <div className="w-9 h-9 rounded-xl bg-cyan-500/10 border border-cyan-500/20 flex items-center justify-center text-cyan-400 shadow-sm">
                <Truck className="w-4 h-4" />
              </div>
            </div>
            <p className="text-3xl font-black text-cyan-300 mt-3 font-mono tracking-tight">
              {shippedCount}
            </p>
          </div>
          <div className="flex items-center justify-between mt-3 pt-3 border-t border-slate-800/60 text-[11px]">
            <span className="text-slate-500">Pacotes a caminho</span>
            <Link
              href="/admin/orders?tab=transito"
              className="text-cyan-400 hover:text-cyan-300 font-semibold inline-flex items-center gap-1 group-hover:translate-x-0.5 transition-transform"
            >
              <span>Rastrear</span>
              <ArrowRight className="w-3 h-3" />
            </Link>
          </div>
        </div>
      </div>

      {/* Segunda Linha: Catálogo, Insumos + Reputação e Ações Rápidas */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Card Catálogo & Disponibilidade */}
        <div className="bg-[#080d1e]/80 border border-slate-800/80 rounded-2xl p-6 space-y-5 shadow-lg shadow-black/40 backdrop-blur-md">
          <div className="flex items-center justify-between border-b border-slate-800/80 pb-3.5">
            <div className="flex items-center gap-2.5">
              <Boxes className="w-4 h-4 text-cyan-400" />
              <h2 className="text-sm font-bold text-slate-100">Catálogo ({totalProducts} produtos)</h2>
            </div>
            <Link
              href="/admin/products"
              className="text-xs text-cyan-400 hover:underline flex items-center gap-1 font-semibold"
            >
              <span>Administrar</span>
              <ArrowRight className="w-3 h-3" />
            </Link>
          </div>

          <div className="grid grid-cols-2 gap-3 text-center">
            <div className="p-3.5 rounded-xl bg-slate-900/60 border border-slate-800/70">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 font-mono">Pronta Entrega</p>
              <p className="text-2xl font-black text-slate-100 mt-1 font-mono">{readyDeliveryProducts}</p>
            </div>
            <div className="p-3.5 rounded-xl bg-slate-900/60 border border-slate-800/70">
              <p className="text-[11px] font-bold uppercase tracking-wider text-amber-400 font-mono">Sob Encomenda</p>
              <p className="text-2xl font-black text-amber-400 mt-1 font-mono">{madeToOrderProducts}</p>
            </div>
          </div>

          {/* Atalho par cadastrar novo produto */}
          <Link
            href="/admin/products?action=new"
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-slate-800 text-xs font-semibold text-slate-200 transition-colors shadow-sm">
            <div className="flex items-center gap-2.5">
              <PlusCircle className="w-4 h-4 text-cyan-400"/>
              <span>Cadastrar Produto</span>
            </div>
          </Link>

          {/* Alertas de Baixo Estoque */}
          <div>
            <p className="text-xs font-bold text-slate-400 mb-2 uppercase tracking-wider font-mono">
              Alertas de Estoque Físico:
            </p>
            {lowStockProducts.length === 0 ? (
              <p className="text-xs text-emerald-400/90 bg-emerald-500/10 border border-emerald-500/20 p-3 rounded-xl text-center font-medium">
                Todos os itens de pronta entrega possuem saldo saudável.
              </p>
            ) : (
              <ul className="space-y-2">
                {lowStockProducts.map((p) => (
                  <li
                    key={p.id}
                    className="flex items-center justify-between p-2.5 rounded-xl bg-slate-900/50 border border-slate-800/80 text-xs"
                  >
                    <span className="text-slate-200 font-medium truncate max-w-[180px]">{p.title}</span>
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold font-mono bg-rose-500/15 text-rose-300 border border-rose-500/30">
                      {p.stock} un (res: {p.reservedStock})
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        {/* Card Filamentos & Insumos */}
        <div className="bg-[#080d1e]/80 border border-slate-800/80 rounded-2xl p-6 space-y-5 shadow-lg shadow-black/40 backdrop-blur-md">
          <div className="flex items-center justify-between border-b border-slate-800/80 pb-3.5">
            <div className="flex items-center gap-2.5">
              <CircleDot className="w-4 h-4 text-amber-400" />
              <h2 className="text-sm font-bold text-slate-100">Carretéis de Filamento</h2>
            </div>
            <Link
              href="/admin/filaments"
              className="text-xs text-amber-400 hover:underline flex items-center gap-1 font-semibold"
            >
              <span>Administrar</span>
              <ArrowRight className="w-3 h-3" />
            </Link>
          </div>

          <div className="flex items-center justify-between p-4 rounded-xl bg-slate-900/60 border border-slate-800/70">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 font-mono">Total de Bobinas</p>
              <p className="text-2xl font-black text-slate-100 mt-1 font-mono">{totalFilaments}</p>
            </div>
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 font-mono">Em Alerta Baixo</p>
              <p
                className={`text-2xl font-black mt-1 font-mono ${
                  lowFilamentsCount > 0 ? 'text-rose-400' : 'text-emerald-400'
                }`}
              >
                {lowFilamentsCount}
              </p>
            </div>
          </div>

          <Link
            href="/admin/filaments?action=new"
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-slate-800 text-xs font-semibold text-slate-200 transition-colors shadow-sm"
          >
            <PlusCircle className="w-3.5 h-3.5 text-amber-400" />
            <span>Cadastrar Filamento</span>
          </Link>

          <p className="text-xs text-slate-400 leading-relaxed">
            Mantenha o inventário de carretéis de PLA e PETG atualizado para prever pausas na produção 3D.
          </p>
        </div>

        {/* Atalhos Operacionais (Client Component com Exportação Direta) */}
        <Dashboard_Action_Shortcuts />
      </div>

      {/* Feed de Pedidos Recentes com Estilo Dark Premium */}
      <div className="bg-[#080d1e]/80 border border-slate-800/80 rounded-2xl p-6 space-y-4 shadow-lg shadow-black/40 backdrop-blur-md">
        <div className="flex items-center justify-between pb-1">
          <div>
            <h2 className="text-base font-bold text-slate-100 flex items-center gap-2">
              <ShoppingBag className="w-4 h-4 text-cyan-400" />
              <span>Vendas Recentes</span>
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">Últimos 5 pedidos registrados no sistema</p>
          </div>
          <Link
            href="/admin/orders"
            className="text-xs font-bold text-cyan-400 hover:text-cyan-300 flex items-center gap-1 transition-colors"
          >
            <span>Ver todas as vendas</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        <Admin_Orders_Table
          orders={serializedRecentOrders}
          mode="dashboard"
          columns={[
            'id',
            'client',
            'origin',
            'modality',
            'paymentStatus',
            'logisticsStatus',
            'total',
            'actions',
          ]}
          emptyTitle="Nenhuma venda registrada até o momento."
          emptySubtitle=""
        />
      </div>

      {/* Painel Termômetro de Reputação & Avaliações */}
      <div className="bg-[#080d1e]/80 border border-slate-800/80 rounded-2xl p-6 space-y-5 shadow-lg shadow-black/40 backdrop-blur-md">
        <div className="flex items-center justify-between border-b border-slate-800/80 pb-3.5">
          <div>
            <h2 className="text-base font-bold text-slate-100 flex items-center gap-2">
              <Star className="w-4 h-4 text-amber-400" />
              <span>Reputação &amp; Avaliações</span>
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Termômetro real da vitrine e acompanhamento de pós-venda
            </p>
          </div>
          <Link
            href="/admin/reviews"
            className="text-xs font-bold text-cyan-400 hover:text-cyan-300 flex items-center gap-1 transition-colors"
          >
            <span>Gerenciar avaliações</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          {/* Coluna 1: Nota Geral em Destaque */}
          <div className="lg:col-span-3 flex flex-col items-center justify-center p-5 rounded-xl bg-slate-900/60 border border-slate-800/70 text-center">
            {visibleRealCount > 0 ? (
              <>
                <div className="flex items-baseline gap-1">
                  <span className="text-4xl font-black text-amber-400 font-mono leading-none tracking-tight">
                    {averageRating.toFixed(1).replace('.', ',')}
                  </span>
                  <span className="text-sm font-bold text-slate-500 font-mono">/5</span>
                </div>
                <div className="mt-2.5">
                  <Star_Rating value={averageRating} size="sm" />
                </div>
                <p className="text-xs text-slate-400 mt-2">
                  {visibleRealCount}{' '}
                  {visibleRealCount === 1 ? 'avaliação visível' : 'avaliações visíveis'}
                </p>
              </>
            ) : (
              <>
                <span className="text-4xl font-black text-slate-500 font-mono leading-none">—</span>
                <p className="text-xs text-slate-400 mt-2.5">Nenhuma avaliação real ainda</p>
              </>
            )}
          </div>

          {/* Coluna 2: Distribuição Visual das Estrelas (5★ → 1★) */}
          <div className="lg:col-span-5 space-y-2.5">
            {ratingBands.map(({ band, count, pct }) => (
              <div key={band} className="flex items-center gap-3 text-xs">
                <span className="w-8 font-mono font-bold text-slate-300 flex items-center gap-1 shrink-0">
                  {band}
                  <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                </span>
                <div className="flex-1 h-2 rounded-full bg-slate-900 border border-slate-800/80 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-amber-500 to-amber-300 transition-all"
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <span className="w-7 text-right font-mono text-slate-400 tabular-nums shrink-0">
                  {count}
                </span>
              </div>
            ))}
          </div>

          {/* Coluna 3: Status da Vitrine + Ações Contextuais */}
          <div className="lg:col-span-4 space-y-2.5">
            {visibleRealCount < 3 ? (
              <div className="p-3.5 rounded-xl bg-slate-900/60 border border-slate-800/70 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-300 font-medium">Vitrine real (mocks ativos)</span>
                  <span className="font-mono font-bold text-amber-400">{visibleRealCount}/3</span>
                </div>
                <div className="grid grid-cols-3 gap-1.5" aria-hidden="true">
                  {[0, 1, 2].map((slot) => (
                    <span
                      key={slot}
                      className={`h-1.5 rounded-full ${
                        slot < visibleRealCount ? 'bg-amber-400' : 'bg-slate-800'
                      }`}
                    />
                  ))}
                </div>
              </div>
            ) : (
              <div className="flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-xs font-medium text-emerald-400">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>Vitrine 100% alimentada por clientes reais</span>
              </div>
            )}

            {attentionCount > 0 && (
              <Link
                href="/admin/reviews?filter=attention"
                className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-rose-500/10 hover:bg-rose-500/15 border border-rose-500/30 text-xs font-semibold text-rose-400 hover:text-rose-300 transition-all group"
              >
                <span>
                  {attentionCount} {attentionCount === 1 ? 'requer atenção' : 'requerem atenção'}
                </span>
                <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform shrink-0" />
              </Link>
            )}

            {pendingOrdersCount > 0 && (
              <Link
                href="/admin/reviews?tab=pending"
                className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-slate-900/50 hover:bg-slate-800/80 border border-slate-800/80 hover:border-cyan-900 text-xs font-semibold text-cyan-400 hover:text-cyan-300 transition-all group"
              >
                <span>{pendingOrdersCount} aguardando avaliação</span>
                <ArrowRight className="w-3.5 h-3.5 text-slate-500 group-hover:text-cyan-400 group-hover:translate-x-0.5 transition-transform shrink-0" />
              </Link>
            )}

            {attentionCount === 0 && pendingOrdersCount === 0 && (
              <Link
                href="/admin/reviews"
                className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-slate-900/50 hover:bg-slate-800/80 border border-slate-800/80 hover:border-cyan-900 text-xs font-medium text-slate-300 hover:text-cyan-400 transition-all group"
              >
                <span>Abrir painel de avaliações</span>
                <ArrowRight className="w-3.5 h-3.5 text-slate-500 group-hover:text-cyan-400 group-hover:translate-x-0.5 transition-transform shrink-0" />
              </Link>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
