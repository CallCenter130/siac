/**
 * Eficiencia del supervisor CC 130 en sus pendientes — lógica pura (sin Firebase ni React).
 *
 * Vista para ROOT, ADMIN y JEFE_CC. Para cada supervisor (rol SUPERVISOR_CC) y cada día hábil en el
 * que tuvo actividad registrada, compara CUÁNDO cumplió cada tarea contra su hora límite:
 *  - «a tiempo»: la tarea quedó registrada en SIAC (quién y cuándo) antes de su hora límite;
 *  - «tarde»: quedó registrada después de la hora límite;
 *  - «incumplida»: pasó la hora límite y no hay registro;
 *  - «pendiente»: aún no llega la hora límite (no entra al porcentaje).
 *
 * Eficiencia (%)    = a tiempo ÷ (a tiempo + tarde + incumplidas) × 100.
 * Cumplimiento (%)  = (a tiempo + tarde) ÷ (a tiempo + tarde + incumplidas) × 100.
 * Atraso promedio   = minutos promedio de las tareas «tarde» (registro − hora límite).
 *
 * Las horas de registro salen de los propios documentos (creadoEn / actualizadoEn de checklist,
 * huddle, QA y coaching) o de la marca que el supervisor deja en `ccPendientesSupMarcas`.
 * Solo se evalúan tareas que se pueden atribuir a una persona; los cortes de planta, las
 * solicitudes de pausa y la cobertura del equipo no entran (ver Gestión de supervisión).
 */
import {
  esDiaHabilSup,
  fechasRangoSup,
  nombreDesdeEmailSup,
  retroDeQa,
  semaforoIndiceSup,
  type CoachingSupIn,
  type MetasSupervisionCc,
  type PersonaSup,
  type QaSupIn,
  type SemaforoSup,
} from './gestionSupervisionCc'
import {
  HORA_APERTURA_SUP,
  HORA_FIN_HUDDLE_SUP,
  HORA_INFORME_SEMANAL_SUP,
  diaSemanaSup,
  horaRevisionCierreSup,
  limiteMsSup,
} from './pendientesSupervisorCc'

export type EstadoCumplimientoSup = 'a_tiempo' | 'tarde' | 'incumplida' | 'pendiente'

export const ETIQUETA_CUMPLIMIENTO_SUP: Record<EstadoCumplimientoSup, string> = {
  a_tiempo: 'A tiempo',
  tarde: 'Tarde',
  incumplida: 'No cumplida',
  pendiente: 'Pendiente',
}

/** Máximo de días hábiles de la vista (acota las lecturas). */
export const MAX_DIAS_EFICIENCIA_SUP = 14
/** Días hábiles por defecto de la vista (últimos 7 días calendario). */
export const DIAS_EFICIENCIA_DEFECTO = 7

export type ChecklistEfSup = {
  fecha: string
  supervisorEmail: string
  fase: string
  creadoEn?: string
  actualizadoEn?: string
}
export type HuddleEfSup = { fecha: string; supervisorEmail: string; creadoEn?: string }
export type CoachingEfSup = CoachingSupIn & { creadoEn?: string }
export type FlashEfSup = { fecha: string; supervisorEmail: string }

/** Documento `ccPendientesSupMarcas/{fecha}_{correo}`. */
export type MarcaSupDoc = {
  fecha: string
  supervisorEmail: string
  marcas: Record<string, { en: string; revisadas?: number }>
}

export type DatosEficienciaSup = {
  desde: string
  hasta: string
  hoy: string
  ahoraMs: number
  metas: MetasSupervisionCc
  supervisores: PersonaSup[]
  checklists: ChecklistEfSup[]
  huddles: HuddleEfSup[]
  qa: QaSupIn[]
  coachings: CoachingEfSup[]
  flashes: FlashEfSup[]
  marcas: MarcaSupDoc[]
  /** Cantidad de gestiones largas (≥ 7 min) de cada día del rango. */
  gestionesLargasPorDia: Record<string, number>
}

