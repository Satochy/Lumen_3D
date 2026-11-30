import { redirect } from 'next/navigation'
import Link from 'next/link'
import { XCircle } from 'lucide-react'
import { Header, Footer } from '@/components/layout'
import Cart_Button from '@/components/cart/Cart_Button'
import Checkout_Stepper from '@/components/checkout/Checkout_Stepper'
import Assisted_Cart_Page_Client, {
  type SerializedAssistedItem,
} from '@/components/checkout/Assisted_Cart_Page_Client'
import { isOrderExpired } from '@/lib/order_presenter'
import { getCurrentUser } from '@/lib/auth'
import { prisma } from '@/lib/prisma'

export default async function AssistedCheckoutPage({
  params,
}: {
  params: Promise<{ orderId: string }>
}) {
  const { orderId } = await params
  const [user, order] = await Promise.all([
    getCurrentUser(),
    prisma.order.findUnique({
      where: { id: orderId },
      include: {
        items: {
          include: {
            product: {
              select: {
                images: true,
                slug: true,
                isMadeToOrder: true,
                productionDays: true,
              },
            },
          },
        },
      },
    }),
  ])

  if (!order || !order.isAssistedSale) {
    redirect('/marketplace')
  }

  // 1. Trava de Acesso: se o pedido foi cancelado ou expirou por timeout comercial
  if (order.logisticsStatus === 'CANCELLED' || order.cancelledAt !== null || isOrderExpired(order)) {
    return (
      <div className="min-h-screen bg-[#050811] text-slate-100 flex flex-col font-sans">
        <Header user={user} logoHref="/" actions={<Cart_Button />}>
          <Checkout_Stepper currentStep="cart" flow="assisted" />
        </Header>

        <main className="flex-1 max-w-2xl w-full mx-auto px-4 sm:px-6 py-16 flex items-center justify-center">
          <div className="w-full bg-[#0a0e1a]/95 border border-slate-800/90 rounded-2xl p-8 sm:p-12 text-center space-y-6 shadow-2xl backdrop-blur-xl">
            <div className="w-16 h-16 mx-auto rounded-2xl bg-rose-500/10 border border-rose-500/30 flex items-center justify-center text-rose-400">
              <XCircle className="w-8 h-8" aria-hidden="true" />
            </div>

            <div className="space-y-2">
              <h1 className="text-2xl sm:text-3xl font-extrabold text-white">
                Link Expirado ou Cancelado
              </h1>
              <p className="text-sm text-slate-400 leading-relaxed max-w-md mx-auto">
                Este orçamento foi cancelado ou expirou. Entre em contato com a equipe Lúmen 3D pelo
                WhatsApp para solicitar um novo link.
              </p>
            </div>

            <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
              <Link
                href="/marketplace"
                className="px-6 py-3.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-semibold transition-all shadow-lg shadow-cyan-600/30"
              >
                Voltar ao Marketplace
              </Link>
              {user && (
                <Link
                  href="/profile/orders"
                  className="px-6 py-3.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-200 text-xs font-semibold transition"
                >
                  Meus Pedidos
                </Link>
              )}
            </div>
          </div>
        </main>

        <Footer />
      </div>
    )
  }

  // 2. Se já estiver pago, redireciona diretamente para a tela de sucesso do checkout
  if (order.paymentStatus === 'PAID') {
    redirect(`/marketplace/checkout/${orderId}`)
  }

  // Se o comprador logado tiver o mesmo e-mail esperado, vincula silenciosamente
  const normalizedUserEmail = user?.email?.trim().toLowerCase()
  const expectedEmail = order.assistedSaleExpectedEmail?.trim().toLowerCase()

  if (user && expectedEmail && normalizedUserEmail === expectedEmail && order.userId !== user.id) {
    await prisma.order.update({
      where: { id: order.id },
      data: { userId: user.id },
    })
  }

  // Extração de dados informativos do cliente e da origem
  const snapshotData =
    order.shippingAddressSnapshot &&
    typeof order.shippingAddressSnapshot === 'object' &&
    !Array.isArray(order.shippingAddressSnapshot)
      ? (order.shippingAddressSnapshot as Record<string, unknown>)
      : null

  const notesClientMatch = order.adminNotes?.match(/\[Cliente:\s*([^\]]+)\]/)
  const clientName =
    (snapshotData?.recipientName as string) ||
    notesClientMatch?.[1]?.trim() ||
    order.assistedSaleExpectedEmail?.split('@')[0] ||
    'Cliente'

  const notesOriginMatch = order.adminNotes?.match(/\[Origem:\s*([^\]]+)\]/)
  const origin = notesOriginMatch?.[1]?.trim() || 'WhatsApp'

  const serializedItems: SerializedAssistedItem[] = order.items.map((item) => ({
    id: item.id,
    productTitle: item.productTitle,
    quantity: item.quantity,
    priceUnit: Number(item.priceUnit),
    image: item.product?.images?.[0] ?? null,
    isMadeToOrder: item.isMadeToOrder ?? item.product?.isMadeToOrder ?? false,
    productionDays: item.productionDays ?? item.product?.productionDays ?? null,
  }))

  return (
    <div className="min-h-screen bg-[#050811] text-slate-100 flex flex-col font-sans">
      <Header user={user} logoHref="/" actions={<Cart_Button />}>
        <Checkout_Stepper currentStep="cart" flow="assisted" />
      </Header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-10 space-y-8">
        <Assisted_Cart_Page_Client
          orderId={order.id}
          clientName={clientName}
          expectedEmail={order.assistedSaleExpectedEmail}
          origin={origin}
          totalAmount={Number(order.totalAmount)}
          items={serializedItems}
        />
      </main>

      <Footer />
    </div>
  )
}
