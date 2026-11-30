'use client'

import React from 'react'
import { Check } from 'lucide-react'

export type CheckoutStep = 'cart' | 'shipping' | 'payment'

interface CheckoutStepperProps {
  currentStep: CheckoutStep
  flow?: 'marketplace' | 'assisted'
}

export default function Checkout_Stepper({
  currentStep,
  flow = 'marketplace',
}: CheckoutStepperProps) {
  const stepsConfig = [
    {
      id: 'cart',
      label: flow === 'assisted' ? 'Orçamento' : 'Carrinho',
      number: 1,
    },
    {
      id: 'shipping',
      label: flow === 'assisted' ? 'Entrega & Dados' : 'Entrega',
      number: 2,
    },
    {
      id: 'payment',
      label: 'Pagamento',
      number: 3,
    },
  ]

  const getStepIndex = (step: CheckoutStep) => {
    switch (step) {
      case 'cart':
        return 0
      case 'shipping':
        return 1
      case 'payment':
        return 2
    }
  }

  const currentIndex = getStepIndex(currentStep)

  return (
    <nav aria-label="Progresso do Checkout" className="flex items-center justify-center">
      <ol className="flex items-center gap-1.5 sm:gap-3 text-[10px] sm:text-xs">
        {stepsConfig.map((step, idx) => {
          const isDone = idx < currentIndex
          const isCurrent = idx === currentIndex

          return (
            <React.Fragment key={step.id}>
              {idx > 0 && (
                <div
                  aria-hidden="true"
                  className={`h-[1.5px] w-4 sm:w-10 rounded-full transition-colors duration-300 ${
                    isDone
                      ? 'bg-cyan-500/80 shadow-[0_0_6px_rgba(34,211,238,0.4)]'
                      : 'bg-slate-800'
                  }`}
                />
              )}

              <li className="flex items-center gap-1.5 sm:gap-2">
                <div
                  className={`w-5 h-5 sm:w-6 sm:h-6 rounded-full flex items-center justify-center font-bold text-[10px] sm:text-[11px] transition-all duration-300 ${
                    isDone
                      ? 'bg-cyan-500/15 border border-cyan-500/50 text-cyan-400'
                      : isCurrent
                        ? 'bg-cyan-600 text-white ring-2 ring-cyan-400/40 shadow-[0_0_12px_rgba(34,211,238,0.5)]'
                        : 'bg-slate-900 border border-slate-800 text-slate-500'
                  }`}
                >
                  {isDone ? (
                    <Check className="w-3 h-3 stroke-[2.5]" />
                  ) : (
                    <span>{step.number}</span>
                  )}
                </div>

                <span
                  className={`font-semibold tracking-wider uppercase transition-colors duration-300 ${
                    isCurrent
                      ? 'text-cyan-400 font-bold drop-shadow-[0_0_8px_rgba(34,211,238,0.25)]'
                      : isDone
                        ? 'text-slate-300'
                        : 'text-slate-500 hidden sm:inline'
                  }`}
                >
                  {step.label}
                </span>
              </li>
            </React.Fragment>
          )
        })}
      </ol>
    </nav>
  )
}
