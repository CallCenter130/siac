/**
 * Supervisión CC → «Eficiencia supervisores» (ROOT, ADMIN, JEFE_CC).
 * Por supervisor: tareas a tiempo, tarde, no cumplidas, eficiencia % y atraso promedio.
 * Lee solo cuando se pulsa «Consultar» (rango máx. 14 días hábiles). Fórmulas en eficienciaSupervisorCc.ts.
 */
import { useCallback, useEffect, useState } from 'react'
import { fechaSvHoy } from '@/modules/callcenter/api/llamadasDiaCc'
import { loadSiacOperativo } from '@/modules/mantenimiento/api/siacOperativo'
import { cargarEficienciaSupervisoresCc } from '../api/eficienciaSupervisorCc'
import {
  ETIQUETA_CUMPLIMIENTO_SUP,
  MAX_DIAS_EFICIENCIA_SUP,
  calcularEficienciaSupervisoresSup,
  rangoEficienciaDefecto,
  type EstadoCumplimientoSup,
  type FilaEficienciaSup,
  type ResultadoEficienciaSup,
} from '../lib/eficienciaSupervisorCc'
import { METAS_SUPERVISION_DEFAULTS } from '../lib/gestionSupervisionCc'
import { hhmmSvDeMs } from '../lib/pendientesSupervisorCc'

const COLOR_ESTADO: Record<EstadoCumplimientoSup, string> = {
  a_tiempo: 'bg-emerald-100 text-emerald-900',
  tarde: 'bg-amber-100 text-amber-900',
  incumplida: 'bg-red-100 text-red-900',
  pendiente: 'bg-slate-100 text-slate-700',
}
const COLOR_SEMAFORO = {
  verde: 'bg-emerald-600 text-white',
  amarillo: 'bg-amber-500 text-white',
  rojo: 'bg-red-600 text-white',
  sin_datos: 'bg-slate-300 text-slate-800',
} as const

function pct(x: number | null): string {
  return x == null ? '—' : `${x.toLocaleString('es-SV', { maximumFractionDigits: 1 })} %`
}

