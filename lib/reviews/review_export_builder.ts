import crypto from 'node:crypto'

export type ReviewExportDataset = 'reviews' | 'funnel'
export type ReviewExportFormat = 'csv_ds' | 'csv_excel_br' | 'json'
export type ReviewExportScope = 'all' | 'filtered'

export interface CustomerCohortStats {
  ordersCount: number
  ltvBrl: number
}

export interface ExportReviewSourceRecord {
  id: string
  userId: string
  productId: string
  orderId: string
  orderItemId: string | null
  rating: number
  comment: string
  isHidden: boolean
  isFeatured: boolean
  adminNotes: string | null
  moderationReason: string | null
  moderatedAt: Date | null
  moderatedByUsername: string | null
  createdAt: Date
  updatedAt: Date
  user: {
    id: string
    username: string
    name: string
    email: string
    phone: string | null
    birthDate: Date | null
  }
  product: {
    id: string
    title: string
    slug: string
    category: string
    price: number
    isMadeToOrder: boolean
    productionDays: number | null
    weightGrams: number | null
    dimensions: string | null
    archivedAt: Date | null
  }
  order: {
    id: string
    userId: string | null
    totalAmount: number
    shippingCost: number
    shippingAddressSnapshot: unknown
    isLocalDelivery: boolean
    isAssistedSale: boolean
    assistedSaleExpectedEmail: string | null
    adminNotes: string | null
    createdAt: Date
    deliveredAt: Date | null
    reviewEmailSentAt: Date | null
    reviewEmailResendCount: number
    reviewPromptDismissedAt: Date | null
  }
  orderItem: {
    id: string
    productTitle: string
    quantity: number
    priceUnit: number
    isMadeToOrder: boolean
    productionDays: number | null
    variantId: string | null
    variantSku: string | null
    variantAttributes: unknown
    variantAttributesSnapshot: unknown
  } | null
}

export interface ExportFunnelItemSourceRecord {
  orderId: string
  orderItemId: string
  productId: string
  productSlug: string
  productTitleSnapshot: string
  productCategory: string
  isMadeToOrder: boolean
  itemUnitPriceBrl: number
  itemQuantity: number
  isAssistedSale: boolean
  assistedSaleExpectedEmail: string | null
  orderAdminNotes: string | null
  isLocalDelivery: boolean
  orderTotalAmountBrl: number
  orderShippingCostBrl: number
  shippingAddressSnapshot: unknown
  orderCreatedAt: Date
  orderDeliveredAt: Date | null
  reviewEmailSentAt: Date | null
  reviewEmailResendCount: number
  reviewPromptDismissedAt: Date | null
  user: {
    id: string
    username: string
    name: string
    email: string
    phone: string | null
    birthDate: Date | null
  } | null
  matchedReview: {
    id: string
    rating: number
    createdAt: Date
  } | null
}

export interface ReviewExportAppliedFilters {
  scope: ReviewExportScope
  dateFrom: string | null
  dateTo: string | null
  filteredIdsCount: number | null
}

export interface ReviewExportOutput {
  content: string
  filename: string
  mimeType: string
  rowCount: number
  columnCount: number
  columns: string[]
}

export type AgeBracket =
  | '<18'
  | '18-24'
  | '25-34'
  | '35-44'
  | '45-54'
  | '55+'
  | 'Nao informado'

export type SentimentTier = 'Promotor' | 'Neutro' | 'Detrator'

type CellKind = 'string' | 'int' | 'decimal1' | 'decimal2' | 'boolean' | 'datetime'

interface ColumnSpec {
  key: string
  kind: CellKind
}

const BRAZIL_TZ = 'America/Sao_Paulo'
const MS_PER_DAY = 24 * 60 * 60 * 1000

const WEEKDAYS_PT: Record<string, string> = {
  Sun: 'Domingo',
  Mon: 'Segunda',
  Tue: 'Terça',
  Wed: 'Quarta',
  Thu: 'Quinta',
  Fri: 'Sexta',
  Sat: 'Sábado',
}

