import { useEffect, useMemo, useRef, useState } from 'react'
import { subscribeGestionesDiaCc } from '@/modules/callcenter/api/gestionesDiaCc'
import {
  MAX_LLAMADA_ABIERTA_MS,
  cerrarLlamadaDiaCc,
  esLlamadaAbiertaStale,
  fechaSvHoy,
  subscribeLlamadasAbiertasEquipoCc,
  type LlamadaDiaCc,
} from '@/modules/callcenter/api/llamadasDiaCc'
import {
  gestionesDiaVacio,
  rankingGestionesDia,
  type GestionesDiaCc,
} from '@/modules/callcenter/lib/gestionesDiaCc'

function fmtElapsed(startedAt: string, nowMs: number): string {
  const t = Date.parse(startedAt)
  if (!Number.isFinite(t) || t <= 0) return '—'
  const seg = Math.max(0, Math.floor((nowMs - t) / 1000))
  const m = Math.floor(seg / 60)
  const s = seg % 60
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

/** Una fila por agente: la abierta más reciente. */
function dedupePorAgente(rows: LlamadaDiaCc[]): LlamadaDiaCc[] {
  const map = new Map<string, LlamadaDiaCc>()
  for (const l of rows) {
    const key = l.agenteEmail.trim().toLowerCase()
    if (!key) continue
    const prev = map.get(key)
    if (!prev || l.startedAt > prev.startedAt) map.set(key, l)
  }
  return Array.from(map.values()).sort((a, b) => (a.startedAt < b.startedAt ? 1 : -1))
}

/**
 * Supervisión CC — quién tiene llamada abierta hoy + ranking gestiones.
 * Cierra fantasmas (>45 min) al cargar; UI deduplica por agente.
 */
export function PanelAgentesActivosCc() {
  const hoy = fechaSvHoy()
  const [ranking, setRanking] = useState<GestionesDiaCc>(() => gestionesDiaVacio(hoy))
  const [abiertasRaw, setAbiertasRaw] = useState<LlamadaDiaCc[]>([])
  const [err, setErr] = useState<string | null>(null)
  const [msg, setMsg] = useState<string | null>(null)
  const [nowMs, setNowMs] = useState(() => Date.now())
  const [cerrando, setCerrando] = useState(false)
  const autoCierreHecho = useRef(false)

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 2000)
    return () => window.clearInterval(id)
  }, [])

  useEffect(() => {
    return subscribeGestionesDiaCc(
      (doc) => {
        setRanking(doc)
        setErr(null)
      },
      (e) => setErr(e.message),
      hoy
    )
  }, [hoy])

  useEffect(() => {
    return subscribeLlamadasAbiertasEquipoCc(
      (rows) => {
        setAbiertasRaw(rows)
        setErr(null)
      },
      (e) => setErr(e.message),
      hoy
    )
  }, [hoy])

  const { activas, fantasmas, duplicadas } = useMemo(() => {
    const activasAll: LlamadaDiaCc[] = []
    const fantasmas: LlamadaDiaCc[] = []
    for (const l of abiertasRaw) {
      if (esLlamadaAbiertaStale(l.startedAt, nowMs)) fantasmas.push(l)
      else activasAll.push(l)
    }
    const activas = dedupePorAgente(activasAll)
    const duplicadas = Math.max(0, activasAll.length - activas.length)
    return { activas, fantasmas, duplicadas }
  }, [abiertasRaw, nowMs])

  // Auto-cierre de fantasmas al abrir el panel (una vez por sesión de datos).
  useEffect(() => {
    if (autoCierreHecho.current || fantasmas.length === 0) return
    autoCierreHecho.current = true
    let cancelled = false
    void (async () => {
      let n = 0
      for (const l of fantasmas) {
        try {
          await cerrarLlamadaDiaCc({ llamadaId: l.id, atendidaUi: false })
          n += 1
        } catch {
          /* permiso o carrera */
        }
      }
      if (!cancelled && n > 0) {
        setMsg(`Se cerraron ${n} llamada(s) fantasma (>${MAX_LLAMADA_ABIERTA_MS / 60000} min).`)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [fantasmas])

  const cerrarFantasmasManual = async () => {
    setCerrando(true)
    setErr(null)
    try {
      let n = 0
      for (const l of fantasmas) {
        await cerrarLlamadaDiaCc({ llamadaId: l.id, atendidaUi: false })
        n += 1
      }
      setMsg(n > 0 ? `Cerradas ${n} fantasma(s).` : 'No había fantasmas que cerrar.')
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
    } finally {
      setCerrando(false)
    }
  }

  const enLlamadaEmails = useMemo(
    () => new Set(activas.map((l) => l.agenteEmail.trim().toLowerCase())),
    [activas]
  )
  const filasRanking = useMemo(
    () => rankingGestionesDia(ranking.porAgente),
    [ranking.porAgente]
  )

  const minStale = MAX_LLAMADA_ABIERTA_MS / 60000

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="font-display text-lg font-bold uppercase tracking-wide text-mtps-navy">
            Agentes activos · Call Center
          </h2>
          <p className="text-sm text-slate-500">
            Día {hoy} · una fila por agente. Abiertas &gt; {minStale} min se cierran solas (o al
            registrar gestión / nueva llamada en el escritorio).
          </p>
        </div>
        <div className="flex flex-wrap gap-2 text-sm">
          <span className="rounded border border-emerald-200 bg-emerald-50 px-2.5 py-1 font-semibold text-emerald-950">
            En llamada {activas.length}
          </span>
          {duplicadas > 0 ? (
            <span className="rounded border border-slate-200 bg-slate-50 px-2.5 py-1 text-slate-700">
              Huérfanas ocultas {duplicadas}
            </span>
          ) : null}
          {fantasmas.length > 0 ? (
            <span className="rounded border border-amber-300 bg-amber-50 px-2.5 py-1 font-semibold text-amber-950">
              Sin cierre {fantasmas.length}
            </span>
          ) : null}
          <span className="rounded border border-mtps-line bg-white px-2.5 py-1 font-semibold text-mtps-navy">
            Gestiones {ranking.total}
          </span>
        </div>
      </header>

      {err ? (
        <p className="rounded border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-900">
          {err}
        </p>
      ) : null}
      {msg ? (
        <p className="rounded border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-900">
          {msg}
        </p>
      ) : null}

      <section className="border border-mtps-line bg-white">
        <div className="border-b border-mtps-line bg-mtps-mist/50 px-3 py-2 text-xs font-semibold uppercase tracking-wide text-mtps-navy">
          En llamada ahora
        </div>
        {activas.length === 0 ? (
          <p className="px-3 py-4 text-sm text-slate-500">Nadie con llamada abierta en SIAC.</p>
        ) : (
          <TablaLlamadas rows={activas} nowMs={nowMs} />
        )}
      </section>

      {fantasmas.length > 0 ? (
        <section className="border border-amber-300 bg-amber-50/40">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-200 bg-amber-100/80 px-3 py-2">
            <div className="text-xs font-semibold uppercase tracking-wide text-amber-950">
              Sin cierre FS (&gt; {minStale} min) — cierre automático en curso
            </div>
            <button
              type="button"
              disabled={cerrando}
              className="rounded border border-amber-700 bg-white px-2 py-1 text-[11px] font-semibold text-amber-950 disabled:opacity-50"
              onClick={() => void cerrarFantasmasManual()}
            >
              {cerrando ? 'Cerrando…' : 'Cerrar ahora'}
            </button>
          </div>
          <p className="border-b border-amber-200/80 px-3 py-2 text-xs text-amber-950/80">
            Residuos si la planta no envió FIN. No deberían quedar tras el auto-cierre.
          </p>
          <TablaLlamadas rows={fantasmas} nowMs={nowMs} stale />
        </section>
      ) : null}

      <section className="border border-mtps-line bg-white">
        <div className="border-b border-mtps-line bg-mtps-mist/50 px-3 py-2 text-xs font-semibold uppercase tracking-wide text-mtps-navy">
          Equipo · gestiones del día
        </div>
        {filasRanking.length === 0 ? (
          <p className="px-3 py-4 text-sm text-slate-500">Sin gestiones registradas hoy.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-white text-[11px] font-semibold uppercase tracking-wide text-mtps-navy/65">
                <tr className="border-b border-mtps-line">
                  <th className="w-10 px-3 py-2">#</th>
                  <th className="px-3 py-2">Colaborador</th>
                  <th className="px-3 py-2">Estado</th>
                  <th className="px-3 py-2 text-right">Gestiones</th>
                </tr>
              </thead>
              <tbody>
                {filasRanking.map((row, i) => {
                  const activo = enLlamadaEmails.has(row.email)
                  return (
                    <tr
                      key={row.email}
                      className={`border-b border-mtps-line/60 ${activo ? 'bg-emerald-50/80' : ''}`}
                    >
                      <td className="px-3 py-2 tabular-nums text-slate-500">{i + 1}</td>
                      <td className="px-3 py-2">
                        <span className="block font-medium text-mtps-navy">{row.nombre}</span>
                        <span className="block text-xs text-slate-500">{row.email}</span>
                      </td>
                      <td className="px-3 py-2">
                        {activo ? (
                          <span className="rounded bg-emerald-600 px-1.5 py-0.5 text-xs font-semibold text-white">
                            En llamada
                          </span>
                        ) : (
                          <span className="text-xs text-slate-500">—</span>
                        )}
                      </td>
                      <td className="px-3 py-2 text-right text-base font-bold tabular-nums text-mtps-navy">
                        {row.count}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}

function TablaLlamadas({
  rows,
  nowMs,
  stale,
}: {
  rows: LlamadaDiaCc[]
  nowMs: number
  stale?: boolean
}) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead className="bg-white text-[11px] font-semibold uppercase tracking-wide text-mtps-navy/65">
          <tr className="border-b border-mtps-line">
            <th className="px-3 py-2">Agente</th>
            <th className="px-3 py-2">Teléfono</th>
            <th className="px-3 py-2">Ext.</th>
            <th className="px-3 py-2">Fase</th>
            <th className="px-3 py-2 text-right">Tiempo</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((l) => (
            <tr key={l.id} className="border-b border-mtps-line/60">
              <td className="px-3 py-2 font-medium text-mtps-navy">{l.agenteEmail}</td>
              <td className="px-3 py-2 font-mono tabular-nums">{l.telefono || '—'}</td>
              <td className="px-3 py-2 tabular-nums">{l.extension || '—'}</td>
              <td className="px-3 py-2">
                {stale ? (
                  <span className="rounded bg-amber-200 px-1.5 py-0.5 text-xs font-semibold text-amber-950">
                    Fantasma
                  </span>
                ) : (
                  <span
                    className={`rounded px-1.5 py-0.5 text-xs font-semibold ${
                      l.atendidaUi
                        ? 'bg-amber-100 text-amber-950'
                        : 'bg-sky-100 text-sky-950'
                    }`}
                  >
                    {l.atendidaUi ? 'Atendiendo' : 'Entrante'}
                  </span>
                )}
              </td>
              <td className="px-3 py-2 text-right font-mono tabular-nums">
                {fmtElapsed(l.startedAt, nowMs)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
