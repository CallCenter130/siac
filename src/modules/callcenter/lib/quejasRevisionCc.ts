/**
 * Control de calidad de quejas (lógica pura, sin Firestore ni React).
 *
 * Cada queja (gestión de «Buzón de quejas») pasa por una revisión del supervisor:
 *   PENDIENTE_REVISION → APROBADA (visto bueno) | EN_MONITOREO (se envía a Monitoreo)
 *   EN_MONITOREO → MONITOREADA (la jefatura registra resultado y observación)
 *   APROBADA / EN_MONITOREO / MONITOREADA → PENDIENTE_REVISION (la jefatura reabre, con comentario)
 *
 * No existe documento hasta la primera decisión: «sin documento» = PENDIENTE_REVISION.
 * Cada cambio guarda además una entrada inmutable en `ccQuejasRevision/{gestionId}/historial/{version}`.
 */

export type EstadoRevisionQueja =
  | 'PENDIENTE_REVISION'
  | 'APROBADA'
  | 'EN_MONITOREO'
  | 'MONITOREADA'

export type ResultadoMonitoreoQueja = 'PROCEDE' | 'NO_PROCEDE' | 'SEGUIMIENTO'

export type AccionRevisionQueja =
  | 'APROBAR'
  | 'ENVIAR_MONITOREO'
  | 'REGISTRAR_RESULTADO'
  | 'REABRIR'

export const ESTADOS_REVISION_QUEJA: EstadoRevisionQueja[] = [
  'PENDIENTE_REVISION',
  'APROBADA',
  'EN_MONITOREO',
  'MONITOREADA',
]

export const LABEL_ESTADO_REVISION_QUEJA: Record<EstadoRevisionQueja, string> = {
  PENDIENTE_REVISION: 'Pendiente de revisión',
  APROBADA: 'Aprobada por supervisor',
  EN_MONITOREO: 'En monitoreo',
  MONITOREADA: 'Monitoreada',
}

export const LABEL_RESULTADO_MONITOREO_QUEJA: Record<ResultadoMonitoreoQueja, string> = {
  PROCEDE: 'Procede',
  NO_PROCEDE: 'No procede',
  SEGUIMIENTO: 'Requiere seguimiento',
}

export const RESULTADOS_MONITOREO_QUEJA: ResultadoMonitoreoQueja[] = [
  'PROCEDE',
  'NO_PROCEDE',
  'SEGUIMIENTO',
]

export const LABEL_ACCION_REVISION_QUEJA: Record<AccionRevisionQueja, string> = {
  APROBAR: 'Aprobó la queja',
  ENVIAR_MONITOREO: 'Pasó la queja a Monitoreo',
  REGISTRAR_RESULTADO: 'Registró el resultado de Monitoreo',
  REABRIR: 'Reabrió la revisión',
}

/** Largo mínimo de los comentarios obligatorios (evita «ok», «.», «ya»). */
export const MIN_COMENTARIO_REVISION_QUEJA = 10
export const MAX_COMENTARIO_REVISION_QUEJA = 1000

export type RevisionQueja = {
  gestionId: string
  fechaSv: string
  ticket: string
  /** Correo del colaborador que capturó la queja. */
  agenteEmail: string
  estado: EstadoRevisionQueja
  /** Comentario del supervisor / jefatura (visto bueno o motivo del paso a Monitoreo). */
  comentario: string
  /** '' mientras Monitoreo no registre resultado. */
  resultado: ResultadoMonitoreoQueja | ''
  observacionMonitoreo: string
  revisadoPorEmail: string
  revisadoPorNombre: string
  /** ISO UTC de la última decisión. */
  revisadoEn: string
  /** 1, 2, 3… Cada versión tiene su entrada inmutable en el historial. */
  version: number
}

export type HistorialRevisionQueja = RevisionQueja & {
  accion: AccionRevisionQueja
  estadoAnterior: EstadoRevisionQueja
}

export const CAMPOS_REVISION_QUEJA = [
  'gestionId',
  'fechaSv',
  'ticket',
  'agenteEmail',
  'estado',
  'comentario',
  'resultado',
  'observacionMonitoreo',
  'revisadoPorEmail',
  'revisadoPorNombre',
  'revisadoEn',
  'version',
] as const

export function esEstadoRevisionQueja(v: unknown): v is EstadoRevisionQueja {
  return ESTADOS_REVISION_QUEJA.includes(v as EstadoRevisionQueja)
}

