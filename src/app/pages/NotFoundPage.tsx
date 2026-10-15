import { Link, useLocation } from 'react-router-dom'
import { useAuth, useIdentity } from '@/core'
import { MtpsLogo } from '@/modules/shared-ui'
import { STAFF_NAV_ITEMS, filterStaffNavItems } from '@/app/nav/staffNavItems'

/**
 * Ruta inexistente.
 * Seguridad: no listar el catálogo global de módulos.
 * Con sesión de personal registrado: solo enlaces a módulos que el perfil SÍ puede ver.
 * Sin sesión / no registrado: mensaje genérico, sin mapa de rutas internas.
 */
export function NotFoundPage() {
  const { pathname } = useLocation()
  const { identity } = useIdentity()
  const auth = useAuth()

  const staffListo =
    auth.ready &&
    auth.isAuthenticated &&
    auth.profileReady &&
    auth.isStaffRegistered &&
    auth.profile?.activo !== false

  const permitidos = staffListo
    ? filterStaffNavItems(STAFF_NAV_ITEMS, (m) => auth.canAccess(m))
    : []

  return (
    <div className="flex min-h-screen flex-col bg-mtps-mist">
      <header className="bg-mtps-navy px-6 py-4">
        <MtpsLogo className="h-12" variant="dark" />
      </header>
      <main className="mx-auto w-full max-w-xl flex-1 p-6">
        <div className="overflow-hidden rounded-lg border border-mtps-line bg-mtps-paper shadow-sm">
          <div className="border-b border-mtps-line bg-mtps-navy px-5 py-3">
            <p className="text-xs font-semibold uppercase tracking-wide text-white/80">
              {identity.acronimo || 'SIAC'} · Ruta no válida
            </p>
          </div>
          <div className="space-y-4 px-5 py-6">
            <h1 className="font-display text-xl font-bold text-mtps-navy">Página no encontrada</h1>
            <p className="text-sm leading-relaxed text-mtps-ink/90">
              La dirección{' '}
              <code className="rounded bg-mtps-mist px-1 font-mono text-[12px]">{pathname}</code> no
              existe o no está disponible.
            </p>

            {staffListo && permitidos.length > 0 ? (
              <div className="space-y-2">
                <p className="text-xs font-semibold uppercase tracking-wide text-mtps-ink/60">
                  Sus accesos
                </p>
                <ul className="space-y-1 text-sm">
                  {permitidos.map((r) => (
                    <li key={r.to}>
                      {r.openInNewTab ? (
                        <a
                          className="font-medium text-mtps-navy underline hover:text-mtps-navy-mid"
                          href={r.to}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          {r.label}
                        </a>
                      ) : (
                        <Link
                          className="font-medium text-mtps-navy underline hover:text-mtps-navy-mid"
                          to={r.to}
                        >
                          {r.label}
                        </Link>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            ) : (
              <p className="rounded border border-mtps-line bg-mtps-mist/60 px-3 py-2 text-xs leading-relaxed text-mtps-ink/80">
                {auth.isAuthenticated
                  ? 'Si necesita acceso a un módulo, solicítelo a la administración del sistema o a su jefatura.'
                  : 'Inicie sesión con su correo institucional para continuar.'}
              </p>
            )}

            <div className="pt-1">
              {auth.isAuthenticated ? (
                <Link
                  to="/"
                  className="inline-block rounded bg-mtps-navy px-4 py-2 text-sm font-semibold text-white hover:bg-mtps-navy-mid"
                >
                  Ir al inicio
                </Link>
              ) : (
                <Link
                  to="/"
                  className="inline-block rounded bg-mtps-navy px-4 py-2 text-sm font-semibold text-white hover:bg-mtps-navy-mid"
                >
                  Iniciar sesión
                </Link>
              )}
            </div>
          </div>
        </div>
      </main>
    </div>
  )
}
