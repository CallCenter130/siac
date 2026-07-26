import { useState, type FormEvent } from 'react'
import { useAuth } from '@/core'

/**
 * Única UI visible sin sesión: nada del sistema (menú, módulos) detrás.
 */
export function LoginPage() {
  const auth = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)

  async function onPassword(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    try {
      await auth.loginWithPassword(email, password)
    } finally {
      setBusy(false)
    }
  }

  async function onGoogle() {
    setBusy(true)
    try {
      await auth.loginWithGoogle()
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-100 px-4">
      <div className="w-full max-w-sm space-y-6 rounded border border-slate-200 bg-white p-6 shadow-sm">
        <div className="text-center">
          <p className="text-2xl font-semibold text-emerald-700">SIAC</p>
          <p className="mt-1 text-sm text-slate-600">Acceso personal MTPS</p>
          <p className="mt-2 text-xs text-slate-500">Solo cuentas @mtps.gob.sv</p>
        </div>

        <button
          type="button"
          disabled={busy}
          onClick={() => void onGoogle()}
          className="w-full rounded bg-emerald-700 px-3 py-2.5 text-sm font-medium text-white hover:bg-emerald-800 disabled:opacity-50"
        >
          Continuar con Google
        </button>
        <p className="text-center text-[11px] text-slate-400">
          En el sitio publicado se abre Google en la misma pestaña (redirect).
        </p>

        <div className="relative">
          <div className="absolute inset-0 flex items-center" aria-hidden>
            <div className="w-full border-t border-slate-200" />
          </div>
          <div className="relative flex justify-center text-xs uppercase">
            <span className="bg-white px-2 text-slate-400">o</span>
          </div>
        </div>

        <form className="space-y-3" onSubmit={(e) => void onPassword(e)}>
          <label className="block text-sm">
            <span className="mb-1 block text-slate-600">Correo</span>
            <input
              type="email"
              autoComplete="username"
              required
              disabled={busy}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="usuario@mtps.gob.sv"
              className="w-full rounded border border-slate-300 px-3 py-2 text-sm"
            />
          </label>
          <label className="block text-sm">
            <span className="mb-1 block text-slate-600">Contraseña</span>
            <input
              type="password"
              autoComplete="current-password"
              required
              disabled={busy}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded border border-slate-300 px-3 py-2 text-sm"
            />
          </label>
          <button
            type="submit"
            disabled={busy}
            className="w-full rounded border border-emerald-700 px-3 py-2.5 text-sm font-medium text-emerald-800 hover:bg-emerald-50 disabled:opacity-50"
          >
            Entrar con usuario y contraseña
          </button>
        </form>

        {auth.error ? (
          <p className="rounded border border-red-200 bg-red-50 p-2 text-xs text-red-800">
            {auth.error}
            {(auth.error.includes('configuration-not-found') ||
              auth.error.includes('api-key-not-valid')) && (
              <span className="mt-1 block text-slate-600">
                Revisa Firebase Authentication (Google + Email/Password ON) y el secret{' '}
                <code>VITE_FIREBASE_API_KEY</code> del deploy.
              </span>
            )}
          </p>
        ) : null}
      </div>
    </div>
  )
}
