import { isIP } from 'node:net'
import { headers } from 'next/headers'

export interface RequestSecurityContext {
  ipAddress: string | null
  ipTrusted: boolean
  userAgent: string | null
}

const MAX_IP_LENGTH = 64
const MAX_USER_AGENT_LENGTH = 512

function parseValidIp(raw: string | null | undefined): string | null {
  if (!raw) return null
  const candidate = raw.trim()
  if (!candidate || candidate.length > MAX_IP_LENGTH) return null
  return isIP(candidate) !== 0 ? candidate : null
}

/**
 * Extrai IP e User-Agent da requisição HTTP atual de forma segura contra spoofing.
 *
 * PREMISSA DE CONFIANÇA DE PROXY:
 * Headers `cf-connecting-ip`, `x-forwarded-for` e `x-real-ip` são texto livre que
 * qualquer cliente pode forjar caso a aplicação não esteja atrás de um proxy reverso
 * confiável que os sobrescreva (ex.: Vercel ou Cloudflare).
 *
 * Por isso, esses headers SÓ são aceitos quando `SECURITY_TRUST_PROXY_HEADERS=true`
 * estiver explicitamente configurada no ambiente de deploy (staging/produção atrás de
 * Vercel ou Cloudflare). Sem essa flag ou sem IP sintaticamente válido via `node:net`,
 * retorna `ipAddress: null` e `ipTrusted: false` (nunca `'unknown'`).
 */
export async function getRequestSecurityContext(): Promise<RequestSecurityContext> {
  try {
    const headersList = await headers()

    const rawUserAgent = headersList.get('user-agent')?.trim() ?? ''
    const userAgent = rawUserAgent ? rawUserAgent.slice(0, MAX_USER_AGENT_LENGTH) : null

    const trustProxyHeaders = process.env.SECURITY_TRUST_PROXY_HEADERS === 'true'
    if (!trustProxyHeaders) {
      return {
        ipAddress: null,
        ipTrusted: false,
        userAgent,
      }
    }

    const cfConnectingIp = headersList.get('cf-connecting-ip')
    const forwardedForFirst = headersList.get('x-forwarded-for')?.split(',')[0] ?? null
    const realIp = headersList.get('x-real-ip')

    const validIp =
      parseValidIp(cfConnectingIp) ??
      parseValidIp(forwardedForFirst) ??
      parseValidIp(realIp)

    if (!validIp) {
      return {
        ipAddress: null,
        ipTrusted: false,
        userAgent,
      }
    }

    return {
      ipAddress: validIp.slice(0, MAX_IP_LENGTH),
      ipTrusted: true,
      userAgent,
    }
  } catch {
    // Execução fora de contexto HTTP (ex.: scripts, workers ou testes internos)
    return {
      ipAddress: null,
      ipTrusted: false,
      userAgent: null,
    }
  }
}
