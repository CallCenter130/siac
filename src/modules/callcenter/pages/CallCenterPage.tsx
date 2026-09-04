import { useAuth } from '@/core'
import { MaintenanceGate } from '@/modules/shared-ui'
import { EscritorioAgenteCc } from '../components/EscritorioAgenteCc'
import { EscritorioSplitPlantaCc } from '../components/EscritorioSplitPlantaCc'

/** Call Center canal 130 — pantalla agente. Detalle técnico: docs/manuales/tecnicos/07-INTEGRACIONES.md */
export function CallCenterPage() {
  const auth = useAuth()
  const email = auth.user?.email || auth.profile?.email || ''

  return (
    <MaintenanceGate>
      <EscritorioSplitPlantaCc>
        <div className="flex h-full min-h-0 flex-col gap-2 pr-0 lg:pr-1">
          {/* Misma altura visual (~2 líneas) que el header de la planta */}
          <header className="shrink-0 rounded border border-mtps-line bg-mtps-paper px-3 py-1 leading-tight">
            <div className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-0">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-mtps-navy/70">
                Canal 130
              </p>
              <h1 className="font-display text-base font-bold uppercase tracking-wide text-mtps-navy sm:text-lg">
                Call Center
              </h1>
            </div>
            <p className="truncate text-[11px] text-mtps-ink/75" title="Atienda llamadas y correos; Zoom SIAC ajusta 3→2→1 columnas; arrastre el divisor para el ancho.">
              Atienda llamadas/correos · Zoom SIAC (3→2→1 col.) · divisor para ancho de planta
            </p>
          </header>

          {email ? (
            <EscritorioAgenteCc agenteEmail={email} />
          ) : (
            <p className="border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950">
              No se pudo obtener su correo. Cierre sesión e ingrese de nuevo con su cuenta
              institucional.
            </p>
          )}
        </div>
      </EscritorioSplitPlantaCc>
    </MaintenanceGate>
  )
}
