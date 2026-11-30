'use client'

import { useState } from 'react'
import { MapPin } from 'lucide-react'
import Delivery_Check_Modal from './Delivery_Check_Modal'

export default function Delivery_Check_Trigger() {
  const [isOpen, setIsOpen] = useState(false)

  return (
    <>
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        className="btn-fx hover-btn-bounce w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-xs sm:text-sm rounded-xl shadow-lg shadow-cyan-500/20 cursor-pointer"
      >
        <MapPin className="w-4 h-4" />
        <span>Consultar Meu Endereço</span>
      </button>

      <Delivery_Check_Modal isOpen={isOpen} onClose={() => setIsOpen(false)} />
    </>
  )
}
