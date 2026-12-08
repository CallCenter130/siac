/**
 * Supervisión → Gestión de supervisión (CC 130).
 * Mide el trabajo del supervisor con los registros que ya existen en SIAC y sirve de evidencia
 * documental (memorando DA-RM-254-INT-2026). JEFE_CC / ADMIN / ROOT ven a todos; un
 * SUPERVISOR_CC solo ve su propia fila y sus evaluaciones.
 */
import { useCallback, useEffect, useMemo, useState } from 'react'
import { hasAnyRole, useAuth } from '@/core'
import { fechaSvHoy } from '@/modules/callcenter/api/llamadasDiaCc'
import {
  rangoSemanaJueMieActual,
  rangoSemanaJueMieCerrada,
} from '@/modules/callcenter/lib/informeSemanalCc'
import { loadSiacOperativo } from '@/modules/mantenimiento/api/siacOperativo'
import { cargarGestionSupervisionCc, type CargaGestionSupervisionCc } from '../api/gestionSupervisionCc'
import {
  COMPONENTES_NO_DISPONIBLES_SUP,
  ETIQUETAS_COMPONENTE_SUP,
  METAS_SUPERVISION_DEFAULTS,
  ORDEN_COMPONENTES_SUP,
  PESOS_INDICE_SUPERVISION,
  TEXTO_RETRO,
  cuadriculaCoberturaColaboradorDia,
  type DiaQaSup,
  type EstadoCoberturaDia,
  type EstadoMitadQa,
  calcularGestionSupervisionCc,
  calidadPorColaborador,
  explicacionComponente,
  fmtMinSeg,
  supervisoresDelRango,
  type ComponenteSupId,
  type FilaGestionSupervisionCc,
  type MetasSupervisionCc,
  type SemaforoSup,
} from '../lib/gestionSupervisionCc'
import {
  exportarCsvGestionSupervisionCc,
  exportarPdfGestionSupervisionCc,
} from '../lib/exportarGestionSupervisionCc'

const CLASE_SEM: Record<SemaforoSup, string> = {
  verde: 'bg-emerald-100 text-emerald-800 border-emerald-300',
  amarillo: 'bg-amber-100 text-amber-900 border-amber-300',
  rojo: 'bg-rose-100 text-rose-800 border-rose-300',
  sin_datos: 'bg-slate-100 text-slate-600 border-slate-300',
}

const TXT_SEM: Record<SemaforoSup, string> = {
  verde: 'Verde',
  amarillo: 'Amarillo',
  rojo: 'Rojo',
  sin_datos: 'Sin datos',
}

function Puntaje({ v }: { v: number | null }) {
  if (v == null) return <span className="text-[11px] italic text-slate-400">Sin datos</span>
  const c = v >= 85 ? 'text-emerald-700' : v >= 70 ? 'text-amber-700' : 'text-rose-700'
  return <span className={`font-mono font-semibold tabular-nums ${c}`}>{v}</span>
}

const CLASE_MITAD: Record<EstadoMitadQa, string> = {
  cumplido: 'bg-emerald-100 text-emerald-800 border-emerald-300',
  parcial: 'bg-amber-100 text-amber-900 border-amber-300',
  incumplido: 'bg-rose-100 text-rose-800 border-rose-300',
  en_curso: 'bg-sky-50 text-sky-800 border-sky-200',
  sin_meta: 'bg-slate-100 text-slate-500 border-slate-300',
}

const TXT_MITAD: Record<EstadoMitadQa, string> = {
  cumplido: 'Cumplido',
  parcial: 'Parcial',
  incumplido: 'No cumplido',
  en_curso: 'En curso',
  sin_meta: 'Sin meta',
}

function CeldaMitad({ n, meta, estado }: { n: number; meta: number; estado: EstadoMitadQa }) {
  return (
    <span className={`inline-block rounded border px-1.5 py-0.5 text-[11px] font-semibold ${CLASE_MITAD[estado]}`} title={TXT_MITAD[estado]}>
      {n}/{meta}
    </span>
  )
}

