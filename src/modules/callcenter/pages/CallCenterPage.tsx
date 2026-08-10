import { useAuth } from '@/core'
import { MaintenanceGate } from '@/modules/shared-ui'
import { EscritorioAgenteCc } from '../components/EscritorioAgenteCc'

/** Call Center canal 130 — pantalla agente. Detalle técnico: docs/manuales/tecnicos/07-INTEGRACIONES.md */
export function CallCenterPage() {
  const auth = useAuth()
  const email = auth.user?.email || auth.profile?.email || ''

  return (
    <MaintenanceGate>
      <div className="flex flex-col gap-4">
        <header className="border border-mtps-line bg-mtps-paper px-5 py-4">
          <p className="text-xs font-semibold uppercase tracking-wider text-mtps-navy/70">
            Canal 130
          </p>
          <h1 className="mt-1 font-display text-2xl font-bold uppercase tracking-wide text-mtps-navy">
            Call Center
          </h1>
          <p className="mt-1 max-w-3xl text-sm text-mtps-ink/80">
            Atienda llamadas y correos, complete la captura según el tipo de servicio y consulte el
            historial del ciudadano.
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
    </MaintenanceGate>
  )
}
