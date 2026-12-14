/**
 * Supervisión → «Calidad (resumen)» (solo jefatura): evaluaciones de calidad por supervisor y por
 * colaborador en el ciclo jueves–miércoles, quejas aprobadas o enviadas a Monitoreo, hallazgos repetidos
 * y acceso a cada evaluación y a su gestión (solo lectura).
 */
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useDirectorioNombresColaboradores } from '@/core/colaboradores/useDirectorioNombresColaboradores'
import { fechaSvHoy } from '@/modules/callcenter/api/llamadasDiaCc'
import { listarMonitoreoCalidadCc, type MonitoreoCalidadCc } from '@/modules/callcenter/api/monitoreoCalidadCc'
import { listarCoachingCc } from '@/modules/callcenter/api/coachingCc'
import { listarCorreccionesAbiertasCc, listarCorreccionesRangoCc, listarHistorialCorreccionCc } from '@/modules/callcenter/api/correccionesCalidadCc'
import { listarRevisionesQuejasRango } from '@/modules/callcenter/api/quejasRevisionCc'
import { loadSiacOperativo } from '@/modules/mantenimiento/api/siacOperativo'
import type { RevisionQueja } from '@/modules/callcenter/lib/quejasRevisionCc'
import { LABEL_ORIGEN_EVALUACION_QA, origenEvaluacionQa } from '@/modules/callcenter/lib/calidadVinculadaCc'
import {
  HALLAZGOS_REPETIDOS_DEFAULT,
  cicloJueMieDeFechaCc,
  detectarHallazgosRepetidosCc,
  textoHallazgoRepetidoCc,
  type HallazgoRepetidoCc,
} from '@/modules/callcenter/lib/hallazgosCalidadCc'
import { resumirCalidadPorPersonaCc } from '@/modules/callcenter/lib/resumenCalidadCc'
import {
  CLASE_ESTADO_CORRECCION,
  LABEL_ACCION_CORRECCION,
  LABEL_ESTADO_CORRECCION,
  correccionVencida,
  textoCamposCorreccion,
  type CorreccionCalidad,
  type HistorialCorreccionCalidad,
} from '@/modules/callcenter/lib/correccionesCalidadCc'
import { fechaHoraSvLegible } from '@/modules/callcenter/lib/quejasRevisionCc'
import { ModalEvaluacionVinculadaCc, ResumenEvaluacionQaCc } from './ModalEvaluacionVinculadaCc'

const TH = 'whitespace-nowrap px-2 py-1.5'
const TD = 'px-2 py-1.5'

