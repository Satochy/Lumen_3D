'use client'

import { FileText } from 'lucide-react'

interface TermsOfUseTriggerProps {
  onClick: () => void
  label?: string
  showIcon?: boolean
  className?: string
}

export default function Terms_Of_Use_Trigger({
  onClick,
  label = 'Ler Termos de Uso',
  showIcon = true,
  className = '',
}: TermsOfUseTriggerProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex items-center gap-1.5 text-xs font-semibold text-cyan-400 hover:text-cyan-300 hover:underline transition cursor-pointer ${className}`.trim()}
    >
      {showIcon && <FileText className="w-3.5 h-3.5 shrink-0" />}
      <span>{label}</span>
    </button>
  )
}
