import { useRef } from 'react'
import { MaintenanceGate } from '@/modules/shared-ui'
import { CalculadoraLaboralSection } from '../components/CalculadoraLaboralSection'
import { CodigoTrabajoPanel } from '../components/CodigoTrabajoPanel'
import { CrecerJuntosPanel } from '../components/CrecerJuntosPanel'
import { LgprltPanel } from '../components/LgprltPanel'
import { MarcoInstitucionalPanel } from '../components/MarcoInstitucionalPanel'
import { RenunciasPanel } from '../components/RenunciasPanel'
import { ServicioCivilPanel } from '../components/ServicioCivilPanel'
import { BuscadorNormativaPanel } from '../components/BuscadorNormativaPanel'
import { VolverNormativa } from '../components/VolverNormativa'
import {
  SECCIONES_NORMATIVA,
  etiquetaFuenteRuta,
  etiquetaSeccion,
  type SeccionNormativa,
} from '../lib/normativaNav'
import { useNormativaSearch } from '../lib/useNormativaSearch'

const tabClass = (on: boolean) =>
  `px-3 py-1.5 text-[15.5px] ${
    on ? 'border-b-2 border-black font-bold text-black' : 'text-black hover:underline'
  }`

export function NormativaPage() {
  const { seccion, fuente, abrirSeccion } = useNormativaSearch()
  const scrollRef = useRef<HTMLDivElement>(null)

  function irASeccion(id: SeccionNormativa, replace = false) {
    abrirSeccion(id, { replace })
    requestAnimationFrame(() => {
      const el = scrollRef.current
      if (el) el.scrollTop = 0
      window.scrollTo(0, 0)
    })
  }

  const crumbs = seccion
    ? [etiquetaSeccion(seccion), etiquetaFuenteRuta(fuente)].filter(Boolean)
    : []

  return (
    <MaintenanceGate>
      <div className="flex min-h-0 flex-1 flex-col text-[15.5px] text-black">
        {seccion ? (
          <div className="shrink-0 space-y-2 border-b border-mtps-line bg-mtps-mist pb-1">
            <div className="pt-1">
              <VolverNormativa crumbs={crumbs} />
            </div>
            <nav aria-label="Secciones de Normativa">
              {SECCIONES_NORMATIVA.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => irASeccion(item.id, true)}
                  className={tabClass(seccion === item.id)}
                >
                  {item.tab}
                </button>
              ))}
            </nav>
          </div>
        ) : (
          <header className="shrink-0 border-b border-mtps-line bg-mtps-mist pb-2 pt-1">
            <p className="text-[11.5px] font-semibold uppercase tracking-wider text-black">Normativa</p>
            <h1 className="font-display text-[19.5px] font-bold text-black">Menú de normativas</h1>
            <p className="mt-0.5 text-[13.5px] text-black">
              Elija un corpus, el buscador o la calculadora. Use «Volver a Normativa» o el botón Atrás
              del navegador para regresar a este menú.
            </p>
          </header>
        )}

        <div
          ref={scrollRef}
          data-normativa-scroll
          className="min-h-0 flex-1 space-y-2 overflow-y-auto pt-2"
        >
          {!seccion ? (
            <ul className="grid gap-2 sm:grid-cols-2">
              {SECCIONES_NORMATIVA.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => irASeccion(item.id)}
                    className="block w-full border border-mtps-line bg-white px-4 py-3 text-left hover:border-mtps-navy/40 hover:bg-mtps-mist"
                  >
                    <span className="block font-display text-[16.5px] font-bold text-mtps-navy">
                      {item.titulo}
                    </span>
                    <span className="mt-0.5 block text-[13.5px] text-black">{item.sub}</span>
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
          {seccion === 'buscador' ? <BuscadorNormativaPanel syncUrl /> : null}
          {seccion === 'codigo' ? <CodigoTrabajoPanel /> : null}
          {seccion === 'lgprlt' ? <LgprltPanel /> : null}
          {seccion === 'crecer' ? <CrecerJuntosPanel /> : null}
          {seccion === 'renuncias' ? <RenunciasPanel /> : null}
          {seccion === 'lsc' ? <ServicioCivilPanel /> : null}
          {seccion === 'institucional' ? <MarcoInstitucionalPanel /> : null}
          {seccion === 'calculadora' ? <CalculadoraLaboralSection /> : null}
        </div>
      </div>
    </MaintenanceGate>
  )
}
