/**
 * Alertas para la jefatura (ROOT, ADMIN, JEFE_CC) sobre los supervisores — lógica pura.
 *
 * «Supervisores que requieren atención» junta dos cosas:
 *  1. Hoy, en vivo: tareas personales ya vencidas de cada supervisor (mismos registros y horas
 *     límite que la vista «Eficiencia supervisores»).
 *  2. Último periodo cerrado (jueves a miércoles anterior): supervisores con eficiencia roja
 *     (< 70 %) o amarilla (< 85 %, las metas `indiceAmarilloMin` / `indiceVerdeMin`).
 * No envía correos: solo se ve dentro de SIAC.
 */
import { limiteMsSup, type TareaSup, diaSemanaSup, estadoPorHoraSup } from './pendientesSupervisorCc'
import { esDiaHabilSup } from './gestionSupervisionCc'
import {
  type ChecklistEfSup,
  type CoachingEfSup,
  type DatosEficienciaSup,
  type FlashEfSup,
  type HuddleEfSup,
  type MarcaSupDoc,
  calcularEficienciaSupervisoresSup,
} from './eficienciaSupervisorCc'
import type { MetasSupervisionCc, PersonaSup, QaSupIn } from './gestionSupervisionCc'

/** Revisión semanal de la jefatura: jueves (mismo día que el Informe Semanal). */
export const DIA_REVISION_JEFATURA = 4
/** Hora límite de la revisión semanal de la jefatura (supuesto: después del informe de la mañana). */
export const HORA_REVISION_JEFATURA = '15:00'
/** Id de la marca manual «revisión semanal hecha» que guarda el jefe. */
export const ID_TAREA_REVISION_JEFATURA = 'revision-jefatura'
/** Días hábiles aproximados del periodo cerrado (jue–mié = 5). */
export const DIAS_PERIODO_CERRADO = 5

const RE_YMD = /^\d{4}-\d{2}-\d{2}$/

