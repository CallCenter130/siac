import { canGestionarAlertas, canProponerMensajeCc, canPublicarAlertas, useAuth } from '@/core'
import { AlertasPanel } from '@/modules/mantenimiento/components/AlertasPanel'

/** Gestión de alertas y mensajes Call Center con acuse. */
export function AlertasGestionPage() {
  const auth = useAuth()
  const canWrite = canGestionarAlertas(auth.profile)
  const canPublicar = canPublicarAlertas(auth.profile)
  const soloProponerCc = canProponerMensajeCc(auth.profile) && !canPublicar

  return (
    <div className="space-y-4">
      <header className="border-b border-mtps-line pb-3">
        <h1 className="font-display text-2xl font-bold uppercase tracking-wide text-mtps-navy">
          Gestión de alertas
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Alertas por sede/dirección/jefatura y mensajes Call Center con confirmación de lectura.
          OWNER, ADMIN y JEFE CC publican; SUPERVISOR CC propone para aprobación. El historial queda
          en Firestore.
        </p>
      </header>
      <AlertasPanel
        canWrite={canWrite}
        canPublicar={canPublicar}
        soloProponerCc={soloProponerCc}
        currentEmail={auth.user?.email || undefined}
        currentUid={auth.profile?.uid || auth.user?.uid || undefined}
      />
    </div>
  )
}
