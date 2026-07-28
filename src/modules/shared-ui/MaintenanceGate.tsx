/**
 * Bloqueo de pantalla completa en modo mantenimiento (F0.11). Úsalo en rutas de
 * atención ciudadana (Kiosco/TV/Ventanilla) donde no debe operarse durante el aviso.
 * @see docs/06-rbac-acceso-modulos.md §5.4
 */
import type { ReactNode } from 'react'
import { useAuth, useSystemStatus } from '@/core'
import { MaintenanceBanner } from './MaintenanceBanner'
import { MtpsLogo } from './MtpsLogo'

type MaintenanceGateProps = {
  children: ReactNode
  /** Si true, ROOT puede seguir operando la pantalla (con aviso visible) en vez de bloquearla. */
  bypassRoot?: boolean
}

export function MaintenanceGate({ children, bypassRoot }: MaintenanceGateProps) {
  const { status } = useSystemStatus()
  const auth = useAuth()

  if (!status.enabled) return <>{children}</>

  if (bypassRoot && auth.hasRole('ROOT')) {
    return (
      <div>
        <MaintenanceBanner />
        {children}
      </div>
    )
  }

  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center gap-4 rounded-lg border border-amber-200 bg-amber-50 p-10 text-center">
      <MtpsLogo className="h-14" />
      <h1 className="font-display text-xl font-bold uppercase tracking-wide text-mtps-navy">
        Sistema en mantenimiento
      </h1>
      <p className="max-w-md text-sm text-amber-950">{status.mensaje}</p>
    </div>
  )
}
