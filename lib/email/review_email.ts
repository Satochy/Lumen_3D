import { prisma } from '@/lib/prisma'

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function resolveRecipientEmail(order: {
  user?: { email: string } | null
  assistedSaleExpectedEmail?: string | null
  shippingAddressSnapshot?: unknown
}): string | null {
  if (order.user?.email?.trim()) return order.user.email.trim()
  if (order.assistedSaleExpectedEmail?.trim()) return order.assistedSaleExpectedEmail.trim()
  if (
    order.shippingAddressSnapshot &&
    typeof order.shippingAddressSnapshot === 'object' &&
    !Array.isArray(order.shippingAddressSnapshot)
  ) {
    const snap = order.shippingAddressSnapshot as Record<string, unknown>
    if (typeof snap.email === 'string' && snap.email.trim()) {
      return snap.email.trim()
    }
  }
  return null
}

function buildReviewEmailHtml(params: {
  customerName: string
  shortId: string
  productTitles: string[]
  reviewUrl: string
}): string {
  const safeName = escapeHtml(params.customerName)
  const safeShortId = escapeHtml(params.shortId)
  const safeReviewUrl = escapeHtml(params.reviewUrl)

  const itemsHtml = params.productTitles
    .map(
      (title) => `
      <tr>
        <td style="padding:10px 14px;border-bottom:1px solid #1e293b;color:#e2e8f0;font-size:13px;font-weight:600;">
          &#10022; ${escapeHtml(title)}
        </td>
      </tr>`
    )
    .join('')

  return `<!DOCTYPE html>
<html lang="pt-BR">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Avalie seu pedido na Lúmen 3D</title>
  </head>
  <body style="margin:0;padding:0;background-color:#050811;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#e2e8f0;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#050811;padding:32px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background-color:#0a0e1a;border:1px solid #164e63;border-radius:16px;overflow:hidden;">
            <tr>
              <td style="padding:28px 28px 20px 28px;border-bottom:1px solid #1e293b;background:linear-gradient(135deg,#082f49 0%,#0a0e1a 70%);">
                <p style="margin:0 0 8px 0;font-size:11px;font-weight:800;letter-spacing:0.14em;text-transform:uppercase;color:#22d3ee;">
                  LÚMEN 3D • PEDIDO #${safeShortId}
                </p>
                <h1 style="margin:0;font-size:22px;line-height:1.3;font-weight:800;color:#ffffff;">
                  Obrigado pela sua compra, ${safeName}!
                </h1>
              </td>
            </tr>
            <tr>
              <td style="padding:24px 28px;">
                <p style="margin:0 0 16px 0;font-size:14px;line-height:1.6;color:#cbd5e1;">
                  Vimos que o seu pedido foi entregue. Esperamos que cada detalhe da impressão 3D tenha superado suas expectativas!
                </p>
                <p style="margin:0 0 12px 0;font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:0.08em;color:#94a3b8;">
                  Peças recebidas
                </p>
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#050811;border:1px solid #1e293b;border-radius:12px;margin-bottom:24px;">
                  ${itemsHtml}
                </table>
                <p style="margin:0 0 24px 0;font-size:14px;line-height:1.6;color:#cbd5e1;">
                  Sua opinião ajuda muito o nosso trabalho e orienta outros clientes. Leva menos de 1 minuto para avaliar suas peças:
                </p>
                <table role="presentation" cellspacing="0" cellpadding="0" width="100%">
                  <tr>
                    <td align="center">
                      <a href="${safeReviewUrl}" style="display:inline-block;padding:14px 28px;background-color:#06b6d4;color:#020617;font-size:14px;font-weight:800;text-decoration:none;border-radius:12px;">
                        Avaliar Meu Pedido Agora
                      </a>
                    </td>
                  </tr>
                </table>
              </td>
            </tr>
            <tr>
              <td style="padding:18px 28px;border-top:1px solid #1e293b;background-color:#050811;text-align:center;">
                <p style="margin:0;font-size:11px;color:#64748b;">
                  Lúmen 3D — Do digital ao real. Se preferir, copie o link: <a href="${safeReviewUrl}" style="color:#22d3ee;text-decoration:none;">${safeReviewUrl}</a>
                </p>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`
}

export interface SendReviewEmailResult {
  sent: boolean
  mode: 'resend' | 'dev_log' | 'skipped'
  skipped?: boolean
  reason?: string
}

/**
 * Dispara e-mail de convite para avaliação quando um pedido pago passa para DELIVERED.
 * Garante idempotência atômica no banco via `reviewEmailSentAt` no fluxo padrão.
 * Quando `options.forceResend === true` (chamado pelo Admin), permite reenvio
 * atualizando `reviewEmailSentAt` e incrementando `reviewEmailResendCount`.
 * Nunca lança exceção para não quebrar a transição de entrega.
 */
