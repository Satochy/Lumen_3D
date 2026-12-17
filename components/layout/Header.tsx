import Image from 'next/image'
import Link from 'next/link'
import { ShieldCheck } from 'lucide-react'
import UserActions from './User_Actions'
import MobileNav from './Mobile_Nav'
import Sticky_Header_Shell from './Sticky_Header_Shell'

interface UserType {
  id: string
  username: string
  name: string | null
  email: string
  role: string
  avatarUrl: string | null
}

interface HeaderProps {
  user?: UserType | null
  logoHref?: string
  logoVariant?: 'default' | 'lettering'
  wide?: boolean
  children?: React.ReactNode
  actions?: React.ReactNode
}

export default function Header({
  user = null,
  logoHref = '/',
  logoVariant = 'default',
  wide = false,
  children,
  actions,
}: HeaderProps) {
  return (
    <Sticky_Header_Shell wide={wide}>
      <Link href={logoHref} className="hover-btn-bounce inline-flex items-center gap-3 shrink-0">
        {logoVariant === 'lettering' ? (
          <div className="flex items-center origin-left transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-data-[scrolled=true]/header:scale-[0.88]">
            <Image
              src="/letering.png"
              alt="Lúmen 3D"
              width={200}
              height={48}
              priority
              className="h-8 sm:h-9 md:h-10 w-auto max-w-[140px] sm:max-w-[175px] object-contain"
            />
          </div>
        ) : (
          <div className="relative w-15 h-15 flex items-center justify-center origin-left transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-data-[scrolled=true]/header:scale-[0.88]">
            <Image
              src="/logo-completa.png"
              alt="Lúmen 3D Ícone"
              width={60}
              height={60}
              className="object-contain"
              priority
            />
          </div>
        )}
      </Link>

      {children}

      <div className="flex items-center gap-3 shrink-0">
        {actions}

        {user?.role === 'ADMIN' && (
          <Link
            href="/admin"
            title="Acessar Painel Administrativo"
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-full bg-cyan-950/50 border border-cyan-500/40 hover:border-cyan-400 hover:bg-cyan-900/40 text-cyan-400 text-xs font-bold transition"
          >
            <ShieldCheck className="w-4 h-4 shrink-0" />
            <span className="hidden sm:inline">ADM</span>
          </Link>
        )}

        <UserActions user={user} />

        <div className="md:hidden">
          <MobileNav isAdmin={user?.role === 'ADMIN'} isGuest={!user} />
        </div>
      </div>
    </Sticky_Header_Shell>
  )
}