/**
 * Ver y editar evaluaciones de calidad guardadas (tabla «Registros» de Supervisión → QA / Monitoreo).
 * Lógica pura (sin Firebase ni React).
 *
 * - Ver la evaluación completa: SUPERVISOR_CC, JEFE_CC, ADMIN y ROOT.
 * - Editar: solo JEFE_CC, ADMIN y ROOT, con motivo obligatorio (10 a 500 caracteres).
 * - Se editan criterios, errores críticos, incumplimiento crítico, alertas de integridad y los textos
 *   (hecho observado, evidencia, impacto, observación). El puntaje y sus derivados se recalculan con la
 *   misma lógica del guardado original.
 * - No cambian: colaborador evaluado, evaluador, fecha, gestión vinculada, fecha de creación, folio…
 */
import {
  BANDERAS_ROJAS_CC,
  ERRORES_CRITICOS_QA,
  ITEMS_MONITOREO_CC,
  UMBRAL_QA_APROBADO,
  type BanderaRojaCc,
  type ErrorCriticoQa,
} from './criteriosQaCc'
import { pctDesdeNivel, recomendacionDesdeScore } from '../api/calidadCcConfig'

/** Campos de la evaluación que usa esta lógica (subconjunto de `MonitoreoCalidadCc`). */
export type MonitoreoCalidadCc = {
  agenteEmail: string
  items: Record<string, number>
  score: number
  clasificacion: string
  recomendacion: string
  aprobado: boolean
  incumplimientoCritico: boolean
  erroresCriticos: ErrorCriticoQa[]
  banderasRojas: BanderaRojaCc[]
  hechoObservado: string
  evidencia: string
  impacto: string
  comentario: string
  coachingRequerido: boolean
  accionCorrectivaRequerida: boolean
  versionEdicion?: number
}

// Misma lógica que `scoreDesdeItems` / `clasificacionQa` del guardado original (aquí, sin Firebase, para las pruebas).
function criteriosCompletosEd(items: Record<string, number>): boolean {
  return ITEMS_MONITOREO_CC.every((i) => {
    const n = Number(items[i.id])
    return Number.isFinite(n) && n >= 1 && n <= 5
  })
}
export function scoreDesdeItemsEdicionQa(items: Record<string, number>): number {
  if (!criteriosCompletosEd(items)) return 0
  let sum = 0
  let pesos = 0
  for (const i of ITEMS_MONITOREO_CC) {
    const n = Math.min(5, Math.max(0, Math.round(Number(items[i.id]))))
    sum += pctDesdeNivel(n) * i.peso
    pesos += i.peso
  }
  if (!pesos) return 0
  return Math.round(sum / pesos)
}
function clasificacionQa(score: number): string {
  if (score >= 90) return 'Excelente'
  if (score >= 80) return 'Cumplimiento adecuado'
  if (score >= 70) return 'Requiere mejora'
  return 'Incumplimiento / intervención'
}

export const ROLES_VER_REGISTRO_QA = ['ROOT', 'ADMIN', 'JEFE_CC', 'SUPERVISOR_CC'] as const
export const ROLES_EDITAR_REGISTRO_QA = ['ROOT', 'ADMIN', 'JEFE_CC'] as const
export const MOTIVO_EDICION_QA_MIN = 10
export const MOTIVO_EDICION_QA_MAX = 500

const tieneAlgunRol = (roles: readonly string[] | null | undefined, permitidos: readonly string[]) =>
  Array.isArray(roles) && roles.some((r) => permitidos.includes(String(r)))

export function puedeVerRegistroQaCc(roles: readonly string[] | null | undefined): boolean {
  return tieneAlgunRol(roles, ROLES_VER_REGISTRO_QA)
}

export function puedeEditarRegistroQaCc(roles: readonly string[] | null | undefined): boolean {
  return tieneAlgunRol(roles, ROLES_EDITAR_REGISTRO_QA)
}

