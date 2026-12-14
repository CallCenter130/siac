/**
 * Evaluación trimestral del supervisor (SUP-EVA-002) — JEFE_CC / ADMIN.
 */
import { useDirectorioNombresColaboradores } from '@/core/colaboradores/useDirectorioNombresColaboradores'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useAuth, hasAnyRole } from '@/core'
import {
  DIMENSIONES_EVA_SUP,
  calcularTotalEva,
  clasificacionEva,
  guardarEvalSupervisorCc,
  listarEvalSupervisorCc,
  periodoTrimestreSv,
  type EvalSupervisorCc,
} from '@/modules/callcenter/api/evalSupervisorCc'

export function PanelEvalSupervisorCc() {
  const auth = useAuth()
  const { nombreColaborador } = useDirectorioNombresColaboradores()
  const yo = (auth.user?.email || auth.profile?.email || '').trim().toLowerCase()
  const puedeEvaluar = hasAnyRole(auth.profile?.roles, ['ROOT', 'ADMIN', 'JEFE_CC'])

  const [periodo, setPeriodo] = useState(periodoTrimestreSv)
  const [supervisorEvaluado, setSupervisorEvaluado] = useState('')
  const [scores, setScores] = useState<Record<string, number>>(() =>
    Object.fromEntries(DIMENSIONES_EVA_SUP.map((d) => [d.id, 3]))
  )
  const [fortalezas, setFortalezas] = useState('')
  const [oportunidades, setOportunidades] = useState('')
  const [compromisos, setCompromisos] = useState('')
  const [lista, setLista] = useState<EvalSupervisorCc[]>([])
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [msg, setMsg] = useState<string | null>(null)

  const total = useMemo(() => calcularTotalEva(scores), [scores])

  const cargar = useCallback(async () => {
    try {
      setLista(await listarEvalSupervisorCc({}))
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
    }
  }, [])

  useEffect(() => {
    void cargar()
  }, [cargar])

  if (!puedeEvaluar) {
    return null
  }

  const guardar = async () => {
    if (!yo) return
    setBusy(true)
    setErr(null)
    setMsg(null)
    try {
      const row = await guardarEvalSupervisorCc({
        periodo,
        supervisorEvaluado,
        evaluadorEmail: yo,
        scores,
        fortalezas,
        oportunidades,
        compromisos,
      })
      setMsg(
        `Evaluación guardada · total ${row.total} (${clasificacionEva(row.total)})`
      )
      await cargar()
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-4">
      <header>
        <h2 className="font-display text-lg font-bold uppercase tracking-wide text-mtps-navy">
          Evaluación supervisor · SUP-EVA-002
        </h2>
        <p className="text-sm text-slate-500">
          Trimestral. Escala 1–5 por dimensión ponderada. Evidencias: checklists, coaching,
          incidentes, KPI.
        </p>
      </header>

      <section className="border border-mtps-line bg-white p-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="text-sm">
            <span className="siac-field-label">Periodo</span>
            <input id="panelevalsupervisorcc-periodo" name="panelevalsupervisorcc-periodo"
              className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5"
              value={periodo}
              onChange={(e) => setPeriodo(e.target.value)}
              placeholder="2026-Q3"
            />
          </label>
          <label className="text-sm">
            <span className="siac-field-label">Email supervisor evaluado</span>
            <input id="panelevalsupervisorcc-supervisorevaluado" name="panelevalsupervisorcc-supervisorevaluado"
              type="email"
              className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5"
              value={supervisorEvaluado}
              onChange={(e) => setSupervisorEvaluado(e.target.value)}
            />
          </label>
        </div>
        <div className="mt-3 space-y-2">
          {DIMENSIONES_EVA_SUP.map((d) => (
            <label key={d.id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
              <span>
                {d.label} <span className="text-xs text-slate-500">({d.peso}%)</span>
              </span>
              <select id={`panelevalsupervisorcc-id-${d.id}`} name={`panelevalsupervisorcc-id-${d.id}`}
                className="rounded border border-slate-300 px-2 py-1"
                value={scores[d.id]}
                onChange={(e) =>
                  setScores((p) => ({ ...p, [d.id]: Number(e.target.value) }))
                }
              >
                {[1, 2, 3, 4, 5].map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </label>
          ))}
        </div>
        <p className="mt-2 text-sm font-semibold text-mtps-navy">
          Total: {total} · {clasificacionEva(total)}
        </p>
        <div className="mt-3 grid gap-2 sm:grid-cols-3">
          <label className="text-sm">
            <span className="siac-field-label">Fortalezas</span>
            <textarea id="panelevalsupervisorcc-fortalezas" name="panelevalsupervisorcc-fortalezas"
              className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5"
              rows={2}
              value={fortalezas}
              onChange={(e) => setFortalezas(e.target.value)}
            />
          </label>
          <label className="text-sm">
            <span className="siac-field-label">Oportunidades</span>
            <textarea id="panelevalsupervisorcc-oportunidades" name="panelevalsupervisorcc-oportunidades"
              className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5"
              rows={2}
              value={oportunidades}
              onChange={(e) => setOportunidades(e.target.value)}
            />
          </label>
          <label className="text-sm">
            <span className="siac-field-label">Compromisos (máx. 3)</span>
            <textarea id="panelevalsupervisorcc-compromisos" name="panelevalsupervisorcc-compromisos"
              className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5"
              rows={2}
              value={compromisos}
              onChange={(e) => setCompromisos(e.target.value)}
            />
          </label>
        </div>
        <button
          type="button"
          disabled={busy || !supervisorEvaluado.trim()}
          className="mt-3 rounded bg-mtps-navy px-3 py-1.5 text-sm font-semibold text-white disabled:opacity-50"
          onClick={() => void guardar()}
        >
          Guardar evaluación
        </button>
        {msg ? <span className="ml-2 text-sm text-emerald-800">{msg}</span> : null}
      </section>

      {err ? (
        <p className="rounded border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-900">
          {err}
        </p>
      ) : null}

      <section className="border border-mtps-line bg-white">
        <div className="border-b border-mtps-line bg-mtps-mist/50 px-3 py-2 text-xs font-semibold uppercase text-mtps-navy">
          Historial
        </div>
        {lista.length === 0 ? (
          <p className="px-3 py-4 text-sm text-slate-500">Sin evaluaciones.</p>
        ) : (
          <ul className="divide-y divide-mtps-line/60 text-sm">
            {lista.map((e) => (
              <li key={e.id} className="px-3 py-2">
                <span className="font-semibold text-mtps-navy">{e.periodo}</span> ·{' '}
                {e.supervisorEvaluado} · {e.total} ({clasificacionEva(e.total)}) · eval{' '}
                <span title={e.evaluadorEmail}>{nombreColaborador({ email: e.evaluadorEmail })}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
