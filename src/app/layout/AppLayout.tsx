import { Link, Outlet } from 'react-router-dom'
import { useAuth } from '@/core'

type NavItem = {
  to: string
  label: string
  module?: 'MANTENIMIENTO' | 'VENTANILLA'
}

const navItems: NavItem[] = [
  { to: '/', label: 'Inicio' },
  { to: '/mantenimiento', label: 'Mantenimiento', module: 'MANTENIMIENTO' },
  { to: '/ventanilla', label: 'Ventanilla', module: 'VENTANILLA' },
]

type AppLayoutProps = {
  children?: React.ReactNode
}

/** Solo se monta con sesión válida (StaffAuthGate). */
export function AppLayout({ children }: AppLayoutProps) {
  const auth = useAuth()

  const visible = navItems.filter((item) => {
    if (!item.module) return true
    return auth.canAccess(item.module)
  })

  return (
    <div className="flex min-h-screen flex-col">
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
            <div className="text-right">
              <p className="text-slate-700">{auth.user?.email}</p>
              <button
                type="button"
                onClick={() => void auth.logout()}
                className="text-xs text-emerald-700 hover:underline"
              >
                Cerrar sesión
              </button>
            </div>
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8">{children ?? <Outlet />}</main>
    </div>
  )
}
