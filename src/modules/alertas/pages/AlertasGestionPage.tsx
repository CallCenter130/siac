import { canGestionarAlertas, useAuth } from '@/core'
import { AlertasPanel } from '@/modules/mantenimiento/components/AlertasPanel'

/** Gestión de alertas (Director → Supervisor / admin). Ver: campana para todos. */
export function AlertasGestionPage() {
  const auth = useAuth()
  const canWrite = canGestionarAlertas(auth.profile)

  return (
    <div className="space-y-4">
      <header className="border-b border-mtps-line pb-3">
        <h1 className="font-display text-2xl font-bold uppercase tracking-wide text-mtps-navy">
          Gestión de alertas
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Crear y delimitar alertas por sede, dirección y jefatura. Publicación manual con ese
          alcance; el historial de visto/atendido queda en Firestore. La visualización (campana /
          cintillo) está disponible para todo el personal.
        </p>
      </header>
      <AlertasPanel canWrite={canWrite} currentEmail={auth.user?.email || undefined} />
    </div>
  )
}