export function esResultadoMonitoreoQueja(v: unknown): v is ResultadoMonitoreoQueja {
  return RESULTADOS_MONITOREO_QUEJA.includes(v as ResultadoMonitoreoQueja)
}

export type RolesRevisionQueja = {
  /** ROOT, ADMIN o JEFE_CC. */
  jefatura: boolean
  /** SUPERVISOR_CC. */
  supervisor: boolean
}

/** Acciones que puede hacer el usuario sobre una queja en su estado actual. */
export function accionesPermitidasRevisionQueja(
  estado: EstadoRevisionQueja,
  roles: RolesRevisionQueja,
  opts: { esPropia?: boolean } = {}
): AccionRevisionQueja[] {
  const revisor = roles.jefatura || roles.supervisor
  if (!revisor) return []
  // Nadie revisa su propia queja (la capturó él).
  if (opts.esPropia) return []
  const out: AccionRevisionQueja[] = []
  if (estado === 'PENDIENTE_REVISION') out.push('APROBAR', 'ENVIAR_MONITOREO')
  if (estado === 'EN_MONITOREO' && roles.jefatura) out.push('REGISTRAR_RESULTADO')
  if (estado !== 'PENDIENTE_REVISION' && roles.jefatura) out.push('REABRIR')
  return out
}

export type EntradaDecisionQueja = {
  accion: AccionRevisionQueja
  comentario: string
  resultado?: ResultadoMonitoreoQueja | ''
  observacionMonitoreo?: string
  /** La queja tiene datos faltantes (dirección, sede o motivo): el visto bueno exige justificarlo. */
  datosIncompletos?: boolean
}

/** Valida lo que escribió la persona. Devuelve el mensaje de error o null. */
export function validarDecisionQueja(e: EntradaDecisionQueja): string | null {
  const comentario = e.comentario.trim()
  const min = MIN_COMENTARIO_REVISION_QUEJA
  if (comentario.length > MAX_COMENTARIO_REVISION_QUEJA) {
    return `El comentario no puede pasar de ${MAX_COMENTARIO_REVISION_QUEJA} caracteres.`
  }
  switch (e.accion) {
    case 'APROBAR':
      if (e.datosIncompletos && comentario.length < min) {
        return `La queja tiene datos incompletos: explique en el comentario por qué la aprueba (mínimo ${min} caracteres).`
      }
      return null
    case 'ENVIAR_MONITOREO':
      return comentario.length < min
        ? `Indique el motivo del paso a Monitoreo (mínimo ${min} caracteres).`
        : null
    case 'REGISTRAR_RESULTADO': {
      if (!esResultadoMonitoreoQueja(e.resultado)) return 'Elija el resultado de Monitoreo.'
      const obs = (e.observacionMonitoreo || '').trim()
      if (obs.length > MAX_COMENTARIO_REVISION_QUEJA) {
        return `La observación no puede pasar de ${MAX_COMENTARIO_REVISION_QUEJA} caracteres.`
      }
      return obs.length < min
        ? `Escriba la observación de Monitoreo (mínimo ${min} caracteres).`
        : null
    }
    case 'REABRIR':
      return comentario.length < min
        ? `Indique por qué reabre la revisión (mínimo ${min} caracteres).`
        : null
    default:
      return 'Acción no válida.'
  }
}

const ESTADO_DESTINO: Record<AccionRevisionQueja, EstadoRevisionQueja> = {
  APROBAR: 'APROBADA',
  ENVIAR_MONITOREO: 'EN_MONITOREO',
  REGISTRAR_RESULTADO: 'MONITOREADA',
  REABRIR: 'PENDIENTE_REVISION',
}

export function estadoDestinoRevisionQueja(a: AccionRevisionQueja): EstadoRevisionQueja {
  return ESTADO_DESTINO[a]
}

export type ContextoQuejaRevisada = {
  gestionId: string
  fechaSv: string
  ticket: string
  agenteEmail: string
}

/**
 * Arma la nueva versión del documento `actual` y su entrada de historial.
 * `previa` es la revisión vigente (null si es la primera decisión).
 */