/**
 * Gera um identificador anonimizado determinístico e irreversível (LGPD) via HMAC-SHA256.
 */
export function anonymizeCustomerId(userId: string): string {
  const secret =
    process.env.REVIEW_EXPORT_HASH_SECRET ||
    process.env.SUPABASE_SECRET_KEY ||
    'lumen3d-analytics-salt'
  return crypto.createHmac('sha256', secret).update(userId).digest('hex').slice(0, 16)
}

export function computeSentimentTier(rating: number): SentimentTier {
  if (rating >= 4.5) return 'Promotor'
  if (rating >= 3.5) return 'Neutro'
  return 'Detrator'
}

export function countCleanWords(text: string): number {
  const trimmed = text.trim()
  if (!trimmed) return 0
  return trimmed.split(/\s+/).filter(Boolean).length
}

function roundTo(value: number, decimals: number): number {
  const factor = 10 ** decimals
  return Math.round(value * factor) / factor
}

export function computeDaysDiff(start: Date | null, end: Date | null): number | null {
  if (!start || !end) return null
  const diffDays = (end.getTime() - start.getTime()) / MS_PER_DAY
  return roundTo(diffDays, 2)
}

export function computeShippingSharePct(
  totalAmountBrl: number,
  shippingCostBrl: number
): number | null {
  const denominator = totalAmountBrl + shippingCostBrl
  if (denominator <= 0) return null
  return roundTo((shippingCostBrl / denominator) * 100, 2)
}

export function computeCustomerAge(
  birthDate: Date | null,
  referenceDate: Date
): { years: number | null; bracket: AgeBracket } {
  if (!birthDate || Number.isNaN(birthDate.getTime())) {
    return { years: null, bracket: 'Nao informado' }
  }

  let years = referenceDate.getUTCFullYear() - birthDate.getUTCFullYear()
  const monthDiff = referenceDate.getUTCMonth() - birthDate.getUTCMonth()
  if (
    monthDiff < 0 ||
    (monthDiff === 0 && referenceDate.getUTCDate() < birthDate.getUTCDate())
  ) {
    years -= 1
  }

  if (years < 0 || years > 120) {
    return { years: null, bracket: 'Nao informado' }
  }

  let bracket: AgeBracket = '55+'
  if (years < 18) bracket = '<18'
  else if (years <= 24) bracket = '18-24'
  else if (years <= 34) bracket = '25-34'
  else if (years <= 44) bracket = '35-44'
  else if (years <= 54) bracket = '45-54'

  return { years, bracket }
}

function asSnapshotRecord(snapshot: unknown): Record<string, unknown> | null {
  if (snapshot && typeof snapshot === 'object' && !Array.isArray(snapshot)) {
    return snapshot as Record<string, unknown>
  }
  return null
}

function readSnapshotStr(snapshot: unknown, keys: string[]): string | null {
  const obj = asSnapshotRecord(snapshot)
  if (!obj) return null
  for (const key of keys) {
    const val = obj[key]
    if (typeof val === 'string' && val.trim().length > 0) {
      return val.trim()
    }
  }
  return null
}

export function extractShippingGeo(snapshot: unknown): {
  city: string | null
  state: string | null
  cepPrefix: string | null
} {
  const city = readSnapshotStr(snapshot, ['city'])
  const rawState = readSnapshotStr(snapshot, ['state'])
  const state = rawState ? rawState.toUpperCase() : null
  const rawCep = readSnapshotStr(snapshot, ['zipCode', 'cep', 'postalCode'])
  const digits = rawCep ? rawCep.replace(/\D/g, '') : ''
  const cepPrefix = digits.length >= 5 ? digits.slice(0, 5) : null

  return { city, state, cepPrefix }
}

