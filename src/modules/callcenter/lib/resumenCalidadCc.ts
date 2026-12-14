/**
 * Resumen de calidad por supervisor y por colaborador (lógica pura) para «Calidad (resumen)».
 */
import { esEvaluacionVinculada } from './calidadVinculadaCc'
import type { HallazgoRepetidoCc } from './hallazgosCalidadCc'
import { correccionVencida, type CorreccionCalidad } from './correccionesCalidadCc'

/** Lo que el resumen necesita de cada corrección de calidad. */
export type CorreccionResumenIn = Pick<
  CorreccionCalidad,
  'estado' | 'fechaLimite' | 'agenteEmail' | 'solicitadoPorEmail' | 'corregidoPorEmail' | 'corregidoPorRol'
>

export type EvalResumenIn = {
  agenteEmail: string
  evaluadorEmail: string
  score: number
  aprobado?: boolean
  incumplimientoCritico?: boolean
  origenEvaluacion?: unknown
  gestionId?: unknown
}

export type RevisionResumenIn = {
  estado: string
  revisadoPorEmail: string
  enviadoMonitoreoPorEmail: string
}

export type FilaSupervisorCalidad = {
  email: string
  evaluaciones: number
  muestreo: number
  vinculadas: number
  puntajePromedio: number | null
  aprobadas: number
  criticas: number
  quejasAprobadas: number
  quejasEnviadasMonitoreo: number
  quejasMonitoreadas: number
  /** Correcciones de gestiones (no quejas) que pidió o registró. */
  correccionesPedidas: number
  correccionesRegistradas: number
}

export type FilaColaboradorCalidad = {
  email: string
  evaluaciones: number
  puntajePromedio: number | null
  noAprobadas: number
  criticas: number
  hallazgosRepetidos: HallazgoRepetidoCc[]
  correccionesPendientes: number
  correccionesVencidas: number
  correccionesCorregidas: number
}

const low = (s: unknown) => String(s ?? '').trim().toLowerCase()
const prom = (xs: number[]) => (xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : null)

export function resumirCalidadPorPersonaCc(
  evals: EvalResumenIn[],
  revisiones: RevisionResumenIn[],
  hallazgos: HallazgoRepetidoCc[],
  correcciones: CorreccionResumenIn[] = [],
  hoy = ''
): { supervisores: FilaSupervisorCalidad[]; colaboradores: FilaColaboradorCalidad[] } {
  const sup = new Map<string, FilaSupervisorCalidad & { scores: number[] }>()
  const col = new Map<string, FilaColaboradorCalidad & { scores: number[] }>()
  const nuevoCol = (email: string): FilaColaboradorCalidad & { scores: number[] } => ({
    email,
    evaluaciones: 0,
    puntajePromedio: null,
    noAprobadas: 0,
    criticas: 0,
    hallazgosRepetidos: [],
    correccionesPendientes: 0,
    correccionesVencidas: 0,
    correccionesCorregidas: 0,
    scores: [],
  })
  const s = (email: string) => {
    let f = sup.get(email)
    if (!f) {
      f = { email, evaluaciones: 0, muestreo: 0, vinculadas: 0, puntajePromedio: null, aprobadas: 0, criticas: 0, quejasAprobadas: 0, quejasEnviadasMonitoreo: 0, quejasMonitoreadas: 0, correccionesPedidas: 0, correccionesRegistradas: 0, scores: [] }
      sup.set(email, f)
    }
    return f
  }
  for (const e of evals) {
    const ev = low(e.evaluadorEmail)
    const ag = low(e.agenteEmail)
    if (ev) {
      const f = s(ev)
      f.evaluaciones += 1
      if (esEvaluacionVinculada(e)) f.vinculadas += 1
      else f.muestreo += 1
      f.scores.push(e.score)
      if (e.aprobado) f.aprobadas += 1
      if (e.incumplimientoCritico) f.criticas += 1
    }
    if (ag) {
      let c = col.get(ag)
      if (!c) {
        c = nuevoCol(ag)
        col.set(ag, c)
      }
      c.evaluaciones += 1
      c.scores.push(e.score)
      if (e.aprobado === false) c.noAprobadas += 1
      if (e.incumplimientoCritico) c.criticas += 1
    }
  }
  for (const r of revisiones) {
    if (r.estado === 'APROBADA' && low(r.revisadoPorEmail)) s(low(r.revisadoPorEmail)).quejasAprobadas += 1
    if (low(r.enviadoMonitoreoPorEmail)) s(low(r.enviadoMonitoreoPorEmail)).quejasEnviadasMonitoreo += 1
    if (r.estado === 'MONITOREADA' && low(r.revisadoPorEmail)) s(low(r.revisadoPorEmail)).quejasMonitoreadas += 1
  }
  for (const h of hallazgos) {
    const ag = low(h.agenteEmail)
    let c = col.get(ag)
    if (!c) {
      c = nuevoCol(ag)
      col.set(ag, c)
    }
    c.hallazgosRepetidos.push(h)
  }
  for (const k of correcciones) {
    const ag = low(k.agenteEmail)
    if (ag) {
      let c = col.get(ag)
      if (!c) {
        c = nuevoCol(ag)
        col.set(ag, c)
      }
      if (k.estado === 'SOLICITADA') {
        c.correccionesPendientes += 1
        if (hoy && correccionVencida(k, hoy)) c.correccionesVencidas += 1
      } else if (k.estado === 'CORREGIDA') c.correccionesCorregidas += 1
    }
    const pidio = low(k.solicitadoPorEmail)
    if (pidio) s(pidio).correccionesPedidas += 1
    if (k.estado === 'CORREGIDA' && k.corregidoPorRol === 'SUPERVISION' && low(k.corregidoPorEmail)) {
      s(low(k.corregidoPorEmail)).correccionesRegistradas += 1
    }
  }
  const supervisores = [...sup.values()]
    .map(({ scores, ...f }) => ({ ...f, puntajePromedio: prom(scores) }))
    .sort((a, b) => b.evaluaciones - a.evaluaciones || a.email.localeCompare(b.email))
  const colaboradores = [...col.values()]
    .map(({ scores, ...f }) => ({ ...f, puntajePromedio: prom(scores) }))
    .sort((a, b) => b.hallazgosRepetidos.length - a.hallazgosRepetidos.length || (a.puntajePromedio ?? 101) - (b.puntajePromedio ?? 101) || a.email.localeCompare(b.email))
  return { supervisores, colaboradores }
}