export function armarDecisionRevisionQueja(args: {
  queja: ContextoQuejaRevisada
  previa: RevisionQueja | null
  entrada: EntradaDecisionQueja
  actorEmail: string
  actorNombre: string
  ahoraIso: string
}): { actual: RevisionQueja; historial: HistorialRevisionQueja } {
  const { queja, previa, entrada, actorEmail, actorNombre, ahoraIso } = args
  const estadoAnterior = previa?.estado ?? 'PENDIENTE_REVISION'
  const estado = estadoDestinoRevisionQueja(entrada.accion)
  const comentario = entrada.comentario.trim()
  const registraResultado = entrada.accion === 'REGISTRAR_RESULTADO'
  const reabre = entrada.accion === 'REABRIR'
  const actual: RevisionQueja = {
    gestionId: queja.gestionId,
    fechaSv: queja.fechaSv,
    ticket: queja.ticket,
    agenteEmail: queja.agenteEmail.trim().toLowerCase(),
    estado,
    // En el resultado de Monitoreo se conserva el comentario con que se envió.
    comentario: registraResultado ? previa?.comentario ?? '' : comentario,
    resultado: registraResultado ? (entrada.resultado as ResultadoMonitoreoQueja) : reabre ? '' : previa?.resultado ?? '',
    observacionMonitoreo: registraResultado
      ? (entrada.observacionMonitoreo || '').trim()
      : reabre
        ? ''
        : previa?.observacionMonitoreo ?? '',
    revisadoPorEmail: actorEmail.trim().toLowerCase(),
    revisadoPorNombre: actorNombre.trim(),
    revisadoEn: ahoraIso,
    version: (previa?.version ?? 0) + 1,
  }
  const historial: HistorialRevisionQueja = {
    ...actual,
    // En el historial el comentario es siempre el que escribió la persona en esa acción.
    comentario,
    accion: entrada.accion,
    estadoAnterior,
  }
  return { actual, historial }
}

/** Datos obligatorios de una queja que el informe y la revisión revisan. */
export function datosFaltantesQueja(q: {
  direccion?: string
  sede?: string
  motivos?: string[]
}): string[] {
  const faltan: string[] = []
  const dir = (q.direccion || '').trim()
  if (!dir || dir.toLowerCase() === 'sin dirección') faltan.push('dirección')
  if (!(q.sede || '').trim()) faltan.push('sede')
  if (!(q.motivos || []).some((m) => String(m || '').trim())) faltan.push('motivo')
  return faltan
}

/** Estado efectivo: sin documento = pendiente. */
export function estadoEfectivoRevisionQueja(r: RevisionQueja | null | undefined): EstadoRevisionQueja {
  return r?.estado ?? 'PENDIENTE_REVISION'
}

/**
 * ¿La gestión se editó después de la última decisión? Entonces la decisión pudo basarse en datos
 * distintos y conviene revisarla de nuevo. Sin dato de edición no se marca.
 */
export function modificadaTrasRevisionQueja(
  r: RevisionQueja | null | undefined,
  gestionActualizadoEn?: string
): boolean {
  if (!r || !gestionActualizadoEn) return false
  const g = Date.parse(gestionActualizadoEn)
  const d = Date.parse(r.revisadoEn)
  if (!Number.isFinite(g) || !Number.isFinite(d)) return false
  return g > d
}

export type ConteoRevisionQuejas = Record<EstadoRevisionQueja, number> & { total: number }

export function contarRevisionQuejas(
  estados: Array<EstadoRevisionQueja | ''>
): ConteoRevisionQuejas {
  const c: ConteoRevisionQuejas = {
    PENDIENTE_REVISION: 0,
    APROBADA: 0,
    EN_MONITOREO: 0,
    MONITOREADA: 0,
    total: 0,
  }
  for (const e of estados) {
    if (!e) continue
    c[e] += 1
    c.total += 1
  }
  return c
}

/** «2026-12-10 09:15» en hora de El Salvador (UTC-6) a partir de un instante ISO; '' si no es válido. */
export function fechaHoraSvLegible(iso: string): string {
  const ms = Date.parse(String(iso || ''))
  if (!Number.isFinite(ms)) return ''
  const s = new Date(ms - 6 * 3600_000).toISOString()
  return `${s.slice(0, 10)} ${s.slice(11, 16)}`
}

/** Clases de color por estado (pantalla). */
export const CLASE_ESTADO_REVISION_QUEJA: Record<EstadoRevisionQueja, string> = {
  PENDIENTE_REVISION: 'bg-amber-100 text-amber-900 ring-amber-300',
  APROBADA: 'bg-emerald-100 text-emerald-900 ring-emerald-300',
  EN_MONITOREO: 'bg-sky-100 text-sky-900 ring-sky-300',
  MONITOREADA: 'bg-violet-100 text-violet-900 ring-violet-300',
}
