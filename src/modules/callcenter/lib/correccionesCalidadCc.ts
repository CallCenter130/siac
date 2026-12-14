/**
 * Correcciones de calidad sobre gestiones que NO son quejas (lógica pura, sin Firebase ni React).
 *
 * Cuando la evaluación QA vinculada a una gestión (`ccMonitoreoCalidad/G_{gestionId}`, origen GESTION)
 * encuentra errores, el supervisor o la jefatura puede:
 * - PEDIR la corrección al colaborador: queda en sus Pendientes hasta que la marque como hecha;
 * - REGISTRAR una corrección que ya hizo la propia supervisión.
 * Todo queda en `ccCorreccionesCalidad/G_{gestionId}` (estado vigente) con un historial inmutable
 * `historial/{version}`: qué se corrigió, quién y cuándo. La gestión original NO se modifica: la
 * corrección es un registro auditado (igual que las correcciones de datos de las quejas).
 *
 * Valores elegidos (no estaban definidos):
 * - plazo por defecto 3 días calendario (1 a 15), contado desde el día de la solicitud;
 * - textos de 10 a 1000 caracteres (qué corregir, qué se corrigió, motivo de cancelar o reabrir);
 * - hasta 6 campos por corrección; una corrección por gestión (id `G_{gestionId}`, se reutiliza);
 * - la solicitud exige una evaluación de gestión (no de queja) con algún hallazgo o no aprobada;
 * - quien evalúa y quien pide la corrección es supervisión; el colaborador no puede ser quien la pide.
 */
import { hallazgosDeEvaluacionCc, type EvaluacionHallazgoIn } from './hallazgosCalidadCc'
import { origenEvaluacionQa } from './calidadVinculadaCc'

export type EstadoCorreccionCalidad = 'SOLICITADA' | 'CORREGIDA' | 'CANCELADA'
export type AccionCorreccionCalidad = 'SOLICITAR' | 'REGISTRAR' | 'MARCAR_CORREGIDA' | 'CANCELAR' | 'REABRIR'
export type RolCorrigio = '' | 'COLABORADOR' | 'SUPERVISION'

export const ESTADOS_CORRECCION_CALIDAD: EstadoCorreccionCalidad[] = ['SOLICITADA', 'CORREGIDA', 'CANCELADA']
export const ACCIONES_CORRECCION_CALIDAD: AccionCorreccionCalidad[] = ['SOLICITAR', 'REGISTRAR', 'MARCAR_CORREGIDA', 'CANCELAR', 'REABRIR']

export const LABEL_ESTADO_CORRECCION: Record<EstadoCorreccionCalidad, string> = {
  SOLICITADA: 'Pendiente del colaborador',
  CORREGIDA: 'Corregida',
  CANCELADA: 'Cancelada',
}

export const LABEL_ACCION_CORRECCION: Record<AccionCorreccionCalidad, string> = {
  SOLICITAR: 'Corrección solicitada',
  REGISTRAR: 'Corrección registrada por supervisión',
  MARCAR_CORREGIDA: 'Corregida por el colaborador',
  CANCELAR: 'Solicitud cancelada',
  REABRIR: 'Reabierta (no quedó bien)',
}

/** Qué se corrige (puede marcarse más de uno). */
export const CAMPOS_CORRECCION_CALIDAD = [
  'DATOS_USUARIO',
  'MOTIVO_SERVICIO',
  'EMPRESA',
  'OBSERVACIONES',
  'CANAL_CONTACTO',
  'OTRO',
] as const
export type CampoCorreccionCalidad = (typeof CAMPOS_CORRECCION_CALIDAD)[number]

export const LABEL_CAMPO_CORRECCION: Record<CampoCorreccionCalidad, string> = {
  DATOS_USUARIO: 'Datos del usuario (nombre, documento, contacto)',
  MOTIVO_SERVICIO: 'Motivo o tipo de servicio',
  EMPRESA: 'Empresa o lugar denunciado',
  OBSERVACIONES: 'Observaciones o resumen de la gestión',
  CANAL_CONTACTO: 'Canal o tipo de contacto',
  OTRO: 'Otro (explicar en el detalle)',
}