const TXT_CELDA: Record<EstadoCoberturaDia, string> = {
  ok: '✓',
  pendiente: 'Pendiente',
  no_activo: '—',
  en_curso: 'Pendiente (hoy)',
}

const CLASE_CELDA: Record<EstadoCoberturaDia, string> = {
  ok: 'bg-emerald-100 text-emerald-800',
  pendiente: 'bg-rose-100 text-rose-800',
  no_activo: 'text-slate-400',
  en_curso: 'bg-amber-100 text-amber-900',
}

function diaCorto(ymd: string): string {
  const d = new Date(`${ymd}T12:00:00Z`)
  const dias = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb']
  return `${dias[d.getUTCDay()]} ${ymd.slice(8, 10)}/${ymd.slice(5, 7)}`
}

/** Cuadrícula por día: mañana x/3 y tarde x/3 con semáforo, activos, cobertura y meta diaria. */
function CuadriculaDiasQa({ dias, metas }: { dias: DiaQaSup[]; metas: MetasSupervisionCc }) {
  if (!dias.length) return <p className="mt-2 text-xs text-slate-500">Sin días hábiles transcurridos en el período.</p>
  return (
    <div className="mt-2 overflow-x-auto">
      <table className="min-w-full text-left text-xs">
        <thead className="bg-mtps-mist/60 uppercase tracking-wide text-slate-600">
          <tr>
            <th className="px-2 py-1.5">Día</th>
            <th className="px-2 py-1.5">Mañana (antes de {metas.horaCorteManana})</th>
            <th className="px-2 py-1.5">Tarde</th>
            <th className="px-2 py-1.5">Activos</th>
            <th className="px-2 py-1.5">Cobertura suya</th>
            <th className="px-2 py-1.5">Cobertura equipo</th>
            <th className="px-2 py-1.5">Meta diaria</th>
          </tr>
        </thead>
        <tbody>
          {dias.map((d) => (
            <tr key={d.fecha} className="border-t border-mtps-line/60">
              <td className="px-2 py-1.5 whitespace-nowrap">{diaCorto(d.fecha)}</td>
              <td className="px-2 py-1.5"><CeldaMitad n={d.manana} meta={metas.qaMananaPorDia} estado={d.estadoManana} /></td>
              <td className="px-2 py-1.5"><CeldaMitad n={d.tarde} meta={metas.qaTardePorDia} estado={d.estadoTarde} /></td>
              <td className="px-2 py-1.5 tabular-nums" title={d.fuenteActivos === 'actividad' ? 'Colaboradores con gestiones o llamadas ese día' : 'Sin registro de actividad: se usa el padrón configurado'}>
                {d.activos}{d.fuenteActivos === 'config' ? '*' : ''}
              </td>
              <td className="px-2 py-1.5 tabular-nums">{d.cubiertosSupervisor}/{d.activos}</td>
              <td className="px-2 py-1.5 tabular-nums">{d.cubiertosEquipo}/{d.activos}</td>
              <td className="px-2 py-1.5 font-semibold tabular-nums">{d.metaDia}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-1 text-[11px] text-slate-500">
        Meta diaria = el mayor entre {metas.qaMananaPorDia} + {metas.qaTardePorDia} y colaboradores activos × {metas.minQaPorColaboradorDia}.
        Hoy: la mañana cuenta desde las {metas.horaCorteManana} y la tarde desde las {metas.horaFinJornada}. * Sin registro de actividad.
      </p>
    </div>
  )
}

function mesActual(hoy: string): { desde: string; hasta: string } {
  return { desde: `${hoy.slice(0, 8)}01`, hasta: hoy }
}

function detalleComponente(f: FilaGestionSupervisionCc, id: ComponenteSupId): string[] {
  switch (id) {
    case 'pausas':
      return [
        `Atendidas: ${f.pausas.atendidas} (autorizadas ${f.pausas.autorizadas}, rechazadas ${f.pausas.rechazadas})`,
        `Respondidas a tiempo: ${f.pausas.enTiempo}`,
        `Tiempo de respuesta: promedio ${fmtMinSeg(f.pausas.respuestaPromSeg)} · máximo ${fmtMinSeg(f.pausas.respuestaMaxSeg)} (min:seg)`,
        `Pausas excedidas que autorizó: ${f.pausas.excedidas} · sin gestionar: ${f.pausas.excedidasSinGestionar}`,
      ]
    case 'qa':
      return [
        `Monitoreos realizados: ${f.qa.realizados} · meta del período: ${f.qa.meta}`,
        `Cumplimiento mañana / tarde: ${f.qa.cumplimientoMitadesPct ?? 'Sin datos'} %`,
        `Cobertura diaria por colaborador (sus QA): ${f.qa.coberturaPct} % · equipo, cualquier supervisor: ${f.qa.coberturaEquipoPct} %`,
        ...(f.qa.sinHora ? [`QA sin hora de registro (no se ubican en mañana / tarde): ${f.qa.sinHora}`] : []),
        `Puntaje promedio que dio: ${f.qa.promedioScore ?? '—'} · aprobados ${f.qa.aprobados} · críticos ${f.qa.criticos}`,
      ]
    case 'coaching':
      return [
        `Sesiones: ${f.coaching.sesiones} de ${f.coaching.meta} (formales ${f.coaching.formales}, informales ${f.coaching.informales})`,
        `QA que pedían retroalimentación: ${f.coaching.retroRequeridas} · ya con coaching: ${f.coaching.retroHechas}`,
      ]
    case 'piso':
      return [
        `Días con checklist: ${f.piso.diasConChecklist} de ${f.piso.diasBase} días base`,
        `Checklists completos: ${f.piso.checklistsCompletos} · solo apertura: ${f.piso.checklistsParciales}`,
        `Huddles: ${f.piso.huddles} · Flash intradía: ${f.piso.flashes}`,
      ]
    case 'pip':
      return [`PIP activos al día: ${f.pip.activosAlDia} · vencidos sin cierre: ${f.pip.vencidos} · cerrados: ${f.pip.cerrados}`]
    case 'incidentes':
      return [
        `Registrados: ${f.incidentes.registrados} · cerrados: ${f.incidentes.cerrados} · abiertos: ${f.incidentes.abiertos}`,
        `Tiempo promedio de cierre: ${f.incidentes.cierrePromHoras ?? '—'} h`,
      ]
    case 'alertas':
      return [`Alertas de planta en sus días de actividad: ${f.alertas.alertas} · con reacción a tiempo: ${f.alertas.reaccionadas}`]
  }
}

export function PanelGestionSupervisionCc() {
  const auth = useAuth()
  const roles = auth.profile?.roles
  const yo = (auth.user?.email || auth.profile?.email || '').trim().toLowerCase()
  const veTodos = hasAnyRole(roles, ['ROOT', 'ADMIN', 'JEFE_CC'])
  const hoy = fechaSvHoy()

  const inicial = rangoSemanaJueMieActual(hoy)
  const [desde, setDesde] = useState(inicial.desde)
  const [hasta, setHasta] = useState(inicial.hasta)
  const [metas, setMetas] = useState<MetasSupervisionCc>(METAS_SUPERVISION_DEFAULTS)
  const [carga, setCarga] = useState<CargaGestionSupervisionCc | null>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [sel, setSel] = useState<string>('')
  const [filtroEvaluador, setFiltroEvaluador] = useState<string>('')
  const [rango, setRango] = useState(inicial)

  const consultar = useCallback(async (d: string, h: string) => {
    if (!d || !h || d > h) {
      setErr('Revise las fechas: «Desde» debe ser menor o igual que «Hasta».')
      return
    }
    setBusy(true)
    setErr(null)
    try {
      const [cfg, c] = await Promise.all([
        loadSiacOperativo().catch(() => null),
        cargarGestionSupervisionCc({ desde: d, hasta: h, hoy: fechaSvHoy() }),
      ])
      if (cfg?.metasSupervisionCc) setMetas(cfg.metasSupervisionCc)
      setRango({ desde: d, hasta: h })
      setCarga(c)
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }, [])

  useEffect(() => {
    void consultar(inicial.desde, inicial.hasta)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- carga inicial una vez
  }, [])

  const aplicarRango = (r: { desde: string; hasta: string }) => {
    setDesde(r.desde)
    setHasta(r.hasta)
    void consultar(r.desde, r.hasta)
  }

  const resultado = useMemo(() => {
    if (!carga) return null
    const excluir = new Set(carga.agentes.map((a) => a.email))
    let supervisores = supervisoresDelRango(carga.supervisores, carga.datos, excluir)
    if (!veTodos) {
      supervisores = supervisores.filter((s) => s.email === yo)
      if (!supervisores.length && yo) supervisores = [{ email: yo, nombre: auth.profile?.nombres || yo }]
    }
    return calcularGestionSupervisionCc({
      desde: rango.desde,
      hasta: rango.hasta,
      hoy: fechaSvHoy(),
      nowMs: Date.now(),
      metas,
      supervisores,
      datos: carga.datos,
      coachingHastaHoy: carga.coachingHastaHoy,
      agentes: carga.agentes,
    })
  }, [carga, rango, metas, veTodos, yo, auth.profile?.nombres])

  const evaluador = veTodos ? filtroEvaluador : yo
  const cuadricula = useMemo(() => {
    if (!carga) return null
    return cuadriculaCoberturaColaboradorDia({
      qa: carga.datos.qa,
      actividad: carga.datos.actividad || [],
      agentes: carga.agentes,
      desde: rango.desde,
      hasta: rango.hasta,
      hoy: fechaSvHoy(),
      nowMs: Date.now(),
      metas,
      evaluador,
    })
  }, [carga, rango, metas, evaluador])

  const calidad = useMemo(() => {
    if (!carga) return null
    return calidadPorColaborador({
      qa: carga.datos.qa,
      coachingHastaHoy: carga.coachingHastaHoy,
      agentes: carga.agentes,
      supervisores: carga.supervisores,
      evaluador,
    })
  }, [carga, evaluador])

  const filas = resultado?.filas ?? []
  const filaSel = filas.find((f) => f.email === (sel || (veTodos ? '' : yo))) ?? (filas.length === 1 ? filas[0] : null)

  const exportOpts = () => ({
    desde: rango.desde,
    hasta: rango.hasta,
    generadoPor: yo || '—',
    generadoEn: new Date().toLocaleString('es-SV', { timeZone: 'America/El_Salvador' }),
    metas,
    filas,
    calidad: calidad?.filas ?? [],
    sinEvaluar: calidad?.sinEvaluar ?? [],
  })

  return (
    <div className="space-y-4">
      <section className="siac-card space-y-3 p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-bold uppercase tracking-wide text-mtps-navy">
              Gestión de supervisión · Call Center
            </h2>
            <p className="max-w-3xl text-sm text-slate-600">
              Muestra lo que cada supervisor hizo en SIAC en el período: pausas que atendió, monitoreos de
              calidad, coaching, PIP, control de piso, incidentes y reacción ante alertas de la planta. Todo
              sale de los registros del sistema; nada se escribe a mano. {veTodos ? '' : 'Usted ve solo su propia información.'}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={!filas.length}
              onClick={() => exportarCsvGestionSupervisionCc(exportOpts())}
              className="rounded border border-mtps-line px-3 py-1.5 text-sm font-semibold text-mtps-navy hover:bg-mtps-mist disabled:opacity-50"
            >
              Exportar CSV
            </button>
            <button
              type="button"
              disabled={!filas.length}
              onClick={() => exportarPdfGestionSupervisionCc(exportOpts())}
              className="rounded bg-mtps-navy px-3 py-1.5 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-50"
            >
              Exportar PDF
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-end gap-2">
          <button type="button" className="rounded border border-mtps-line px-3 py-1.5 text-xs font-semibold text-mtps-navy hover:bg-mtps-mist" onClick={() => aplicarRango(rangoSemanaJueMieActual(fechaSvHoy()))}>
            Jue–Mié en curso
          </button>
          <button type="button" className="rounded border border-mtps-line px-3 py-1.5 text-xs font-semibold text-mtps-navy hover:bg-mtps-mist" onClick={() => aplicarRango(rangoSemanaJueMieCerrada(fechaSvHoy()))}>
            Jue–Mié cerrada
          </button>
          <button type="button" className="rounded border border-mtps-line px-3 py-1.5 text-xs font-semibold text-mtps-navy hover:bg-mtps-mist" onClick={() => aplicarRango(mesActual(fechaSvHoy()))}>
            Mes actual
          </button>
          <label className="text-xs">
            <span className="siac-field-label">Desde</span>
            <input id="gestionsup-desde" name="gestionsup-desde" type="date" className="rounded border border-slate-300 px-2 py-1" value={desde} max={hasta} onChange={(e) => setDesde(e.target.value)} />
          </label>
          <label className="text-xs">
            <span className="siac-field-label">Hasta</span>
            <input id="gestionsup-hasta" name="gestionsup-hasta" type="date" className="rounded border border-slate-300 px-2 py-1" value={hasta} min={desde} onChange={(e) => setHasta(e.target.value)} />
          </label>
          <button type="button" disabled={busy} onClick={() => void consultar(desde, hasta)} className="rounded bg-mtps-navy px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50">
            {busy ? 'Consultando…' : 'Consultar'}
          </button>
        </div>
        {err ? <p className="rounded border border-rose-200 bg-rose-50 p-2 text-sm text-rose-800">{err}</p> : null}
        {carga?.avisos.length ? (
          <ul className="list-disc rounded border border-amber-200 bg-amber-50 p-2 pl-6 text-xs text-amber-900">
            {carga.avisos.map((a) => (
              <li key={a}>{a}</li>
            ))}
          </ul>
        ) : null}
      </section>

      {resultado && veTodos ? (
        <section className="grid gap-2 sm:grid-cols-4">
          {[
            ['Alertas de planta (franjas)', resultado.equipo.alertas],
            ['Alertas con reacción a tiempo', resultado.equipo.alertasConReaccion],
            ['Solicitudes de pausa canceladas esperando', resultado.equipo.solicitudesCanceladasEsperando],
            ['Capturas de planta (15 min)', resultado.equipo.capturasPlanta],
          ].map(([l, v]) => (
            <div key={String(l)} className="siac-card p-3">
              <p className="text-[11px] uppercase tracking-wide text-slate-500">{l}</p>
              <p className="font-display text-xl font-bold tabular-nums text-mtps-navy">{v}</p>
            </div>
          ))}
        </section>
      ) : null}

      <section className="siac-card overflow-x-auto p-0">
        <div className="border-b border-mtps-line px-4 py-2">
          <h3 className="text-sm font-bold text-mtps-navy">Índice de supervisión por supervisor</h3>
          <p className="text-[11px] text-slate-500">
            0 a 100. Verde desde {metas.indiceVerdeMin}, amarillo desde {metas.indiceAmarilloMin}. «Sin datos» = no hubo
            registros de ese tipo en el período; no resta ni suma. Pulse una fila para ver el detalle.
          </p>
        </div>
        <table className="min-w-full text-left text-sm">
          <thead className="bg-mtps-mist/60 text-[11px] uppercase tracking-wide text-slate-600">
            <tr>
              <th className="px-3 py-2">Supervisor</th>
              <th className="px-3 py-2">Índice</th>
              <th className="px-3 py-2">Días act.</th>
              {ORDEN_COMPONENTES_SUP.map((id) => (
                <th key={id} className="px-3 py-2" title={explicacionComponente(id, metas)}>
                  {ETIQUETAS_COMPONENTE_SUP[id]} <span className="font-normal normal-case">({PESOS_INDICE_SUPERVISION[id]})</span>
                </th>
              ))}
              <th className="px-3 py-2">Capturas planta</th>
            </tr>
          </thead>
          <tbody>
            {filas.length === 0 ? (
              <tr>
                <td colSpan={11} className="px-3 py-4 text-center text-sm text-slate-500">
                  {busy ? 'Cargando…' : 'Sin supervisores con datos en el período.'}
                </td>
              </tr>
            ) : (
              filas.map((f) => (
                <tr
                  key={f.email}
                  className={`cursor-pointer border-t border-mtps-line/60 hover:bg-mtps-mist/40 ${filaSel?.email === f.email ? 'bg-mtps-mist/60' : ''}`}
                  onClick={() => setSel(f.email)}
                >
                  <td className="px-3 py-2">
                    <span className="font-semibold text-mtps-navy">{f.nombre}</span>
                    <span className="block text-[11px] text-slate-500">{f.email}</span>
                  </td>
                  <td className="px-3 py-2">
                    <span className={`inline-block rounded border px-2 py-0.5 text-xs font-bold ${CLASE_SEM[f.semaforo]}`}>
                      {f.indice ?? '—'} · {TXT_SEM[f.semaforo]}
                    </span>
                  </td>
                  <td className="px-3 py-2 font-mono tabular-nums">{f.diasConActividad}</td>
                  {ORDEN_COMPONENTES_SUP.map((id) => (
                    <td key={id} className="px-3 py-2">
                      <Puntaje v={f.scores[id]} />
                    </td>
                  ))}
                  <td className="px-3 py-2 font-mono tabular-nums">{f.capturasPlanta}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </section>

      {filaSel ? (
        <section className="siac-card space-y-3 p-4">
          <h3 className="text-sm font-bold text-mtps-navy">
            Detalle · {filaSel.nombre}{' '}
            <span className={`ml-2 rounded border px-2 py-0.5 text-xs ${CLASE_SEM[filaSel.semaforo]}`}>
              Índice {filaSel.indice ?? '—'}
            </span>
          </h3>
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {ORDEN_COMPONENTES_SUP.map((id) => (
              <div key={id} className="rounded border border-mtps-line bg-white p-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-semibold text-mtps-navy">{ETIQUETAS_COMPONENTE_SUP[id]}</p>
                  <span className="text-xs text-slate-500">
                    peso {PESOS_INDICE_SUPERVISION[id]} · <Puntaje v={filaSel.scores[id]} />
                  </span>
                </div>
                <ul className="mt-1 list-disc space-y-0.5 pl-5 text-xs text-slate-700">
                  {detalleComponente(filaSel, id).map((t) => (
                    <li key={t}>{t}</li>
                  ))}
                </ul>
                <p className="mt-1 text-[11px] italic text-slate-500">{explicacionComponente(id, metas)}</p>
              </div>
            ))}
          </div>
          <div className="rounded border border-mtps-line bg-white p-3">
            <p className="text-sm font-semibold text-mtps-navy">Monitoreos QA por día · {filaSel.nombre}</p>
            <CuadriculaDiasQa dias={filaSel.qa.dias} metas={metas} />
          </div>
          <div className="rounded border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700">
            <p className="font-semibold text-mtps-navy">No disponible en SIAC (no entra al índice)</p>
            <ul className="mt-1 list-disc space-y-0.5 pl-5">
              {COMPONENTES_NO_DISPONIBLES_SUP.map((c) => (
                <li key={c.nombre}>
                  <strong>{c.nombre}:</strong> {c.motivo}
                </li>
              ))}
              <li>
                <strong>Cumplimientos registrados como responsable:</strong> {filaSel.cumplimientos} (informativo).
              </li>
            </ul>
          </div>
        </section>
      ) : null}

      <section className="siac-card space-y-3 p-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-mtps-navy">Calidad por colaborador</h3>
            <p className="text-[11px] text-slate-500">
              Evaluaciones QA del período, con su resultado y si ya se dio la retroalimentación (coaching). Abajo, quién
              todavía no tiene evaluación.
            </p>
          </div>
          {veTodos ? (
            <label className="text-xs">
              <span className="siac-field-label">Supervisor evaluador</span>
              <select
                id="gestionsup-evaluador"
                name="gestionsup-evaluador"
                className="rounded border border-slate-300 bg-white px-2 py-1"
                value={filtroEvaluador}
                onChange={(e) => setFiltroEvaluador(e.target.value)}
              >
                <option value="">Todos</option>
                {filas.map((f) => (
                  <option key={f.email} value={f.email}>
                    {f.nombre}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
        </div>

        {calidad && calidad.resumen.length ? (
          <div className="overflow-x-auto">
            <table className="min-w-full text-left text-xs">
              <thead className="bg-mtps-mist/60 uppercase tracking-wide text-slate-600">
                <tr>
                  <th className="px-2 py-1.5">Colaborador</th>
                  <th className="px-2 py-1.5">Evaluaciones</th>
                  <th className="px-2 py-1.5">Promedio</th>
                  <th className="px-2 py-1.5">Último puntaje</th>
                  <th className="px-2 py-1.5">Última fecha</th>
                  <th className="px-2 py-1.5">Retro pendiente</th>
                </tr>
              </thead>
              <tbody>
                {calidad.resumen.map((r) => (
                  <tr key={r.colaboradorEmail} className="border-t border-mtps-line/60">
                    <td className="px-2 py-1.5 font-semibold">{r.colaborador}</td>
                    <td className="px-2 py-1.5 tabular-nums">{r.evaluaciones}</td>
                    <td className="px-2 py-1.5 tabular-nums">{r.promedio}</td>
                    <td className="px-2 py-1.5 tabular-nums">{r.ultimoScore}</td>
                    <td className="px-2 py-1.5">{r.ultimaFecha}</td>
                    <td className={`px-2 py-1.5 font-semibold ${r.retroPendientes ? 'text-rose-700' : 'text-emerald-700'}`}>
                      {r.retroPendientes || 'No'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-sm text-slate-500">Sin evaluaciones QA en el período.</p>
        )}

        {calidad && calidad.filas.length ? (
          <div className="overflow-x-auto">
            <table className="min-w-full text-left text-xs">
              <thead className="bg-mtps-mist/60 uppercase tracking-wide text-slate-600">
                <tr>
                  <th className="px-2 py-1.5">Colaborador</th>
                  <th className="px-2 py-1.5">Fecha evento</th>
                  <th className="px-2 py-1.5">Folio</th>
                  <th className="px-2 py-1.5">Evaluador</th>
                  <th className="px-2 py-1.5">Puntaje</th>
                  <th className="px-2 py-1.5">Resultado</th>
                  <th className="px-2 py-1.5">Observaciones</th>
                  <th className="px-2 py-1.5">Retroalimentación / compromiso</th>
                </tr>
              </thead>
              <tbody>
                {calidad.filas.map((c) => (
                  <tr key={c.qaId} className="border-t border-mtps-line/60 align-top">
                    <td className="px-2 py-1.5 font-semibold">{c.colaborador}</td>
                    <td className="px-2 py-1.5">{c.fechaEvento}</td>
                    <td className="px-2 py-1.5 font-mono">{c.folio}</td>
                    <td className="px-2 py-1.5">{c.evaluador}</td>
                    <td className={`px-2 py-1.5 font-mono font-semibold ${c.aprobado ? 'text-emerald-700' : 'text-rose-700'}`}>{c.score}</td>
                    <td className="px-2 py-1.5">
                      {c.clasificacion || (c.aprobado ? 'Aprobado' : 'No aprobado')}
                      {c.critico ? <span className="ml-1 rounded bg-rose-600 px-1 text-[10px] font-bold text-white">CRÍTICO</span> : null}
                    </td>
                    <td className="max-w-xs px-2 py-1.5 text-slate-600">{c.observaciones || '—'}</td>
                    <td className="max-w-xs px-2 py-1.5">
                      <span className={c.retro.estado === 'pendiente' ? 'font-semibold text-rose-700' : c.retro.estado === 'hecha' ? 'text-emerald-700' : 'text-slate-500'}>
                        {TEXTO_RETRO[c.retro.estado]}
                      </span>
                      {c.retro.coachingFolio ? (
                        <span className="block text-[11px] text-slate-500">
                          {c.retro.coachingFolio} · {c.retro.coachingFecha}
                        </span>
                      ) : null}
                      {c.retro.compromiso ? <span className="block text-[11px] text-slate-600">«{c.retro.compromiso}»</span> : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}

        {cuadricula ? (
          <div className="space-y-2">
            <div className="rounded border border-amber-200 bg-amber-50/70 p-3 text-xs text-amber-900">
              <p className="font-semibold">
                Colaboradores pendientes de monitoreo hoy ({fechaSvHoy()}): {cuadricula.pendientesHoy.length}
              </p>
              <p className="mt-1">
                {cuadricula.pendientesHoy.length
                  ? cuadricula.pendientesHoy.map((p) => p.nombre).join(' · ')
                  : 'Todos los colaboradores activos de hoy ya tienen su monitoreo.'}
              </p>
            </div>
            <p className="text-xs font-semibold text-mtps-navy">
              Cobertura por colaborador y día hábil{evaluador ? ' (solo QA de este evaluador)' : ' (QA de cualquier supervisor)'}
            </p>
            <div className="overflow-x-auto">
              <table className="min-w-full text-left text-xs">
                <thead className="bg-mtps-mist/60 uppercase tracking-wide text-slate-600">
                  <tr>
                    <th className="px-2 py-1.5">Colaborador</th>
                    {cuadricula.fechas.map((f) => (
                      <th key={f} className="px-2 py-1.5 whitespace-nowrap">{diaCorto(f)}</th>
                    ))}
                    <th className="px-2 py-1.5">Días con QA</th>
                  </tr>
                </thead>
                <tbody>
                  {cuadricula.filas.map((r) => (
                    <tr key={r.colaboradorEmail} className="border-t border-mtps-line/60">
                      <td className="px-2 py-1.5 font-semibold">{r.colaborador}</td>
                      {r.celdas.map((c) => (
                        <td key={c.fecha} className="px-2 py-1.5">
                          <span className={`inline-block rounded px-1.5 py-0.5 ${CLASE_CELDA[c.estado]}`} title={TXT_CELDA[c.estado]}>
                            {TXT_CELDA[c.estado]}
                          </span>
                        </td>
                      ))}
                      <td className="px-2 py-1.5 tabular-nums">{r.diasOk}/{r.diasActivo}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="mt-1 text-[11px] text-slate-500">
                ✓ = recibió al menos {metas.minQaPorColaboradorDia} monitoreo ese día · Pendiente = estaba activo y no fue monitoreado ·
                «—» = no estuvo activo ese día (sin gestiones ni llamadas) · hoy queda «Pendiente (hoy)» hasta el fin de jornada ({metas.horaFinJornada}).
              </p>
            </div>
          </div>
        ) : null}

        {calidad ? (
          <div className="rounded border border-amber-200 bg-amber-50/70 p-3 text-xs text-amber-900">
            <p className="font-semibold">
              Colaboradores sin evaluación QA en el período{evaluador ? ' (por este evaluador)' : ''}: {calidad.sinEvaluar.length}
            </p>
            {calidad.sinEvaluar.length ? (
              <p className="mt-1">{calidad.sinEvaluar.map((p) => p.nombre).join(' · ')}</p>
            ) : (
              <p className="mt-1">Todos tienen al menos una evaluación.</p>
            )}
          </div>
        ) : null}
      </section>
    </div>
  )
}