function sumarDias(ymd: string, n: number): string {
  const d = new Date(`${ymd}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

/** Último ciclo jueves–miércoles ya cerrado antes de `hoy` (si hoy es jueves, el que cerró ayer). */
export function periodoCerradoJueMieSup(hoy: string): { desde: string; hasta: string } {
  if (!RE_YMD.test(hoy)) return { desde: hoy, hasta: hoy }
  const dow = diaSemanaSup(hoy) // 0 dom … 6 sáb
  const diasDesdeMiercoles = (dow - 3 + 7) % 7 || 7
  const hasta = sumarDias(hoy, -diasDesdeMiercoles)
  return { desde: sumarDias(hasta, -6), hasta }
}

export type SupervisoresDelEquipoSup = PersonaSup[]

/** Supervisores cuyo propio trabajo de supervisión ya está vencido hoy. */
export type VencidasHoySup = {
  email: string
  nombre: string
  tareas: string[]
  /** No tiene ningún registro suyo hoy (checklist, huddle, QA, coaching, flash o marca). */
  sinRegistro: boolean
}

export type AlertaPeriodoSup = {
  email: string
  nombre: string
  eficienciaPct: number | null
  cumplimientoPct: number | null
  atrasoPromMin: number | null
  diasEnTurno: number
  tarde: number
  incumplidas: number
  semaforo: 'rojo' | 'amarillo'
}

export type AlertasJefaturaSup = {
  hoy: string
  vencidasHoy: VencidasHoySup[]
  periodo: { desde: string; hasta: string }
  periodoAlertas: AlertaPeriodoSup[]
  /** Total de supervisores que requieren atención (sin repetir). */
  total: number
}

export type DatosAlertasJefaturaSup = {
  hoy: string
  ahoraMs: number
  metas: MetasSupervisionCc
  supervisores: SupervisoresDelEquipoSup
  checklists: ChecklistEfSup[]
  huddles: HuddleEfSup[]
  qa: QaSupIn[]
  coachings: CoachingEfSup[]
  flashes: FlashEfSup[]
  marcas: MarcaSupDoc[]
  /** Gestiones largas de cada día del periodo cerrado y de hoy (para tareas de equipo: no se atribuyen). */
  gestionesLargasPorDia: Record<string, number>
}

/** true si el supervisor tiene algún registro suyo hoy. */
function tieneRegistroPropio(d: DatosAlertasJefaturaSup, email: string): boolean {
  const e = String(email || '').trim().toLowerCase()
  const hoy = d.hoy
  return (
    d.checklists.some((c) => c.fecha === hoy && String(c.supervisorEmail || '').trim().toLowerCase() === e) ||
    d.huddles.some((h) => h.fecha === hoy && String(h.supervisorEmail || '').trim().toLowerCase() === e) ||
    d.qa.some((q) => q.fecha === hoy && String(q.evaluadorEmail || '').trim().toLowerCase() === e) ||
    d.coachings.some((c) => c.fechaSesion === hoy && String(c.coachEmail || '').trim().toLowerCase() === e) ||
    d.flashes.some((f) => f.fecha === hoy && String(f.supervisorEmail || '').trim().toLowerCase() === e) ||
    d.marcas.some((m) => m.fecha === hoy && String(m.supervisorEmail || '').trim().toLowerCase() === e)
  )
}

function datosEf(d: DatosAlertasJefaturaSup, desde: string, hasta: string): DatosEficienciaSup {
  return {
    desde,
    hasta,
    hoy: d.hoy,
    ahoraMs: d.ahoraMs,
    metas: d.metas,
    supervisores: d.supervisores,
    checklists: d.checklists,
    huddles: d.huddles,
    qa: d.qa,
    coachings: d.coachings,
    flashes: d.flashes,
    marcas: d.marcas,
    gestionesLargasPorDia: d.gestionesLargasPorDia,
  }
}

const ORDEN_SEMAFORO = { rojo: 0, amarillo: 1 } as const

export function calcularAlertasJefaturaSup(d: DatosAlertasJefaturaSup): AlertasJefaturaSup {
  // — Hoy —
  // Se evalúan todos los supervisores aunque no tengan registros: una apertura que no existe ya
  // está vencida a las 07:00. Sin embargo, si el supervisor no tiene ningún registro propio hoy,
  // solo se avisa a partir del corte mañana/tarde (12:00): antes puede ser ausencia justificada
  // o un turno de tarde (supuesto; ver manual 28).
  const habil = esDiaHabilSup(d.hoy)
  const limiteSinRegistro = limiteMsSup(d.hoy, d.metas.horaCorteManana)
  const hoyRes = calcularEficienciaSupervisoresSup(datosEf(d, d.hoy, d.hoy), { incluirDiasSinRegistro: true })
  const vencidasHoy: VencidasHoySup[] = !habil
    ? []
    : hoyRes.filas
        .map((f) => {
          const sinRegistro = !tieneRegistroPropio(d, f.email)
          if (sinRegistro && d.ahoraMs < limiteSinRegistro) return null
          const tareas = f.registros
            .filter((r) => r.fecha === d.hoy && r.estado === 'incumplida')
            .map((r) => `${r.titulo} (límite ${r.horaLimite})`)
          return tareas.length ? { email: f.email, nombre: f.nombre, tareas, sinRegistro } : null
        })
        .filter((x): x is VencidasHoySup => x != null)
        .sort(
          (a, b) =>
            Number(a.sinRegistro) - Number(b.sinRegistro) ||
            b.tareas.length - a.tareas.length ||
            a.nombre.localeCompare(b.nombre, 'es')
        )

  // — Periodo cerrado jue–mié —
  const periodo = periodoCerradoJueMieSup(d.hoy)
  const perRes = calcularEficienciaSupervisoresSup(datosEf(d, periodo.desde, periodo.hasta))
  const periodoAlertas: AlertaPeriodoSup[] = perRes.filas
    .filter((f) => f.semaforo === 'rojo' || f.semaforo === 'amarillo')
    .map((f) => ({
      email: f.email,
      nombre: f.nombre,
      eficienciaPct: f.eficienciaPct,
      cumplimientoPct: f.cumplimientoPct,
      atrasoPromMin: f.atrasoPromMin,
      diasEnTurno: f.diasEnTurno,
      tarde: f.tarde,
      incumplidas: f.incumplidas,
      semaforo: f.semaforo as 'rojo' | 'amarillo',
    }))
    .sort(
      (a, b) =>
        ORDEN_SEMAFORO[a.semaforo] - ORDEN_SEMAFORO[b.semaforo] ||
        (a.eficienciaPct ?? 0) - (b.eficienciaPct ?? 0) ||
        a.nombre.localeCompare(b.nombre, 'es')
    )

  const total = new Set([...vencidasHoy.map((x) => x.email), ...periodoAlertas.map((x) => x.email)]).size
  return { hoy: d.hoy, vencidasHoy, periodo, periodoAlertas, total }
}

/** Tarea semanal del jefe: revisión y evaluación de supervisores (jueves, hasta las 15:00). */
export function tareaRevisionJefaturaSup(opts: { hoy: string; ahoraMs: number; marcas: Record<string, number> }): TareaSup | null {
  if (diaSemanaSup(opts.hoy) !== DIA_REVISION_JEFATURA) return null
  const hecha = (opts.marcas[ID_TAREA_REVISION_JEFATURA] ?? 0) > 0
  return {
    id: ID_TAREA_REVISION_JEFATURA,
    titulo: 'Revisión semanal de supervisores (jueves)',
    detalle:
      'Revise «Supervisores que requieren atención», abra «Eficiencia supervisores» del último ciclo jueves–miércoles cerrado y documente la evaluación de cada supervisor.',
    horaLimite: HORA_REVISION_JEFATURA,
    estado: estadoPorHoraSup(hecha, Date.parse(`${opts.hoy}T${HORA_REVISION_JEFATURA}:00-06:00`), opts.ahoraMs),
    pestana: 'eficiencia-sup',
    accion: 'Eficiencia supervisores → «Ver detalle» → «Documentar evaluación»',
    fuente: 'Manual del Jefe de Call Center (28)',
    manual: true,
  }
}
