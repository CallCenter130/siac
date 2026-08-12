import { useState } from 'react'
import { MaintenanceGate } from '@/modules/shared-ui'
import { CalculadoraLaboralSection } from '../components/CalculadoraLaboralSection'

export function NormativaPage() {
  const [seccion, setSeccion] = useState<'calculadora'>('calculadora')

  return (
    <MaintenanceGate>
      <div className="-mt-2 space-y-2 sm:-mt-3">
        <nav
          className="siac-sticky-subnav flex flex-wrap gap-1 border-b border-mtps-line"
          aria-label="Secciones de Normativa"
        >
          <button
            type="button"
            onClick={() => setSeccion('calculadora')}
            className={`px-3 py-1.5 text-sm ${
              seccion === 'calculadora'
                ? 'border-b-2 border-mtps-navy font-bold text-mtps-navy'
                : 'text-slate-600 hover:text-mtps-navy'
            }`}
          >
            Calculadora Laboral
          </button>
        </nav>

        {seccion === 'calculadora' ? <CalculadoraLaboralSection /> : null}
      </div>
    </MaintenanceGate>
  )
}
