/**
 * Supervisión CC → «Eficiencia supervisores» (ROOT, ADMIN, JEFE_CC).
 * Por supervisor: tareas a tiempo, tarde, no cumplidas, eficiencia % y atraso promedio.
 * Lee solo cuando se pulsa «Consultar» (rango máx. 14 días hábiles). Fórmulas en eficienciaSupervisorCc.ts.
 */
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { fechaSvHoy } from '@/modules/callcenter/api/llamadasDiaCc'
import { loadSiacOperativo } from '@/modules/mantenimiento/api/siacOperativo'
import { cargarEficienciaSupervisoresCc, type CargaEficienciaSup } from '../api/eficienciaSupervisorCc'
import { listarEvaluacionesJefeSup, type EvaluacionJefeSup } from '../api/evaluacionesJefeSupCc'
import { periodoCerradoJueMieSup } from '../lib/alertasJefaturaSupCc'
import { FormularioEvaluacionJefeSup } from './FormularioEvaluacionJefeSup'
import { useAuth } from '@/core'
import {
  ETIQUETA_CUMPLIMIENTO_SUP,
  MAX_DIAS_EFICIENCIA_SUP,
  calcularEficienciaSupervisoresSup,
  rangoEficienciaDefecto,
  type EstadoCumplimientoSup,
  type FilaEficienciaSup,
  type ResultadoEficienciaSup,
} from '../lib/eficienciaSupervisorCc'
import { METAS_SUPERVISION_DEFAULTS, type MetasSupervisionCc } from '../lib/gestionSupervisionCc'
import { hhmmSvDeMs } from '../lib/pendientesSupervisorCc'
import { guardarAlertaQuitadaSup, listarAlertasQuitadasSup } from '../api/alertasQuitadasSupCc'
import {
  buscarAlertaQuitadaSup,
  mapaAlertasQuitadasSup,
  type AlertaQuitadaSup,
  contarQuitadasFilaSup,
  csvEficienciaSup,
} from '../lib/alertasQuitadasSupCc'
import { BotonQuitarAlertaSup, NotaAlertaQuitadaSup, type GuardarQuitadaSup } from './QuitarAlertaSupCc'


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

function FilaSup({
  f,
  abrirInicial = false,
  destacado = false,
  children,
  quitadas,
  onGuardarQuitada,
}: {
  f: FilaEficienciaSup
  abrirInicial?: boolean
  destacado?: boolean
  children?: ReactNode
  quitadas: Map<string, AlertaQuitadaSup>
  onGuardarQuitada: GuardarQuitadaSup
}) {
  const [abierto, setAbierto] = useState(abrirInicial)
  return (
    <>
      <tr className={`border-t border-mtps-line/70 ${destacado ? 'bg-sky-50' : ''}`}>
        <td className="px-2 py-1.5 font-semibold">{f.nombre}</td>
        <td className="px-2 py-1.5">{f.diasEnTurno}</td>
        <td className="px-2 py-1.5 text-emerald-800">{f.aTiempo}</td>
        <td className="px-2 py-1.5 text-amber-800">{f.tarde}</td>
        <td className={`px-2 py-1.5 ${f.incumplidas ? 'font-bold text-red-700' : ''}`}>{f.incumplidas}</td>
        <td className="px-2 py-1.5 text-slate-600">{f.pendientes}</td>
        <td className="px-2 py-1.5 text-slate-600">{contarQuitadasFilaSup(f, quitadas)}</td>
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
          <td colSpan={11} className="px-3 py-2">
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
                    <th className="px-1 py-1 text-left">Alerta</th>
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
                        <td className="px-1 py-1">
                          {(() => {
                            const q = buscarAlertaQuitadaSup(quitadas, r.fecha, r.tareaId, f.email)
                            if (q) return <NotaAlertaQuitadaSup alerta={q} />
                            if (r.estado !== 'incumplida' && r.estado !== 'tarde') return null
                            return (
                              <BotonQuitarAlertaSup
                                objetivo={{
                                  fecha: r.fecha,
                                  tareaId: r.tareaId,
                                  supervisorEmail: f.email,
                                  tipo: 'tarea',
                                  descripcion: `${f.nombre} · ${r.titulo} · ${r.fecha} (límite ${r.horaLimite})`,
                                }}
                                onGuardar={onGuardarQuitada}
                              />
                            )
                          })()}
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            )}
            {children}
          </td>
        </tr>
      ) : null}
    </>
  )
}

export type FocoEficienciaSup = { supervisorEmail: string; desde: string; hasta: string; n: number }