function resolveSalesChannelAndOrigin(order: {
  isAssistedSale: boolean
  assistedSaleExpectedEmail: string | null
  adminNotes: string | null
}): { salesChannel: 'Marketplace' | 'Venda Assistida'; assistedOrigin: string | null } {
  const isAssisted = Boolean(
    order.isAssistedSale ||
      order.assistedSaleExpectedEmail ||
      (order.adminNotes && order.adminNotes.includes('[Origem:'))
  )

  if (!isAssisted) {
    return { salesChannel: 'Marketplace', assistedOrigin: null }
  }

  const notes = order.adminNotes || ''
  if (notes.includes('[Origem: Instagram]')) {
    return { salesChannel: 'Venda Assistida', assistedOrigin: 'Instagram' }
  }
  if (notes.includes('[Origem: Outro]') || notes.toLowerCase().includes('balc')) {
    return { salesChannel: 'Venda Assistida', assistedOrigin: 'Balcão' }
  }
  return { salesChannel: 'Venda Assistida', assistedOrigin: 'WhatsApp' }
}

function formatVariantAttributes(
  snapshot: unknown,
  fallbackAttributes: unknown
): string | null {
  const raw = asSnapshotRecord(snapshot) ?? asSnapshotRecord(fallbackAttributes)
  if (!raw) return null

  const pairs = Object.entries(raw)
    .filter(([, value]) => value !== null && value !== undefined && String(value).trim() !== '')
    .map(([key, value]) => `${key}: ${String(value).trim()}`)

  return pairs.length > 0 ? pairs.join(' | ') : null
}

function extractBrazilDateParts(date: Date): {
  yearMonth: string
  weekday: string
  hour: number
  brDateTime: string
  brDateIso: string
} {
  const dtf = new Intl.DateTimeFormat('en-US', {
    timeZone: BRAZIL_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  })
  const parts = dtf.formatToParts(date)
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((p) => p.type === type)?.value ?? ''

  const year = get('year')
  const month = get('month')
  const day = get('day')
  const rawHour = get('hour')
  const hourNum = Number(rawHour) === 24 ? 0 : Number(rawHour)
  const hourStr = String(hourNum).padStart(2, '0')
  const minute = get('minute')
  const weekdayShort = get('weekday')

  return {
    yearMonth: `${year}-${month}`,
    weekday: WEEKDAYS_PT[weekdayShort] ?? weekdayShort,
    hour: hourNum,
    brDateTime: `${day}/${month}/${year} ${hourStr}:${minute}`,
    brDateIso: `${year}-${month}-${day}`,
  }
}

function formatDateTimeExcelBr(date: Date): string {
  return extractBrazilDateParts(date).brDateTime
}

function sanitizeFormulaAndEscapeCsv(
  rawText: string,
  delimiter: ',' | ';'
): string {
  const trimmedStart = rawText.trimStart()
  const safeText = /^[=+\-@\t\r]/.test(trimmedStart) ? `'${rawText}` : rawText

  if (
    safeText.includes(delimiter) ||
    safeText.includes('"') ||
    safeText.includes('\n') ||
    safeText.includes('\r')
  ) {
    return `"${safeText.replace(/"/g, '""')}"`
  }

  return safeText
}

function formatCellValue(
  value: unknown,
  kind: CellKind,
  format: 'csv_ds' | 'csv_excel_br'
): string {
  if (value === null || value === undefined || value === '') {
    return ''
  }

  const delimiter: ',' | ';' = format === 'csv_ds' ? ',' : ';'

  if (kind === 'boolean') {
    const boolVal = Boolean(value)
    if (format === 'csv_ds') return boolVal ? 'true' : 'false'
    return boolVal ? 'Sim' : 'Não'
  }

  if (kind === 'int') {
    const num = Number(value)
    return Number.isFinite(num) ? String(Math.round(num)) : ''
  }

  if (kind === 'decimal1' || kind === 'decimal2') {
    const num = Number(value)
    if (!Number.isFinite(num)) return ''
    const fixed = num.toFixed(kind === 'decimal1' ? 1 : 2)
    return format === 'csv_excel_br' ? fixed.replace('.', ',') : fixed
  }

  if (kind === 'datetime') {
    const dt = value instanceof Date ? value : new Date(String(value))
    if (Number.isNaN(dt.getTime())) return ''
    return format === 'csv_ds' ? dt.toISOString() : formatDateTimeExcelBr(dt)
  }

  return sanitizeFormulaAndEscapeCsv(String(value), delimiter)
}

