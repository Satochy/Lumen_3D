import type { NextConfig } from "next";

// Host do Supabase derivado do .env (evita erro de digitação)
const supabaseHost = process.env.NEXT_PUBLIC_SUPABASE_URL
  ? new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).hostname
  : undefined;

const isDev = process.env.NODE_ENV !== "production";
const isProd = process.env.NODE_ENV === "production";

/**
 * CSP em duas fases:
 * - Fase 1 (padrão): enviada como `Content-Security-Policy-Report-Only` para observação
 *   sem bloquear fluxos críticos (ex.: Checkout Bricks do Mercado Pago).
 * - Fase 2: após período de observação em staging sem violações legítimas e smoke test limpo,
 *   basta definir `SECURITY_CSP_ENFORCING=true` para ativar a mesma política como
 *   `Content-Security-Policy`.
 */
const isCspEnforcing = process.env.SECURITY_CSP_ENFORCING === "true";

const cspPolicy = [
  "default-src 'self'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  "object-src 'none'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""} https://sdk.mercadopago.com https://*.mercadopago.com https://*.mercadopago.com.br https://*.mercadolibre.com https://*.mlstatic.com`,
  "style-src 'self' 'unsafe-inline' https://*.mercadopago.com https://*.mlstatic.com",
  "img-src 'self' data: blob: https://*.supabase.co https://*.mercadopago.com https://*.mercadopago.com.br https://*.mlstatic.com https://*.mercadolibre.com",
  "media-src 'self' blob:",
  "font-src 'self' data: https://*.mlstatic.com",
  "connect-src 'self' https://*.supabase.co wss://*.supabase.co https://viacep.com.br https://api.mercadopago.com https://*.mercadopago.com https://*.mercadopago.com.br https://*.mercadolibre.com https://*.mlstatic.com",
  "frame-src 'self' https://*.mercadopago.com https://*.mercadopago.com.br https://*.mercadolibre.com https://www.mercadopago.com.br",
  "worker-src 'self' blob:",
  ...(isProd ? ["upgrade-insecure-requests"] : []),
].join("; ");

const securityHeaders = [
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value:
      'camera=(), microphone=(), geolocation=(), interest-cohort=(), payment=(self "https://sdk.mercadopago.com" "https://*.mercadopago.com" "https://*.mercadopago.com.br")',
  },
  // HSTS somente em produção e sem `preload` (habilitar preload somente após domínio final e HTTPS validados)
  ...(isProd
    ? [
        {
          key: "Strict-Transport-Security",
          value: "max-age=63072000; includeSubDomains",
        },
      ]
    : []),
  {
    key: isCspEnforcing
      ? "Content-Security-Policy"
      : "Content-Security-Policy-Report-Only",
    value: cspPolicy,
  },
];

const nextConfig: NextConfig = {
  images: {
    formats: ["image/avif", "image/webp"],
    remotePatterns: [
      ...(supabaseHost
        ? [
            {
              protocol: "https" as const,
              hostname: supabaseHost,
              pathname: "/storage/v1/object/public/**",
            },
          ]
        : []),
      {
        protocol: "https",
        hostname: "*.supabase.co",
        pathname: "/storage/v1/object/public/**",
      },
    ],
    minimumCacheTTL: 2592000,
  },
  experimental: {
    // 6 fotos x 5 MB + campos do formulário (o padrão é 1 MB)
    serverActions: {
      bodySizeLimit: "32mb",
    },
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: securityHeaders,
      },
    ];
  },
};

export default nextConfig;