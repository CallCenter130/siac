/**
 * Hallazgos repetitivos de calidad (lógica pura, sin Firebase ni React).
 *
 * Un hallazgo es lo que una evaluación QA marca como falla:
 * - CRITERIO: un criterio calificado con nivel 1 o 2 (no cumple / cumple parcialmente);
 * - CRITICO: un incumplimiento crítico marcado (información incorrecta, registro incorrecto…);
 * - ALERTA: una alerta de integridad / datos.
 * Si un colaborador acumula el MISMO hallazgo en varias evaluaciones distintas dentro de un período,
 * suma para el coaching («cocheo»): sale como sugerencia en Coaching y en Pendientes del supervisor.
 *
 * Umbral (Mantenimiento → Operativo → metas de supervisión):
 * - `hallazgoRepetidoCiclo` (por defecto 3) veces en el ciclo jueves–miércoles (America/El_Salvador);
 * - `hallazgoRepetidoMes` (por defecto 5) veces en el mes calendario completo.
 * 0 desactiva ese período. Cuenta evaluaciones distintas (una evaluación no suma dos veces el mismo hallazgo).
 * Se considera atendido cuando hay un coaching del colaborador con fecha igual o posterior a la última
 * evaluación del grupo, o que cita alguna de esas evaluaciones.
 */
import {
  ITEMS_MONITOREO_CC,
  LABEL_BANDERA_ROJA_CC,
  LABEL_ERROR_CRITICO_QA,
  type BanderaRojaCc,
  type ErrorCriticoQa,
} from './criteriosQaCc'

export type TipoHallazgoQa = 'CRITERIO' | 'CRITICO' | 'ALERTA'

/** Niveles 1–2 = criterio fallado (3 = cumple con detalle menor). */
export const NIVEL_MAX_CRITERIO_FALLADO = 2

export const HALLAZGOS_REPETIDOS_DEFAULT = { umbralCiclo: 3, umbralMes: 5 }

export const LABEL_TIPO_HALLAZGO_QA: Record<TipoHallazgoQa, string> = {
  CRITERIO: 'Criterio fallado',
  CRITICO: 'Incumplimiento crítico',
  ALERTA: 'Alerta de integridad',
}

export type HallazgoQa = { clave: string; tipo: TipoHallazgoQa; codigo: string; etiqueta: string }

export type EvaluacionHallazgoIn = {
  id: string
  folio?: string
  fecha: string
  agenteEmail: string
  evaluadorEmail?: string
  items?: Record<string, number>
  erroresCriticos?: string[]
  banderasRojas?: string[]
  gestionId?: string
  gestionTicket?: string
}

export type CoachingHallazgoIn = {
  agenteEmail: string
  fechaSesion: string
  monitoreoIds?: string[]
}

const low = (s: unknown) => String(s ?? '').trim().toLowerCase()

export function hallazgosDeEvaluacionCc(e: EvaluacionHallazgoIn): HallazgoQa[] {
  const out: HallazgoQa[] = []
  for (const it of ITEMS_MONITOREO_CC) {
    const n = Number(e.items?.[it.id])
    if (Number.isFinite(n) && n >= 1 && n <= NIVEL_MAX_CRITERIO_FALLADO) {
      out.push({ clave: `CRITERIO:${it.id}`, tipo: 'CRITERIO', codigo: it.id, etiqueta: it.label })
    }
  }
  for (const c of new Set(e.erroresCriticos || [])) {
    const etiqueta = LABEL_ERROR_CRITICO_QA[c as ErrorCriticoQa]
    if (etiqueta) out.push({ clave: `CRITICO:${c}`, tipo: 'CRITICO', codigo: c, etiqueta })
  }
  for (const b of new Set(e.banderasRojas || [])) {
    const etiqueta = LABEL_BANDERA_ROJA_CC[b as BanderaRojaCc]
    if (etiqueta) out.push({ clave: `ALERTA:${b}`, tipo: 'ALERTA', codigo: b, etiqueta })
  }
  return out
}

export type PeriodoHallazgo = { periodo: 'CICLO' | 'MES'; desde: string; hasta: string; umbral: number }

export type HallazgoRepetidoCc = HallazgoQa & {
  agenteEmail: string
  periodo: 'CICLO' | 'MES'
  desde: string
  hasta: string
  umbral: number
  veces: number
  evaluaciones: Array<{ id: string; folio: string; fecha: string; gestionTicket?: string }>
  ultimaFecha: string
  /** Hay coaching posterior (o que cita esas evaluaciones). */
  atendido: boolean
  coachingFecha?: string
}

const sumarDias = (ymd: string, n: number) => {
  const x = new Date(`${ymd}T12:00:00Z`)
  x.setUTCDate(x.getUTCDate() + n)
  return x.toISOString().slice(0, 10)
}

