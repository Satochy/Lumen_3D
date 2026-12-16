'use client'

import React, { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Database,
  Download,
  FileCode2,
  FileSpreadsheet,
  Filter,
  GitBranch,
  Loader2,
  ShieldAlert,
  ShieldCheck,
  Table2,
  X,
} from 'lucide-react'
import { exportReviewsAnalyticsAction } from '@/app/actions/admin_review_actions'
import {
  getFunnelDatasetColumns,
  getReviewDatasetColumns,
  type ReviewExportDataset,
  type ReviewExportFormat,
  type ReviewExportScope,
} from '@/lib/reviews/review_export_schema'

export interface AdminReviewsExportModalProps {
  isOpen: boolean
  onClose: () => void
  totalReviewsCount: number
  filteredReviewIds: string[]
  hasActiveScreenFilter: boolean
  onExportComplete?: (summaryMessage: string) => void
}

function getTodayBrazilSlug(): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date())
  const year = parts.find((p) => p.type === 'year')?.value ?? '2026'
  const month = parts.find((p) => p.type === 'month')?.value ?? '01'
  const day = parts.find((p) => p.type === 'day')?.value ?? '01'
  return `${year}-${month}-${day}`
}

function buildPreviewFilename(
  dataset: ReviewExportDataset,
  format: ReviewExportFormat,
  includePii: boolean
): string {
  const dateSlug = getTodayBrazilSlug()
  const datasetPart = dataset === 'reviews' ? 'avaliacoes' : 'funil_pos_entrega'
  const formatPart = format === 'csv_excel_br' ? 'excel' : 'ds'
  const piiPart = includePii ? 'pii' : 'anon'
  const ext = format === 'json' ? 'json' : 'csv'
  return `lumen3d_${datasetPart}_${formatPart}_${piiPart}_${dateSlug}.${ext}`
}

function triggerFileDownload(content: string, filename: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}

