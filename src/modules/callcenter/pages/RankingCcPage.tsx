import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { useAuth } from '@/core'
import { useDirectorioNombresColaboradores } from '@/core/colaboradores/useDirectorioNombresColaboradores'
import { subscribeGestionesDiaCc } from '../api/gestionesDiaCc'
import {
  etiquetaFechaRanking,
  gestionesDiaVacio,
  rankingGestionesDia,
  type GestionesDiaCc,
} from '../lib/gestionesDiaCc'
import { diaRankingVigente, estadoAccesoRankingCc } from '../lib/rankingEmbebibleCc'

/** Cada cuánto se revisa si cambió el día (relevo a medianoche de El Salvador). */
const REVISION_DIA_MS = 30_000

function tonoCount(count: number, max: number): string {
  if (max <= 0) return 'bg-emerald-50 text-emerald-950'
  const r = count / max
  if (r >= 0.85) return 'bg-emerald-700 text-white'
  if (r >= 0.55) return 'bg-emerald-500 text-white'
  if (r >= 0.3) return 'bg-emerald-200 text-emerald-950'
  return 'bg-emerald-50 text-emerald-950'
}

function Mensaje({ titulo, texto, children }: { titulo: string; texto?: string; children?: React.ReactNode }) {
  return (
    <div className="flex h-dvh flex-col items-center justify-center gap-2 bg-white px-4 text-center">
      <p className="font-display text-sm font-bold uppercase tracking-wide text-mtps-navy">{titulo}</p>
      {texto ? <p className="max-w-xs text-xs text-slate-600">{texto}</p> : null}
      {children}
    </div>
  )
}

/** Inicio de sesión compacto para iframes angostos. Correo y contraseña no dependen de ventanas emergentes. */
function LoginCompacto() {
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
    <div className="flex h-dvh flex-col justify-center gap-3 bg-white px-4">
      <div className="text-center">
        <p className="font-display text-sm font-bold uppercase tracking-wide text-mtps-navy">
          Ranking · vivo
        </p>
        <p className="mt-1 text-xs text-slate-600">Inicie sesión para ver el ranking.</p>
      </div>
      <form className="space-y-2" onSubmit={(e) => void onPassword(e)}>
        <input
          id="rankingcc-email"
          name="rankingcc-email"
          type="email"
          autoComplete="username"
          required
          disabled={busy}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="Correo institucional"
          aria-label="Correo"
          className="w-full rounded border border-mtps-line px-2.5 py-2 text-sm outline-none focus:ring-2 focus:ring-mtps-accent"
        />
        <input
          id="rankingcc-password"
          name="rankingcc-password"
          type="password"
          autoComplete="current-password"
          required
          disabled={busy}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="Contraseña"
          aria-label="Contraseña"
          className="w-full rounded border border-mtps-line px-2.5 py-2 text-sm outline-none focus:ring-2 focus:ring-mtps-accent"
        />
        <button
          type="submit"
          disabled={busy}
          className="w-full rounded bg-mtps-navy px-3 py-2 text-sm font-semibold text-white hover:bg-mtps-navy-mid disabled:opacity-50"
        >
          Entrar
        </button>
      </form>
      <button
        type="button"
        disabled={busy}
        onClick={() => void onGoogle()}
        className="w-full rounded border border-mtps-navy px-3 py-1.5 text-xs font-semibold text-mtps-navy hover:bg-mtps-mist disabled:opacity-50"
      >
        Continuar con Google (ventana emergente)
      </button>
      {auth.error ? (
        <p className="rounded border border-red-200 bg-red-50 p-2 text-[11px] text-red-800">{auth.error}</p>
      ) : null}
    </div>
  )
}

