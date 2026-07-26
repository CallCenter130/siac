import { Link, Outlet } from 'react-router-dom'
import { useAuth } from '@/core'

type NavItem = {
  to: string
  label: string
  /** Si falta, siempre visible. Si hay, requiere canAccess */
  module?: 'MANTENIMIENTO' | 'VENTANILLA'
  /** TV/Kiosco siempre visibles (dispositivos) */
  always?: boolean
}

const navItems: NavItem[] = [
  { to: '/', label: 'Inicio', always: true },
  { to: '/mantenimiento', label: 'Mantenimiento', module: 'MANTENIMIENTO' },
  { to: '/kiosco', label: 'Kiosco', always: true },
  { to: '/tv', label: 'TV', always: true },
  { to: '/ventanilla', label: 'Ventanilla', module: 'VENTANILLA' },
]

export function AppLayout() {
  const auth = useAuth()

  const visible = navItems.filter((item) => {
    if (item.always) return true
    if (!auth.ready || !auth.profileReady) return item.module === undefined
    if (!auth.user) {
      // Mostrar rutas staff para que el usuario vea que existen; el guard pide login
      return true
    }
    if (item.module) return auth.canAccess(item.module)
    return true
  })

  return (
    <div className="min-h-screen flex flex-col">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-3">
          <Link to="/" className="text-lg font-semibold text-emerald-700">
            SIAC
          </Link>
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <nav className="flex flex-wrap gap-3">
              {visible.map(({ to, label }) => (
                <Link
                  key={to}
                  to={to}
                  className="text-slate-600 transition-colors hover:text-emerald-700"
                >
                  {label}
                </Link>
              ))}
            </nav>
            <span className="hidden h-4 w-px bg-slate-200 sm:block" aria-hidden />
            {!auth.ready ? (
              <span className="text-slate-400">Auth…</span>
            ) : auth.user ? (
              <div className="text-right">
                <p className="text-slate-700">{auth.user.email}</p>
                <button
                  type="button"
                  onClick={() => void auth.logout()}
                  className="text-xs text-emerald-700 hover:underline"
                >
                  Cerrar sesión
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => void auth.login()}
                className="rounded bg-emerald-700 px-2.5 py-1 text-xs text-white hover:bg-emerald-800"
              >
                Entrar MTPS
              </button>
            )}
          </div>
        </div>
        {auth.error ? (
          <p className="border-t border-red-100 bg-red-50 px-4 py-1 text-center text-xs text-red-700">
            {auth.error}
          </p>
        ) : null}
      </header>
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8">
        <Outlet />
      </main>
    </div>
  )
}