export type RegistroTareaEfSup = {
  fecha: string
  tareaId: string
  titulo: string
  estado: EstadoCumplimientoSup
  /** HH:MM hora SV límite de la tarea. */
  horaLimite: string
  /** Instante en que quedó registrada (null si no hay). */
  hechaMs: number | null
  /** Minutos de atraso si fue tarde. */
  atrasoMin: number | null
}

export type FilaEficienciaSup = {
  email: string
  nombre: string
  diasEnTurno: number
  aTiempo: number
  tarde: number
  incumplidas: number
  pendientes: number
  eficienciaPct: number | null
  cumplimientoPct: number | null
  atrasoPromMin: number | null
  semaforo: SemaforoSup
  registros: RegistroTareaEfSup[]
}

export type ResultadoEficienciaSup = {
  filas: FilaEficienciaSup[]
  /** Tareas de equipo (marca manual) que nadie registró y ya pasaron de hora. */
  sinResponsable: RegistroTareaEfSup[]
  dias: string[]
}

const low = (s: string | undefined | null) => String(s || '').trim().toLowerCase()
const ms = (iso: string | undefined) => {
  const n = Date.parse(String(iso || ''))
  return Number.isFinite(n) ? n : null
}
const r1 = (x: number) => Math.round(x * 10) / 10

function evaluar(hechaMs: number | null, limiteMs: number, ahoraMs: number): EstadoCumplimientoSup {
  if (hechaMs != null) return hechaMs <= limiteMs ? 'a_tiempo' : 'tarde'
  return ahoraMs > limiteMs ? 'incumplida' : 'pendiente'
}

function registro(
  fecha: string,
  tareaId: string,
  titulo: string,
  horaLimite: string,
  hechaMs: number | null,
  ahoraMs: number
): RegistroTareaEfSup {
  const limite = limiteMsSup(fecha, horaLimite)
  const estado = evaluar(hechaMs, limite, ahoraMs)
  return {
    fecha,
    tareaId,
    titulo,
    estado,
    horaLimite,
    hechaMs,
    atrasoMin: estado === 'tarde' && hechaMs != null ? Math.max(1, Math.round((hechaMs - limite) / 60_000)) : null,
  }
}

/** Días hábiles del rango ya transcurridos (≤ hoy), tope MAX_DIAS_EFICIENCIA_SUP (los más recientes). */
export function diasEficienciaSup(desde: string, hasta: string, hoy: string): string[] {
  const tope = hasta < hoy ? hasta : hoy
  const dias = fechasRangoSup(desde, tope).filter(esDiaHabilSup)
  return dias.slice(-MAX_DIAS_EFICIENCIA_SUP)
}

