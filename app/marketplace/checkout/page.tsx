import { Header, Footer } from '@/components/layout'
import Cart_Button from '@/components/cart/Cart_Button'
import Checkout_Stepper from '@/components/checkout/Checkout_Stepper'
import Checkout_Delivery_Client, {
  type DefaultAddressData,
  type UserSummary,
} from '@/components/checkout/Checkout_Delivery_Client'
import { getCurrentUser } from '@/lib/auth'
import { prisma } from '@/lib/prisma'

export default async function CheckoutDeliveryPage() {
  const user = await getCurrentUser()

  let defaultAddress: DefaultAddressData | null = null

  if (user) {
    const address = await prisma.address.findFirst({
      where: { userId: user.id },
      orderBy: [
        { isDefault: 'desc' },
        { createdAt: 'desc' },
      ],
      select: {
        id: true,
        street: true,
        number: true,
        complement: true,
        neighborhood: true,
        city: true,
        state: true,
        zipCode: true,
      },
    })

    if (address) {
      defaultAddress = {
        id: address.id,
        street: address.street,
        number: address.number,
        complement: address.complement,
        neighborhood: address.neighborhood,
        city: address.city,
        state: address.state,
        zipCode: address.zipCode,
      }
    }
  }

  const userSummary: UserSummary | null = user
    ? {
        id: user.id,
        email: user.email,
        name: user.name,
        cpf: user.cpf ?? null,
      }
    : null

  return (
    <div className="min-h-screen bg-[#050811] text-slate-100 flex flex-col font-sans">
      <Header user={user} logoHref="/" actions={<Cart_Button />}>
        <Checkout_Stepper currentStep="shipping" flow="marketplace" />
      </Header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-10 space-y-8">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-white">
            Finalizar Compra — Entrega
          </h1>
          <p className="text-xs sm:text-sm text-slate-400 mt-1">
            Confirme seus dados e endereço para cálculo do frete e envio do seu pedido.
          </p>
        </div>

        <Checkout_Delivery_Client
          user={userSummary}
          defaultAddress={defaultAddress}
        />
      </main>

      <Footer />
    </div>
  )
}