function normalizeJsonRow(
  row: Record<string, unknown>,
  columns: ColumnSpec[]
): Record<string, unknown> {
  const normalized: Record<string, unknown> = {}
  for (const col of columns) {
    const raw = row[col.key]
    if (raw === null || raw === undefined) {
      normalized[col.key] = null
      continue
    }
    if (col.kind === 'datetime') {
      const dt = raw instanceof Date ? raw : new Date(String(raw))
      normalized[col.key] = Number.isNaN(dt.getTime()) ? null : dt.toISOString()
    } else if (col.kind === 'decimal1') {
      const num = Number(raw)
      normalized[col.key] = Number.isFinite(num) ? roundTo(num, 1) : null
    } else if (col.kind === 'decimal2') {
      const num = Number(raw)
      normalized[col.key] = Number.isFinite(num) ? roundTo(num, 2) : null
    } else if (col.kind === 'int') {
      const num = Number(raw)
      normalized[col.key] = Number.isFinite(num) ? Math.round(num) : null
    } else if (col.kind === 'boolean') {
      normalized[col.key] = Boolean(raw)
    } else {
      normalized[col.key] = String(raw)
    }
  }
  return normalized
}

const PII_COLUMNS: ColumnSpec[] = [
  { key: 'customer_username', kind: 'string' },
  { key: 'customer_name', kind: 'string' },
  { key: 'customer_email', kind: 'string' },
  { key: 'customer_phone', kind: 'string' },
]

export function getReviewDatasetColumns(includePii: boolean): ColumnSpec[] {
  return [
    // 1) Chaves
    { key: 'review_id', kind: 'string' },
    { key: 'order_id', kind: 'string' },
    { key: 'order_short_id', kind: 'string' },
    { key: 'order_item_id', kind: 'string' },
    { key: 'product_id', kind: 'string' },
    { key: 'product_slug', kind: 'string' },
    { key: 'variant_id', kind: 'string' },
    { key: 'customer_hash', kind: 'string' },

    // 2) Avaliação & NLP
    { key: 'rating', kind: 'decimal1' },
    { key: 'sentiment_tier', kind: 'string' },
    { key: 'is_low_rating', kind: 'boolean' },
    { key: 'comment', kind: 'string' },
    { key: 'comment_char_count', kind: 'int' },
    { key: 'comment_word_count', kind: 'int' },
    { key: 'was_edited', kind: 'boolean' },

    // 3) Tempo & SLAs
    { key: 'review_created_at', kind: 'datetime' },
    { key: 'review_updated_at', kind: 'datetime' },
    { key: 'review_year_month', kind: 'string' },
    { key: 'review_weekday', kind: 'string' },
    { key: 'review_hour', kind: 'int' },
    { key: 'order_created_at', kind: 'datetime' },
    { key: 'order_delivered_at', kind: 'datetime' },
    { key: 'days_order_to_delivery', kind: 'decimal2' },
    { key: 'promised_production_days', kind: 'int' },
    { key: 'days_delivery_to_review', kind: 'decimal2' },

    // 4) Produto & Impressão 3D
    { key: 'product_title_snapshot', kind: 'string' },
    { key: 'product_title_current', kind: 'string' },
    { key: 'product_category', kind: 'string' },
    { key: 'variant_sku', kind: 'string' },
    { key: 'variant_attributes', kind: 'string' },
    { key: 'fulfillment_mode', kind: 'string' },
    { key: 'product_weight_grams', kind: 'decimal2' },
    { key: 'product_dimensions', kind: 'string' },
    { key: 'item_quantity', kind: 'int' },
    { key: 'item_unit_price_brl', kind: 'decimal2' },
    { key: 'item_subtotal_brl', kind: 'decimal2' },
    { key: 'product_is_archived', kind: 'boolean' },

    // 5) Pedido, Canal & Logística
    { key: 'sales_channel', kind: 'string' },
    { key: 'assisted_origin', kind: 'string' },
    { key: 'order_total_amount_brl', kind: 'decimal2' },
    { key: 'order_shipping_cost_brl', kind: 'decimal2' },
    { key: 'shipping_share_pct', kind: 'decimal2' },
    { key: 'is_local_delivery', kind: 'boolean' },
    { key: 'customer_city', kind: 'string' },
    { key: 'customer_state', kind: 'string' },
    { key: 'customer_cep_prefix', kind: 'string' },

    // 6) Coorte & Demografia (+ PII opcional)
    { key: 'customer_age_years', kind: 'int' },
    { key: 'customer_age_bracket', kind: 'string' },
    { key: 'customer_orders_count', kind: 'int' },
    { key: 'customer_is_repeat_buyer', kind: 'boolean' },
    { key: 'customer_ltv_brl', kind: 'decimal2' },
    ...(includePii ? PII_COLUMNS : []),

    // 7) Curadoria & Funil
    { key: 'is_visible_storefront', kind: 'boolean' },
    { key: 'is_featured', kind: 'boolean' },
    { key: 'has_admin_notes', kind: 'boolean' },
    { key: 'admin_notes', kind: 'string' },
    { key: 'was_moderated', kind: 'boolean' },
    { key: 'moderation_reason', kind: 'string' },
    { key: 'moderated_at', kind: 'datetime' },
    { key: 'moderated_by_username', kind: 'string' },
    { key: 'review_email_sent', kind: 'boolean' },
    { key: 'review_email_resend_count', kind: 'int' },
    { key: 'review_prompt_dismissed', kind: 'boolean' },
  ]
}

