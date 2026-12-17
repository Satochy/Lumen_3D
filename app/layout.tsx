import type { Metadata, Viewport } from 'next'
import './globals.css'
import Scroll_Reveal from '@/components/Scroll_Reveal'
import Public_Motion_Provider from '@/components/motion/Public_Motion_Provider'
import { CartProvider } from '@/context/Cart_Context'
import { WishlistProvider } from '@/context/Wishlist_Context'
import Review_Prompt_Manager from '@/components/reviews/Review_Prompt_Manager'


export const metadata: Metadata = {
  title: 'Lúmen 3D | Do digital ao real.',
  description: 'Prototipagem, peças decorativas e modelos exclusivos impressos em 3D.',
  icons: {
    icon: '/logo-icon.png',
    shortcut: '/logo-icon.png',
    apple: '/logo-icon.png',
  },
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="pt-BR" className="scroll-smooth" suppressHydrationWarning>
      <body className="antialiased bg-[#050811] text-slate-100 overflow-x-hidden max-w-full w-full">
        <CartProvider>
          <WishlistProvider>
            <Public_Motion_Provider />
            <Scroll_Reveal />
            <Review_Prompt_Manager />
            {children}
          </WishlistProvider>
        </CartProvider>
      </body>
    </html>
  )
}