export function validarMotivoEdicionQa(motivo: string): string | null {
  const m = String(motivo || '').trim()
  if (m.length < MOTIVO_EDICION_QA_MIN) return `Escriba el motivo de la edición (mínimo ${MOTIVO_EDICION_QA_MIN} caracteres).`
  if (m.length > MOTIVO_EDICION_QA_MAX) return `El motivo admite como máximo ${MOTIVO_EDICION_QA_MAX} caracteres.`
  return null
}

/** Campos que se pueden editar. */
export type CambiosEdicionQa = {
  items: Record<string, number>
  erroresCriticos: ErrorCriticoQa[]
  incumplimientoCritico: boolean
  banderasRojas: BanderaRojaCc[]
  hechoObservado: string
  evidencia: string
  impacto: string
  comentario: string
}

/** Foto de los valores editables y derivados (se guarda en el historial como «antes» y «después»). */
export type ValoresEdicionQa = CambiosEdicionQa & {
  score: number
  clasificacion: string
  recomendacion: string
  aprobado: boolean
  coachingRequerido: boolean
  accionCorrectivaRequerida: boolean
}

export type HistorialEdicionQa = {
  id: string
  version: number
  motivo: string
  editadoPor: string
  editadoPorNombre: string
  editadoEn: string
  antes: ValoresEdicionQa
  despues: ValoresEdicionQa
}

export function cambiosDesdeEvaluacionQa(ev: MonitoreoCalidadCc): CambiosEdicionQa {
  const items: Record<string, number> = {}
  for (const it of ITEMS_MONITOREO_CC) items[it.id] = Number(ev.items?.[it.id]) || 0
  return {
    items,
    erroresCriticos: [...(ev.erroresCriticos || [])],
    incumplimientoCritico: Boolean(ev.incumplimientoCritico),
    banderasRojas: [...(ev.banderasRojas || [])],
    hechoObservado: ev.hechoObservado || '',
    evidencia: ev.evidencia || '',
    impacto: ev.impacto || '',
    comentario: ev.comentario || '',
  }
}

/** Valores derivados con la misma lógica de `guardarMonitoreoCalidadCc`. */
export function valoresResultantesEdicionQa(
  c: CambiosEdicionQa,
  previo?: { accionCorrectivaRequerida?: boolean; coachingRequerido?: boolean }
): ValoresEdicionQa {
  const items: Record<string, number> = {}
  for (const it of ITEMS_MONITOREO_CC) {
    const n = Math.round(Number(c.items?.[it.id]))
    if (!Number.isFinite(n) || n < 1 || n > 5) {
      throw new Error('Todos los criterios deben evaluarse (1–5). No deje ninguno en 0.')
    }
    items[it.id] = n
  }
  const erroresCriticos = [...new Set(c.erroresCriticos || [])].filter((b) =>
    (ERRORES_CRITICOS_QA as readonly string[]).includes(b)
  ) as ErrorCriticoQa[]
  const banderasRojas = [...new Set(c.banderasRojas || [])].filter((b) =>
    (BANDERAS_ROJAS_CC as readonly string[]).includes(b)
  ) as BanderaRojaCc[]
  const critico = Boolean(c.incumplimientoCritico) || erroresCriticos.length > 0
  const score = scoreDesdeItemsEdicionQa(items)
  return {
    items,
    erroresCriticos,
    incumplimientoCritico: critico,
    banderasRojas,
    hechoObservado: String(c.hechoObservado || '').trim().slice(0, 2000),
    evidencia: String(c.evidencia || '').trim().slice(0, 2000),
    impacto: String(c.impacto || '').trim().slice(0, 1000),
    comentario: String(c.comentario || '').trim().slice(0, 2000),
    score,
    clasificacion: critico ? 'INCUMPLIMIENTO CRÍTICO' : clasificacionQa(score),
    recomendacion: recomendacionDesdeScore(score, critico),
    aprobado: !critico && score >= UMBRAL_QA_APROBADO,
    coachingRequerido:
      critico || score < UMBRAL_QA_APROBADO || Boolean(previo?.coachingRequerido),
    // En el guardado original también se marcan si el evaluador lo pidió; esas marcas se conservan.
    accionCorrectivaRequerida: critico || Boolean(previo?.accionCorrectivaRequerida),
  }
}