export function getFunnelDatasetColumns(includePii: boolean): ColumnSpec[] {
  return [
    { key: 'order_id', kind: 'string' },
    { key: 'order_short_id', kind: 'string' },
    { key: 'order_item_id', kind: 'string' },
    { key: 'product_id', kind: 'string' },
    { key: 'product_slug', kind: 'string' },
    { key: 'product_title_snapshot', kind: 'string' },
    { key: 'product_category', kind: 'string' },
    { key: 'fulfillment_mode', kind: 'string' },
    { key: 'item_unit_price_brl', kind: 'decimal2' },
    { key: 'item_quantity', kind: 'int' },
    { key: 'sales_channel', kind: 'string' },
    { key: 'is_local_delivery', kind: 'boolean' },
    { key: 'order_total_amount_brl', kind: 'decimal2' },
    { key: 'order_shipping_cost_brl', kind: 'decimal2' },
    { key: 'customer_city', kind: 'string' },
    { key: 'customer_state', kind: 'string' },
    { key: 'customer_cep_prefix', kind: 'string' },
    { key: 'customer_hash', kind: 'string' },
    { key: 'customer_age_bracket', kind: 'string' },
    { key: 'customer_orders_count', kind: 'int' },
    { key: 'customer_is_repeat_buyer', kind: 'boolean' },
    { key: 'customer_ltv_brl', kind: 'decimal2' },
    { key: 'order_created_at', kind: 'datetime' },
    { key: 'order_delivered_at', kind: 'datetime' },
    { key: 'days_order_to_delivery', kind: 'decimal2' },
    { key: 'review_email_sent', kind: 'boolean' },
    { key: 'review_email_sent_at', kind: 'datetime' },
    { key: 'review_email_resend_count', kind: 'int' },
    { key: 'review_prompt_dismissed', kind: 'boolean' },
    { key: 'has_reviewed', kind: 'boolean' },
    { key: 'review_id', kind: 'string' },
    { key: 'rating', kind: 'decimal1' },
    { key: 'days_delivery_to_review', kind: 'decimal2' },
    ...(includePii ? PII_COLUMNS : []),
  ]
}

