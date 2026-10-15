import { useAuth, useIdentity } from '@/core'
import { MtpsLogo } from '@/modules/shared-ui'

function ShieldIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      <path d="M12 3l7 3v5c0 4.5-3 8.3-7 10-4-1.7-7-5.5-7-10V6l7-3z" strokeLinejoin="round" />
      <path d="M12 8v5" strokeLinecap="round" />
      <circle cx="12" cy="16" r="1" fill="currentColor" />
    </svg>
  )
}

/**
 * Google/@mtps autenticó, pero el perfil no está registrado, activo o con roles de personal.
 * No se monta AppLayout ni rutas de personal. Copy unificado con RequireAuth («Cuenta no habilitada»).
 */
export function StaffNotRegisteredPage() {
  const auth = useAuth()
  const { identity } = useIdentity()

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
          className="w-full overflow-hidden rounded-lg border border-mtps-line bg-mtps-paper shadow-sm"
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
            {auth.user?.email ? (
              <p className="text-xs text-mtps-ink/70">
                Cuenta: <span className="font-mono">{auth.user.email}</span>
              </p>
            ) : null}
            <div className="flex flex-wrap gap-3 pt-1">
              <button
                type="button"
                className="rounded bg-mtps-navy px-4 py-2 text-sm font-semibold text-white hover:bg-mtps-navy-mid"
                onClick={() => void auth.reloadProfile()}
              >
                Reintentar perfil
              </button>
              <button
                type="button"
                className="rounded border border-mtps-line bg-white px-4 py-2 text-sm font-medium text-mtps-navy hover:bg-mtps-mist"
                onClick={() => void auth.logout()}
              >
                Cerrar sesión
              </button>
            </div>
          </div>
        </div>
      </main>
    </div>
  )
}
