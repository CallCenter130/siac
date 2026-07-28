import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '@/core'
import { LoginPage } from '@/app/pages/LoginPage'
import { AppLayout } from '@/app/layout/AppLayout'

/**
 * Shell del personal: sin sesión no se renderiza menú ni módulos — solo LoginPage.
 * TV/Kiosco viven fuera de esta ruta (links de dispositivo).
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

  // Evitar quedarse en rutas que no existen tras login
  if (location.pathname === '/login') {
    return <Navigate to="/" replace />
  }

  return (
    <AppLayout>
      <Outlet />
    </AppLayout>
  )
}
