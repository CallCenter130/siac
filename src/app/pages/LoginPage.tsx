import { useState, type FormEvent } from 'react'
import { useAuth, useIdentity, useUiCopy } from '@/core'
import { MaintenanceBanner, MtpsLogo, RecaptchaNotice } from '@/modules/shared-ui'

/**
 * Única UI visible sin sesión: nada del sistema (menú, módulos) detrás.
 */
export function LoginPage() {
  const auth = useAuth()
  const { t } = useUiCopy()
  const { identity } = useIdentity()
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
    <div className="relative flex min-h-screen flex-col bg-mtps-mist">
      <header className="border-b border-mtps-line bg-mtps-paper">
        <div className="mx-auto flex max-w-shell items-center px-4 py-4 sm:px-6">
          <MtpsLogo className="h-12 sm:h-14" />
        </div>
      </header>
      <MaintenanceBanner />

      <main className="flex flex-1 items-center justify-center px-4 py-10 sm:py-14">
        <div className="w-full max-w-md">
          <div className="mb-8 text-center">
            <p className="font-display text-2xl font-bold uppercase tracking-wide text-mtps-navy sm:text-[1.65rem]">
              {identity.nombreOficial}
            </p>
            <p className="mt-2 text-sm font-semibold text-mtps-ink">{t('app.ministerio')}</p>
            <p className="mt-1 text-xs text-mtps-ink/70">{t('login.accesoNota')}</p>
          </div>

          <div className="rounded border border-mtps-line bg-mtps-paper p-6 sm:p-8">
            <p className="mb-5 text-center font-display text-sm font-bold uppercase tracking-wide text-mtps-navy">
              {t('login.identificate')}
            </p>

            <button
              type="button"
              disabled={busy}
              onClick={() => void onGoogle()}
              className="w-full rounded bg-mtps-navy px-3 py-2.5 text-sm font-semibold text-white transition hover:bg-mtps-navy-mid disabled:opacity-50"
            >
              Continuar con Google
            </button>
            <p className="mt-2 text-center text-[11px] text-slate-400">
              En el sitio publicado Google abre en una ventana emergente (mismo flujo que en local).
            </p>

            <div className="relative my-6">
              <div className="absolute inset-0 flex items-center" aria-hidden>
                <div className="w-full border-t border-mtps-line" />
              </div>
              <div className="relative flex justify-center text-xs uppercase">
                <span className="bg-white px-2 text-slate-400">o</span>
              </div>
            </div>

            <form className="space-y-3" onSubmit={(e) => void onPassword(e)}>
              <label className="block text-sm">
                <span className="mb-1 block text-slate-600">Correo</span>
                <input id="loginpage-email" name="loginpage-email"
                  type="email"
                  autoComplete="username"
                  required
                  disabled={busy}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="<usuario>@mtps.gob.sv"
                  className="w-full rounded border border-mtps-line px-3 py-2 text-sm outline-none ring-mtps-accent focus:ring-2"
                />
              </label>
              <label className="block text-sm">
                <span className="mb-1 block text-slate-600">Contraseña</span>
                <input id="loginpage-password" name="loginpage-password"
                  type="password"
                  autoComplete="current-password"
                  required
                  disabled={busy}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded border border-mtps-line px-3 py-2 text-sm outline-none ring-mtps-accent focus:ring-2"
                />
              </label>
              <button
                type="submit"
                disabled={busy}
                className="w-full rounded border border-mtps-navy px-3 py-2.5 text-sm font-semibold text-mtps-navy transition hover:bg-mtps-mist disabled:opacity-50"
              >
                Entrar con usuario y contraseña
              </button>
            </form>

            {auth.error ? (
              <p className="mt-4 rounded border border-red-200 bg-red-50 p-2 text-xs text-red-800">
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
      </main>

      <footer className="border-t border-mtps-line bg-mtps-paper py-4 text-center text-[11px] text-mtps-ink/70">
        <p>© {t('app.footer')}</p>
        <div className="mt-1 flex justify-center">
          <RecaptchaNotice />
        </div>
      </footer>
    </div>
  )
}