function RankingVivo() {
  const auth = useAuth()
  const yo = (auth.user?.email || auth.profile?.email || '').trim().toLowerCase()
  const { nombreColaborador } = useDirectorioNombresColaboradores()
  const [dia, setDia] = useState(() => diaRankingVigente())
  const [ranking, setRanking] = useState<GestionesDiaCc>(() => gestionesDiaVacio(dia))
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const id = window.setInterval(() => setDia(diaRankingVigente()), REVISION_DIA_MS)
    return () => window.clearInterval(id)
  }, [])

  useEffect(() => {
    setRanking(gestionesDiaVacio(dia))
    return subscribeGestionesDiaCc(
      (doc) => {
        setRanking(doc)
        setError(null)
      },
      (e) => setError(e.message),
      dia
    )
  }, [dia])

  const filas = useMemo(() => rankingGestionesDia(ranking.porAgente), [ranking.porAgente])
  const maxCount = filas[0]?.count ?? 0

  return (
    <div className="flex h-dvh min-h-0 flex-col bg-white text-mtps-ink">
      <div className="flex items-center justify-between gap-1 border-b border-mtps-line bg-mtps-mist/50 px-2.5 py-1.5">
        <span className="text-xs font-semibold uppercase tracking-wide text-mtps-navy">Ranking · vivo</span>
        <span className="text-[11px] text-slate-500">{etiquetaFechaRanking(dia)}</span>
      </div>
      <div className="flex items-center justify-between gap-2 bg-mtps-navy px-2.5 py-2 text-white">
        <p className="text-xs font-semibold uppercase tracking-wide">Hoy</p>
        <p className="text-2xl font-bold tabular-nums leading-none" aria-live="polite">
          {ranking.total}
        </p>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        {error ? (
          <p className="bg-red-50 px-2.5 py-2 text-sm text-red-900" role="alert">
            Sin conexión con SIAC: {error}
          </p>
        ) : filas.length === 0 ? (
          <p className="px-2.5 py-4 text-sm text-slate-500">Sin gestiones hoy.</p>
        ) : (
          <table className="w-full text-left text-[15px] leading-snug">
            <thead className="sticky top-0 bg-white text-[11px] font-semibold uppercase tracking-wide text-mtps-navy/65">
              <tr className="border-b border-mtps-line">
                <th className="w-7 px-2 py-2">#</th>
                <th className="px-2 py-2">Colaborador</th>
                <th className="w-12 px-2 py-2 text-right">Gest.</th>
              </tr>
            </thead>
            <tbody>
              {filas.map((row, i) => {
                const nombre = nombreColaborador({ email: row.email, nombreGuardado: row.nombre })
                return (
                  <tr
                    key={row.email}
                    className={`border-b border-mtps-line/60 ${row.email === yo ? 'bg-sky-50 font-semibold' : ''}`}
                    title={nombre}
                  >
                    <td className="px-2 py-2 tabular-nums text-slate-500">{i + 1}</td>
                    <td className="max-w-0 truncate px-2 py-2 font-medium text-mtps-navy">{nombre}</td>
                    <td className="px-2 py-2 text-right">
                      <span
                        className={`inline-block min-w-[2rem] rounded px-1.5 py-0.5 text-center text-sm font-bold tabular-nums ${tonoCount(
                          row.count,
                          maxCount
                        )}`}
                      >
                        {row.count}
                      </span>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
      </div>
      <div className="flex items-center justify-between border-t border-mtps-line px-2.5 py-1 text-[10px] text-slate-400">
        <span className="truncate">{yo}</span>
        <button type="button" className="underline hover:text-slate-600" onClick={() => void auth.logout()}>
          Cerrar sesión
        </button>
      </div>
    </div>
  )
}

/**
 * /ranking-cc — «Ranking · vivo» a pantalla completa para incrustar (iframe) en la pantalla de pared.
 * Nunca es público: exige sesión SIAC y rol (ver rankingEmbebibleCc.ts). Solo lee la consulta
 * de gestiones del día que el Tablero híbrido ya usa; no escribe nada.
 */
export function RankingCcPage() {
  const auth = useAuth()
  const estado = estadoAccesoRankingCc({
    ready: auth.ready,
    profileReady: auth.profileReady,
    isAuthenticated: auth.isAuthenticated,
    isStaffRegistered: auth.isStaffRegistered,
    roles: auth.profile?.roles,
  })

  if (estado === 'cargando') {
    return <Mensaje titulo="Cargando ranking…" />
  }
  if (estado === 'sin_sesion') return <LoginCompacto />
  if (estado === 'sin_registro') {
    return (
      <Mensaje
        titulo="Cuenta sin registro en SIAC"
        texto="La cuenta no está activa en SIAC. Pida a Mantenimiento que la registre."
      >
        <button type="button" className="text-xs underline" onClick={() => void auth.logout()}>
          Cerrar sesión
        </button>
      </Mensaje>
    )
  }
  if (estado === 'sin_permiso') {
    return (
      <Mensaje
        titulo="Acceso denegado"
        texto="Su rol no puede ver este ranking. Se requiere agente CC, supervisión, jefatura, administración o ROOT."
      >
        <button type="button" className="text-xs underline" onClick={() => void auth.logout()}>
          Cerrar sesión
        </button>
      </Mensaje>
    )
  }
  return <RankingVivo />
}