export default function Admin_Reviews_Export_Modal({
  isOpen,
  onClose,
  totalReviewsCount,
  filteredReviewIds,
  hasActiveScreenFilter,
  onExportComplete,
}: AdminReviewsExportModalProps) {
  const [dataset, setDataset] = useState<ReviewExportDataset>('reviews')
  const [format, setFormat] = useState<ReviewExportFormat>('csv_ds')
  const [scope, setScope] = useState<ReviewExportScope>('all')
  const [includePii, setIncludePii] = useState<boolean>(false)
  const [dateFrom, setDateFrom] = useState<string>('')
  const [dateTo, setDateTo] = useState<string>('')

  const [isExporting, setIsExporting] = useState<boolean>(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [successInfo, setSuccessInfo] = useState<{
    filename: string
    rowCount: number
    columnCount: number
  } | null>(null)

  // Trava scroll e registra Escape enquanto o modal estiver aberto
  useEffect(() => {
    if (!isOpen) return

    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !isExporting) {
        onClose()
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [isOpen, isExporting, onClose])

  const previewFilename = useMemo(
    () => buildPreviewFilename(dataset, format, includePii),
    [dataset, format, includePii]
  )

  const reviewsAnonColumnCount = useMemo(() => getReviewDatasetColumns(false).length, [])

  const previewMeta = useMemo(() => {
    if (dataset === 'reviews') {
      return {
        blocksCount: 7,
        columnsCount: getReviewDatasetColumns(includePii).length,
        blocksSummary:
          'Chaves · Avaliação & NLP · Tempo & SLAs · Produto 3D · Canal & Logística · Coorte/LTV · Curadoria & Funil',
      }
    }
    return {
      blocksCount: 5,
      columnsCount: getFunnelDatasetColumns(includePii).length,
      blocksSummary:
        'Pedido & Item · Produto & Logística · Coorte/LTV · Funil de Convite · Conversão (has_reviewed)',
    }
  }, [dataset, includePii])

  const handleSelectDataset = (next: ReviewExportDataset) => {
    setDataset(next)
    setErrorMsg(null)
    setSuccessInfo(null)
    if (next === 'funnel') {
      setScope('all')
    }
  }

  const handleExport = async () => {
    if (isExporting) return
    setErrorMsg(null)
    setSuccessInfo(null)

    if (dateFrom && dateTo && dateFrom > dateTo) {
      setErrorMsg('A data inicial não pode ser posterior à data final.')
      return
    }

    setIsExporting(true)
    try {
      const effectiveScope: ReviewExportScope = dataset === 'reviews' ? scope : 'all'
      const result = await exportReviewsAnalyticsAction({
        dataset,
        format,
        includePii,
        scope: effectiveScope,
        reviewIds: effectiveScope === 'filtered' ? filteredReviewIds : undefined,
        dateFrom: dateFrom || null,
        dateTo: dateTo || null,
      })

      if (!result.success || !result.data) {
        setErrorMsg(result.error || 'Não foi possível gerar a exportação analítica.')
        return
      }

      triggerFileDownload(result.data.content, result.data.filename, result.data.mimeType)

      setSuccessInfo({
        filename: result.data.filename,
        rowCount: result.data.rowCount,
        columnCount: result.data.columnCount,
      })

      onExportComplete?.(
        `${result.data.rowCount} ${result.data.rowCount === 1 ? 'registro' : 'registros'} e ${result.data.columnCount} colunas exportados (${result.data.filename}).`
      )
    } catch {
      setErrorMsg('Erro inesperado ao gerar o arquivo de exportação.')
    } finally {
      setIsExporting(false)
    }
  }

  if (!isOpen || typeof document === 'undefined') {
    return null
  }

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Central de Exportação Analítica de Avaliações"
      onClick={() => {
        if (!isExporting) onClose()
      }}
      className="fixed inset-0 z-[100] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 sm:p-6"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-3xl max-h-[92vh] bg-[#060a17] border border-slate-800/90 rounded-2xl shadow-2xl shadow-black/80 flex flex-col overflow-hidden text-slate-100"
      >
        {/* Cabeçalho */}
        <div className="px-6 py-4 border-b border-slate-800/80 bg-[#0a0e1a]/90 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-cyan-500/15 border border-cyan-500/35 text-cyan-400 flex items-center justify-center shrink-0">
              <Database className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-base font-extrabold text-white truncate">
                Central de Exportação Analítica
              </h3>
              <p className="text-xs text-slate-400 mt-0.5 truncate">
                Datasets prontos para Ciência de Dados, Power BI, SQL e Excel com conformidade LGPD
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={isExporting}
            aria-label="Fechar modal de exportação"
            className="p-2 rounded-xl bg-slate-900 border border-slate-800 text-slate-400 hover:text-white hover:border-slate-700 transition cursor-pointer disabled:opacity-50"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Corpo rolável */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {/* 1) Seletor de Dataset */}
          <div className="space-y-2.5">
            <label className="text-[11px] font-bold uppercase tracking-wider text-slate-400 font-mono block">
              1. Escolha o Dataset
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => handleSelectDataset('reviews')}
                aria-pressed={dataset === 'reviews'}
                className={`text-left p-4 rounded-xl border transition-all cursor-pointer ${
                  dataset === 'reviews'
                    ? 'bg-cyan-500/15 border-cyan-500/40 shadow-sm'
                    : 'bg-[#0a0e1a] border-slate-800/80 hover:border-slate-700'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-2 text-xs font-extrabold text-white">
                    <Table2 className="w-4 h-4 text-cyan-400 shrink-0" />
                    Dataset de Avaliações
                  </span>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-[#050811] text-cyan-300 border border-slate-800 shrink-0">
                    {totalReviewsCount} reg.
                  </span>
                </div>
                <p className="text-[11px] text-slate-400 mt-2 leading-relaxed">
                  {reviewsAnonColumnCount}+ colunas: notas, sentimento/NLP, SLAs de entrega, produto 3D, logística, coorte/LTV, demografia e moderação.
                </p>
              </button>

              <button
                type="button"
                onClick={() => handleSelectDataset('funnel')}
                aria-pressed={dataset === 'funnel'}
                className={`text-left p-4 rounded-xl border transition-all cursor-pointer ${
                  dataset === 'funnel'
                    ? 'bg-cyan-500/15 border-cyan-500/40 shadow-sm'
                    : 'bg-[#0a0e1a] border-slate-800/80 hover:border-slate-700'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-2 text-xs font-extrabold text-white">
                    <GitBranch className="w-4 h-4 text-emerald-400 shrink-0" />
                    Funil Pós-Entrega
                  </span>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-[#050811] text-emerald-300 border border-slate-800 shrink-0">
                    Sem viés
                  </span>
                </div>
                <p className="text-[11px] text-slate-400 mt-2 leading-relaxed">
                  Todos os itens de catálogo entregues (pagos) com flag{' '}
                  <code className="text-cyan-300 font-mono">has_reviewed</code> (sim/não) para taxa de conversão e análise sem viés.
                </p>
              </button>
            </div>
          </div>

          {/* 2) Seletor de Formato */}
          <div className="space-y-2.5">
            <label className="text-[11px] font-bold uppercase tracking-wider text-slate-400 font-mono block">
              2. Formato de Saída
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setFormat('csv_ds')
                  setSuccessInfo(null)
                }}
                aria-pressed={format === 'csv_ds'}
                className={`text-left p-3.5 rounded-xl border transition-all cursor-pointer ${
                  format === 'csv_ds'
                    ? 'bg-cyan-500/15 border-cyan-500/40 shadow-sm'
                    : 'bg-[#0a0e1a] border-slate-800/80 hover:border-slate-700'
                }`}
              >
                <div className="flex items-center gap-2 text-xs font-bold text-white">
                  <Database className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                  <span>CSV Data Science</span>
                </div>
                <p className="text-[11px] text-slate-400 mt-1.5 leading-snug">
                  Pandas / Python / SQL / BI · <span className="font-mono">,</span> e{' '}
                  <span className="font-mono">.</span> + ISO 8601
                </p>
              </button>

              <button
                type="button"
                onClick={() => {
                  setFormat('csv_excel_br')
                  setSuccessInfo(null)
                }}
                aria-pressed={format === 'csv_excel_br'}
                className={`text-left p-3.5 rounded-xl border transition-all cursor-pointer ${
                  format === 'csv_excel_br'
                    ? 'bg-cyan-500/15 border-cyan-500/40 shadow-sm'
                    : 'bg-[#0a0e1a] border-slate-800/80 hover:border-slate-700'
                }`}
              >
                <div className="flex items-center gap-2 text-xs font-bold text-white">
                  <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  <span>CSV Excel BR</span>
                </div>
                <p className="text-[11px] text-slate-400 mt-1.5 leading-snug">
                  <span className="font-mono">;</span> e <span className="font-mono">,</span> +{' '}
                  <span className="font-mono">DD/MM/YYYY</span> + UTF-8 BOM
                </p>
              </button>

              <button
                type="button"
                onClick={() => {
                  setFormat('json')
                  setSuccessInfo(null)
                }}
                aria-pressed={format === 'json'}
                className={`text-left p-3.5 rounded-xl border transition-all cursor-pointer ${
                  format === 'json'
                    ? 'bg-cyan-500/15 border-cyan-500/40 shadow-sm'
                    : 'bg-[#0a0e1a] border-slate-800/80 hover:border-slate-700'
                }`}
              >
                <div className="flex items-center gap-2 text-xs font-bold text-white">
                  <FileCode2 className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                  <span>JSON Estruturado</span>
                </div>
                <p className="text-[11px] text-slate-400 mt-1.5 leading-snug">
                  Com metadados, filtros aplicados e schema das colunas
                </p>
              </button>
            </div>
          </div>

          {/* 3) Escopo e Período */}
          <div className="bg-[#0a0e1a] border border-slate-800/80 rounded-xl p-4 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-200">
                <Filter className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                <span>Escopo dos Registros</span>
              </div>

              <div className="inline-flex items-center p-1 rounded-xl bg-[#050811] border border-slate-800/80 w-fit">
                <button
                  type="button"
                  onClick={() => {
                    setScope('all')
                    setSuccessInfo(null)
                  }}
                  className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                    scope === 'all' || dataset === 'funnel'
                      ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-500/40'
                      : 'text-slate-400 hover:text-white border border-transparent'
                  }`}
                >
                  Base completa
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setScope('filtered')
                    setSuccessInfo(null)
                  }}
                  disabled={dataset === 'funnel'}
                  title={
                    dataset === 'funnel'
                      ? 'O dataset de funil considera todos os pedidos entregues no período'
                      : 'Exporta apenas as avaliações visíveis nos filtros atuais da tela'
                  }
                  className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                    scope === 'filtered' && dataset === 'reviews'
                      ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-500/40'
                      : 'text-slate-400 hover:text-white border border-transparent'
                  }`}
                >
                  Apenas filtro atual ({filteredReviewIds.length})
                </button>
              </div>
            </div>

            {dataset === 'reviews' && scope === 'filtered' && !hasActiveScreenFilter && (
              <p className="text-[11px] text-slate-400">
                Nenhum filtro ativo na tela no momento — todas as {filteredReviewIds.length} avaliações serão incluídas.
              </p>
            )}

            <div className="border-t border-slate-800/80 pt-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-200">
                  <Calendar className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                  Período opcional ({dataset === 'reviews' ? 'data da avaliação' : 'data do pedido'})
                </span>
                {(dateFrom || dateTo) && (
                  <button
                    type="button"
                    onClick={() => {
                      setDateFrom('')
                      setDateTo('')
                      setSuccessInfo(null)
                    }}
                    className="text-[11px] font-semibold text-cyan-400 hover:text-cyan-300 transition cursor-pointer"
                  >
                    Limpar datas
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="export-date-from"
                    className="text-[11px] text-slate-400 font-medium block mb-1"
                  >
                    Data inicial
                  </label>
                  <input
                    id="export-date-from"
                    type="date"
                    value={dateFrom}
                    onChange={(e) => {
                      setDateFrom(e.target.value)
                      setErrorMsg(null)
                      setSuccessInfo(null)
                    }}
                    className="w-full px-3 py-2 rounded-xl bg-[#050811] border border-slate-800 text-xs text-slate-200 font-mono focus:outline-none focus:border-cyan-500"
                  />
                </div>
                <div>
                  <label
                    htmlFor="export-date-to"
                    className="text-[11px] text-slate-400 font-medium block mb-1"
                  >
                    Data final
                  </label>
                  <input
                    id="export-date-to"
                    type="date"
                    value={dateTo}
                    onChange={(e) => {
                      setDateTo(e.target.value)
                      setErrorMsg(null)
                      setSuccessInfo(null)
                    }}
                    className="w-full px-3 py-2 rounded-xl bg-[#050811] border border-slate-800 text-xs text-slate-200 font-mono focus:outline-none focus:border-cyan-500"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* 4) Privacidade LGPD (Anonimizado por padrão) */}
          <div
            className={`rounded-xl border p-4 flex items-start justify-between gap-4 transition-colors ${
              includePii
                ? 'bg-amber-500/10 border-amber-500/35'
                : 'bg-emerald-500/10 border-emerald-500/30'
            }`}
          >
            <div className="flex items-start gap-3 min-w-0">
              <div
                className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 mt-0.5 ${
                  includePii
                    ? 'bg-amber-500/15 border-amber-500/35 text-amber-400'
                    : 'bg-emerald-500/15 border-emerald-500/35 text-emerald-400'
                }`}
              >
                {includePii ? (
                  <ShieldAlert className="w-4 h-4" />
                ) : (
                  <ShieldCheck className="w-4 h-4" />
                )}
              </div>
              <div className="min-w-0">
                <p
                  className={`text-xs font-extrabold ${
                    includePii ? 'text-amber-300' : 'text-emerald-300'
                  }`}
                >
                  {includePii ? 'Incluir dados pessoais (PII)' : 'Modo Anonimizado (LGPD)'}
                </p>
                <p className="text-[11px] text-slate-300 mt-1 leading-relaxed">
                  {includePii
                    ? 'Adiciona nome, username, e-mail, telefone, idade exata e notas/motivos internos de moderação para uso restrito.'
                    : 'Usa customer_hash (HMAC-SHA256 irreversível) e faixa etária, sem nome, e-mail, telefone, idade exata ou notas internas.'}
                </p>
              </div>
            </div>

            <button
              type="button"
              role="switch"
              aria-checked={includePii}
              aria-label="Incluir dados pessoais (PII) na exportação"
              onClick={() => {
                setIncludePii((prev) => !prev)
                setSuccessInfo(null)
              }}
              className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors cursor-pointer mt-1 ${
                includePii
                  ? 'bg-amber-500 border-amber-400'
                  : 'bg-slate-800 border-slate-700'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 rounded-full bg-white shadow-sm transition-transform ${
                  includePii ? 'translate-x-5' : 'translate-x-1'
                }`}
              />
            </button>
          </div>

          {/* 5) Prévia dinâmica antes de baixar */}
          <div className="bg-[#0a0e1a] border border-slate-800/80 rounded-xl p-4 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 font-mono">
                Prévia da Exportação
              </span>
              <span className="px-2 py-0.5 rounded-md text-[11px] font-mono font-bold bg-cyan-500/15 text-cyan-300 border border-cyan-500/30">
                {previewMeta.blocksCount} blocos &middot; {previewMeta.columnsCount} colunas
              </span>
            </div>

            <p className="text-xs text-slate-300 leading-relaxed">
              {previewMeta.blocksSummary}
            </p>

            <div className="pt-2 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <span className="text-slate-400">Arquivo gerado:</span>
              <code className="font-mono font-semibold text-cyan-300 bg-[#050811] px-2.5 py-1 rounded-lg border border-slate-800 break-all">
                {previewFilename}
              </code>
            </div>
          </div>

          {/* Mensagens de erro ou sucesso */}
          {errorMsg && (
            <div
              role="alert"
              className="flex items-center gap-2.5 px-4 py-3 rounded-xl bg-rose-500/10 border border-rose-500/35 text-xs font-semibold text-rose-300"
            >
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {successInfo && (
            <div
              role="status"
              className="flex items-start gap-2.5 px-4 py-3 rounded-xl bg-emerald-500/10 border border-emerald-500/35 text-xs font-semibold text-emerald-300"
            >
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <div>
                <p>
                  {successInfo.rowCount}{' '}
                  {successInfo.rowCount === 1 ? 'registro' : 'registros'} e{' '}
                  {successInfo.columnCount} colunas exportados com sucesso.
                </p>
                <p className="text-[11px] text-emerald-400/90 font-mono mt-0.5">
                  {successInfo.filename}
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Rodapé */}
        <div className="px-6 py-4 border-t border-slate-800/80 bg-[#0a0e1a]/90 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <p className="text-[11px] text-slate-400">
            Processado no servidor com proteção contra CSV Formula Injection.
          </p>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              disabled={isExporting}
              className="px-4 py-2 rounded-xl bg-transparent hover:bg-white/5 border border-slate-800 text-xs font-semibold text-slate-300 hover:text-white transition cursor-pointer disabled:opacity-50"
            >
              Fechar
            </button>

            <button
              type="button"
              onClick={handleExport}
              disabled={isExporting}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 disabled:opacity-60 text-white font-bold text-xs transition shadow-md shadow-cyan-950/40 cursor-pointer disabled:cursor-not-allowed"
            >
              {isExporting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Gerando arquivo...</span>
                </>
              ) : (
                <>
                  <Download className="w-4 h-4" />
                  <span>{successInfo ? 'Exportar Novamente' : 'Gerar e Baixar'}</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  )
}
