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
import { buscarAlertaQuitadaSup, mapaAlertasQuitadasSup, type AlertaQuitadaSup } from './alertasQuitadasSupCc'

/** Revisión semanal de la jefatura: jueves (mismo día que el Informe Semanal). */
export const DIA_REVISION_JEFATURA = 4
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
  /** Mismas tareas con su id (`apertura`, `huddle`…), para poder quitar la alerta. */
  tareasDetalle: { tareaId: string; texto: string }[]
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
  /** Alertas quitadas por la jefatura (activas e inactivas). */
  quitadas?: AlertaQuitadaSup[]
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

function quitada(d: DatosAlertasJefaturaSup, fecha: string, tareaId: string, supervisorEmail: string): boolean {
  if (!d.quitadas || !d.quitadas.length) return false
  return Boolean(buscarAlertaQuitadaSup(mapaAlertasQuitadasSup(d.quitadas), fecha, tareaId, supervisorEmail))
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
          const tareasDetalle = f.registros
            .filter((r) => r.fecha === d.hoy && r.estado === 'incumplida')
            .filter((r) => !quitada(d, r.fecha, r.tareaId, f.email))
            .map((r) => ({ tareaId: r.tareaId, texto: `${r.titulo} (límite ${r.horaLimite})` }))
          const tareas = tareasDetalle.map((x) => x.texto)
          return tareas.length ? { email: f.email, nombre: f.nombre, tareas, tareasDetalle, sinRegistro } : null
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
    .filter((f) => !quitada(d, periodo.desde, 'periodo', f.email))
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

/**
 * Revisión semanal de la jefatura: aparece el jueves y vence ese jueves a las 15:00. Pasada esa
 * hora se pone roja («vencida»), pero NO desaparece: sigue visible, en rojo y con «vencida desde
 * el jueves … 15:00», y se arrastra a los días y semanas siguientes hasta que el jefe la marque
 * como verificada. Cada jueves abre su propia revisión (id `revision-jefatura:AAAA-MM-DD`).
 * La marca se guarda en `ccPendientesSupMarcas/{jueves}_{correoDelJefe}`.
 */
/** Hora límite (jueves, hora SV) de la revisión semanal de la jefatura. */
export const HORA_REVISION_JEFATURA = '15:00'
export const SEMANAS_REVISION_JEFATURA_MAX = 8
/**
 * Primer jueves con revisión semanal (publicación de la función). Las revisiones anteriores no se
 * arrastran: no existían.
 */
export const INICIO_REVISION_JEFATURA = '2026-12-10'

export function idRevisionJefaturaSup(jueves: string): string {
  return `${ID_TAREA_REVISION_JEFATURA}:${jueves}`
}

/** Jueves (YYYY-MM-DD) menor o igual a `hoy`. */
export function ultimoJuevesSup(hoy: string): string {
  const dow = diaSemanaSup(hoy)
  return sumarDias(hoy, -((dow - DIA_REVISION_JEFATURA + 7) % 7))
}

function fechaLegible(ymd: string): string {
  const [y, m, d] = ymd.split('-')
  return `${d}/${m}/${y}`
}

/**
 * Revisiones semanales abiertas (y la de esta semana si ya se verificó, como «hecha»).
 * `verificadas`: jueves → instante ISO en que el jefe la verificó (de sus marcas).
 */
export function tareasRevisionJefaturaSup(opts: {
  hoy: string
  ahoraMs: number
  verificadas: Record<string, string>
}): TareaSup[] {
  const ultimo = ultimoJuevesSup(opts.hoy)
  const out: TareaSup[] = []
  for (let i = 0; i < SEMANAS_REVISION_JEFATURA_MAX; i++) {
    const jueves = sumarDias(ultimo, -7 * i)
    if (jueves < INICIO_REVISION_JEFATURA) break
    const verificada = Boolean(opts.verificadas[jueves])
    if (verificada && i > 0) continue // las anteriores ya verificadas no se muestran
    const desde = fechaLegible(jueves)
    const estado = estadoPorHoraSup(verificada, limiteMsSup(jueves, HORA_REVISION_JEFATURA), opts.ahoraMs)
    const arrastre = i > 0 ? ' Viene de una semana anterior.' : ''
    out.push({
      id: idRevisionJefaturaSup(jueves),
      titulo: `Revisión semanal de supervisores (jueves ${desde})`,
      detalle: verificada
        ? 'Verificada.'
        : estado === 'vencida'
          ? `Vencida desde el jueves ${desde} a las ${HORA_REVISION_JEFATURA}. Sigue abierta hasta que usted la marque como verificada.${arrastre}`
          : `Pendiente desde el jueves ${desde}. Vence el jueves ${desde} a las ${HORA_REVISION_JEFATURA}; después queda en rojo hasta que la marque como verificada.`,
      horaLimite: HORA_REVISION_JEFATURA,
      estado,
      pestana: 'eficiencia-sup',
      accion: 'Eficiencia supervisores → «Ver detalle» → «Documentar evaluación»',
      fuente: 'Manual del Jefe de Call Center (28)',
      manual: true,
    })
  }
  return out
}

/** Jueves verificados por `email` a partir de sus marcas (clave `revision-jefatura:{jueves}`). */
export function revisionesVerificadasSup(
  marcas: { supervisorEmail: string; marcas: Record<string, { en: string }> }[],
  email: string
): Record<string, string> {
  const yo = String(email || '').trim().toLowerCase()
  const out: Record<string, string> = {}
  const pre = `${ID_TAREA_REVISION_JEFATURA}:`
  for (const m of marcas) {
    if (String(m.supervisorEmail || '').trim().toLowerCase() !== yo) continue
    for (const [k, v] of Object.entries(m.marcas || {})) {
      if (k.startsWith(pre) && v?.en) out[k.slice(pre.length)] = v.en
    }
  }
  return out
}
