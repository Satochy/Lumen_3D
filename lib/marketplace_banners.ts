/**
 * Configuração centralizada de banners do Marketplace (`/marketplace`).
 *
 * COMO ADICIONAR AS MÍDIAS MANUALMENTE:
 * 1. Hero Banner (`HERO_BANNER_SLOTS`): salve os arquivos em `public/banners/hero/`
 *    e preencha `imageUrl` com `.mp4`, `.gif` ou imagem estática
 *    (ex.: `'/banners/hero/hero-01.mp4'`, `'/banners/hero/hero-02.gif'`, `'/banners/hero/hero-03.webp'`).
 *    Defina `durationSeconds` em cada slide para controlar o tempo exato em tela antes do próximo.
 * 2. Banners Promocionais (`PROMO_BANNER_SLOTS`): salve imagens estáticas em `public/banners/promo/`
 *    (`.webp`, `.png`, `.jpg`, `.avif`) — ex.: `'/banners/promo/promo-01-colecionaveis.png'`.
 *    Os banners promocionais são decorativos (`href: null`).
 * 3. Opcionalmente, defina `mobileImageUrl` (Hero), `href` (Hero) e `alt` (acessibilidade/SEO).
 */

export const DEFAULT_HERO_SLIDE_DURATION_SECONDS = 6

export interface HeroBannerSlot {
  id: string
  imageUrl: string | null
  mobileImageUrl: string | null
  alt: string
  href: string | null
  recommendedSize: string
  label: string
  /** Tempo em segundos que este slide permanece em tela antes de avançar automaticamente. */
  durationSeconds?: number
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
    imageUrl: '/banners/hero/motion-01-vinheta-marca.mp4',
    mobileImageUrl: null as string | null,
    alt: 'Vinheta da marca — Lúmen 3D',
    href: null as string | null,
    recommendedSize: '1600 × 520 px',
    label: 'Banner Principal 01',
    durationSeconds: 9.4,
  },
  {
    id: 'hero-02',
    imageUrl: '/banners/hero/motion-02-frete-gratis-itapetininga.mp4',
    mobileImageUrl: null as string | null,
    alt: 'Frete grátis regional em Itapetininga — Lúmen 3D',
    href: null as string | null,
    recommendedSize: '1600 × 520 px',
    label: 'Banner Principal 02',
    durationSeconds: 9.7,
  },
  {
    id: 'hero-03',
    imageUrl: '/banners/hero/motion-03-processo-acabamento.mp4',
    mobileImageUrl: null as string | null,
    alt: 'Processo e acabamento de precisão — Lúmen 3D',
    href: null as string | null,
    recommendedSize: '1600 × 520 px',
    label: 'Banner Principal 03',
    durationSeconds: 9.8,
  },
  {
    id: 'hero-04',
    imageUrl: '/banners/hero/motion-04-produtos.mp4',
    mobileImageUrl: null as string | null,
    alt: 'Vitrine de produtos 3D — Lúmen 3D',
    href: null as string | null,
    recommendedSize: '1600 × 520 px',
    label: 'Banner Principal 04',
    durationSeconds: 9.8,
  },
  {
    id: 'hero-05',
    imageUrl: '/banners/hero/motion-05-sob-encomenda-mascote.mp4',
    mobileImageUrl: null as string | null,
    alt: 'Impressão 3D sob encomenda — Lúmen 3D',
    href: null as string | null,
    recommendedSize: '1600 × 520 px',
    label: 'Banner Principal 05',
    durationSeconds: 17.5,
  },
]

export const PROMO_BANNER_SLOTS: PromoBannerSlot[] = [
  {
    id: 'promo-01',
    imageUrl: '/banners/promo/promo-01-colecionaveis.png',
    alt: 'Colecionáveis — Da tela pra sua estante — Lúmen 3D',
    href: null as string | null,
    recommendedSize: '640 × 340 px',
    label: 'Banner Promocional 01',
  },
  {
    id: 'promo-02',
    imageUrl: '/banners/promo/promo-02-setup.png',
    alt: 'Setup Gamer — Seu setup pede um upgrade — Lúmen 3D',
    href: null as string | null,
    recommendedSize: '640 × 340 px',
    label: 'Banner Promocional 02',
  },
  {
    id: 'promo-03',
    imageUrl: '/banners/promo/promo-03-decoracao.png',
    alt: 'Decoração Autoral — Objeto com presença — Lúmen 3D',
    href: null as string | null,
    recommendedSize: '640 × 340 px',
    label: 'Banner Promocional 03',
  },
]