export function valoresActualesEdicionQa(ev: MonitoreoCalidadCc): ValoresEdicionQa {
  return {
    ...cambiosDesdeEvaluacionQa(ev),
    score: ev.score,
    clasificacion: ev.clasificacion,
    recomendacion: ev.recomendacion,
    aprobado: Boolean(ev.aprobado),
    coachingRequerido: Boolean(ev.coachingRequerido),
    accionCorrectivaRequerida: Boolean(ev.accionCorrectivaRequerida),
  }
}

const mismosValores = (a: ValoresEdicionQa, b: ValoresEdicionQa) =>
  ITEMS_MONITOREO_CC.every((it) => Number(a.items[it.id]) === Number(b.items[it.id])) &&
  JSON.stringify([...a.erroresCriticos].sort()) === JSON.stringify([...b.erroresCriticos].sort()) &&
  a.incumplimientoCritico === b.incumplimientoCritico &&
  JSON.stringify([...a.banderasRojas].sort()) === JSON.stringify([...b.banderasRojas].sort()) &&
  a.hechoObservado === b.hechoObservado &&
  a.evidencia === b.evidencia &&
  a.impacto === b.impacto &&
  a.comentario === b.comentario

/** ¿La edición cambia algo respecto de lo guardado? */
export function hayCambiosEdicionQa(ev: MonitoreoCalidadCc, despues: ValoresEdicionQa): boolean {
  return !mismosValores(valoresActualesEdicionQa(ev), despues)
}

export type PreparacionEdicionQa = {
  version: number
  actualizacion: ValoresEdicionQa & { versionEdicion: number; editadoPor: string; editadoEn: string }
  historial: Omit<HistorialEdicionQa, 'id'>
}

/**
 * Valida y arma la actualización y su entrada de historial (se escriben juntas, en el mismo lote).
 * `version` = versionEdicion actual + 1 (empieza en 1); es el id de la entrada de historial.
 */
export function prepararEdicionQaCc(opts: {
  actual: MonitoreoCalidadCc & { versionEdicion?: number }
  cambios: CambiosEdicionQa
  motivo: string
  editorEmail: string
  editorNombre?: string
  ahoraIso?: string
}): PreparacionEdicionQa {
  const errMotivo = validarMotivoEdicionQa(opts.motivo)
  if (errMotivo) throw new Error(errMotivo)
  const editor = String(opts.editorEmail || '').trim().toLowerCase()
  if (!editor) throw new Error('Debe iniciar sesión')
  if (editor === String(opts.actual.agenteEmail || '').trim().toLowerCase()) {
    throw new Error('No puede editar una evaluación de su propia gestión.')
  }
  const despues = valoresResultantesEdicionQa(opts.cambios, opts.actual)
  if (!hayCambiosEdicionQa(opts.actual, despues)) throw new Error('No hay cambios que guardar.')
  const version = (Number(opts.actual.versionEdicion) || 0) + 1
  const editadoEn = opts.ahoraIso || new Date().toISOString()
  return {
    version,
    actualizacion: { ...despues, versionEdicion: version, editadoPor: editor, editadoEn },
    historial: {
      version,
      motivo: String(opts.motivo).trim(),
      editadoPor: editor,
      editadoPorNombre: String(opts.editorNombre || '').trim().slice(0, 200),
      editadoEn,
      antes: valoresActualesEdicionQa(opts.actual),
      despues,
    },
  }
}

/** Aviso para evaluaciones vinculadas a una queja. */
export const AVISO_EDICION_QA_QUEJA =
  'Esta evaluación está vinculada a una queja. Si la queja ya tiene resultado de Monitoreo, el puntaje guardado en la queja queda como estaba al registrarlo; la evaluación muestra el puntaje corregido.'