export async function sendOrderReviewRequestEmail(
  orderId: string,
  options?: { forceResend?: boolean }
): Promise<SendReviewEmailResult> {
  const forceResend = Boolean(options?.forceResend)

  try {
    const order = await prisma.order.findUnique({
      where: { id: orderId },
      include: {
        user: {
          select: {
            name: true,
            username: true,
            email: true,
          },
        },
        items: {
          select: {
            productId: true,
            productTitle: true,
          },
        },
      },
    })

    if (!order) {
      return { sent: false, mode: 'skipped', skipped: true, reason: 'order_not_found' }
    }

    if (order.logisticsStatus !== 'DELIVERED' || order.paymentStatus !== 'PAID') {
      return { sent: false, mode: 'skipped', skipped: true, reason: 'not_eligible_status' }
    }

    if (!forceResend && order.reviewEmailSentAt) {
      return { sent: false, mode: 'skipped', skipped: true, reason: 'already_sent' }
    }

    const recipientEmail = resolveRecipientEmail(order)
    if (!recipientEmail) {
      return { sent: false, mode: 'skipped', skipped: true, reason: 'missing_email' }
    }

    const catalogItems = order.items.filter((item) => Boolean(item.productId))
    if (catalogItems.length === 0) {
      return { sent: false, mode: 'skipped', skipped: true, reason: 'no_catalog_items' }
    }

    const previousSentAt = order.reviewEmailSentAt
    const previousResendCount = order.reviewEmailResendCount

    if (forceResend) {
      const updated = await prisma.order.updateMany({
        where: {
          id: orderId,
          paymentStatus: 'PAID',
          logisticsStatus: 'DELIVERED',
        },
        data: {
          reviewEmailSentAt: new Date(),
          reviewEmailResendCount: { increment: 1 },
        },
      })

      if (updated.count === 0) {
        return { sent: false, mode: 'skipped', skipped: true, reason: 'not_eligible_status' }
      }
    } else {
      // Trava idempotente atômica: garante envio no máximo 1 vez por pedido
      const claim = await prisma.order.updateMany({
        where: {
          id: orderId,
          paymentStatus: 'PAID',
          logisticsStatus: 'DELIVERED',
          reviewEmailSentAt: null,
        },
        data: {
          reviewEmailSentAt: new Date(),
        },
      })

      if (claim.count === 0) {
        return { sent: false, mode: 'skipped', skipped: true, reason: 'claimed_concurrently' }
      }
    }

    const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000').replace(/\/$/, '')
    const reviewUrl = `${siteUrl}/profile/orders?reviewOrderId=${order.id}`
    const shortId = order.id.slice(0, 8).toUpperCase()
    const customerName =
      order.user?.name?.trim() || order.user?.username?.trim() || 'Cliente'
    const subject = `Pedido #${shortId} entregue! Conte como foi sua experiência na Lúmen 3D`
    const uniqueTitles = Array.from(new Set(catalogItems.map((i) => i.productTitle)))

    const resendApiKey = process.env.RESEND_API_KEY?.trim()
    if (!resendApiKey) {
      console.info(
        `[Review Email - Modo Local${forceResend ? ' (Reenvio Admin)' : ''}] Destinatário: ${recipientEmail} | Assunto: "${subject}" | Link: ${reviewUrl}`
      )
      return {
        sent: true,
        mode: 'dev_log',
        reason: 'logged_locally_without_resend_key',
      }
    }

    const fromAddress =
      process.env.EMAIL_FROM?.trim() || 'Lúmen 3D <onboarding@resend.dev>'
    const html = buildReviewEmailHtml({
      customerName,
      shortId,
      productTitles: uniqueTitles,
      reviewUrl,
    })

    try {
      const response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendApiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: fromAddress,
          to: [recipientEmail],
          subject,
          html,
        }),
      })

      if (!response.ok) {
        const bodyText = await response.text().catch(() => '')
        throw new Error(`Resend HTTP ${response.status}: ${bodyText}`)
      }

      return { sent: true, mode: 'resend' }
    } catch (sendError) {
      console.error(
        `[Review Email] Falha no envio via Resend para pedido ${orderId}:`,
        sendError
      )
      // Desfaz trava/incremento para permitir nova tentativa futura sem quebrar o fluxo
      await prisma.order
        .update({
          where: { id: orderId },
          data: forceResend
            ? {
                reviewEmailSentAt: previousSentAt,
                reviewEmailResendCount: previousResendCount,
              }
            : { reviewEmailSentAt: null },
        })
        .catch((rollbackErr) => {
          console.error('[Review Email] Falha ao reverter campos de e-mail de avaliação:', rollbackErr)
        })
      return { sent: false, mode: 'skipped', reason: 'provider_error' }
    }
  } catch (error) {
    console.error(`[Review Email] Erro inesperado ao processar pedido ${orderId}:`, error)
    return { sent: false, mode: 'skipped', reason: 'unexpected_error' }
  }
}