/** Rango por defecto: los últimos 7 días calendario hasta hoy. */
export function rangoEficienciaDefecto(hoy: string): { desde: string; hasta: string } {
  const d = new Date(`${hoy}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() - (DIAS_EFICIENCIA_DEFECTO - 1))
  return { desde: d.toISOString().slice(0, 10), hasta: hoy }
}

export function calcularEficienciaSupervisoresSup(
  d: DatosEficienciaSup,
  opts: {
    /**
     * true = evalúa cada día hábil aunque el supervisor no tenga registros (apertura, huddle, QA y
     * cierre salen «no cumplidas»). Lo usa la vista de eficiencia cuando la jefatura lo pide;
     * por defecto un día sin registros no cuenta (vacaciones, permisos).
     */
    incluirDiasSinRegistro?: boolean
  } = {}
): ResultadoEficienciaSup {
  const incluirTodos = opts.incluirDiasSinRegistro === true
  const dias = diasEficienciaSup(d.desde, d.hasta, d.hoy)
  const { ahoraMs, metas } = d
  const horaRev = horaRevisionCierreSup(metas)
  const emails = new Set(d.supervisores.map((s) => low(s.email)))
  const sinResponsable: RegistroTareaEfSup[] = []

  const marcaDe = (fecha: string, tarea: string) =>
    d.marcas
      .filter((m) => m.fecha === fecha && m.marcas?.[tarea])
      .map((m) => ({ email: low(m.supervisorEmail), en: ms(m.marcas[tarea].en), revisadas: m.marcas[tarea].revisadas ?? 1 }))
      .filter((m) => m.en != null)
      .sort((a, b) => (a.en as number) - (b.en as number))

  const filas: FilaEficienciaSup[] = d.supervisores.map((p) => {
    const sup = low(p.email)
    const registros: RegistroTareaEfSup[] = []
    let diasEnTurno = 0
    for (const fecha of dias) {
      const chk = d.checklists.filter((c) => c.fecha === fecha && low(c.supervisorEmail) === sup)
      const hud = d.huddles.filter((h) => h.fecha === fecha && low(h.supervisorEmail) === sup)
      const qaDia = d.qa.filter((q) => q.fecha === fecha && low(q.evaluadorEmail) === sup)
      const coachDia = d.coachings.filter((c) => c.fechaSesion === fecha && low(c.coachEmail) === sup)
      const flash = d.flashes.filter((f) => f.fecha === fecha && low(f.supervisorEmail) === sup)
      const marcasDia = d.marcas.filter((m) => m.fecha === fecha && low(m.supervisorEmail) === sup)
      if (!chk.length && !hud.length && !qaDia.length && !coachDia.length && !flash.length && !marcasDia.length && !incluirTodos) continue
      diasEnTurno++

      // Apertura (checklist creado) y cierre (checklist actualizado con fase cierre/completo).
      const aperturas = chk.filter((c) => c.fase === 'apertura' || c.fase === 'completo').map((c) => ms(c.creadoEn)).filter((x): x is number => x != null)
      registros.push(registro(fecha, 'apertura', 'Apertura de turno', HORA_APERTURA_SUP, aperturas.length ? Math.min(...aperturas) : null, ahoraMs))
      const huddles = hud.map((h) => ms(h.creadoEn)).filter((x): x is number => x != null)
      registros.push(registro(fecha, 'huddle', 'Huddle del equipo', HORA_FIN_HUDDLE_SUP, huddles.length ? Math.min(...huddles) : null, ahoraMs))

      // QA: la mitad del día se decide por la hora de registro de cada evaluación.
      const limiteCorte = limiteMsSup(fecha, metas.horaCorteManana)
      const horasQa = qaDia.map((q) => ms(q.creadoEn)).filter((x): x is number => x != null).sort((a, b) => a - b)
      const manana = horasQa.filter((t) => t < limiteCorte)
      const tarde = horasQa.filter((t) => t >= limiteCorte)
      if (metas.qaMananaPorDia > 0) {
        registros.push(
          registro(fecha, 'qa-manana', `Monitoreos QA de la mañana (${metas.qaMananaPorDia})`, metas.horaCorteManana, manana.length >= metas.qaMananaPorDia ? manana[metas.qaMananaPorDia - 1] : null, ahoraMs)
        )
      }
      if (metas.qaTardePorDia > 0) {
        registros.push(
          registro(fecha, 'qa-tarde', `Monitoreos QA de la tarde (${metas.qaTardePorDia})`, metas.horaFinJornada, tarde.length >= metas.qaTardePorDia ? tarde[metas.qaTardePorDia - 1] : null, ahoraMs)
        )
      }

      // Retroalimentación de sus QA que la requieren: mismo día = a tiempo.
      const requieren = qaDia.filter((q) => q.coachingRequerido === true || q.aprobado === false || q.incumplimientoCritico === true)
      if (requieren.length) {
        let ultima: number | null = 0
        for (const q of requieren) {
          const retro = retroDeQa(q, d.coachings)
          if (retro.estado !== 'hecha') {
            ultima = null
            break
          }
          const c = d.coachings.find((x) => x.folio === retro.coachingFolio)
          const t = ms(c?.creadoEn) ?? limiteMsSup(retro.coachingFecha || fecha, '23:59')
          ultima = Math.max(ultima as number, t)
        }
        registros.push(registro(fecha, 'retro-qa', 'Retroalimentación a quien no aprobó el QA', metas.horaFinJornada, ultima, ahoraMs))
      }

      const cierres = chk.filter((c) => c.fase === 'cierre' || c.fase === 'completo').map((c) => ms(c.actualizadoEn) ?? ms(c.creadoEn)).filter((x): x is number => x != null)
      registros.push(registro(fecha, 'cierre', 'Cierre de turno con handover', metas.horaFinJornada, cierres.length ? Math.max(...cierres) : null, ahoraMs))
    }

    // Tareas de equipo con marca manual: se acreditan a quien las marcó.
    for (const fecha of dias) {
      const total = d.gestionesLargasPorDia[fecha] ?? 0
      if (total > 0) {
        const m = marcaDe(fecha, 'gestiones-largas').find((x) => x.revisadas >= total)
        if (m && m.email === sup) registros.push(registro(fecha, 'gestiones-largas', 'Revisión de gestiones de más de 7 min', horaRev, m.en, ahoraMs))
      }
      if (diaSemanaSup(fecha) === 4) {
        for (const [id, titulo] of [['informe-semanal', 'Informe Semanal de la semana cerrada'], ['kpi-semana-cerrada', 'KPI de la semana cerrada']] as const) {
          const m = marcaDe(fecha, id)[0]
          if (m && m.email === sup) registros.push(registro(fecha, id, titulo, HORA_INFORME_SEMANAL_SUP, m.en, ahoraMs))
        }
      }
    }

    const cuenta = (e: EstadoCumplimientoSup) => registros.filter((r) => r.estado === e).length
    const aTiempo = cuenta('a_tiempo')
    const tardeN = cuenta('tarde')
    const incumplidas = cuenta('incumplida')
    const cerradas = aTiempo + tardeN + incumplidas
    const atrasos = registros.map((r) => r.atrasoMin).filter((x): x is number => x != null)
    const eficienciaPct = cerradas ? r1((aTiempo / cerradas) * 100) : null
    return {
      email: sup,
      nombre: p.nombre || nombreDesdeEmailSup(sup),
      diasEnTurno,
      aTiempo,
      tarde: tardeN,
      incumplidas,
      pendientes: cuenta('pendiente'),
      eficienciaPct,
      cumplimientoPct: cerradas ? r1(((aTiempo + tardeN) / cerradas) * 100) : null,
      atrasoPromMin: atrasos.length ? Math.round(atrasos.reduce((a, b) => a + b, 0) / atrasos.length) : null,
      semaforo: semaforoIndiceSup(eficienciaPct, metas),
      registros,
    }
  })

  // Tareas de equipo sin ningún registro: no se le cargan a nadie, pero la jefatura las ve.
  for (const fecha of dias) {
    const total = d.gestionesLargasPorDia[fecha] ?? 0
    if (total > 0) {
      const alguien = marcaDe(fecha, 'gestiones-largas').some((x) => x.revisadas >= total)
      if (!alguien) sinResponsable.push(registro(fecha, 'gestiones-largas', 'Revisión de gestiones de más de 7 min', horaRev, null, ahoraMs))
    }
    if (diaSemanaSup(fecha) === 4) {
      for (const [id, titulo] of [['informe-semanal', 'Informe Semanal de la semana cerrada'], ['kpi-semana-cerrada', 'KPI de la semana cerrada']] as const) {
        if (!marcaDe(fecha, id).length && emails.size > 0) sinResponsable.push(registro(fecha, id, titulo, HORA_INFORME_SEMANAL_SUP, null, ahoraMs))
      }
    }
  }

  filas.sort((a, b) => (a.eficienciaPct ?? 101) - (b.eficienciaPct ?? 101) || a.nombre.localeCompare(b.nombre, 'es'))
  return { filas, sinResponsable: sinResponsable.filter((r) => r.estado !== 'pendiente'), dias }
}
