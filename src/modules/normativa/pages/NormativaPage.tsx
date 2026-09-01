import { useState } from 'react'
import { MaintenanceGate } from '@/modules/shared-ui'
import { CalculadoraLaboralSection } from '../components/CalculadoraLaboralSection'
import { CodigoTrabajoPanel } from '../components/CodigoTrabajoPanel'
import { CrecerJuntosPanel } from '../components/CrecerJuntosPanel'
import { LgprltPanel } from '../components/LgprltPanel'
import { MarcoInstitucionalPanel } from '../components/MarcoInstitucionalPanel'
import { RenunciasPanel } from '../components/RenunciasPanel'
import { ServicioCivilPanel } from '../components/ServicioCivilPanel'
import { BuscadorNormativaPanel } from '../components/BuscadorNormativaPanel'

type SeccionNormativa =
  | 'codigo'
  | 'lgprlt'
  | 'crecer'
  | 'renuncias'
  | 'lsc'
  | 'institucional'
  | 'buscador'
  | 'calculadora'

const tabClass = (on: boolean) =>
  `px-3 py-1.5 text-[15.5px] ${
    on ? 'border-b-2 border-black font-bold text-black' : 'text-black hover:underline'
  }`

export function NormativaPage() {
  const [seccion, setSeccion] = useState<SeccionNormativa>('buscador')

  return (
    <MaintenanceGate>
      <div className="-mt-2 space-y-2 text-[15.5px] text-black sm:-mt-3">
        <nav
          className="siac-sticky-subnav flex flex-wrap gap-1 border-b border-mtps-line"
          aria-label="Secciones de Normativa"
        >
          <button type="button" onClick={() => setSeccion('buscador')} className={tabClass(seccion === 'buscador')}>
            Buscador
          </button>
          <button type="button" onClick={() => setSeccion('codigo')} className={tabClass(seccion === 'codigo')}>
            Código
          </button>
          <button type="button" onClick={() => setSeccion('lgprlt')} className={tabClass(seccion === 'lgprlt')}>
            LGPRLT
          </button>
          <button type="button" onClick={() => setSeccion('crecer')} className={tabClass(seccion === 'crecer')}>
            Crecer Juntos
          </button>
          <button type="button" onClick={() => setSeccion('renuncias')} className={tabClass(seccion === 'renuncias')}>
            Renuncias
          </button>
          <button type="button" onClick={() => setSeccion('lsc')} className={tabClass(seccion === 'lsc')}>
            Servicio Civil
          </button>
          <button
            type="button"
            onClick={() => setSeccion('institucional')}
            className={tabClass(seccion === 'institucional')}
          >
            Institucional
          </button>
          <button
            type="button"
            onClick={() => setSeccion('calculadora')}
            className={tabClass(seccion === 'calculadora')}
          >
            Calculadora Laboral
          </button>
        </nav>

        {seccion === 'buscador' ? <BuscadorNormativaPanel /> : null}
        {seccion === 'codigo' ? <CodigoTrabajoPanel /> : null}
        {seccion === 'lgprlt' ? <LgprltPanel /> : null}
        {seccion === 'crecer' ? <CrecerJuntosPanel /> : null}
        {seccion === 'renuncias' ? <RenunciasPanel /> : null}
        {seccion === 'lsc' ? <ServicioCivilPanel /> : null}
        {seccion === 'institucional' ? <MarcoInstitucionalPanel /> : null}
        {seccion === 'calculadora' ? <CalculadoraLaboralSection /> : null}
      </div>
    </MaintenanceGate>
  )
}