export const MAX_CAMPOS_CORRECCION = 6
export const MIN_TEXTO_CORRECCION = 10
export const MAX_TEXTO_CORRECCION = 1000
export const PLAZO_CORRECCION_DIAS_DEFAULT = 3
export const PLAZO_CORRECCION_DIAS_MIN = 1
export const PLAZO_CORRECCION_DIAS_MAX = 15

export const PREFIJO_CORRECCION = 'G_'

/** Colores de la etiqueta de estado (pantalla). */
export const CLASE_ESTADO_CORRECCION: Record<EstadoCorreccionCalidad, string> = {
  SOLICITADA: 'bg-amber-100 text-amber-900 ring-amber-300',
  CORREGIDA: 'bg-emerald-100 text-emerald-900 ring-emerald-300',
  CANCELADA: 'bg-slate-100 text-slate-700 ring-slate-300',
}

export type CorreccionCalidad = {
  /** Mismo id que la evaluación: `G_{gestionId}`. */
  id: string
  gestionId: string
  monitoreoId: string
  ticket: string
  /** Día SV de la gestión. */
  fechaSv: string
  agenteEmail: string
  estado: EstadoCorreccionCalidad
  campos: CampoCorreccionCalidad[]
  /** Qué hay que corregir (lo escribe la supervisión). */
  detalle: string
  /** Qué se corrigió (lo escribe quien corrige). Vacío mientras esté pendiente. */
  resolucion: string
  /** Último comentario de cancelar / reabrir. */
  comentario: string
  /** Día SV en que se pidió o registró (para filtrar por ciclo). */
  solicitadoFechaSv: string
  /** Último día para corregir (YYYY-MM-DD). Vacío si la registró la supervisión directamente. */
  fechaLimite: string
  solicitadoPorEmail: string
  solicitadoPorNombre: string
  solicitadoEn: string
  corregidoPorEmail: string
  corregidoPorNombre: string
  corregidoEn: string
  corregidoPorRol: RolCorrigio
  actorEmail: string
  actorNombre: string
  actualizadoEn: string
  version: number
}

export type HistorialCorreccionCalidad = CorreccionCalidad & {
  accion: AccionCorreccionCalidad
  estadoAnterior: EstadoCorreccionCalidad | ''
}

const low = (s: unknown) => String(s ?? '').trim().toLowerCase()
const txt = (s: unknown) => String(s ?? '').trim()

export function esEstadoCorreccion(v: unknown): v is EstadoCorreccionCalidad {
  return typeof v === 'string' && (ESTADOS_CORRECCION_CALIDAD as string[]).includes(v)
}
export function esAccionCorreccion(v: unknown): v is AccionCorreccionCalidad {
  return typeof v === 'string' && (ACCIONES_CORRECCION_CALIDAD as string[]).includes(v)
}
export function esCampoCorreccion(v: unknown): v is CampoCorreccionCalidad {
  return typeof v === 'string' && (CAMPOS_CORRECCION_CALIDAD as readonly string[]).includes(v)
}

export function idCorreccionCalidadCc(gestionId: string): string {
  const g = txt(gestionId)
  if (!/^[A-Za-z0-9_-]{1,120}$/.test(g)) throw new Error('Id de gestión no válido para la corrección.')
  return PREFIJO_CORRECCION + g
}

