import { useEffect, useMemo, useRef, useState } from 'react'
import { subscribeGestionesDiaCc } from '@/modules/callcenter/api/gestionesDiaCc'
import {
  STALE_MIN_DEFAULT,
  STALE_MIN_MAX,
  STALE_MIN_MIN,
  cerrarLlamadaDiaCc,
  esLlamadaAbiertaStale,
  fechaSvHoy,
  minutosStaleLlamadaCc,
  setMinutosStaleLlamadaCc,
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
 * Umbral de auto-cierre configurable; cierre manual por fila o en lote.
 */
export function PanelAgentesActivosCc() {
  const hoy = fechaSvHoy()
  const [ranking, setRanking] = useState<GestionesDiaCc>(() => gestionesDiaVacio(hoy))
  const [abiertasRaw, setAbiertasRaw] = useState<LlamadaDiaCc[]>([])
  const [err, setErr] = useState<string | null>(null)
  const [msg, setMsg] = useState<string | null>(null)
  const [nowMs, setNowMs] = useState(() => Date.now())
  const [cerrando, setCerrando] = useState(false)
  const [minStale, setMinStale] = useState(() => minutosStaleLlamadaCc())
  const staleMs = minStale * 60 * 1000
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
      if (esLlamadaAbiertaStale(l.startedAt, nowMs, staleMs)) fantasmas.push(l)
      else activasAll.push(l)
    }
    const activas = dedupePorAgente(activasAll)
    const duplicadas = Math.max(0, activasAll.length - activas.length)
    return { activas, fantasmas, duplicadas }
  }, [abiertasRaw, nowMs, staleMs])

  // Auto-cierre de fantasmas al abrir el panel (una vez; se reinicia si cambia el umbral).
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
        setMsg(`Se cerraron ${n} llamada(s) fantasma (>${minStale} min).`)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [fantasmas, minStale])

  const aplicarUmbral = () => {
    const v = setMinutosStaleLlamadaCc(minStale)
    setMinStale(v)
    autoCierreHecho.current = false
    setMsg(`Umbral de auto-cierre: ${v} min (se aplica al refrescar / nuevas fantasmas).`)
  }

  const cerrarUna = async (id: string) => {
    setCerrando(true)
    setErr(null)
    try {
      await cerrarLlamadaDiaCc({ llamadaId: id, atendidaUi: false })
      setMsg('Llamada cerrada manualmente.')
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
    } finally {
      setCerrando(false)
    }
  }

  const cerrarLote = async (rows: LlamadaDiaCc[], etiqueta: string) => {
    setCerrando(true)
    setErr(null)
    try {
      let n = 0
      for (const l of rows) {
        await cerrarLlamadaDiaCc({ llamadaId: l.id, atendidaUi: false })
        n += 1
      }
      setMsg(n > 0 ? `Cerradas ${n} ${etiqueta}.` : `No había ${etiqueta} que cerrar.`)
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

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="font-display text-lg font-bold uppercase tracking-wide text-mtps-navy">
            Agentes activos · Call Center
          </h2>
          <p className="text-sm text-slate-500">
            Día {hoy} · una fila por agente. Auto-cierre tras {minStale} min; también puede cerrar
            manualmente por fila o en lote.
          </p>
        </div>
        <div className="flex flex-wrap items-end gap-2 text-sm">
          <label className="text-xs">
            <span className="siac-field-label">Auto-cierre (min)</span>
            <input id="panelagentesactivoscc-minstale" name="panelagentesactivoscc-minstale"
              type="number"
              min={STALE_MIN_MIN}
              max={STALE_MIN_MAX}
              className="mt-0.5 w-20 rounded border border-slate-300 px-2 py-1 font-semibold tabular-nums"
              value={minStale}
              onChange={(e) => setMinStale(Number(e.target.value) || STALE_MIN_DEFAULT)}
            />
          </label>
          <button
            type="button"
            className="rounded border border-mtps-line bg-white px-2.5 py-1.5 text-xs font-semibold text-mtps-navy hover:bg-mtps-mist"
            onClick={aplicarUmbral}
          >
            Guardar umbral
          </button>
          <span className="rounded border border-emerald-200 bg-emerald-50 px-2.5 py-1 font-semibold text-emerald-950">
            En llamada {activas.length}
          </span>
          {duplicadas > 0 ? (
            <span className="rounded border border-slate-200 bg-slate-50 px-2.5 py-1 text-slate-700">
              Huérfanas {duplicadas}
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
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-mtps-line bg-mtps-mist/50 px-3 py-2">
          <div className="text-xs font-semibold uppercase tracking-wide text-mtps-navy">
            En llamada ahora
          </div>
          {activas.length > 0 ? (
            <button
              type="button"
              disabled={cerrando}
              className="rounded border border-red-300 bg-white px-2 py-1 text-[11px] font-semibold text-red-900 disabled:opacity-50"
              onClick={() => void cerrarLote(activas, 'activa(s)')}
            >
              Cerrar todas las activas
            </button>
          ) : null}
        </div>
        {activas.length === 0 ? (
          <p className="px-3 py-4 text-sm text-slate-500">Nadie con llamada abierta en SIAC.</p>
        ) : (
          <TablaLlamadas
            rows={activas}
            nowMs={nowMs}
            cerrando={cerrando}
            onCerrar={(id) => void cerrarUna(id)}
          />
        )}
      </section>

      {fantasmas.length > 0 ? (
        <section className="border border-amber-300 bg-amber-50/40">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-200 bg-amber-100/80 px-3 py-2">
            <div className="text-xs font-semibold uppercase tracking-wide text-amber-950">
              Sin cierre FS (&gt; {minStale} min)
            </div>
            <button
              type="button"
              disabled={cerrando}
              className="rounded border border-amber-700 bg-white px-2 py-1 text-[11px] font-semibold text-amber-950 disabled:opacity-50"
              onClick={() => void cerrarLote(fantasmas, 'fantasma(s)')}
            >
              {cerrando ? 'Cerrando…' : 'Cerrar todas las fantasmas'}
            </button>
          </div>
          <p className="border-b border-amber-200/80 px-3 py-2 text-xs text-amber-950/80">
            Residuos si la planta no envió FIN. Cierre automático o manual (fila / lote).
          </p>
          <TablaLlamadas
            rows={fantasmas}
            nowMs={nowMs}
            stale
            cerrando={cerrando}
            onCerrar={(id) => void cerrarUna(id)}
          />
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
  cerrando,
  onCerrar,
}: {
  rows: LlamadaDiaCc[]
  nowMs: number
  stale?: boolean
  cerrando?: boolean
  onCerrar: (id: string) => void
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
            <th className="px-3 py-2 text-right">Acción</th>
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
              <td className="px-3 py-2 text-right">
                <button
                  type="button"
                  disabled={cerrando}
                  className="rounded border border-slate-300 px-2 py-0.5 text-[11px] font-semibold text-red-800 hover:bg-red-50 disabled:opacity-50"
                  onClick={() => onCerrar(l.id)}
                >
                  Cerrar
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