export function buildReviewExportRows(
  records: ExportReviewSourceRecord[],
  cohortMap: Map<string, CustomerCohortStats>,
  includePii: boolean
): Record<string, unknown>[] {
  return records.map((review) => {
    const trimmedComment = review.comment.trim()
    const createdParts = extractBrazilDateParts(review.createdAt)
    const geo = extractShippingGeo(review.order.shippingAddressSnapshot)
    const { salesChannel, assistedOrigin } = resolveSalesChannelAndOrigin(review.order)
    const age = computeCustomerAge(review.user.birthDate, review.createdAt)
    const cohort = cohortMap.get(review.userId) ?? { ordersCount: 0, ltvBrl: 0 }

    const item = review.orderItem
    const isMadeToOrder = item ? item.isMadeToOrder : review.product.isMadeToOrder
    const itemQuantity = item ? item.quantity : null
    const itemUnitPriceBrl = item ? item.priceUnit : review.product.price
    const itemSubtotalBrl =
      itemQuantity !== null ? roundTo(itemQuantity * itemUnitPriceBrl, 2) : null

    const resolvedPhone =
      review.user.phone?.trim() ||
      readSnapshotStr(review.order.shippingAddressSnapshot, [
        'phone',
        'whatsapp',
        'telephone',
      ]) ||
      null
    const resolvedEmail =
      review.user.email?.trim() ||
      review.order.assistedSaleExpectedEmail?.trim() ||
      readSnapshotStr(review.order.shippingAddressSnapshot, ['email', 'expectedEmail']) ||
      null

    const row: Record<string, unknown> = {
      // 1) Chaves
      review_id: review.id,
      order_id: review.orderId,
      order_short_id: review.orderId.slice(0, 8).toUpperCase(),
      order_item_id: item?.id ?? review.orderItemId ?? null,
      product_id: review.productId,
      product_slug: review.product.slug,
      variant_id: item?.variantId ?? null,
      customer_hash: anonymizeCustomerId(review.userId),

      // 2) Avaliação & NLP
      rating: review.rating,
      sentiment_tier: computeSentimentTier(review.rating),
      is_low_rating: review.rating <= 3,
      comment: trimmedComment,
      comment_char_count: trimmedComment.length,
      comment_word_count: countCleanWords(trimmedComment),
      was_edited: review.updatedAt.getTime() - review.createdAt.getTime() > 60_000,

      // 3) Tempo & SLAs
      review_created_at: review.createdAt,
      review_updated_at: review.updatedAt,
      review_year_month: createdParts.yearMonth,
      review_weekday: createdParts.weekday,
      review_hour: createdParts.hour,
      order_created_at: review.order.createdAt,
      order_delivered_at: review.order.deliveredAt,
      days_order_to_delivery: computeDaysDiff(
        review.order.createdAt,
        review.order.deliveredAt
      ),
      promised_production_days:
        item?.productionDays ?? review.product.productionDays ?? null,
      days_delivery_to_review: computeDaysDiff(
        review.order.deliveredAt,
        review.createdAt
      ),

      // 4) Produto & Impressão 3D
      product_title_snapshot: item?.productTitle ?? review.product.title,
      product_title_current: review.product.title,
      product_category: review.product.category,
      variant_sku: item?.variantSku ?? null,
      variant_attributes: item
        ? formatVariantAttributes(item.variantAttributesSnapshot, item.variantAttributes)
        : null,
      fulfillment_mode: isMadeToOrder ? 'Sob Encomenda' : 'Pronta Entrega',
      product_weight_grams: review.product.weightGrams,
      product_dimensions: review.product.dimensions,
      item_quantity: itemQuantity,
      item_unit_price_brl: itemUnitPriceBrl,
      item_subtotal_brl: itemSubtotalBrl,
      product_is_archived: Boolean(review.product.archivedAt),

      // 5) Pedido, Canal & Logística
      sales_channel: salesChannel,
      assisted_origin: assistedOrigin,
      order_total_amount_brl: review.order.totalAmount,
      order_shipping_cost_brl: review.order.shippingCost,
      shipping_share_pct: computeShippingSharePct(
        review.order.totalAmount,
        review.order.shippingCost
      ),
      is_local_delivery: review.order.isLocalDelivery,
      customer_city: geo.city,
      customer_state: geo.state,
      customer_cep_prefix: geo.cepPrefix,

      // 6) Coorte & Demografia
      customer_age_years: age.years,
      customer_age_bracket: age.bracket,
      customer_orders_count: cohort.ordersCount,
      customer_is_repeat_buyer: cohort.ordersCount > 1,
      customer_ltv_brl: roundTo(cohort.ltvBrl, 2),

      // 7) Curadoria & Funil
      is_visible_storefront: !review.isHidden,
      is_featured: review.isFeatured,
      has_admin_notes: Boolean(review.adminNotes?.trim()),
      admin_notes: review.adminNotes?.trim() || null,
      was_moderated: Boolean(review.moderatedAt),
      moderation_reason: review.moderationReason?.trim() || null,
      moderated_at: review.moderatedAt,
      moderated_by_username: review.moderatedByUsername,
      review_email_sent: Boolean(review.order.reviewEmailSentAt),
      review_email_resend_count: review.order.reviewEmailResendCount,
      review_prompt_dismissed: Boolean(review.order.reviewPromptDismissedAt),
    }

    if (includePii) {
      row.customer_username = review.user.username
      row.customer_name = review.user.name
      row.customer_email = resolvedEmail
      row.customer_phone = resolvedPhone
    }

    return row
  })
}