/** Suma días calendario a un día YYYY-MM-DD. */
export function sumarDiasYmdCorreccion(ymd: string, dias: number): string {
  const d = new Date(`${ymd}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + dias)
  return d.toISOString().slice(0, 10)
}

export function fechaLimiteCorreccion(hoy: string, dias: number = PLAZO_CORRECCION_DIAS_DEFAULT): string {
  const n = Math.round(Number(dias))
  const dd = Number.isFinite(n) ? Math.min(PLAZO_CORRECCION_DIAS_MAX, Math.max(PLAZO_CORRECCION_DIAS_MIN, n)) : PLAZO_CORRECCION_DIAS_DEFAULT
  return sumarDiasYmdCorreccion(hoy, dd)
}

/** Una corrección pendiente está vencida cuando hoy pasa de su fecha límite. */
export function correccionVencida(c: Pick<CorreccionCalidad, 'estado' | 'fechaLimite'>, hoy: string): boolean {
  return c.estado === 'SOLICITADA' && !!c.fechaLimite && hoy > c.fechaLimite
}

/**
 * ¿Procede pedir o registrar una corrección con esta evaluación? Solo evaluaciones de una gestión que
 * no es queja (las quejas tienen su propia corrección de datos) y que encontraron errores: no aprobada,
 * incumplimiento crítico o algún hallazgo (criterio fallado, error crítico o alerta).
 */
export function evaluacionPermiteCorreccion(
  ev: EvaluacionHallazgoIn & {
    aprobado?: boolean
    incumplimientoCritico?: boolean
    origenEvaluacion?: unknown
    gestionId?: unknown
  }
): { ok: true } | { ok: false; motivo: string } {
  if (origenEvaluacionQa(ev) !== 'GESTION') {
    return {
      ok: false,
      motivo:
        origenEvaluacionQa(ev) === 'QUEJA'
          ? 'Las quejas se corrigen en Quejas (revisión).'
          : 'Solo las evaluaciones vinculadas a una gestión admiten corrección.',
    }
  }
  if (ev.aprobado === false || ev.incumplimientoCritico === true || hallazgosDeEvaluacionCc(ev).length > 0) {
    return { ok: true }
  }
  return { ok: false, motivo: 'La evaluación no encontró errores que corregir.' }
}

export type EntradaCorreccion = {
  accion: AccionCorreccionCalidad
  campos?: string[]
  /** SOLICITAR: qué hay que corregir. */
  detalle?: string
  /** REGISTRAR / MARCAR_CORREGIDA: qué se corrigió. */
  resolucion?: string
  /** CANCELAR / REABRIR: motivo. */
  comentario?: string
  /** SOLICITAR: plazo en días (por defecto 3). */
  plazoDias?: number
}

export type ContextoCorreccion = {
  gestionId: string
  ticket: string
  fechaSv: string
  agenteEmail: string
}

function largoOk(t: string): boolean {
  return t.length >= MIN_TEXTO_CORRECCION && t.length <= MAX_TEXTO_CORRECCION
}

/** Mensaje de error de la entrada, o '' si es válida. `estado` = estado vigente ('' si no hay). */
export function validarEntradaCorreccion(entrada: EntradaCorreccion, estado: EstadoCorreccionCalidad | ''): string {
  const a = entrada.accion
  const campos = (entrada.campos || []).filter(esCampoCorreccion)
  const necesitaCampos = a === 'SOLICITAR' || a === 'REGISTRAR'
  if (necesitaCampos) {
    if (campos.length === 0) return 'Marque qué se corrige (al menos un campo).'
    if (new Set(campos).size > MAX_CAMPOS_CORRECCION) return `Marque como máximo ${MAX_CAMPOS_CORRECCION} campos.`
  }
  const porAccion: Record<AccionCorreccionCalidad, EstadoCorreccionCalidad[] | null> = {
    SOLICITAR: ['CANCELADA'],
    REGISTRAR: ['SOLICITADA', 'CANCELADA'],
    MARCAR_CORREGIDA: ['SOLICITADA'],
    CANCELAR: ['SOLICITADA'],
    REABRIR: ['CORREGIDA'],
  }
  const permitidos = porAccion[a]
  if (!permitidos) return 'Acción no válida.'
  if (estado === '' && a !== 'SOLICITAR' && a !== 'REGISTRAR') return 'Todavía no hay una corrección para esta gestión.'
  if (estado !== '' && !permitidos.includes(estado)) {
    return `No se puede aplicar «${LABEL_ACCION_CORRECCION[a]}» cuando la corrección está en «${LABEL_ESTADO_CORRECCION[estado]}».`
  }
  if (a === 'SOLICITAR' && !largoOk(txt(entrada.detalle))) {
    return `Explique qué debe corregir el colaborador (${MIN_TEXTO_CORRECCION} a ${MAX_TEXTO_CORRECCION} caracteres).`
  }
  if ((a === 'REGISTRAR' || a === 'MARCAR_CORREGIDA') && !largoOk(txt(entrada.resolucion))) {
    return `Escriba qué se corrigió (${MIN_TEXTO_CORRECCION} a ${MAX_TEXTO_CORRECCION} caracteres).`
  }
  if ((a === 'CANCELAR' || a === 'REABRIR') && !largoOk(txt(entrada.comentario))) {
    return `Escriba el motivo (${MIN_TEXTO_CORRECCION} a ${MAX_TEXTO_CORRECCION} caracteres).`
  }
  return ''
}

/**
 * Arma el estado vigente y la entrada de historial de una acción. No escribe en ningún lado: la capa de
 * datos guarda los dos en el mismo lote. `previa` es el estado vigente (null si es la primera vez).
 */
export function armarAccionCorreccion(args: {
  ctx: ContextoCorreccion
  previa: CorreccionCalidad | null
  entrada: EntradaCorreccion
  actorEmail: string
  actorNombre: string
  ahoraIso: string
  hoy: string
}): { actual: CorreccionCalidad; historial: HistorialCorreccionCalidad } {
  const { ctx, previa, entrada, actorEmail, actorNombre, ahoraIso, hoy } = args
  const err = validarEntradaCorreccion(entrada, previa?.estado ?? '')
  if (err) throw new Error(err)
  const a = entrada.accion
  const id = idCorreccionCalidadCc(ctx.gestionId)
  const campos = [...new Set((entrada.campos || []).filter(esCampoCorreccion))]
  const base: CorreccionCalidad = previa
    ? { ...previa }
    : {
        id,
        gestionId: ctx.gestionId,
        monitoreoId: id,
        ticket: ctx.ticket,
        fechaSv: ctx.fechaSv,
        agenteEmail: low(ctx.agenteEmail),
        estado: 'SOLICITADA',
        campos: [],
        detalle: '',
        resolucion: '',
        comentario: '',
        solicitadoFechaSv: hoy,
        fechaLimite: '',
        solicitadoPorEmail: '',
        solicitadoPorNombre: '',
        solicitadoEn: '',
        corregidoPorEmail: '',
        corregidoPorNombre: '',
        corregidoEn: '',
        corregidoPorRol: '',
        actorEmail: '',
        actorNombre: '',
        actualizadoEn: '',
        version: 0,
      }
  const actual: CorreccionCalidad = {
    ...base,
    actorEmail: low(actorEmail),
    actorNombre: txt(actorNombre).slice(0, 200),
    actualizadoEn: ahoraIso,
    version: (previa?.version ?? 0) + 1,
  }
  const marcaSolicitud = () => {
    actual.solicitadoFechaSv = hoy
    actual.solicitadoPorEmail = low(actorEmail)
    actual.solicitadoPorNombre = txt(actorNombre).slice(0, 200)
    actual.solicitadoEn = ahoraIso
  }
  const limpiaCorreccion = () => {
    actual.resolucion = ''
    actual.corregidoPorEmail = ''
    actual.corregidoPorNombre = ''
    actual.corregidoEn = ''
    actual.corregidoPorRol = ''
  }
  const marcaCorreccion = (rol: RolCorrigio) => {
    actual.estado = 'CORREGIDA'
    actual.resolucion = txt(entrada.resolucion).slice(0, MAX_TEXTO_CORRECCION)
    actual.corregidoPorEmail = low(actorEmail)
    actual.corregidoPorNombre = txt(actorNombre).slice(0, 200)
    actual.corregidoEn = ahoraIso
    actual.corregidoPorRol = rol
  }
  if (a === 'SOLICITAR') {
    actual.estado = 'SOLICITADA'
    actual.campos = campos
    actual.detalle = txt(entrada.detalle).slice(0, MAX_TEXTO_CORRECCION)
    actual.comentario = ''
    actual.fechaLimite = fechaLimiteCorreccion(hoy, entrada.plazoDias)
    marcaSolicitud()
    limpiaCorreccion()
  } else if (a === 'REGISTRAR') {
    actual.campos = campos
    actual.detalle = txt(entrada.detalle).slice(0, MAX_TEXTO_CORRECCION) || previa?.detalle || ''
    actual.comentario = ''
    actual.fechaLimite = ''
    if (!previa || previa.estado === 'CANCELADA') marcaSolicitud()
    marcaCorreccion('SUPERVISION')
  } else if (a === 'MARCAR_CORREGIDA') {
    marcaCorreccion('COLABORADOR')
  } else if (a === 'CANCELAR') {
    actual.estado = 'CANCELADA'
    actual.comentario = txt(entrada.comentario).slice(0, MAX_TEXTO_CORRECCION)
  } else if (a === 'REABRIR') {
    actual.estado = 'SOLICITADA'
    actual.comentario = txt(entrada.comentario).slice(0, MAX_TEXTO_CORRECCION)
    actual.fechaLimite = fechaLimiteCorreccion(hoy, entrada.plazoDias)
    // Una corrección que registró la supervisión puede no tener «qué corregir»: se usa el motivo de reabrir.
    if (txt(actual.detalle).length < MIN_TEXTO_CORRECCION) actual.detalle = txt(entrada.comentario).slice(0, MAX_TEXTO_CORRECCION)
    limpiaCorreccion()
  }
  return {
    actual,
    historial: { ...actual, accion: a, estadoAnterior: previa?.estado ?? '' },
  }
}

/** Texto corto para listas: «Datos del usuario · Motivo…». */
export function textoCamposCorreccion(campos: string[]): string {
  return campos
    .filter(esCampoCorreccion)
    .map((c) => LABEL_CAMPO_CORRECCION[c].replace(/\s*\(.*\)$/, ''))
    .join(' · ')
}

export type ResumenCorreccionesPersona = {
  email: string
  pendientes: number
  vencidas: number
  corregidas: number
  canceladas: number
}

/** Cuenta correcciones por colaborador (`rol: 'agente'`) o por quien las pidió o registró (`'supervision'`). */
export function contarCorreccionesPorPersona(
  filas: Pick<CorreccionCalidad, 'estado' | 'fechaLimite' | 'agenteEmail' | 'solicitadoPorEmail' | 'corregidoPorEmail' | 'corregidoPorRol'>[],
  hoy: string,
  rol: 'agente' | 'supervision'
): ResumenCorreccionesPersona[] {
  const m = new Map<string, ResumenCorreccionesPersona>()
  const f = (email: string) => {
    let x = m.get(email)
    if (!x) {
      x = { email, pendientes: 0, vencidas: 0, corregidas: 0, canceladas: 0 }
      m.set(email, x)
    }
    return x
  }
  for (const c of filas) {
    const email = low(
      rol === 'agente'
        ? c.agenteEmail
        : c.corregidoPorRol === 'SUPERVISION' && c.corregidoPorEmail
          ? c.corregidoPorEmail
          : c.solicitadoPorEmail
    )
    if (!email) continue
    const x = f(email)
    if (c.estado === 'SOLICITADA') {
      x.pendientes += 1
      if (correccionVencida(c, hoy)) x.vencidas += 1
    } else if (c.estado === 'CORREGIDA') x.corregidas += 1
    else x.canceladas += 1
  }
  return [...m.values()].sort((a, b) => b.vencidas - a.vencidas || b.pendientes - a.pendientes || a.email.localeCompare(b.email))
}
