import { useAuth } from '@/core'
import { MaintenanceGate } from '@/modules/shared-ui'
import { EscritorioAgenteCc } from '../components/EscritorioAgenteCc'

/**
 * CallCenter canal 130 — escritorio nativo 3 columnas (sin OTP).
 * Auth: Firebase + roles AGENTE_CC / SUPERVISOR_CC / ROOT / ADMIN.
 * Gmail/DMS/SLA: F2.3–F2.4; CRM legacy como respaldo opcional.
 */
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
            Escritorio nativo: llamada · captura por tipo de servicio · historial. Sin OTP —
            acceso con cuenta institucional y rol Call Center. Gmail/DMS llegan en F2.3.
          </p>
        </header>

        {email ? (
          <EscritorioAgenteCc agenteEmail={email} />
        ) : (
          <p className="border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950">
            No se pudo resolver el correo del agente.
          </p>
        )}
      </div>
    </MaintenanceGate>
  )
}
