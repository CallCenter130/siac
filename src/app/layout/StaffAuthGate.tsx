import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '@/core'
import { LoginPage } from '@/app/pages/LoginPage'
import { StaffNotRegisteredPage } from '@/app/pages/StaffNotRegisteredPage'
import { AppLayout } from '@/app/layout/AppLayout'
import { StaffFichaGate } from '@/app/layout/StaffFichaGate'

/**
 * Shell del personal:
 * 1) Sin Auth Google/@mtps → Login
 * 2) Auth OK pero sin ficha users/{uid} activa con roles de módulo → alerta, sin AppLayout
 * 3) Registrado → ficha personal (si aplica) → AppLayout + rutas
 *
 * TV/Kiosco viven FUERA de esta ruta (no usan este gate).
 */
export function StaffAuthGate() {
  const auth = useAuth()
  const location = useLocation()

  if (!auth.ready) {
    return (
      <div
        className="flex min-h-screen items-center justify-center bg-mtps-mist text-sm text-slate-500"
        aria-busy="true"
      >
        Cargando SIAC…
      </div>
    )
  }

  if (!auth.isAuthenticated) {
    return <LoginPage />
  }

  if (!auth.profileReady) {
    return (
      <div
        className="flex min-h-screen items-center justify-center bg-mtps-mist text-sm text-slate-500"
        aria-busy="true"
      >
        Verificando registro en SIAC…
      </div>
    )
  }

  // Auth ≠ autorización: hace falta users/{uid} activo con rol de módulo.
  if (!auth.isStaffRegistered) {
    return <StaffNotRegisteredPage />
  }

  if (location.pathname === '/login') {
    return <Navigate to="/" replace />
  }

  return (
    <StaffFichaGate>
      <AppLayout>
        <Outlet />
      </AppLayout>
    </StaffFichaGate>
  )
}