/** Ciclo jueves–miércoles que contiene la fecha (día SV, YYYY-MM-DD). `atras` = ciclos hacia atrás. */
export function cicloJueMieDeFechaCc(ymd: string, atras = 0): { desde: string; hasta: string } {
  const dow = new Date(`${ymd}T12:00:00Z`).getUTCDay()
  const desde = sumarDias(ymd, -((dow - 4 + 7) % 7) - 7 * atras)
  return { desde, hasta: sumarDias(desde, 6) }
}

/** Mes calendario completo que contiene la fecha. */
export function mesCalendarioDeFechaCc(ymd: string): { desde: string; hasta: string } {
  const [y, m] = ymd.split('-').map(Number)
  const ultimo = new Date(Date.UTC(y, m, 0)).getUTCDate()
  const mm = String(m).padStart(2, '0')
  return { desde: `${y}-${mm}-01`, hasta: `${y}-${mm}-${String(ultimo).padStart(2, '0')}` }
}

/** Períodos por defecto para Pendientes y Coaching: ciclo en curso y mes en curso. */
export function periodosHallazgosEnCursoCc(
  hoy: string,
  umbrales: { umbralCiclo: number; umbralMes: number }
): PeriodoHallazgo[] {
  const out: PeriodoHallazgo[] = []
  if (umbrales.umbralCiclo > 0) out.push({ periodo: 'CICLO', ...cicloJueMieDeFechaCc(hoy), umbral: umbrales.umbralCiclo })
  if (umbrales.umbralMes > 0) out.push({ periodo: 'MES', ...mesCalendarioDeFechaCc(hoy), umbral: umbrales.umbralMes })
  return out
}

export function detectarHallazgosRepetidosCc(
  evaluaciones: EvaluacionHallazgoIn[],
  coachings: CoachingHallazgoIn[],
  periodos: PeriodoHallazgo[]
): HallazgoRepetidoCc[] {
  const out: HallazgoRepetidoCc[] = []
  const yaCiclo = new Set<string>()
  // CICLO primero: si el mismo hallazgo ya salió en el ciclo, no se repite por el mes.
  const orden = [...periodos].sort((a, b) => (a.periodo === b.periodo ? 0 : a.periodo === 'CICLO' ? -1 : 1))
  for (const p of orden) {
    if (!(p.umbral > 0)) continue
    const grupos = new Map<string, { h: HallazgoQa; agente: string; evs: EvaluacionHallazgoIn[] }>()
    for (const e of evaluaciones) {
      if (!e.fecha || e.fecha < p.desde || e.fecha > p.hasta) continue
      const agente = low(e.agenteEmail)
      if (!agente) continue
      for (const h of hallazgosDeEvaluacionCc(e)) {
        const k = `${agente}|${h.clave}`
        const g = grupos.get(k) || { h, agente, evs: [] }
        if (!g.evs.some((x) => x.id === e.id)) g.evs.push(e)
        grupos.set(k, g)
      }
    }
    for (const [k, g] of grupos) {
      if (g.evs.length < p.umbral) continue
      if (p.periodo === 'MES' && yaCiclo.has(k)) continue
      if (p.periodo === 'CICLO') yaCiclo.add(k)
      const evs = [...g.evs].sort((a, b) => a.fecha.localeCompare(b.fecha))
      const ultimaFecha = evs[evs.length - 1].fecha
      const ids = new Set(evs.map((e) => e.id))
      const coach = coachings
        .filter(
          (c) =>
            low(c.agenteEmail) === g.agente &&
            (c.fechaSesion >= ultimaFecha || (c.monitoreoIds || []).some((id) => ids.has(id)))
        )
        .sort((a, b) => b.fechaSesion.localeCompare(a.fechaSesion))[0]
      out.push({
        ...g.h,
        agenteEmail: g.agente,
        periodo: p.periodo,
        desde: p.desde,
        hasta: p.hasta,
        umbral: p.umbral,
        veces: evs.length,
        evaluaciones: evs.map((e) => ({ id: e.id, folio: e.folio || e.id, fecha: e.fecha, gestionTicket: e.gestionTicket || undefined })),
        ultimaFecha,
        atendido: Boolean(coach),
        coachingFecha: coach?.fechaSesion,
      })
    }
  }
  return out.sort(
    (a, b) =>
      Number(a.atendido) - Number(b.atendido) ||
      b.veces - a.veces ||
      a.agenteEmail.localeCompare(b.agenteEmail) ||
      a.clave.localeCompare(b.clave)
  )
}

/** Texto corto: «Exactitud de la información · 3 veces en el ciclo 2026-12-10 a 2026-12-16». */
export function textoHallazgoRepetidoCc(h: HallazgoRepetidoCc): string {
  const per = h.periodo === 'CICLO' ? `el ciclo ${h.desde} a ${h.hasta}` : `el mes ${h.desde.slice(0, 7)}`
  return `${h.etiqueta} · ${h.veces} veces en ${per}`
}
