import { redirect } from 'next/navigation'
import Link from 'next/link'
import { Heart } from 'lucide-react'
import { Header, Footer, Header_Shop_Actions } from '@/components/layout'
import Profile_Navbar from '@/components/profile/Profile_Navbar'
import Wishlist_Client from '@/components/profile/Wishlist_Client'
import { getCurrentUser } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { activeProducts, serializeProduct, type PublicProduct } from '@/lib/product_helpers'

export default async function WishlistPage() {
  const user = await getCurrentUser()
  if (!user) {
    redirect('/login')
  }

  const rows = await prisma.wishlistItem
    .findMany({
      where: {
        userId: user.id,
        product: activeProducts,
      },
      orderBy: { createdAt: 'desc' },
      include: {
        product: true,
      },
    })
    .catch((error) => {
      console.error('Erro ao carregar lista de desejos:', error)
      return []
    })

  const products: PublicProduct[] = rows.map((row) => serializeProduct(row.product))

  return (
    <div className="min-h-screen bg-[#050811] text-slate-100 flex flex-col font-sans">
      <Header user={user} logoHref="/" actions={<Header_Shop_Actions userId={user.id} />}>
        <Profile_Navbar />
      </Header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-10 space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-800 pb-6">
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-white">Lista de Desejos</h1>
            <p className="text-xs sm:text-sm text-slate-400 mt-1">
              Suas peças favoritas salvas para acompanhar estoque e adicionar ao carrinho quando quiser.
            </p>
          </div>
          <Link
            href="/marketplace"
            className="btn-fx px-4 py-2.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-xs font-bold transition w-fit"
          >
            Explorar Catálogo
          </Link>
        </div>

        <Wishlist_Client initialProducts={products} />
      </main>

      <Footer />
    </div>
  )
}
