import { Link, Outlet } from 'react-router-dom'

const navItems = [
  { to: '/', label: 'Inicio' },
  { to: '/mantenimiento', label: 'Mantenimiento' },
  { to: '/kiosco', label: 'Kiosco' },
  { to: '/tv', label: 'TV' },
  { to: '/ventanilla', label: 'Ventanilla' },
] as const

export function AppLayout() {
  return (
    <div className="min-h-screen flex flex-col">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-3">
          <Link to="/" className="text-lg font-semibold text-emerald-700">
            SIAC
          </Link>
          <nav className="flex flex-wrap gap-3 text-sm">
            {navItems.map(({ to, label }) => (
              <Link
                key={to}
                to={to}
                className="text-slate-600 hover:text-emerald-700 transition-colors"
              >
                {label}
              </Link>
            ))}
          </nav>
        </div>
      </header>
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8">
        <Outlet />
      </main>
    </div>
  )
}
