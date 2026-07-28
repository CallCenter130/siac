/**
 * Aviso no bloqueante de modo mantenimiento (F0.11). Úsalo en layouts de personal
 * (AppLayout, LoginPage) donde no se debe interrumpir el trabajo, solo informar.
 * @see docs/06-rbac-acceso-modulos.md §5.4
 */
import { useSystemStatus } from '@/core'

export function MaintenanceBanner() {
  const { status } = useSystemStatus()
  if (!status.enabled) return null

  return (
    <div className="border-b border-amber-300 bg-amber-100 px-4 py-2 text-center text-sm font-medium text-amber-950">
      Modo mantenimiento activo — {status.mensaje}
    </div>
  )
}
