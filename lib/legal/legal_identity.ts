/**
 * Identificação legal do fornecedor da Lúmen 3D lida a partir de variáveis
 * públicas de ambiente (`NEXT_PUBLIC_LEGAL_*`), com fallbacks neutros para
 * permitir compilação e execução limpa em clones open source sem expor dados
 * pessoais no repositório Git.
 */

export type LegalEntityType = 'PF' | 'PJ'

export interface LegalIdentity {
  entityType: LegalEntityType
  entityName: string
  document: string
  documentLabel: string
  address: string
  email: string
  whatsapp: string
}

function readPublicEnv(value: string | undefined, fallback: string): string {
  const trimmed = value?.trim()
  return trimmed ? trimmed : fallback
}

const normalizedEntityType = process.env.NEXT_PUBLIC_LEGAL_ENTITY_TYPE?.trim().toUpperCase()
const entityType: LegalEntityType = normalizedEntityType === 'PJ' ? 'PJ' : 'PF'

export const legalIdentity: LegalIdentity = {
  entityType,
  entityName: readPublicEnv(
    process.env.NEXT_PUBLIC_LEGAL_ENTITY_NAME,
    '[Nome do Responsável / Razão Social]'
  ),
  document: readPublicEnv(process.env.NEXT_PUBLIC_LEGAL_DOCUMENT, '[CPF / CNPJ]'),
  documentLabel:
    entityType === 'PJ'
      ? 'pessoa jurídica inscrita no CNPJ sob o nº'
      : 'pessoa física inscrita no CPF sob o nº',
  address: readPublicEnv(
    process.env.NEXT_PUBLIC_LEGAL_ADDRESS,
    '[Endereço Comercial — Cidade/UF, CEP]'
  ),
  email: readPublicEnv(process.env.NEXT_PUBLIC_LEGAL_EMAIL, 'contato@exemplo.com.br'),
  whatsapp: readPublicEnv(process.env.NEXT_PUBLIC_LEGAL_WHATSAPP, '(00) 00000-0000'),
}
