import Link from 'next/link'
import { ArrowLeft, Heart, Sparkles } from 'lucide-react'
import { Header, Footer, Header_Shop_Actions } from '@/components/layout'
import Profile_Navbar from '@/components/profile/Profile_Navbar'
import Wishlist_Client from '@/components/profile/Wishlist_Client'
import { getCurrentUser } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { activeProducts, serializeProduct, type PublicProduct } from '@/lib/product_helpers'

export default async function WishlistPage() {
  const user = await getCurrentUser()

  if (!user) {
    return (
      <div className="min-h-screen bg-[#050811] text-slate-100 flex flex-col font-sans">
        <Header user={null} logoHref="/" actions={<Header_Shop_Actions />} />

        <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-12 sm:py-16 flex items-center justify-center">
          <div className="w-full max-w-2xl mx-auto">
            <div className="bg-slate-900/60 backdrop-blur-md border border-slate-800/80 rounded-2xl p-8 sm:p-12 text-center space-y-6 shadow-2xl shadow-black/40">
              <div className="w-16 h-16 mx-auto rounded-2xl bg-cyan-500/10 border border-cyan-500/30 flex items-center justify-center text-cyan-400">
                <Heart className="w-8 h-8" />
              </div>

              <div className="space-y-2">
                <h1 className="text-2xl font-extrabold text-white">
                  Identifique-se para continuar
                </h1>
                <p className="text-sm text-slate-400 max-w-md mx-auto leading-relaxed">
                  Para salvar suas peças favoritas, acompanhar disponibilidade e acessar sua Lista
                  de Desejos de qualquer dispositivo, faça login ou cadastre-se na Lúmen 3D.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                <Link
                  href="/login?redirect=/profile/wishlist"
                  className="w-full py-3.5 px-5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-xs sm:text-sm transition flex items-center justify-center gap-2 shadow-lg shadow-cyan-500/20"
                >
                  <span>Entrar na Minha Conta</span>
                </Link>

                <Link
                  href="/register?redirect=/profile/wishlist"
                  className="w-full py-3.5 px-5 rounded-xl bg-slate-800/80 hover:bg-slate-800 border border-slate-700/80 text-white font-semibold text-xs sm:text-sm transition flex items-center justify-center gap-2"
                >
                  <Sparkles className="w-4 h-4 text-cyan-400" />
                  <span>Criar Nova Conta</span>
                </Link>
              </div>

              <div className="pt-2">
                <Link
                  href="/marketplace"
                  className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-white transition"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Voltar para o Marketplace</span>
                </Link>
              </div>
            </div>
          </div>
        </main>

        <Footer />
      </div>
    )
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
              Suas peças favoritas salvas para acompanhar estoque e adicionar ao carrinho quando
              quiser.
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