function FilaSup({ f }: { f: FilaEficienciaSup }) {
  const [abierto, setAbierto] = useState(false)
  return (
    <>
      <tr className="border-t border-mtps-line/70">
        <td className="px-2 py-1.5 font-semibold">{f.nombre}</td>
        <td className="px-2 py-1.5">{f.diasEnTurno}</td>
        <td className="px-2 py-1.5 text-emerald-800">{f.aTiempo}</td>
        <td className="px-2 py-1.5 text-amber-800">{f.tarde}</td>
        <td className={`px-2 py-1.5 ${f.incumplidas ? 'font-bold text-red-700' : ''}`}>{f.incumplidas}</td>
        <td className="px-2 py-1.5 text-slate-600">{f.pendientes}</td>
        <td className="px-2 py-1.5">
          <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${COLOR_SEMAFORO[f.semaforo]}`}>{pct(f.eficienciaPct)}</span>
        </td>
        <td className="px-2 py-1.5">{pct(f.cumplimientoPct)}</td>
        <td className="px-2 py-1.5">{f.atrasoPromMin == null ? '—' : `${f.atrasoPromMin} min`}</td>
        <td className="px-2 py-1.5">
          <button type="button" onClick={() => setAbierto((v) => !v)} className="text-xs font-semibold text-mtps-navy underline">
            {abierto ? 'Ocultar' : 'Ver detalle'}
          </button>
        </td>
      </tr>
      {abierto ? (
        <tr className="bg-mtps-mist/30">
          <td colSpan={10} className="px-3 py-2">
            {f.registros.length === 0 ? (
              <p className="text-xs text-slate-600">Sin tareas evaluables en el rango.</p>
            ) : (
              <table className="w-full text-xs">
                <thead className="text-[10px] uppercase text-mtps-navy/70">
                  <tr>
                    <th className="px-1 py-1 text-left">Día</th>
                    <th className="px-1 py-1 text-left">Tarea</th>
                    <th className="px-1 py-1 text-left">Hora límite</th>
                    <th className="px-1 py-1 text-left">Registrada a las</th>
                    <th className="px-1 py-1 text-left">Resultado</th>
                  </tr>
                </thead>
                <tbody>
                  {[...f.registros]
                    .sort((a, b) => b.fecha.localeCompare(a.fecha) || a.horaLimite.localeCompare(b.horaLimite))
                    .map((r) => (
                      <tr key={`${r.fecha}-${r.tareaId}`} className="border-t border-mtps-line/50">
                        <td className="px-1 py-1">{r.fecha}</td>
                        <td className="px-1 py-1">{r.titulo}</td>
                        <td className="px-1 py-1">{r.horaLimite}</td>
                        <td className="px-1 py-1">{r.hechaMs ? hhmmSvDeMs(r.hechaMs) : '—'}</td>
                        <td className="px-1 py-1">
                          <span className={`rounded-full px-2 py-0.5 font-semibold ${COLOR_ESTADO[r.estado]}`}>
                            {ETIQUETA_CUMPLIMIENTO_SUP[r.estado]}
                            {r.atrasoMin ? ` (+${r.atrasoMin} min)` : ''}
                          </span>
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            )}
          </td>
        </tr>
      ) : null}
    </>
  )
}

export function PanelEficienciaSupCc() {
  const hoy = fechaSvHoy()
  const def = rangoEficienciaDefecto(hoy)
  const [desde, setDesde] = useState(def.desde)
  const [hasta, setHasta] = useState(def.hasta)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [res, setRes] = useState<(ResultadoEficienciaSup & { avisos: string[] }) | null>(null)

  const consultar = useCallback(async () => {
    if (busy) return
    setBusy(true)
    setErr(null)
    try {
      const dia = fechaSvHoy()
      const [carga, cfg] = await Promise.all([
        cargarEficienciaSupervisoresCc({ desde, hasta, hoy: dia }),
        loadSiacOperativo().catch(() => null),
      ])
      const r = calcularEficienciaSupervisoresSup({
        ...carga,
        desde,
        hasta,
        hoy: dia,
        ahoraMs: Date.now(),
        metas: cfg?.metasSupervisionCc ?? METAS_SUPERVISION_DEFAULTS,
      })
      setRes({ ...r, avisos: carga.avisos })
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }, [busy, desde, hasta])

  useEffect(() => {
    void consultar()
    // Una sola lectura al abrir la pestaña; luego solo con «Consultar».
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <div className="space-y-4">
      <header>
        <h2 className="font-display text-lg font-bold uppercase tracking-wide text-mtps-navy">
          Eficiencia de supervisores · pendientes a tiempo
        </h2>
        <p className="text-sm text-slate-500">
          Compara cuándo cada supervisor registró sus tareas contra su hora límite. Rango máximo: {MAX_DIAS_EFICIENCIA_SUP} días hábiles.
        </p>
      </header>

      <form
        onSubmit={(e) => {
          e.preventDefault()
          void consultar()
        }}
        className="flex flex-wrap items-end gap-3 rounded border border-mtps-line bg-white p-3"
      >
        <label className="text-xs font-semibold text-mtps-navy">
          Desde
          <input type="date" className="mt-1 block rounded border border-mtps-line px-2 py-1 text-sm font-normal" value={desde} max={hasta} onChange={(e) => setDesde(e.target.value)} />
        </label>
        <label className="text-xs font-semibold text-mtps-navy">
          Hasta
          <input type="date" className="mt-1 block rounded border border-mtps-line px-2 py-1 text-sm font-normal" value={hasta} min={desde} max={hoy} onChange={(e) => setHasta(e.target.value)} />
        </label>
        <button type="submit" disabled={busy} className="rounded bg-mtps-navy px-4 py-1.5 text-sm font-semibold text-white disabled:opacity-50">
          {busy ? 'Consultando…' : 'Consultar'}
        </button>
        <button
          type="button"
          onClick={() => {
            setDesde(def.desde)
            setHasta(def.hasta)
          }}
          className="rounded border border-mtps-line px-3 py-1.5 text-sm text-mtps-navy hover:bg-mtps-mist"
        >
          Últimos 7 días
        </button>
      </form>

      {err ? <p className="rounded border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-900">{err}</p> : null}
      {res?.avisos.map((a) => (
        <p key={a} className="rounded border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs text-amber-900">{a}</p>
      ))}

      {res ? (
        res.filas.length === 0 ? (
          <p className="rounded border border-mtps-line bg-white px-3 py-3 text-sm text-slate-600">
            No hay supervisores con rol SUPERVISOR_CC activos o el rango no tiene días hábiles transcurridos.
          </p>
        ) : (
          <>
            <p className="text-xs text-slate-600">
              Días evaluados: {res.dias.length ? `${res.dias[0]} a ${res.dias[res.dias.length - 1]} (${res.dias.length} hábiles)` : '—'}. Solo cuenta
              los días en que el supervisor tuvo actividad registrada.
            </p>
            <div className="overflow-x-auto rounded border border-mtps-line bg-white">
              <table className="w-full text-left text-xs">
                <thead className="bg-mtps-mist/60 text-[10px] font-semibold uppercase tracking-wide text-mtps-navy/70">
                  <tr>
                    {['Supervisor', 'Días en turno', 'A tiempo', 'Tarde', 'No cumplidas', 'Pendientes', 'Eficiencia', 'Cumplimiento', 'Atraso prom.', ''].map((h) => (
                      <th key={h} className="whitespace-nowrap px-2 py-1.5">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {res.filas.map((f) => (
                    <FilaSup key={f.email} f={f} />
                  ))}
                </tbody>
              </table>
            </div>
            {res.sinResponsable.length > 0 ? (
              <section className="rounded border border-red-200 bg-red-50 p-3">
                <h3 className="text-sm font-bold text-red-900">Tareas de equipo que nadie registró</h3>
                <ul className="mt-1 list-disc pl-5 text-xs text-red-900">
                  {res.sinResponsable.map((r) => (
                    <li key={`${r.fecha}-${r.tareaId}`}>
                      {r.fecha} · {r.titulo} (límite {r.horaLimite})
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}
            <section className="rounded border border-mtps-line bg-white p-3 text-xs text-slate-700">
              <h3 className="mb-1 text-sm font-bold text-mtps-navy">Cómo se calcula</h3>
              <ul className="list-disc space-y-0.5 pl-5">
                <li><strong>A tiempo:</strong> la tarea quedó registrada en SIAC antes de su hora límite. <strong>Tarde:</strong> después. <strong>No cumplida:</strong> pasó la hora y no hay registro. <strong>Pendiente:</strong> aún no llega la hora (no entra al porcentaje).</li>
                <li><strong>Eficiencia</strong> = a tiempo ÷ (a tiempo + tarde + no cumplidas). <strong>Cumplimiento</strong> = (a tiempo + tarde) ÷ el mismo total. <strong>Atraso prom.</strong> = minutos promedio de las tareas tardías.</li>
                <li>Tareas: apertura 07:00, huddle 07:10, QA de la mañana y de la tarde, retroalimentación del QA no aprobado, cierre de turno, y las marcadas a mano (gestiones largas, informe y KPI del jueves). Colores: verde ≥ {METAS_SUPERVISION_DEFAULTS.indiceVerdeMin} %, amarillo ≥ {METAS_SUPERVISION_DEFAULTS.indiceAmarilloMin} % (metas editables en Mantenimiento → Operativo).</li>
              </ul>
            </section>
          </>
        )
      ) : null}
    </div>
  )
}