export function buildFunnelExportRows(
  records: ExportFunnelItemSourceRecord[],
  cohortMap: Map<string, CustomerCohortStats>,
  includePii: boolean
): Record<string, unknown>[] {
  return records.map((item) => {
    const geo = extractShippingGeo(item.shippingAddressSnapshot)
    const { salesChannel } = resolveSalesChannelAndOrigin({
      isAssistedSale: item.isAssistedSale,
      assistedSaleExpectedEmail: item.assistedSaleExpectedEmail,
      adminNotes: item.orderAdminNotes,
    })

    const resolvedEmail =
      item.user?.email?.trim() ||
      item.assistedSaleExpectedEmail?.trim() ||
      readSnapshotStr(item.shippingAddressSnapshot, ['email', 'expectedEmail']) ||
      null
    const resolvedPhone =
      item.user?.phone?.trim() ||
      readSnapshotStr(item.shippingAddressSnapshot, ['phone', 'whatsapp', 'telephone']) ||
      null
    const resolvedName =
      item.user?.name?.trim() ||
      readSnapshotStr(item.shippingAddressSnapshot, ['recipientName', 'name']) ||
      null
    const resolvedUsername = item.user?.username?.trim() || null

    const customerHash = item.user?.id
      ? anonymizeCustomerId(item.user.id)
      : resolvedEmail
        ? anonymizeCustomerId(`email:${resolvedEmail.toLowerCase()}`)
        : null

    const cohort = item.user?.id
      ? cohortMap.get(item.user.id) ?? { ordersCount: 0, ltvBrl: 0 }
      : { ordersCount: 1, ltvBrl: item.orderTotalAmountBrl }

    const referenceDate =
      item.matchedReview?.createdAt ?? item.orderDeliveredAt ?? item.orderCreatedAt
    const age = computeCustomerAge(item.user?.birthDate ?? null, referenceDate)

    const row: Record<string, unknown> = {
      order_id: item.orderId,
      order_short_id: item.orderId.slice(0, 8).toUpperCase(),
      order_item_id: item.orderItemId,
      product_id: item.productId,
      product_slug: item.productSlug,
      product_title_snapshot: item.productTitleSnapshot,
      product_category: item.productCategory,
      fulfillment_mode: item.isMadeToOrder ? 'Sob Encomenda' : 'Pronta Entrega',
      item_unit_price_brl: item.itemUnitPriceBrl,
      item_quantity: item.itemQuantity,
      sales_channel: salesChannel,
      is_local_delivery: item.isLocalDelivery,
      order_total_amount_brl: item.orderTotalAmountBrl,
      order_shipping_cost_brl: item.orderShippingCostBrl,
      customer_city: geo.city,
      customer_state: geo.state,
      customer_cep_prefix: geo.cepPrefix,
      customer_hash: customerHash,
      customer_age_bracket: age.bracket,
      customer_orders_count: cohort.ordersCount,
      customer_is_repeat_buyer: cohort.ordersCount > 1,
      customer_ltv_brl: roundTo(cohort.ltvBrl, 2),
      order_created_at: item.orderCreatedAt,
      order_delivered_at: item.orderDeliveredAt,
      days_order_to_delivery: computeDaysDiff(item.orderCreatedAt, item.orderDeliveredAt),
      review_email_sent: Boolean(item.reviewEmailSentAt),
      review_email_sent_at: item.reviewEmailSentAt,
      review_email_resend_count: item.reviewEmailResendCount,
      review_prompt_dismissed: Boolean(item.reviewPromptDismissedAt),
      has_reviewed: Boolean(item.matchedReview),
      review_id: item.matchedReview?.id ?? null,
      rating: item.matchedReview?.rating ?? null,
      days_delivery_to_review: item.matchedReview
        ? computeDaysDiff(item.orderDeliveredAt, item.matchedReview.createdAt)
        : null,
    }

    if (includePii) {
      row.customer_username = resolvedUsername
      row.customer_name = resolvedName
      row.customer_email = resolvedEmail
      row.customer_phone = resolvedPhone
    }

    return row
  })
}

