import { useAuth, useIdentity } from '@/core'
import { MtpsLogo } from '@/modules/shared-ui'

/**
 * Google/@mtps autenticó, pero ROOT/ADMIN aún no dio de alta users/{uid} con roles.
 * No se monta AppLayout ni rutas de personal.
 */
export function StaffNotRegisteredPage() {
  const auth = useAuth()
  const { identity } = useIdentity()
  const sinDoc = !auth.profile
  const inactivo = auth.profile?.activo === false
  const sinRoles = Boolean(auth.profile && !(auth.profile.roles || []).length)

  let titulo = 'Acceso no autorizado'
  let detalle =
    'Tu cuenta de Google es válida (@mtps.gob.sv), pero no tenés módulos de personal en SIAC. Un administrador ROOT debe registrarte y asignarte Ventanilla y/o Mantenimiento.'

  if (sinDoc) {
    titulo = 'Usuario no registrado en SIAC'
    detalle =
      'Iniciaste sesión con Google, pero no hay ficha users/{uid} en el sistema. No se conceden permisos hasta que ROOT te registre. Esto no es un error de contraseña.'
  } else if (inactivo) {
    titulo = 'Usuario inactivo'
    detalle =
      'Tu perfil en SIAC está desactivado. Contactá a un administrador ROOT para reactivarlo.'
  } else if (sinRoles) {
    titulo = 'Sin módulos asignados'
    detalle =
      'Tu usuario existe en SIAC pero no tiene roles. Un administrador debe asignarte al menos VENTANILLA, ADMIN o ROOT en Mantenimiento → Usuarios.'
  } else {
    titulo = 'Sin módulos de personal'
    detalle =
      'Tu ficha existe, pero los roles actuales no abren Ventanilla ni Mantenimiento. Pedí a ROOT que te asigne un rol operativo (VENTANILLA, SUPERVISOR, ADMIN, ROOT, etc.).'
  }

  return (
    <div className="flex min-h-screen flex-col bg-mtps-mist">
      <header className="border-b border-black/20 bg-mtps-navy px-6 py-4 text-white">
        <div className="mx-auto flex max-w-lg items-center gap-3">
          <MtpsLogo className="h-12" variant="dark" />
          <div>
            <p className="font-display text-sm font-bold uppercase tracking-wide">
              {identity.acronimo || 'SIAC'}
            </p>
            <p className="text-xs text-white/70">Acceso personal</p>
          </div>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-lg flex-1 flex-col justify-center px-4 py-10">
        <div
          className="rounded-lg border-2 border-red-300 bg-red-50 px-5 py-6 text-red-950 shadow-sm"
          role="alert"
        >
          <p className="text-xs font-semibold uppercase tracking-wide text-red-800/80">
            Seguridad · registro obligatorio
          </p>
          <h1 className="mt-2 font-display text-2xl font-bold text-red-950">{titulo}</h1>
          <p className="mt-3 text-sm leading-relaxed text-red-900/90">{detalle}</p>
          <dl className="mt-4 space-y-1 rounded border border-red-200 bg-white/70 px-3 py-2 text-xs text-red-900">
            <div className="flex justify-between gap-2">
              <dt className="font-medium">Cuenta</dt>
              <dd className="truncate font-mono">{auth.user?.email || '—'}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="font-medium">UID</dt>
              <dd className="truncate font-mono text-[10px]">{auth.user?.uid || '—'}</dd>
            </div>
          </dl>
          <p className="mt-4 text-xs text-red-800/80">
            Pedí a ROOT que te agregue en <strong>Mantenimiento → Usuarios</strong> (correo, roles y
            sedes). No hace falta el UID: al iniciar sesión se vincula solo. Kiosco y TV son
            pantallas de sala; no sustituyen el alta de personal.
          </p>
          <div className="mt-5 flex flex-wrap gap-3">
            <button
              type="button"
              className="rounded bg-mtps-navy px-4 py-2 text-sm font-semibold text-white hover:bg-mtps-navy-mid"
              onClick={() => void auth.logout()}
            >
              Cerrar sesión
            </button>
            <button
              type="button"
              className="rounded border border-red-300 bg-white px-4 py-2 text-sm font-medium text-red-900 hover:bg-red-100"
              onClick={() => void auth.reloadProfile()}
            >
              Ya me registraron — reintentar
            </button>
          </div>
        </div>
      </main>
    </div>
  )
}
