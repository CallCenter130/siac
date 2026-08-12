import { Link } from 'react-router-dom'
import { RequireAuth, roleLabel, useAuth, useIdentity } from '@/core'
import { LoginPage } from '@/app/pages/LoginPage'
import { StaffNotRegisteredPage } from '@/app/pages/StaffNotRegisteredPage'
import { StaffFichaGate } from '@/app/layout/StaffFichaGate'
import { MaintenanceGate, MtpsLogo } from '@/modules/shared-ui'
import { AlertasCintillo, AlertasProvider, HeaderAlertasBell } from '@/modules/alertas'
import { CalculadoraLaboralSection } from '@/modules/normativa/components/CalculadoraLaboralSection'

/**
 * Ruta dedicada `/calculadora` (estilo `/tv`):
 * - Sin menú SIAC completo
 * - Exige correo institucional autorizado + módulo NORMATIVA
 * - No abre ni consume buzones Gmail/Workspace
 */
export function CalculadoraPage() {
  const auth = useAuth()
  const { identity } = useIdentity()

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

  if (!auth.isStaffRegistered) {
    return <StaffNotRegisteredPage />
  }

  return (
    <StaffFichaGate>
      <AlertasProvider>
        <div className="flex min-h-screen flex-col bg-mtps-mist">
          <header className="border-b border-black/20 bg-mtps-navy text-white shadow-md">
            <div className="mx-auto flex max-w-shell flex-wrap items-center justify-between gap-3 px-4 py-2.5 sm:px-6">
              <Link to="/" className="flex min-w-0 items-center gap-3">
                <MtpsLogo className="h-10 sm:h-12" variant="dark" />
                <span className="hidden min-w-0 border-l border-white/25 pl-3 sm:block">
                  <span className="block font-display text-sm font-bold uppercase tracking-wide text-white">
                    {identity.nombreOficial}
                  </span>
                  <span className="mt-0.5 block text-[10px] font-medium uppercase tracking-wider text-white/70">
                    Calculadora Laboral · acceso autorizado
                  </span>
                </span>
              </Link>
              <div className="flex items-center gap-3 sm:gap-4">
                <HeaderAlertasBell />
                <div className="text-right text-sm">
                  <p className="max-w-[16rem] truncate text-white/95 sm:max-w-none">
                    {auth.user?.email}
                  </p>
                  {auth.profile?.roles?.length ? (
                    <p className="text-xs text-white/70">
                      Roles: {auth.profile.roles.map(roleLabel).join(', ')}
                    </p>
                  ) : null}
                  <div className="mt-0.5 flex flex-wrap justify-end gap-3 text-xs">
                    <Link
                      to="/normativa"
                      className="text-white/70 underline-offset-2 hover:text-white hover:underline"
                    >
                      Abrir en Normativa
                    </Link>
                    <button
                      type="button"
                      onClick={() => void auth.logout()}
                      className="text-white/70 underline-offset-2 hover:text-white hover:underline"
                    >
                      Cerrar sesión
                    </button>
                  </div>
                </div>
              </div>
            </div>
            <AlertasCintillo />
          </header>
          <main className="mx-auto w-full max-w-shell flex-1 px-4 py-3 sm:px-6 sm:py-4">
            <RequireAuth module="NORMATIVA">
              <MaintenanceGate>
                <CalculadoraLaboralSection />
              </MaintenanceGate>
            </RequireAuth>
          </main>
        </div>
      </AlertasProvider>
    </StaffFichaGate>
  )
}
