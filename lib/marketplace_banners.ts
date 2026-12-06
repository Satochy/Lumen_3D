/**
 * Configuração centralizada de banners do Marketplace (`/marketplace`).
 *
 * COMO ADICIONAR AS ARTES FUTURAMENTE:
 * 1. Salve as imagens otimizadas (preferencialmente `.webp` ou `.avif`) em `public/banners/`
 *    (ex.: `public/banners/hero-01.webp`) ou no bucket público do Supabase Storage.
 * 2. Preencha `imageUrl` com o caminho correspondente (ex.: `'/banners/hero-01.webp'`).
 * 3. Opcionalmente:
 *    - Defina `mobileImageUrl` nos slides principais para uma arte dedicada ao celular (ex.: 800 × 600 px).
 *    - Defina `href` (ex.: `'/marketplace?category=decoracao'` ou `'/#orcamento'`) para tornar o banner clicável.
 *    - Atualize `alt` descrevendo a arte real para acessibilidade e SEO.
 */

export interface HeroBannerSlot {
  id: string
  imageUrl: string | null
  mobileImageUrl: string | null
  alt: string
  href: string | null
  recommendedSize: string
  label: string
}

export interface PromoBannerSlot {
  id: string
  imageUrl: string | null
  alt: string
  href: string | null
  recommendedSize: string
  label: string
}

export const HERO_BANNER_SLOTS: HeroBannerSlot[] = [
  {
    id: 'hero-01',
    imageUrl: null as string | null,
    mobileImageUrl: null as string | null,
    alt: 'Banner Principal 01 — Lúmen 3D',
    href: null as string | null,
    recommendedSize: '1600 × 520 px',
    label: 'Banner Principal 01',
  },
  {
    id: 'hero-02',
    imageUrl: null as string | null,
    mobileImageUrl: null as string | null,
    alt: 'Banner Principal 02 — Lúmen 3D',
    href: null as string | null,
    recommendedSize: '1600 × 520 px',
    label: 'Banner Principal 02',
  },
  {
    id: 'hero-03',
    imageUrl: null as string | null,
    mobileImageUrl: null as string | null,
    alt: 'Banner Principal 03 — Lúmen 3D',
    href: null as string | null,
    recommendedSize: '1600 × 520 px',
    label: 'Banner Principal 03',
  },
]

export const PROMO_BANNER_SLOTS: PromoBannerSlot[] = [
  {
    id: 'promo-01',
    imageUrl: null as string | null,
    alt: 'Banner Promocional 01 — Lúmen 3D',
    href: null as string | null,
    recommendedSize: '640 × 340 px',
    label: 'Banner Promocional 01',
  },
  {
    id: 'promo-02',
    imageUrl: null as string | null,
    alt: 'Banner Promocional 02 — Lúmen 3D',
    href: null as string | null,
    recommendedSize: '640 × 340 px',
    label: 'Banner Promocional 02',
  },
  {
    id: 'promo-03',
    imageUrl: null as string | null,
    alt: 'Banner Promocional 03 — Lúmen 3D',
    href: null as string | null,
    recommendedSize: '640 × 340 px',
    label: 'Banner Promocional 03',
  },
]
