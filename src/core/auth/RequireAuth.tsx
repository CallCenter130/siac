import type { ReactNode } from 'react'
import { useAuth } from './useAuth'
import { useReportAccessDenied } from './AccessDeniedContext'
import { SIAC_MODULE_LABELS, type SiacModuleId } from './roles'

type RequireAuthProps = {
  children: ReactNode
  module?: SiacModuleId
  roles?: string[]
}

function ShieldIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <path
        d="M12 3.25 4.75 6.5v5.1c0 4.35 2.95 8.35 7.25 9.4 4.3-1.05 7.25-5.05 7.25-9.4V6.5L12 3.25Z"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <path
        d="M12 9.5v4.25M12 16.35h.01"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
    </svg>
  )
}

function LockIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <rect
        x="5.25"
        y="10.25"
        width="13.5"
        height="9.5"
        rx="2"
        stroke="currentColor"
        strokeWidth="1.6"
      />
      <path
        d="M8.5 10.25V8.2a3.5 3.5 0 0 1 7 0v2.05"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      <circle cx="12" cy="14.75" r="1.15" fill="currentColor" />
    </svg>
  )
}

/** Roles de módulo — la sesión ya la exige StaffAuthGate. */
export function RequireAuth({ children, module, roles }: RequireAuthProps) {
  const auth = useAuth()
  const inactivo = auth.profileReady && !!auth.profile && auth.profile.activo === false
  const denegado =
    auth.profileReady &&
    !inactivo &&
    !((module ? auth.canAccess(module) : true) && (roles?.length ? auth.hasRole(...roles) : true))
  // Sin permiso o usuario inactivo: el shell oculta el men? de navegaci?n.
  useReportAccessDenied(inactivo || denegado)

  if (!auth.profileReady) {
    return (
      <div
        className="flex min-h-[40vh] items-center justify-center px-4"
        aria-busy="true"
        aria-live="polite"
      >
        <p className="text-sm text-mtps-ink/60">Verificando permisos…</p>
      </div>
    )
  }

  if (auth.profile && auth.profile.activo === false) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center px-4 py-8">
        <div
          className="w-full max-w-md overflow-hidden rounded-lg border border-mtps-line bg-mtps-paper shadow-sm"
          role="alert"
        >
          <div className="flex items-center gap-3 border-b border-mtps-line bg-mtps-navy px-5 py-3 text-white">
            <ShieldIcon className="h-6 w-6 shrink-0 text-mtps-accent" />
            <p className="text-xs font-semibold uppercase tracking-wide text-white/80">
              SIAC · Estado de cuenta
            </p>
          </div>
          <div className="space-y-3 px-5 py-6">
            <h1 className="font-display text-xl font-bold text-mtps-navy">Cuenta no habilitada</h1>
            <p className="text-sm leading-relaxed text-mtps-ink/90">
              Su usuario no está activo en SIAC o aún no ha sido registrado. Solicite a la
              administración del sistema que revise su alta y estado.
            </p>
            <p className="rounded border border-mtps-line bg-mtps-mist/60 px-3 py-2 text-xs text-mtps-ink/80">
              Si necesita acceso, escriba a la administración del sistema o a su jefatura indicando su
              correo institucional.
            </p>
            <button
              type="button"
              className="mt-1 rounded bg-mtps-navy px-4 py-2 text-sm font-semibold text-white hover:bg-mtps-navy-mid"
              onClick={() => void auth.reloadProfile()}
            >
              Reintentar perfil
            </button>
          </div>
        </div>
      </div>
    )
  }

  const okModule = module ? auth.canAccess(module) : true
  const okRoles = roles?.length ? auth.hasRole(...roles) : true

  if (!okModule || !okRoles) {
    const moduloEtiqueta = module ? SIAC_MODULE_LABELS[module] : null
    const sinPerfil = !auth.profile

    return (
      <div className="flex min-h-[50vh] items-center justify-center px-4 py-8">
        <div
          className="w-full max-w-md overflow-hidden rounded-lg border border-mtps-line bg-mtps-paper shadow-sm"
          role="alert"
        >
          <div className="flex items-center gap-3 border-b border-mtps-line bg-mtps-navy px-5 py-3 text-white">
            <LockIcon className="h-6 w-6 shrink-0 text-mtps-accent" />
            <p className="text-xs font-semibold uppercase tracking-wide text-white/80">
              SIAC · Control de acceso
            </p>
          </div>

          <div className="space-y-4 px-5 py-6">
            <div className="flex items-start gap-3">
              <span className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-mtps-danger/10 text-mtps-danger">
                <LockIcon className="h-5 w-5" />
              </span>
              <div className="min-w-0">
                <h1 className="font-display text-xl font-bold text-mtps-navy">Acceso restringido</h1>
                <p className="mt-1 text-sm leading-relaxed text-mtps-ink/90">
                  {sinPerfil
                    ? 'No hay un perfil activo asociado a su cuenta. Solicite el alta a un administrador antes de ingresar a esta sección.'
                    : moduloEtiqueta
                      ? `Su perfil no tiene permiso para el módulo «${moduloEtiqueta}».`
                      : 'Su perfil no tiene permiso para esta sección.'}
                </p>
              </div>
            </div>

            {moduloEtiqueta ? (
              <dl className="rounded border border-mtps-line bg-mtps-mist/50 px-3 py-2.5 text-xs text-mtps-ink">
                <div className="flex justify-between gap-3">
                  <dt className="font-medium text-mtps-ink/70">Módulo solicitado</dt>
                  <dd className="font-semibold text-mtps-navy">{moduloEtiqueta}</dd>
                </div>
                {auth.user?.email ? (
                  <div className="mt-1.5 flex justify-between gap-3 border-t border-mtps-line/80 pt-1.5">
                    <dt className="font-medium text-mtps-ink/70">Cuenta</dt>
                    <dd className="truncate font-mono text-[11px]">{auth.user.email}</dd>
                  </div>
                ) : null}
              </dl>
            ) : auth.user?.email ? (
              <p className="rounded border border-mtps-line bg-mtps-mist/50 px-3 py-2 text-xs text-mtps-ink/80">
                Cuenta: <span className="font-mono">{auth.user.email}</span>
              </p>
            ) : null}

            <p className="text-xs leading-relaxed text-mtps-ink/70">
              Si un administrador acaba de asignarle el módulo o los roles, actualice el perfil.
              De lo contrario, solicite la asignación en{' '}
              <strong className="text-mtps-ink">Mantenimiento → Usuarios</strong>.
            </p>

            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                className="rounded bg-mtps-navy px-4 py-2 text-sm font-semibold text-white hover:bg-mtps-navy-mid"
                onClick={() => void auth.reloadProfile()}
              >
                Reintentar perfil
              </button>
            </div>
          </div>
        </div>
      </div>
    )
  }

  return <>{children}</>
}
