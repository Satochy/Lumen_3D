export type ReviewExportDataset = 'reviews' | 'funnel'
export type ReviewExportFormat = 'csv_ds' | 'csv_excel_br' | 'json'
export type ReviewExportScope = 'all' | 'filtered'

export type ExportCellKind =
  | 'string'
  | 'int'
  | 'decimal1'
  | 'decimal2'
  | 'boolean'
  | 'datetime'

export interface ExportColumnSpec {
  key: string
  kind: ExportCellKind
}

const PII_COLUMNS: ExportColumnSpec[] = [
  { key: 'customer_username', kind: 'string' },
  { key: 'customer_name', kind: 'string' },
  { key: 'customer_email', kind: 'string' },
  { key: 'customer_phone', kind: 'string' },
]

/**
 * Schema oficial de colunas do dataset `reviews`.
 * Em modo anonimizado LGPD (includePii === false), omite PII direta, idade exata
 * e campos de texto livre/autoria interna (admin_notes, moderation_reason, moderated_by_username).
 */
export function getReviewDatasetColumns(includePii: boolean): ExportColumnSpec[] {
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

    // 6) Coorte & Demografia (+ idade exata e PII somente quando includePii === true)
    ...(includePii ? [{ key: 'customer_age_years', kind: 'int' as const }] : []),
    { key: 'customer_age_bracket', kind: 'string' },
    { key: 'customer_orders_count', kind: 'int' },
    { key: 'customer_is_repeat_buyer', kind: 'boolean' },
    { key: 'customer_ltv_brl', kind: 'decimal2' },
    ...(includePii ? PII_COLUMNS : []),

    // 7) Curadoria & Funil (+ notas/motivos/autor de moderação somente quando includePii === true)
    { key: 'is_visible_storefront', kind: 'boolean' },
    { key: 'is_featured', kind: 'boolean' },
    { key: 'has_admin_notes', kind: 'boolean' },
    ...(includePii ? [{ key: 'admin_notes', kind: 'string' as const }] : []),
    { key: 'was_moderated', kind: 'boolean' },
    ...(includePii ? [{ key: 'moderation_reason', kind: 'string' as const }] : []),
    { key: 'moderated_at', kind: 'datetime' },
    ...(includePii ? [{ key: 'moderated_by_username', kind: 'string' as const }] : []),
    { key: 'review_email_sent', kind: 'boolean' },
    { key: 'review_email_resend_count', kind: 'int' },
    { key: 'review_prompt_dismissed', kind: 'boolean' },
  ]
}

/**
 * Schema oficial de colunas do dataset `funnel`.
 */
export function getFunnelDatasetColumns(includePii: boolean): ExportColumnSpec[] {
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