export function buildExportFilename(params: {
  dataset: ReviewExportDataset
  format: ReviewExportFormat
  includePii: boolean
  exportedAt?: Date
}): string {
  const dateSlug = extractBrazilDateParts(params.exportedAt ?? new Date()).brDateIso
  const datasetPart = params.dataset === 'reviews' ? 'avaliacoes' : 'funil_pos_entrega'
  const formatPart = params.format === 'csv_excel_br' ? 'excel' : 'ds'
  const piiPart = params.includePii ? 'pii' : 'anon'
  const ext = params.format === 'json' ? 'json' : 'csv'
  return `lumen3d_${datasetPart}_${formatPart}_${piiPart}_${dateSlug}.${ext}`
}

export function serializeReviewExport(params: {
  dataset: ReviewExportDataset
  format: ReviewExportFormat
  includePii: boolean
  rows: Record<string, unknown>[]
  appliedFilters: ReviewExportAppliedFilters
  exportedAt?: Date
}): ReviewExportOutput {
  const exportedAt = params.exportedAt ?? new Date()
  const columnSpecs =
    params.dataset === 'reviews'
      ? getReviewDatasetColumns(params.includePii)
      : getFunnelDatasetColumns(params.includePii)
  const columns = columnSpecs.map((c) => c.key)
  const filename = buildExportFilename({
    dataset: params.dataset,
    format: params.format,
    includePii: params.includePii,
    exportedAt,
  })

  if (params.format === 'json') {
    const normalizedRows = params.rows.map((row) => normalizeJsonRow(row, columnSpecs))
    const payload = {
      metadata: {
        exportedAt: exportedAt.toISOString(),
        dataset: params.dataset,
        includePii: params.includePii,
        rowCount: normalizedRows.length,
        columns,
        appliedFilters: params.appliedFilters,
      },
      rows: normalizedRows,
    }

    return {
      content: JSON.stringify(payload, null, 2),
      filename,
      mimeType: 'application/json;charset=utf-8',
      rowCount: normalizedRows.length,
      columnCount: columns.length,
      columns,
    }
  }

  const delimiter: ',' | ';' = params.format === 'csv_ds' ? ',' : ';'
  const headerLine = columns.join(delimiter)
  const bodyLines = params.rows.map((row) =>
    columnSpecs
      .map((col) => formatCellValue(row[col.key], col.kind, params.format as 'csv_ds' | 'csv_excel_br'))
      .join(delimiter)
  )

  const prefix = params.format === 'csv_excel_br' ? '\uFEFF' : ''
  const content = prefix + [headerLine, ...bodyLines].join('\n')

  return {
    content,
    filename,
    mimeType:
      params.format === 'csv_excel_br'
        ? 'text/csv;charset=utf-8;'
        : 'text/csv;charset=utf-8',
    rowCount: params.rows.length,
    columnCount: columns.length,
    columns,
  }
}
