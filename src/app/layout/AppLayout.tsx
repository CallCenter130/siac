import { useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import { AccessDeniedProvider, roleLabel, useAccessDenied, useAuth, useIdentity, useUiCopy } from '@/core'
import { MtpsLogo, RecaptchaNotice } from '@/modules/shared-ui'
import { AlertasCintillo, AlertasProvider, HeaderAlertasBell } from '@/modules/alertas'
import { STAFF_NAV_ITEMS, filterStaffNavItems } from '@/app/nav/staffNavItems'
import { BotonCapturaChat } from '@/modules/capturas'
import { loadSiacOperativo } from '@/modules/mantenimiento/api/siacOperativo'

/** URL /exec de SICAP. No hay default en el bundle: Firestore o VITE_SICAP_ASISTENCIA_URL. */
function useSicapAsistenciaUrl(): string {
  const desdeEnv = String(import.meta.env.VITE_SICAP_ASISTENCIA_URL || '').trim()
  const [url, setUrl] = useState(desdeEnv)
  useEffect(() => {
    if (desdeEnv) return
    let vivo = true
    void loadSiacOperativo()
      .then((cfg) => {
        const guardada = String(cfg.sicapAsistenciaUrl || '').trim()
        if (vivo && guardada) setUrl(guardada)
      })
      .catch(() => {})
    return () => {
      vivo = false
    }
  }, [desdeEnv])
  return url
}

type AppLayoutProps = {
  children?: React.ReactNode
}

const navClass = (isActive: boolean) =>
  `px-3 py-2 text-sm transition-colors ${
    isActive
      ? 'bg-white/15 font-semibold text-white'
      : 'text-white/75 hover:bg-white/10 hover:text-white'
  }`

/** Solo se monta con sesión válida (StaffAuthGate). */
export function AppLayout(props: AppLayoutProps) {
  return (
    <AccessDeniedProvider>
      <AppLayoutShell {...props} />
    </AccessDeniedProvider>
  )
}

function AppLayoutShell({ children }: AppLayoutProps) {
  const accesoDenegado = useAccessDenied()
  const auth = useAuth()
  const { t } = useUiCopy()
  const { identity } = useIdentity()
  const { pathname } = useLocation()
  const sicapAsistenciaUrl = useSicapAsistenciaUrl()
  /** Call Center y Supervisión (Tablero CC): ancho casi completo. */
  const anchoAmplio =
    pathname.startsWith('/callcenter') || pathname.startsWith('/supervision')
  const shellMax = anchoAmplio ? 'max-w-none' : 'max-w-shell'

  // Solo módulos del perfil — nunca el catálogo completo.
  const visible = filterStaffNavItems(STAFF_NAV_ITEMS, (m) => auth.canAccess(m))

  const logoTo =
    auth.canAccess('CALLCENTER') &&
    !auth.canAccess('MANTENIMIENTO') &&
    !auth.canAccess('VENTANILLA')
      ? '/callcenter'
      : '/'

  return (
    <AlertasProvider>
      <div className="flex min-h-screen flex-col bg-mtps-mist">
        <header className="sticky top-0 z-40 border-b border-black/20 bg-mtps-navy text-white shadow-md">
          <div
            className={`mx-auto flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 sm:px-6 ${shellMax}`}
          >
            <Link to={logoTo} className="flex min-w-0 items-center gap-3">
              <MtpsLogo className="h-12 sm:h-14" variant="dark" />
              <span className="hidden min-w-0 border-l border-white/25 pl-3 sm:block">
                <span className="block font-display text-sm font-bold uppercase leading-snug tracking-wide text-white lg:text-[0.95rem]">
                  {identity.nombreOficial}
                </span>
                <span className="mt-0.5 block text-[10px] font-medium uppercase tracking-wider text-white/70">
                  {t('app.ministerio')}
                </span>
              </span>
            </Link>

            <div className="flex items-center gap-3 sm:gap-4">
              <BotonCapturaChat />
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
                <button
                  type="button"
                  onClick={() => void auth.logout()}
                  className="text-xs text-white/70 underline-offset-2 hover:text-white hover:underline"
                >
                  Cerrar sesión
                </button>
              </div>
            </div>
          </div>
          {accesoDenegado ? null : (
          <nav className="border-t border-white/10 bg-mtps-navy-mid">
            <div
              className={`mx-auto flex flex-wrap gap-1 px-2 sm:px-4 ${shellMax}`}
            >
              {visible.map(({ to, label, openInNewTab }) =>
                openInNewTab ? (
                  <a
                    key={to}
                    href={to}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={navClass(false)}
                    title="Abre en pestaña nueva"
                  >
                    {label}
                  </a>
                ) : (
                  <NavLink
                    key={to}
                    to={to}
                    end={to === '/'}
                    className={({ isActive }) => navClass(isActive)}
                  >
                    {label}
                  </NavLink>
                )
              )}
              {sicapAsistenciaUrl ? (
                <a
                  href={sicapAsistenciaUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={navClass(false)}
                  title="Abre SICAP (operatividad) en pestaña nueva"
                >
                  Operatividad
                </a>
              ) : null}
            </div>
          </nav>
          )}
          <AlertasCintillo />
        </header>
        <main
          className={`mx-auto w-full flex-1 px-3 ${
            anchoAmplio ? 'max-w-none py-2 sm:px-4 sm:py-3' : 'max-w-shell px-4 py-6 sm:px-6 sm:py-8'
          }`}
        >
          {children ?? <Outlet />}
        </main>
        <footer className="border-t border-mtps-line bg-mtps-paper py-3 text-center text-[11px] text-mtps-ink/70">
          <p>{t('app.footer')}</p>
          <div className="mt-1 flex justify-center">
            <RecaptchaNotice />
          </div>
        </footer>
      </div>
    </AlertasProvider>
  )
}
