import {
  SENSITIVE_FIELD_META,
  type SensitiveProfileFieldKey,
} from '@/lib/profile/sensitive_profile'

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function buildProfileChangeEmailHtml(params: {
  customerName: string
  fieldLabel: string
  newValueDisplay: string
  code: string
  expiresMinutes: number
}): string {
  const safeName = escapeHtml(params.customerName)
  const safeField = escapeHtml(params.fieldLabel)
  const safeNewValue = escapeHtml(params.newValueDisplay)
  const safeCode = escapeHtml(params.code)

  return `<!DOCTYPE html>
<html lang="pt-BR">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Código de autorização — Lúmen 3D</title>
  </head>
  <body style="margin:0;padding:0;background-color:#050811;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#e2e8f0;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#050811;padding:32px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background-color:#0a0e1a;border:1px solid #164e63;border-radius:16px;overflow:hidden;">
            <tr>
              <td style="padding:26px 28px 20px 28px;border-bottom:1px solid #1e293b;background:linear-gradient(135deg,#082f49 0%,#0a0e1a 70%);">
                <p style="margin:0 0 8px 0;font-size:11px;font-weight:800;letter-spacing:0.14em;text-transform:uppercase;color:#22d3ee;">
                  LÚMEN 3D • SEGURANÇA DA CONTA
                </p>
                <h1 style="margin:0;font-size:21px;line-height:1.3;font-weight:800;color:#ffffff;">
                  Autorize a alteração de dado sensível
                </h1>
              </td>
            </tr>
            <tr>
              <td style="padding:24px 28px;">
                <p style="margin:0 0 16px 0;font-size:14px;line-height:1.6;color:#cbd5e1;">
                  Olá, <strong style="color:#ffffff;">${safeName}</strong>. Recebemos uma solicitação para alterar um dado protegido da sua conta na Lúmen 3D:
                </p>
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#050811;border:1px solid #1e293b;border-radius:12px;margin-bottom:20px;">
                  <tr>
                    <td style="padding:12px 16px;border-bottom:1px solid #1e293b;font-size:12px;color:#94a3b8;">
                      Campo solicitado
                    </td>
                    <td align="right" style="padding:12px 16px;border-bottom:1px solid #1e293b;font-size:13px;font-weight:700;color:#22d3ee;">
                      ${safeField}
                    </td>
                  </tr>
                  <tr>
                    <td style="padding:12px 16px;font-size:12px;color:#94a3b8;">
                      Novo valor informado
                    </td>
                    <td align="right" style="padding:12px 16px;font-size:13px;font-weight:700;color:#ffffff;">
                      ${safeNewValue}
                    </td>
                  </tr>
                </table>
                <p style="margin:0 0 12px 0;font-size:13px;color:#94a3b8;text-align:center;">
                  Informe o código abaixo na tela da sua conta para confirmar:
                </p>
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin-bottom:20px;">
                  <tr>
                    <td align="center">
                      <div style="display:inline-block;padding:14px 28px;border-radius:12px;background-color:#082f49;border:1px solid #22d3ee;font-family:'Courier New',Courier,monospace;font-size:30px;font-weight:900;letter-spacing:0.28em;color:#ffffff;">
                        ${safeCode}
                      </div>
                    </td>
                  </tr>
                </table>
                <p style="margin:0 0 14px 0;font-size:12px;line-height:1.6;color:#94a3b8;text-align:center;">
                  Este código expira em <strong style="color:#e2e8f0;">${params.expiresMinutes} minutos</strong> e aceita no máximo 5 tentativas.
                </p>
                <div style="padding:12px 14px;border-radius:10px;background-color:#1f1218;border:1px solid #881337;font-size:12px;line-height:1.5;color:#fda4af;">
                  Se você não solicitou esta alteração, <strong>não compartilhe este código</strong>, ignore este e-mail e considere redefinir sua senha.
                </div>
              </td>
            </tr>
            <tr>
              <td style="padding:16px 28px;border-top:1px solid #1e293b;background-color:#050811;text-align:center;">
                <p style="margin:0;font-size:11px;color:#64748b;">
                  Lúmen 3D — Proteção de dados sensíveis da sua conta.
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

export interface SendProfileChangeEmailResult {
  sent: boolean
  mode: 'resend' | 'dev_log' | 'error'
  error?: string
}

/**
 * Envia o código OTP de 6 dígitos EXCLUSIVAMENTE para o e-mail atual da conta.
 * Nunca retorna o código em texto claro ao chamador da UI.
 */
export async function sendProfileChangeCodeEmail(params: {
  recipientEmail: string
  customerName: string
  field: SensitiveProfileFieldKey
  newValueDisplay: string
  code: string
  expiresMinutes: number
}): Promise<SendProfileChangeEmailResult> {
  const fieldMeta = SENSITIVE_FIELD_META[params.field]
  const subject = `Código de autorização (${params.code}) — Alteração de ${fieldMeta.shortLabel} na Lúmen 3D`
  const resendApiKey = process.env.RESEND_API_KEY?.trim()

  if (!resendApiKey) {
    if (process.env.NODE_ENV === 'production') {
      console.error('[Profile Security Email] RESEND_API_KEY ausente em produção.')
      return {
        sent: false,
        mode: 'error',
        error: 'Serviço de envio de e-mail indisponível no momento.',
      }
    }

    console.info(
      `[Profile Security Email - Modo Local] Destinatário (e-mail atual): ${params.recipientEmail} | Campo: ${fieldMeta.label} | Novo valor: ${params.newValueDisplay} | Código OTP: ${params.code} (expira em ${params.expiresMinutes} min)`
    )
    return { sent: true, mode: 'dev_log' }
  }

  const fromAddress =
    process.env.EMAIL_FROM?.trim() || 'Lúmen 3D <onboarding@resend.dev>'
  const html = buildProfileChangeEmailHtml({
    customerName: params.customerName,
    fieldLabel: fieldMeta.label,
    newValueDisplay: params.newValueDisplay,
    code: params.code,
    expiresMinutes: params.expiresMinutes,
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
        to: [params.recipientEmail],
        subject,
        html,
      }),
    })

    if (!response.ok) {
      const bodyText = await response.text().catch(() => '')
      console.error(`[Profile Security Email] Resend HTTP ${response.status}:`, bodyText)
      return {
        sent: false,
        mode: 'error',
        error: 'Não foi possível enviar o código para o seu e-mail. Tente novamente em instantes.',
      }
    }

    return { sent: true, mode: 'resend' }
  } catch (error) {
    console.error('[Profile Security Email] Erro ao enviar código via Resend:', error)
    return {
      sent: false,
      mode: 'error',
      error: 'Falha de comunicação ao enviar o código por e-mail. Tente novamente.',
    }
  }
}
