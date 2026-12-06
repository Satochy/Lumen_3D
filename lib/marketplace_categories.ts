import {
  Bot,
  Box,
  Cpu,
  Gamepad2,
  Home,
  KeyRound,
  Lamp,
  Layers,
  Sparkles,
  Wrench,
  type LucideIcon,
} from 'lucide-react'

export type CategoryIconKey =
  | 'sparkles'
  | 'bot'
  | 'lamp'
  | 'home'
  | 'layers'
  | 'wrench'
  | 'gamepad'
  | 'key'
  | 'cpu'
  | 'box'

export interface MarketplaceCategory {
  /** Chave normalizada (slug) usada em filtros e na URL (`?category=...`). */
  key: string
  /** Nome limpo e padronizado para exibição na UI. */
  label: string
  /** Quantidade real de produtos ativos nessa categoria. */
  count: number
  /** Identificador serializável do ícone `lucide-react`. */
  iconKey: CategoryIconKey
}

const ICON_MAP: Record<CategoryIconKey, LucideIcon> = {
  sparkles: Sparkles,
  bot: Bot,
  lamp: Lamp,
  home: Home,
  layers: Layers,
  wrench: Wrench,
  gamepad: Gamepad2,
  key: KeyRound,
  cpu: Cpu,
  box: Box,
}

const LOWERCASE_CONNECTORS = new Set([
  'de',
  'da',
  'do',
  'das',
  'dos',
  'e',
  'em',
  'para',
  'por',
  'com',
  'no',
  'na',
])

const UPPERCASE_TOKENS = new Set([
  '3d',
  'led',
  'rpg',
  'fdm',
  'stl',
  'pla',
  'abs',
  'petg',
  'pc',
  'ps4',
  'ps5',
  'tcc',
])

function stripAccents(value: string): string {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
}

/**
 * Normaliza o texto bruto de categoria em uma chave única case-insensitive
 * e sem espaços extras. Retorna `'geral'` quando vazio/nulo.
 */
export function normalizeCategoryKey(rawCategory: string | null | undefined): string {
  const cleaned = (rawCategory ?? '').trim().replace(/\s+/g, ' ')
  if (!cleaned) return 'geral'

  const slug = stripAccents(cleaned)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')

  return slug || cleaned.toLowerCase()
}

/**
 * Formata o nome de exibição da categoria de forma limpa, preservando acentos
 * e siglas conhecidas quando o cadastro vier todo em minúsculas ou maiúsculas.
 */
export function formatCategoryLabel(rawCategory: string | null | undefined): string {
  const cleaned = (rawCategory ?? '').trim().replace(/\s+/g, ' ')
  if (!cleaned) return 'Geral'

  const isAllLower = cleaned === cleaned.toLowerCase()
  const isAllUpper = cleaned.length > 3 && cleaned === cleaned.toUpperCase()

  if (!isAllLower && !isAllUpper) {
    return cleaned
  }

  return cleaned
    .toLowerCase()
    .split(' ')
    .map((word, index) => {
      const ascii = stripAccents(word)
      if (UPPERCASE_TOKENS.has(ascii)) {
        return word.toUpperCase()
      }
      if (index > 0 && LOWERCASE_CONNECTORS.has(word)) {
        return word
      }
      return word.charAt(0).toUpperCase() + word.slice(1)
    })
    .join(' ')
}

/**
 * Resolve uma chave serializável de ícone a partir do nome/chave da categoria
 * usando palavras-chave em português e inglês.
 */
export function resolveCategoryIconKey(categoryText: string): CategoryIconKey {
  const normalized = stripAccents(categoryText).toLowerCase()

  if (/\b(robo|robot|mecha|bot|articulad)/.test(normalized)) {
    return 'bot'
  }
  if (
    /(figure|boneco|colecionav|action|miniatura|estatua|busto|personagem|anime|manga|funko|toy|cosplay)/.test(
      normalized
    )
  ) {
    return 'sparkles'
  }
  if (/(luminaria|abajur|lamp|luz|vaso|cachepot|escultura|quadro|decor)/.test(normalized)) {
    return 'lamp'
  }
  if (/(casa|home|ambiente|jardim|cozinha|sala|quarto|interiores)/.test(normalized)) {
    return 'home'
  }
  if (
    /(geek|game|controle|console|headset|ps5|ps4|xbox|nintendo|switch|setup|rpg|dado|nerd)/.test(
      normalized
    )
  ) {
    return 'gamepad'
  }
  if (/(suporte|organizador|stand|apoio|porta|bandeja|mesa|desk|escritorio|layer)/.test(normalized)) {
    return 'layers'
  }
  if (/(utilidad|utilitari|ferramenta|gancho|fixacao|encaixe|reparo|funcional)/.test(normalized)) {
    return 'wrench'
  }
  if (/(chaveiro|acessori|pingente|brinde|tag|badge|colar|bolsa|key)/.test(normalized)) {
    return 'key'
  }
  if (
    /(peca|prototip|tecnic|engenharia|mecanic|engrenagem|case|gabinete|arduino|eletronic|industrial|cpu)/.test(
      normalized
    )
  ) {
    return 'cpu'
  }

  return 'box'
}

/** Retorna o componente `lucide-react` correspondente à chave de ícone. */
export function getCategoryIcon(iconKey: CategoryIconKey): LucideIcon {
  return ICON_MAP[iconKey] ?? Box
}

/** Atalho direto caso um Client Component queira resolver o ícone pelo texto. */
export function resolveCategoryIcon(categoryText: string): LucideIcon {
  return getCategoryIcon(resolveCategoryIconKey(categoryText))
}

/**
 * Extrai, deduplica e ordena as categorias reais a partir dos produtos ativos.
 * - Agrupa sob `"Geral"` apenas se existir produto ativo sem categoria preenchida.
 * - Ordena por quantidade de produtos (desc) e depois alfabeticamente (pt-BR).
 */
export function extractMarketplaceCategories(
  products: ReadonlyArray<{ category?: string | null }>
): MarketplaceCategory[] {
  const buckets = new Map<
    string,
    {
      key: string
      label: string
      hasMixedCaseSource: boolean
      count: number
    }
  >()

  for (const product of products) {
    const raw = (product.category ?? '').trim().replace(/\s+/g, ' ')
    const isUncategorized = raw.length === 0
    const key = isUncategorized ? 'geral' : normalizeCategoryKey(raw)
    const candidateLabel = isUncategorized ? 'Geral' : formatCategoryLabel(raw)
    const hasMixedCase =
      !isUncategorized && raw !== raw.toLowerCase() && raw !== raw.toUpperCase()

    const existing = buckets.get(key)
    if (!existing) {
      buckets.set(key, {
        key,
        label: candidateLabel,
        hasMixedCaseSource: hasMixedCase,
        count: 1,
      })
    } else {
      existing.count += 1
      // Se um produto posterior tiver grafia com maiúsculas/acentos intencionais, prioriza-a
      if (!existing.hasMixedCaseSource && hasMixedCase) {
        existing.label = candidateLabel
        existing.hasMixedCaseSource = true
      }
    }
  }

  return Array.from(buckets.values())
    .map(({ key, label, count }) => ({
      key,
      label,
      count,
      iconKey: resolveCategoryIconKey(`${label} ${key}`),
    }))
    .sort(
      (a, b) =>
        b.count - a.count || a.label.localeCompare(b.label, 'pt-BR', { sensitivity: 'base' })
    )
}
