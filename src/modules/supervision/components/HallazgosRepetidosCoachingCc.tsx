/**
 * Coaching → «Hallazgos repetidos»: colaboradores que acumulan el mismo hallazgo de calidad (criterio
 * fallado, incumplimiento crítico o alerta) en el ciclo jueves–miércoles o en el mes en curso.
 * Umbral en Mantenimiento → Operativo (por defecto 3 en el ciclo y 5 en el mes).
 */
import { useCallback, useEffect, useState } from 'react'
import { useDirectorioNombresColaboradores } from '@/core/colaboradores/useDirectorioNombresColaboradores'
import { fechaSvHoy } from '@/modules/callcenter/api/llamadasDiaCc'
import { listarMonitoreoCalidadCc } from '@/modules/callcenter/api/monitoreoCalidadCc'
import { listarCoachingCc } from '@/modules/callcenter/api/coachingCc'
import { loadSiacOperativo } from '@/modules/mantenimiento/api/siacOperativo'
import {
  HALLAZGOS_REPETIDOS_DEFAULT,
  LABEL_TIPO_HALLAZGO_QA,
  cicloJueMieDeFechaCc,
  detectarHallazgosRepetidosCc,
  mesCalendarioDeFechaCc,
  periodosHallazgosEnCursoCc,
  textoHallazgoRepetidoCc,
  type HallazgoRepetidoCc,
} from '@/modules/callcenter/lib/hallazgosCalidadCc'

export function HallazgosRepetidosCoachingCc({
  onPreparar,
  revision = 0,
}: {
  onPreparar: (h: HallazgoRepetidoCc) => void
  /** Cambia al guardar un coaching para recargar. */
  revision?: number
}) {
  const { nombreColaborador } = useDirectorioNombresColaboradores()
  const [lista, setLista] = useState<HallazgoRepetidoCc[]>([])
  const [umbral, setUmbral] = useState(HALLAZGOS_REPETIDOS_DEFAULT)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [verAtendidos, setVerAtendidos] = useState(false)

  const cargar = useCallback(async () => {
    setBusy(true)
    setErr(null)
    try {
      const hoy = fechaSvHoy()
      const cfg = await loadSiacOperativo().catch(() => null)
      const u = cfg
        ? { umbralCiclo: cfg.metasSupervisionCc.hallazgoRepetidoCiclo, umbralMes: cfg.metasSupervisionCc.hallazgoRepetidoMes }
        : HALLAZGOS_REPETIDOS_DEFAULT
      setUmbral(u)
      const c = cicloJueMieDeFechaCc(hoy)
      const m = mesCalendarioDeFechaCc(hoy)
      const desde = c.desde < m.desde ? c.desde : m.desde
      const [qa, coachings] = await Promise.all([
        listarMonitoreoCalidadCc({ desde, hasta: hoy, max: 500 }),
        listarCoachingCc({ desde, hasta: hoy, max: 200 }),
      ])
      setLista(detectarHallazgosRepetidosCc(qa, coachings, periodosHallazgosEnCursoCc(hoy, u)))
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }, [])

  useEffect(() => {
    void cargar()
  }, [cargar, revision])

  const visibles = lista.filter((h) => verAtendidos || !h.atendido)
  return (
    <section className="border border-amber-300 bg-amber-50/40 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-amber-950">
          Hallazgos repetidos · suman para el coaching
        </h3>
        <div className="flex items-center gap-2 text-xs">
          <label className="flex items-center gap-1">
            <input type="checkbox" checked={verAtendidos} onChange={(e) => setVerAtendidos(e.target.checked)} /> Ver atendidos
          </label>
          <button type="button" className="rounded border border-mtps-navy px-2 py-0.5 font-semibold text-mtps-navy" onClick={() => void cargar()}>
            {busy ? 'Cargando…' : 'Actualizar'}
          </button>
        </div>
      </div>
      <p className="mt-1 text-[11px] text-slate-600">
        El mismo hallazgo en {umbral.umbralCiclo || '—'} evaluaciones del ciclo jueves–miércoles o en {umbral.umbralMes || '—'} del
        mes en curso (configurable en Mantenimiento → Operativo). Se da por atendido con un coaching posterior.
      </p>
      {err ? <p className="mt-1 text-xs text-red-800">{err}</p> : null}
      {visibles.length === 0 && !busy ? (
        <p className="mt-2 text-xs text-slate-600">Sin hallazgos repetidos pendientes de coaching.</p>
      ) : (
        <ul className="mt-2 space-y-1">
          {visibles.map((h) => (
            <li key={`${h.agenteEmail}|${h.clave}|${h.periodo}`} className="flex flex-wrap items-center justify-between gap-2 rounded border border-amber-200 bg-white px-2 py-1.5 text-xs">
              <span>
                <strong>{nombreColaborador({ email: h.agenteEmail })}</strong> · {LABEL_TIPO_HALLAZGO_QA[h.tipo]}: {textoHallazgoRepetidoCc(h)}
                <span className="block text-[11px] text-slate-500">
                  QA: {h.evaluaciones.map((e) => `${e.folio} (${e.fecha}${e.gestionTicket ? ` · ${e.gestionTicket}` : ''})`).join(', ')}
                  {h.atendido ? ` · Coaching ${h.coachingFecha}` : ''}
                </span>
              </span>
              {h.atendido ? (
                <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-900">Atendido</span>
              ) : (
                <button type="button" className="rounded bg-mtps-navy px-2 py-1 text-[11px] font-semibold text-white" onClick={() => onPreparar(h)}>
                  Preparar coaching
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
