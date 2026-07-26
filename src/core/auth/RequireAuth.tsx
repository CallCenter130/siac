import type { ReactNode } from 'react'
import { useAuth } from './AuthProvider'
import type { SiacModuleId } from './roles'

type RequireAuthProps = {
  children: ReactNode
  module?: SiacModuleId
  roles?: string[]
}

export function RequireAuth({ children, module, roles }: RequireAuthProps) {
  const auth = useAuth()

  if (!auth.ready || !auth.profileReady) {
    return <p className="text-sm text-slate-500">Verificando acceso…</p>
  }

  if (!auth.user) {
    return (
      <div className="space-y-3 rounded border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
        <p className="font-medium">Se requiere iniciar sesión con Google @mtps.gob.sv</p>
        <button
          type="button"
          className="rounded bg-emerald-700 px-3 py-1.5 text-white hover:bg-emerald-800"
          onClick={() => void auth.login()}
        >
          Entrar con Google MTPS
        </button>
        {auth.error ? <p className="text-xs text-red-600">{auth.error}</p> : null}
      </div>
    )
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
