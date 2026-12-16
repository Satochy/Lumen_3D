'use client'

import React from 'react'
import { Moon, Sun } from 'lucide-react'
import {
  useAdminTheme,
  type ThemeTransitionOrigin,
} from '@/components/admin/Admin_Theme_Provider'

export interface AdminThemeToggleProps {
  compact?: boolean
}

function getClickOrigin(event: React.MouseEvent<HTMLButtonElement>): ThemeTransitionOrigin {
  if (event.clientX > 0 || event.clientY > 0) {
    return { x: event.clientX, y: event.clientY }
  }
  const rect = event.currentTarget.getBoundingClientRect()
  return {
    x: rect.left + rect.width / 2,
    y: rect.top + rect.height / 2,
  }
}

export default function Admin_Theme_Toggle({ compact = false }: AdminThemeToggleProps) {
  const { theme, setTheme, toggleTheme, mounted } = useAdminTheme()

  // Antes da hidratação mantém estado neutro compatível com o SSR ('dark')
  const isLight = mounted && theme === 'light'
  const ariaLabel = isLight
    ? 'Alternar painel administrativo para o modo escuro'
    : 'Alternar painel administrativo para o modo claro'

  if (compact) {
    return (
      <button
        type="button"
        onClick={(e) => toggleTheme(getClickOrigin(e))}
        disabled={!mounted}
        aria-label={ariaLabel}
        aria-pressed={isLight}
        title={isLight ? 'Alternar para Modo Escuro' : 'Alternar para Modo Claro'}
        className={`w-10 h-10 flex items-center justify-center rounded-xl border transition-all duration-200 cursor-pointer disabled:opacity-60 group ${
          isLight
            ? 'bg-cyan-500/15 hover:bg-cyan-500/25 border-cyan-500/35 text-cyan-300 shadow-sm'
            : 'bg-amber-500/10 hover:bg-amber-500/20 border-amber-500/30 text-amber-400 shadow-sm'
        }`}
      >
        {isLight ? (
          <Moon className="w-4 h-4 shrink-0 transition-transform duration-300 group-hover:-rotate-12" />
        ) : (
          <Sun className="w-4 h-4 shrink-0 transition-transform duration-300 group-hover:rotate-45" />
        )}
      </button>
    )
  }

  return (
    <div
      role="group"
      aria-label="Seletor de tema do painel administrativo"
      className="relative grid grid-cols-2 p-1 rounded-xl bg-[#050811] border border-slate-800/80 shadow-inner"
    >
      {/* Pílula ativa deslizante */}
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute top-1 bottom-1 left-1 w-[calc(50%-4px)] rounded-lg border transition-all duration-300 ease-out ${
          isLight
            ? 'translate-x-full bg-amber-500/15 border-amber-500/40 shadow-sm'
            : 'translate-x-0 bg-cyan-500/15 border-cyan-500/35 shadow-sm'
        }`}
      />

      <button
        type="button"
        onClick={(e) => setTheme('dark', getClickOrigin(e))}
        disabled={!mounted}
        aria-pressed={!isLight}
        aria-label="Ativar modo escuro"
        className={`relative z-10 flex items-center justify-center gap-1.5 py-1.5 px-2.5 rounded-lg text-[11px] font-bold transition-colors duration-200 cursor-pointer disabled:opacity-60 ${
          !isLight ? 'text-cyan-200' : 'text-slate-400 hover:text-slate-200'
        }`}
      >
        <Moon
          className={`w-3.5 h-3.5 shrink-0 transition-transform duration-300 ${
            !isLight ? 'text-cyan-400 scale-105' : 'text-slate-500'
          }`}
        />
        <span>Escuro</span>
      </button>

      <button
        type="button"
        onClick={(e) => setTheme('light', getClickOrigin(e))}
        disabled={!mounted}
        aria-pressed={isLight}
        aria-label="Ativar modo claro"
        className={`relative z-10 flex items-center justify-center gap-1.5 py-1.5 px-2.5 rounded-lg text-[11px] font-bold transition-colors duration-200 cursor-pointer disabled:opacity-60 ${
          isLight ? 'text-amber-300' : 'text-slate-400 hover:text-slate-200'
        }`}
      >
        <Sun
          className={`w-3.5 h-3.5 shrink-0 transition-transform duration-300 ${
            isLight ? 'text-amber-400 rotate-45 scale-105' : 'text-slate-500'
          }`}
        />
        <span>Claro</span>
      </button>
    </div>
  )
}
