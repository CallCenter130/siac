import type { ReactNode } from 'react'
import { useAuth } from './AuthProvider'
import type { SiacModuleId } from './roles'

type RequireAuthProps = {
  children: ReactNode
  module?: SiacModuleId
  roles?: string[]
}

/** Roles de módulo — la sesión ya la exige StaffAuthGate. */
export function RequireAuth({ children, module, roles }: RequireAuthProps) {
  const auth = useAuth()

  if (!auth.profileReady) {
    return <p className="text-sm text-slate-500">Verificando permisos…</p>
  }

  if (auth.profile && auth.profile.activo === false) {
    return (
      <div className="rounded border border-slate-200 bg-slate-50 p-4 text-sm text-slate-700">
        Usuario inactivo. Contacta a ROOT.
      </div>
    )
  }

  const okModule = module ? auth.canAccess(module) : true
  const okRoles = roles?.length ? auth.hasRole(...roles) : true

  if (!okModule || !okRoles) {
    return (
      <div className="space-y-2 rounded border border-red-200 bg-red-50 p-4 text-sm text-red-900">
        <p className="font-medium">Acceso denegado</p>
        <p>
          Tu perfil no tiene permiso para esta sección.
          {auth.profile
            ? ` Roles: ${(auth.profile.roles || []).join(', ') || '(ninguno)'}.`
            : ' Falta documento users/{uid} — pide alta a ROOT o ejecuta seed:root.'}
        </p>
        <button
          type="button"
          className="text-emerald-800 underline"
          onClick={() => void auth.reloadProfile()}
        >
          Reintentar perfil
        </button>
      </div>
    )
  }

  return <>{children}</>
}