export function PanelResumenCalidadCc() {
  const { nombreColaborador } = useDirectorioNombresColaboradores()
  const hoy = fechaSvHoy()
  const [atras, setAtras] = useState(1)
  const rango = useMemo(() => cicloJueMieDeFechaCc(hoy, atras), [hoy, atras])
  const [evals, setEvals] = useState<MonitoreoCalidadCc[]>([])
  const [revs, setRevs] = useState<RevisionQueja[]>([])
  const [hallazgos, setHallazgos] = useState<HallazgoRepetidoCc[]>([])
  const [correcciones, setCorrecciones] = useState<CorreccionCalidad[]>([])
  const [histCorr, setHistCorr] = useState<{ corr: CorreccionCalidad; hist: HistorialCorreccionCalidad[] } | null>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [filtroPersona, setFiltroPersona] = useState('')
  const [abierta, setAbierta] = useState<MonitoreoCalidadCc | null>(null)

  const cargar = useCallback(async () => {
    setBusy(true)
    setErr(null)
    try {
      const hasta = rango.hasta > hoy ? hoy : rango.hasta
      const [qa, rq, coach, cfg, corrRango, corrAbiertas] = await Promise.all([
        listarMonitoreoCalidadCc({ desde: rango.desde, hasta, max: 500 }),
        listarRevisionesQuejasRango(rango.desde, rango.hasta).catch(() => ({}) as Record<string, RevisionQueja>),
        listarCoachingCc({ desde: rango.desde, hasta: hoy, max: 200 }),
        loadSiacOperativo().catch(() => null),
        listarCorreccionesRangoCc(rango.desde, rango.hasta).catch(() => [] as CorreccionCalidad[]),
        listarCorreccionesAbiertasCc(200).catch(() => [] as CorreccionCalidad[]),
      ])
      // Las del ciclo (por el día en que se pidieron) y todas las que siguen sin hacer, sin repetir.
      const porId = new Map<string, CorreccionCalidad>()
      for (const c of [...corrRango, ...corrAbiertas]) porId.set(c.id, c)
      setCorrecciones([...porId.values()].sort((a, b) => b.solicitadoEn.localeCompare(a.solicitadoEn)))
      setEvals(qa)
      setRevs(Object.values(rq))
      const umbral = cfg ? cfg.metasSupervisionCc.hallazgoRepetidoCiclo : HALLAZGOS_REPETIDOS_DEFAULT.umbralCiclo
      setHallazgos(
        umbral > 0 ? detectarHallazgosRepetidosCc(qa, coach, [{ periodo: 'CICLO', ...rango, umbral }]) : []
      )
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }, [rango, hoy])

  useEffect(() => {
    void cargar()
  }, [cargar])

  const resumen = useMemo(() => resumirCalidadPorPersonaCc(evals, revs, hallazgos, correcciones, hoy), [evals, revs, hallazgos, correcciones, hoy])
  const listaCorrecciones = correcciones.filter(
    (c) => !filtroPersona || c.agenteEmail === filtroPersona || c.solicitadoPorEmail === filtroPersona || c.corregidoPorEmail === filtroPersona
  )
  const verHistorialCorreccion = async (c: CorreccionCalidad) => {
    try {
      setHistCorr({ corr: c, hist: await listarHistorialCorreccionCc(c.gestionId) })
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
    }
  }
  const lista = evals.filter(
    (e) => !filtroPersona || e.evaluadorEmail.toLowerCase() === filtroPersona || e.agenteEmail.toLowerCase() === filtroPersona
  )

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3 rounded-xl border border-mtps-line bg-white p-3">
        <label className="text-xs">
          <span className="siac-field-label">Ciclo (jueves a miércoles)</span>
          <select className="mt-1 block rounded-lg border border-slate-300 px-2 py-1.5 text-sm" value={atras} onChange={(e) => setAtras(Number(e.target.value))}>
            {[0, 1, 2, 3, 4, 5, 6, 7].map((n) => {
              const c = cicloJueMieDeFechaCc(hoy, n)
              return (
                <option key={n} value={n}>
                  {n === 0 ? 'En curso' : n === 1 ? 'Último cerrado' : `Hace ${n} ciclos`} · {c.desde} a {c.hasta}
                </option>
              )
            })}
          </select>
        </label>
        <button type="button" className="rounded-lg bg-mtps-navy px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50" disabled={busy} onClick={() => void cargar()}>
          {busy ? 'Cargando…' : 'Actualizar'}
        </button>
        {filtroPersona ? (
          <button type="button" className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs" onClick={() => setFiltroPersona('')}>
            Quitar filtro ({nombreColaborador({ email: filtroPersona })})
          </button>
        ) : null}
      </div>
      {err ? <p className="rounded border border-red-200 bg-red-50 p-2 text-sm text-red-800">{err}</p> : null}

      <section className="overflow-x-auto rounded border border-mtps-line bg-white">
        <h3 className="border-b border-mtps-line bg-mtps-mist/50 px-3 py-2 text-xs font-semibold uppercase tracking-wide text-mtps-navy">Por supervisor (evaluador)</h3>
        <table className="w-full text-left text-xs">
          <thead className="text-[10px] font-semibold uppercase text-mtps-navy/70">
            <tr>
              {['Supervisor', 'Evaluaciones', 'Muestreo', 'Vinculadas', 'Puntaje prom.', 'Aprobadas', 'Críticos', 'Quejas aprobadas', 'Quejas a Monitoreo', 'Resultados Monitoreo', 'Correcc. pedidas', 'Correcc. registradas'].map((h) => <th key={h} className={TH}>{h}</th>)}
            </tr>
          </thead>
          <tbody>
            {resumen.supervisores.length === 0 ? <tr><td className={TD} colSpan={12}>Sin datos en el ciclo.</td></tr> : null}
            {resumen.supervisores.map((s) => (
              <tr key={s.email} className="border-t border-mtps-line/70 hover:bg-mtps-mist/40">
                <td className={TD}><button type="button" className="font-semibold text-mtps-navy underline" onClick={() => setFiltroPersona(s.email)}>{nombreColaborador({ email: s.email })}</button></td>
                <td className={TD}>{s.evaluaciones}</td>
                <td className={TD}>{s.muestreo}</td>
                <td className={TD}>{s.vinculadas}</td>
                <td className={TD}>{s.puntajePromedio ?? '—'}</td>
                <td className={TD}>{s.aprobadas}</td>
                <td className={TD}>{s.criticas}</td>
                <td className={TD}>{s.quejasAprobadas}</td>
                <td className={TD}>{s.quejasEnviadasMonitoreo}</td>
                <td className={TD}>{s.quejasMonitoreadas}</td>
                <td className={TD}>{s.correccionesPedidas}</td>
                <td className={TD}>{s.correccionesRegistradas}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="overflow-x-auto rounded border border-mtps-line bg-white">
        <h3 className="border-b border-mtps-line bg-mtps-mist/50 px-3 py-2 text-xs font-semibold uppercase tracking-wide text-mtps-navy">Por colaborador (evaluado)</h3>
        <table className="w-full text-left text-xs">
          <thead className="text-[10px] font-semibold uppercase text-mtps-navy/70">
            <tr>
              {['Colaborador', 'Evaluaciones', 'Puntaje prom.', 'No aprobadas', 'Críticos', 'Hallazgos repetidos', 'Correcciones pendientes', 'Vencidas', 'Corregidas'].map((h) => <th key={h} className={TH}>{h}</th>)}
            </tr>
          </thead>
          <tbody>
            {resumen.colaboradores.length === 0 ? <tr><td className={TD} colSpan={9}>Sin datos en el ciclo.</td></tr> : null}
            {resumen.colaboradores.map((c) => (
              <tr key={c.email} className="border-t border-mtps-line/70 align-top hover:bg-mtps-mist/40">
                <td className={TD}><button type="button" className="font-semibold text-mtps-navy underline" onClick={() => setFiltroPersona(c.email)}>{nombreColaborador({ email: c.email })}</button></td>
                <td className={TD}>{c.evaluaciones}</td>
                <td className={TD}>{c.puntajePromedio ?? '—'}</td>
                <td className={TD}>{c.noAprobadas}</td>
                <td className={TD}>{c.criticas}</td>
                <td className={TD}>
                  {c.hallazgosRepetidos.length === 0 ? '—' : (
                    <ul>{c.hallazgosRepetidos.map((h) => <li key={h.clave}>{textoHallazgoRepetidoCc(h)}{h.atendido ? ' · con coaching' : ' · sin coaching'}</li>)}</ul>
                  )}
                </td>
                <td className={TD}>{c.correccionesPendientes}</td>
                <td className={`${TD} ${c.correccionesVencidas ? 'font-bold text-rose-700' : ''}`}>{c.correccionesVencidas}</td>
                <td className={TD}>{c.correccionesCorregidas}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="overflow-x-auto rounded border border-mtps-line bg-white">
        <h3 className="border-b border-mtps-line bg-mtps-mist/50 px-3 py-2 text-xs font-semibold uppercase tracking-wide text-mtps-navy">
          Evaluaciones del ciclo {filtroPersona ? `· ${nombreColaborador({ email: filtroPersona })}` : ''} ({lista.length})
        </h3>
        <table className="w-full text-left text-xs">
          <thead className="text-[10px] font-semibold uppercase text-mtps-navy/70">
            <tr>{['Folio', 'Fecha', 'Origen', 'Gestión', 'Colaborador', 'Evaluó', 'Puntaje', 'Clasificación', ''].map((h) => <th key={h} className={TH}>{h}</th>)}</tr>
          </thead>
          <tbody>
            {lista.map((e) => (
              <tr key={e.id} className="border-t border-mtps-line/70">
                <td className={`${TD} font-mono`}>{e.folio}</td>
                <td className={TD}>{e.fecha}</td>
                <td className={TD}>{LABEL_ORIGEN_EVALUACION_QA[origenEvaluacionQa(e)]}</td>
                <td className={`${TD} font-mono`}>{e.gestionTicket || '—'}</td>
                <td className={TD}>{nombreColaborador({ email: e.agenteEmail })}</td>
                <td className={TD}>{nombreColaborador({ email: e.evaluadorEmail })}</td>
                <td className={`${TD} font-bold`}>{e.score}</td>
                <td className={TD}>{e.clasificacion}</td>
                <td className={TD}>
                  <button type="button" className="rounded border border-mtps-navy px-2 py-0.5 font-semibold text-mtps-navy" onClick={() => setAbierta(e)}>
                    {e.gestionId ? 'Ver evaluación y gestión' : 'Ver evaluación'}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="overflow-x-auto rounded border border-mtps-line bg-white">
        <h3 className="border-b border-mtps-line bg-mtps-mist/50 px-3 py-2 text-xs font-semibold uppercase tracking-wide text-mtps-navy">
          Correcciones de gestiones {filtroPersona ? `· ${nombreColaborador({ email: filtroPersona })}` : ''} ({listaCorrecciones.length})
        </h3>
        <p className="px-3 py-1.5 text-[11px] text-slate-600">Las pedidas en el ciclo y todas las que siguen sin corregir. Se piden desde la evaluación de cada gestión.</p>
        <table className="w-full text-left text-xs">
          <thead className="text-[10px] font-semibold uppercase text-mtps-navy/70">
            <tr>{['Gestión', 'Colaborador', 'Estado', 'Qué se corrige', 'Pidió', 'Plazo', 'Corrigió', ''].map((h) => <th key={h} className={TH}>{h}</th>)}</tr>
          </thead>
          <tbody>
            {listaCorrecciones.length === 0 ? <tr><td className={TD} colSpan={8}>Sin correcciones en el ciclo.</td></tr> : null}
            {listaCorrecciones.map((c) => {
              const vencida = correccionVencida(c, hoy)
              return (
                <tr key={c.id} className="border-t border-mtps-line/70 align-top">
                  <td className={`${TD} font-mono`}>{c.ticket}<span className="block font-sans text-[10px] text-slate-500">{c.fechaSv}</span></td>
                  <td className={TD}>{nombreColaborador({ email: c.agenteEmail })}</td>
                  <td className={TD}>
                    <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ${CLASE_ESTADO_CORRECCION[c.estado]}`}>{LABEL_ESTADO_CORRECCION[c.estado]}{vencida ? ' · vencida' : ''}</span>
                  </td>
                  <td className={TD}>{textoCamposCorreccion(c.campos)}</td>
                  <td className={TD}>{nombreColaborador({ email: c.solicitadoPorEmail })}<span className="block text-[10px] text-slate-500">{fechaHoraSvLegible(c.solicitadoEn)}</span></td>
                  <td className={TD}>{c.fechaLimite || '—'}</td>
                  <td className={TD}>
                    {c.estado === 'CORREGIDA' ? (
                      <>
                        {nombreColaborador({ email: c.corregidoPorEmail })}
                        <span className="block text-[10px] text-slate-500">{c.corregidoPorRol === 'COLABORADOR' ? 'Colaborador' : 'Supervisión'} · {fechaHoraSvLegible(c.corregidoEn)}</span>
                      </>
                    ) : '—'}
                  </td>
                  <td className={TD}>
                    <button type="button" className="rounded border border-mtps-navy px-2 py-0.5 font-semibold text-mtps-navy" onClick={() => void verHistorialCorreccion(c)}>Historial</button>
                    <button type="button" className="ml-1 rounded border border-mtps-navy px-2 py-0.5 font-semibold text-mtps-navy" onClick={() => setAbierta(evals.find((e) => e.gestionId === c.gestionId) ?? null)} disabled={!evals.some((e) => e.gestionId === c.gestionId)} title="Abre la evaluación y la gestión (solo si la evaluación es de este ciclo)">Ver gestión</button>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </section>

      {histCorr ? (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/50 p-4" role="dialog" aria-modal="true">
          <div className="max-h-[85vh] w-full max-w-xl space-y-2 overflow-y-auto rounded-xl bg-white p-4 text-xs shadow-xl">
            <div className="flex items-start justify-between gap-2">
              <h3 className="font-display text-sm font-bold uppercase tracking-wide text-mtps-navy">Historial de la corrección · {histCorr.corr.ticket}</h3>
              <button type="button" className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold" onClick={() => setHistCorr(null)}>Cerrar</button>
            </div>
            <ul className="space-y-1">
              {histCorr.hist.map((h) => (
                <li key={h.version} className="rounded border border-mtps-line/70 p-1.5">
                  <span className="font-semibold">{LABEL_ACCION_CORRECCION[h.accion]}</span> · {nombreColaborador({ email: h.actorEmail })} · {fechaHoraSvLegible(h.actualizadoEn)}
                  {h.accion === 'SOLICITAR' ? <span className="block whitespace-pre-wrap break-words">{h.detalle}</span> : null}
                  {h.accion === 'REGISTRAR' || h.accion === 'MARCAR_CORREGIDA' ? <span className="block whitespace-pre-wrap break-words">{h.resolucion}</span> : null}
                  {h.accion === 'CANCELAR' || h.accion === 'REABRIR' ? <span className="block whitespace-pre-wrap break-words">{h.comentario}</span> : null}
                </li>
              ))}
            </ul>
          </div>
        </div>
      ) : null}

      {abierta && abierta.gestionId ? (
        <ModalEvaluacionVinculadaCc gestionId={abierta.gestionId} origen={abierta.origenEvaluacion === 'QUEJA' ? 'QUEJA' : 'GESTION'} onCerrar={() => setAbierta(null)} />
      ) : abierta ? (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/50 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-2xl space-y-3 rounded-xl bg-white p-4 shadow-xl">
            <div className="flex justify-end">
              <button type="button" className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold" onClick={() => setAbierta(null)}>Cerrar</button>
            </div>
            <ResumenEvaluacionQaCc ev={abierta} />
            <p className="text-xs text-slate-500">Evaluación de muestreo diario (referencia: {abierta.telefono || abierta.correoContacto || abierta.llamadaRef || '—'}).</p>
          </div>
        </div>
      ) : null}
    </div>
  )
}
