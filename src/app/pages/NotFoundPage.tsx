import { Link, useLocation } from 'react-router-dom'
import { useIdentity } from '@/core'
import { MtpsLogo } from '@/modules/shared-ui'

const RUTAS = [
  { to: '/', label: 'Inicio (personal)' },
  { to: '/manuales', label: 'Manuales' },
  { to: '/kiosco', label: 'Kiosco — toma de turno' },
  { to: '/tv', label: 'TV — pantalla de sala' },
  { to: '/normativa', label: 'Normativa — corpus, buscador y calculadora (correo autorizado)' },
  { to: '/calculadora', label: 'Calculadora Laboral (correo autorizado)' },
  { to: '/buscador', label: 'Buscador normativa (correo autorizado)' },
  { to: '/ventanilla', label: 'Ventanilla — atención' },
  { to: '/callcenter', label: 'Call Center — canal 130' },
  { to: '/mantenimiento', label: 'Mantenimiento' },
]

/**
 * Ruta inexistente. Antes de esto un enlace mal escrito (`/kiosko`) dejaba la pantalla en
 * blanco sin más pista que un aviso en la consola — inservible en un kiosco o una TV de sala.
 */
export function NotFoundPage() {
  const { pathname } = useLocation()
  const { identity } = useIdentity()

  return (
    <div className="flex min-h-screen flex-col bg-mtps-mist">
      <header className="bg-mtps-navy px-6 py-4">
        <MtpsLogo className="h-12" variant="dark" />
      </header>
      <main className="mx-auto w-full max-w-xl flex-1 p-6">
        <div className="siac-form-panel">
          <h1 className="siac-section-title">Página no encontrada</h1>
          <p className="text-sm text-slate-600">
            La dirección <code className="rounded bg-mtps-mist px-1">{pathname}</code> no existe en{' '}
            {identity.acronimo || 'SIAC'}. Revisa la escritura o entra por una de estas:
          </p>
          <ul className="space-y-1 text-sm">
            {RUTAS.map((r) => (
              <li key={r.to}>
                <Link className="text-mtps-navy underline hover:text-mtps-navy-mid" to={r.to}>
                  {r.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </main>
    </div>
  )
}
