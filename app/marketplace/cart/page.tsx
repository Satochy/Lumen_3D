import { Header, Footer } from '@/components/layout'
import { getCurrentUser } from '@/lib/auth'
import Cart_Page_Client from '@/components/cart/Cart_Page_Client'
import Cart_Button from '@/components/cart/Cart_Button'
import Checkout_Stepper from '@/components/checkout/Checkout_Stepper'

export default async function CartPage() {
  const user = await getCurrentUser()

  return (
    <div className="min-h-screen bg-[#050811] text-slate-100 flex flex-col font-sans">
      <Header user={user} logoHref="/" actions={<Cart_Button />}>
        <Checkout_Stepper currentStep="cart" flow="marketplace" />
      </Header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-10 space-y-8">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-white">Meu Carrinho</h1>
          <p className="text-xs sm:text-sm text-slate-400 mt-1">
            Revise os itens selecionados e avance para o checkout seguro.
          </p>
        </div>

        <Cart_Page_Client />
      </main>

      <Footer />
    </div>
  )
}