export function PanelEficienciaSupCc({ foco }: { foco?: FocoEficienciaSup | null }) {
  const auth = useAuth()
  const yo = (auth.user?.email || auth.profile?.email || '').trim().toLowerCase()
  const hoy = fechaSvHoy()
  const def = rangoEficienciaDefecto(hoy)
  const [desde, setDesde] = useState(foco?.desde ?? def.desde)
  const [hasta, setHasta] = useState(foco?.hasta ?? def.hasta)
  const [supervisor, setSupervisor] = useState(foco?.supervisorEmail ?? '')
  const [incluirSinRegistro, setIncluirSinRegistro] = useState(false)
  const [carga, setCarga] = useState<CargaEficienciaSup | null>(null)
  const [metas, setMetas] = useState<MetasSupervisionCc>(METAS_SUPERVISION_DEFAULTS)
  const [evals, setEvals] = useState<EvaluacionJefeSup[]>([])
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [res, setRes] = useState<(ResultadoEficienciaSup & { avisos: string[] }) | null>(null)
  const [quitadas, setQuitadas] = useState<AlertaQuitadaSup[]>([])
  const mapaQuitadas = useMemo(() => mapaAlertasQuitadasSup(quitadas), [quitadas])

  const guardarQuitada: GuardarQuitadaSup = useCallback(
    async (a) => {
      if (!yo) return
      const row = await guardarAlertaQuitadaSup({ ...a, quitadaPorEmail: yo })
      setQuitadas((prev) => [
        ...prev.filter((x) => !(x.fecha === row.fecha && x.tareaId === row.tareaId && x.supervisorEmail === row.supervisorEmail)),
        row,
      ])
    },
    [yo]
  )

  const descargarCsv = () => {
    if (!res) return
    const blob = new Blob([csvEficienciaSup(filasVisibles, mapaQuitadas)], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `eficiencia-supervisores_${desde}_${hasta}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  const consultar = useCallback(async (rango?: { desde: string; hasta: string }) => {
    if (busy) return
    const desdeQ = rango?.desde ?? desde
    const hastaQ = rango?.hasta ?? hasta
    setBusy(true)
    setErr(null)
    try {
      const dia = fechaSvHoy()
      const [c, cfg, ev, qs] = await Promise.all([
        cargarEficienciaSupervisoresCc({ desde: desdeQ, hasta: hastaQ, hoy: dia }),
        loadSiacOperativo().catch(() => null),
        listarEvaluacionesJefeSup(periodoCerradoJueMieSup(dia).desde).catch(() => [] as EvaluacionJefeSup[]),
        listarAlertasQuitadasSup(desdeQ, hastaQ).catch(() => [] as AlertaQuitadaSup[]),
      ])
      setQuitadas(qs)
      setCarga(c)
      setEvals(ev)
      if (cfg) setMetas(cfg.metasSupervisionCc)
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }, [busy, desde, hasta])

  useEffect(() => {
    if (!carga) {
      setRes(null)
      return
    }
    const r = calcularEficienciaSupervisoresSup(
      { ...carga, desde, hasta, hoy, ahoraMs: Date.now(), metas },
      { incluirDiasSinRegistro: incluirSinRegistro }
    )
    setRes({ ...r, avisos: carga.avisos })
    // Solo al cambiar los datos o la opción; el rango se aplica con «Consultar».
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [carga, incluirSinRegistro, metas])

  const focoN = foco?.n
  useEffect(() => {
    if (!focoN || !foco) return
    setDesde(foco.desde)
    setHasta(foco.hasta)
    setSupervisor(foco.supervisorEmail)
    setCarga(null)
    void consultar({ desde: foco.desde, hasta: foco.hasta })
    // Nueva llegada desde las alertas de jefatura.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focoN])

  const periodoEval = periodoCerradoJueMieSup(hoy).desde
  const filasVisibles = res ? (supervisor ? res.filas.filter((f) => f.email === supervisor) : res.filas) : []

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
        <label className="text-xs font-semibold text-mtps-navy">
          Supervisor
          <select className="mt-1 block rounded border border-mtps-line px-2 py-1 text-sm font-normal" value={supervisor} onChange={(e) => setSupervisor(e.target.value)}>
            <option value="">Todos</option>
            {(carga?.supervisores ?? []).map((s) => (
              <option key={s.email} value={s.email}>{s.nombre}</option>
            ))}
          </select>
        </label>
        <label className="flex items-center gap-1.5 pb-1.5 text-xs text-mtps-navy" title="Por defecto un día sin ningún registro del supervisor no cuenta (puede ser vacaciones o permiso).">
          <input type="checkbox" checked={incluirSinRegistro} onChange={(e) => setIncluirSinRegistro(e.target.checked)} />
          Incluir días sin registro del supervisor
        </label>
        <button
          type="button"
          onClick={descargarCsv}
          disabled={!res || filasVisibles.length === 0}
          className="rounded border border-emerald-700 px-3 py-1.5 text-sm font-semibold text-emerald-800 hover:bg-emerald-50 disabled:opacity-50"
          title="Descarga el detalle por tarea y día, con las alertas quitadas por la jefatura"
        >
          Descargar CSV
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
                    {['Supervisor', 'Días en turno', 'A tiempo', 'Tarde', 'No cumplidas', 'Pendientes', 'Alertas quitadas', 'Eficiencia', 'Cumplimiento', 'Atraso prom.', ''].map((h) => (
                      <th key={h} className="whitespace-nowrap px-2 py-1.5">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {filasVisibles.map((f) => (
                    <FilaSup
                      key={f.email}
                      f={f}
                      abrirInicial={!!supervisor}
                      destacado={!!supervisor && f.email === supervisor}
                      quitadas={mapaQuitadas}
                      onGuardarQuitada={guardarQuitada}
                    >
                      <FormularioEvaluacionJefeSup
                        periodo={periodoEval}
                        supervisorEmail={f.email}
                        supervisorNombre={f.nombre}
                        jefeEmail={yo}
                        existente={evals.find((e) => e.supervisorEmail === f.email) ?? null}
                        onGuardado={(e) => setEvals((prev) => [...prev.filter((x) => x.supervisorEmail !== e.supervisorEmail), e])}
                      />
                    </FilaSup>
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
                      {r.fecha} · {r.titulo} (límite {r.horaLimite}){' '}
                      {(() => {
                        const q = buscarAlertaQuitadaSup(mapaQuitadas, r.fecha, r.tareaId, '')
                        return q ? (
                          <NotaAlertaQuitadaSup alerta={q} />
                        ) : (
                          <BotonQuitarAlertaSup
                            objetivo={{
                              fecha: r.fecha,
                              tareaId: r.tareaId,
                              supervisorEmail: '',
                              tipo: 'tarea',
                              descripcion: `Equipo · ${r.titulo} · ${r.fecha} (límite ${r.horaLimite})`,
                            }}
                            onGuardar={guardarQuitada}
                          />
                        )
                      })()}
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
