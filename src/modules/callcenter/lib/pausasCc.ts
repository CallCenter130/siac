/**
 * Catálogo, validaciones y métricas de pausas y estados de calificación — Call Center 130.
 *
 * - Pausas operativas: bloquean el formulario de captura hasta finalizar.
 * - Calificación Correo / Buzón de voz: funcionan como "en llamada" (no bloquean el formulario)
 *   y muestran "En Correo" / "En Buzon" en Agente activo.
 */
import {
  resolverNombreColaborador,
  type DirectorioNombresColaboradores,
} from '../../../core/colaboradores/nombreColaboradorRegistrado'

/** Códigos de fábrica. El Administrador de pausas puede agregar otros (A-Z, 0-9, _). */
export type TipoPausaCcBase =
  | 'ALIMENTACION'
  | 'BANO'
  | 'CAPACITACION'
  | 'DESCANSO'
  | 'MISION_OFICIAL'
  | 'CLINICA'
  | 'CALIFICACION_CORREO'
  | 'CALIFICACION_BUZON_VOZ'

export type TipoPausaCc = TipoPausaCcBase | (string & Record<never, never>)

export type CategoriaPausaCc = 'PAUSA' | 'CALIFICACION'

export type ModoFormularioPausaCc = 'BLOQUEA' | 'EN_CORREO' | 'EN_BUZON'

export type TonePausaCc = 'amber' | 'sky' | 'indigo' | 'emerald' | 'rose' | 'slate'

export type DefinicionPausaCc = {
  codigo: TipoPausaCc
  label: string
  shortLabel: string
  categoria: CategoriaPausaCc
  modoFormulario: ModoFormularioPausaCc
  bloqueaFormulario: boolean
  /** «Cantidad»: límite de activaciones diarias por colaborador (null = sin límite). */
  maxPorDia: number | null
  /**
   * Qué pasa al superar `maxPorDia`: BLOQUEAR (de fábrica: no deja iniciarla) o EXCESO (la deja
   * iniciar y esa pausa queda marcada como excedida). Ausente = BLOQUEAR.
   */
  alSuperarCantidad?: 'BLOQUEAR' | 'EXCESO'
  /** Duración máxima permitida en minutos (null = según duración real). */
  duracionMaxMin: number | null
  /**
   * Bolsa diaria de minutos para este tipo (null / ausente = sin bolsa; rigen maxPorDia y
   * duracionMaxMin). Con bolsa, el colaborador usa los minutos en las fracciones que necesite,
   * sin límite de cantidad; cada fracción tiene como límite lo que quedaba de la bolsa al iniciar.
   * DESCANSO: 30 minutos diarios.
   */
  bolsaDiariaMin?: number | null
  /** Exige capturar un tema o descripción al iniciar. */
  requiereDetalle: boolean
  /** Permite capturar una nota opcional al iniciar. */
  permiteDetalleOpcional: boolean
  detalleLabel?: string
  detallePlaceholder?: string
  /** Texto exacto mostrado en Supervisión → Agente activo. */
  estadoAgenteActivo: string
  descripcion: string
  tone: TonePausaCc
  /**
   * La pausa no inicia al instante: crea una solicitud PENDIENTE que debe autorizar un
   * supervisor / encargado / jefe. Mantener sincronizado con `pausaAuthTipos` en firestore.rules.
   */
  requiereAutorizacion?: boolean
  /** false = desactivada en el Administrador de pausas (no se ofrece; el historial sigue legible). */
  activo?: boolean
  /** Marcador informativo (fase 3: KPI). No cambia cálculos todavía. */
  cuentaComoProductiva?: boolean
}

export const CATALOGO_PAUSAS_CC: readonly DefinicionPausaCc[] = [
  {
    codigo: 'ALIMENTACION',
    label: 'Alimentación',
    shortLabel: 'Alimentación',
    categoria: 'PAUSA',
    modoFormulario: 'BLOQUEA',
    bloqueaFormulario: true,
    maxPorDia: 1,
    duracionMaxMin: 40,
    requiereDetalle: false,
    permiteDetalleOpcional: false,
    estadoAgenteActivo: 'En alimentación',
    descripcion: '1 pausa diaria de 40 minutos para alimentación.',
    tone: 'amber',
  },
  {
    codigo: 'DESCANSO',
    label: 'Descanso',
    shortLabel: 'Descanso',
    categoria: 'PAUSA',
    modoFormulario: 'BLOQUEA',
    bloqueaFormulario: true,
    maxPorDia: null,
    duracionMaxMin: null,
    bolsaDiariaMin: 30,
    requiereDetalle: false,
    permiteDetalleOpcional: false,
    estadoAgenteActivo: 'En descanso',
    descripcion:
      'Bolsa de 30 minutos diarios, en las fracciones que necesites. Requiere autorización del supervisor.',
    tone: 'amber',
    requiereAutorizacion: true,
  },
  {
    codigo: 'BANO',
    label: 'Baño',
    shortLabel: 'Baño',
    categoria: 'PAUSA',
    modoFormulario: 'BLOQUEA',
    bloqueaFormulario: true,
    maxPorDia: null,
    duracionMaxMin: 7,
    requiereDetalle: false,
    permiteDetalleOpcional: false,
    estadoAgenteActivo: 'En baño',
    descripcion: 'Varias pausas permitidas de 7 minutos.',
    tone: 'amber',
  },
  {
    codigo: 'CLINICA',
    label: 'Clínica',
    shortLabel: 'Clínica',
    categoria: 'PAUSA',
    modoFormulario: 'BLOQUEA',
    bloqueaFormulario: true,
    maxPorDia: null,
    duracionMaxMin: null,
    requiereDetalle: false,
    permiteDetalleOpcional: true,
    detalleLabel: 'Observación clínica (opcional)',
    detallePlaceholder: 'Nota opcional de atención médica',
    estadoAgenteActivo: 'En clínica',
    descripcion: 'Registra hora de inicio y hora de finalización.',
    tone: 'rose',
  },
  {
    codigo: 'CAPACITACION',
    label: 'Capacitación',
    shortLabel: 'Capacitación',
    categoria: 'PAUSA',
    modoFormulario: 'BLOQUEA',
    bloqueaFormulario: true,
    maxPorDia: null,
    duracionMaxMin: null,
    requiereDetalle: true,
    permiteDetalleOpcional: false,
    detalleLabel: 'Tema de la capacitación *',
    detallePlaceholder: 'Ej. Actualización normativa laboral / Proceso SIAC',
    estadoAgenteActivo: 'En capacitación',
    descripcion: 'Registra hora de inicio, tema y hora de finalización.',
    tone: 'slate',
  },
  {
    codigo: 'MISION_OFICIAL',
    label: 'Misión Oficial',
    shortLabel: 'Misión Oficial',
    categoria: 'PAUSA',
    modoFormulario: 'BLOQUEA',
    bloqueaFormulario: true,
    maxPorDia: null,
    duracionMaxMin: null,
    requiereDetalle: true,
    permiteDetalleOpcional: false,
    detalleLabel: 'Misión oficial *',
    detallePlaceholder: 'Ej. Gestión institucional / Reunión en sede',
    estadoAgenteActivo: 'En misión oficial',
    descripcion: 'Registra hora de inicio, la misión y hora de finalización.',
    tone: 'slate',
  },
  {
    codigo: 'CALIFICACION_CORREO',
    label: 'Calificación Correo',
    shortLabel: 'Calif. Correo',
    categoria: 'CALIFICACION',
    modoFormulario: 'EN_CORREO',
    bloqueaFormulario: false,
    maxPorDia: null,
    duracionMaxMin: null,
    requiereDetalle: false,
    permiteDetalleOpcional: true,
    detalleLabel: 'Buzón / referencia (opcional)',
    detallePlaceholder: 'Ej. asesorialaboral@mtps.gob.sv',
    estadoAgenteActivo: 'En Correo',
    descripcion: 'Funciona como en llamada (no bloquea el formulario) y muestra "En Correo".',
    tone: 'sky',
  },
  {
    codigo: 'CALIFICACION_BUZON_VOZ',
    label: 'Calificación Buzón de voz',
    shortLabel: 'Calif. Buzón',
    categoria: 'CALIFICACION',
    modoFormulario: 'EN_BUZON',
    bloqueaFormulario: false,
    maxPorDia: null,
    duracionMaxMin: null,
    requiereDetalle: false,
    permiteDetalleOpcional: true,
    detalleLabel: 'Referencia de buzón (opcional)',
    detallePlaceholder: 'Ej. Mensajes pendientes turno mañana',
    estadoAgenteActivo: 'En Buzon',
    descripcion: 'Funciona como en llamada (no bloquea el formulario) y muestra "En Buzon".',
    tone: 'indigo',
  },
] as const

/** Estado de la autorización de una pausa. Ausente = no requería autorización (o registro anterior). */
export type AuthEstadoPausaCc = 'PENDIENTE' | 'AUTORIZADA' | 'RECHAZADA' | 'CANCELADA'

/**
 * Roles que autorizan pausas (supervisor / encargado / jefe). Igual que quienes ya pueden
 * cerrar pausas del equipo en firestore.rules (`ccLlamadasDia`).
 */
export const ROLES_AUTORIZA_PAUSA_CC = ['ROOT', 'ADMIN', 'JEFE_CC', 'SUPERVISOR_CC'] as const

export type PausaRegistroCc = {
  id: string
  fecha: string
  agenteEmail: string
  tipo: TipoPausaCc
  label: string
  categoria: CategoriaPausaCc
  modoFormulario: ModoFormularioPausaCc
  bloqueaFormulario: boolean
  estadoAgenteActivo: string
  detalle?: string
  startedAt: string
  endedAt?: string
  duracionSeg?: number
  limiteMin: number | null
  maxPorDia: number | null
  /**
   * Bolsa diaria (min) con la que se registró esta fracción. Presente = la pausa usa bolsa y
   * `limiteMin` es lo que quedaba de la bolsa al iniciar. Ausente = registros anteriores (límite
   * por pausa, p. ej. 15 min por descanso).
   */
  bolsaDiariaMin?: number | null
  /**
   * Minutos que el colaborador indicó que durará esta fracción de descanso (entero). Con bolsa,
   * `limiteMin` = min(minutosSolicitados, bolsa restante al iniciar).
   */
  minutosSolicitados?: number | null
  /** Bolsa (seg) que quedaba al iniciar esta fracción; permite mostrar usado / restante aunque `limiteMin` sea lo solicitado. */
  bolsaRestanteSegAlInicio?: number | null
  excedidoSeg?: number
  /**
   * La pausa superó la cantidad diaria permitida del tipo y el tipo estaba configurado para marcar
   * exceso en lugar de bloquear. Se guarda al iniciarla (foto de la regla de ese momento).
   */
  excedeCantidad?: boolean
  /** Número de la pausa del día en su tipo (1 = primera). Solo informativo. */
  numeroDelDia?: number
  cerradoPorEmail?: string
  /** Cerrada por Supervisión desde el Administrador de pausas. */
  cierreForzado?: boolean
  cierreMotivo?: string
  authEstado?: AuthEstadoPausaCc
  /** Momento en que el colaborador pidió la autorización. */
  solicitadoEn?: string
  autorizadoPorEmail?: string
  autorizadoEn?: string
  rechazoMotivo?: string
}

// ── Catálogo vigente (Administrador de pausas) ─────────────────────────────
// Sin documento `configPausas/CC` el catálogo vigente es CATALOGO_PAUSAS_CC: igual que antes.
let catalogoVigenteCc: readonly DefinicionPausaCc[] = CATALOGO_PAUSAS_CC
let rolesAutorizaVigentesCc: readonly string[] = ROLES_AUTORIZA_PAUSA_CC
let versionCatalogoCc = 0
const oyentesCatalogoCc = new Set<() => void>()

/** Catálogo vigente (incluye tipos desactivados, para leer historial). */
export function getCatalogoPausasCc(): readonly DefinicionPausaCc[] {
  return catalogoVigenteCc
}

/** Tipos que hoy se ofrecen al colaborador. */
export function catalogoActivoPausasCc(): DefinicionPausaCc[] {
  return catalogoVigenteCc.filter((d) => d.activo !== false)
}

export function getRolesAutorizaPausaCc(): readonly string[] {
  return rolesAutorizaVigentesCc
}

export function versionCatalogoPausasCc(): number {
  return versionCatalogoCc
}

/**
 * Aplica el catálogo y los roles que autorizan leídos de `configPausas/CC`.
 * `null` restablece los valores de fábrica.
 */
export function aplicarCatalogoPausasCc(
  defs: readonly DefinicionPausaCc[] | null,
  rolesAutoriza?: readonly string[] | null
): void {
  catalogoVigenteCc = defs && defs.length ? defs : CATALOGO_PAUSAS_CC
  rolesAutorizaVigentesCc =
    rolesAutoriza && rolesAutoriza.length
      ? rolesAutoriza.filter((r) => (ROLES_AUTORIZA_PAUSA_CC as readonly string[]).includes(r))
      : ROLES_AUTORIZA_PAUSA_CC
  versionCatalogoCc += 1
  for (const fn of oyentesCatalogoCc) fn()
}

export function suscribirCatalogoPausasCc(fn: () => void): () => void {
  oyentesCatalogoCc.add(fn)
  return () => {
    oyentesCatalogoCc.delete(fn)
  }
}

export function getDefinicionPausaCc(tipo: string): DefinicionPausaCc {
  const found =
    catalogoVigenteCc.find((d) => d.codigo === tipo) ??
    CATALOGO_PAUSAS_CC.find((d) => d.codigo === tipo)
  return found ?? CATALOGO_PAUSAS_CC[0]
}

export function esTipoPausaCcValido(tipo: string): tipo is TipoPausaCc {
  return (
    catalogoVigenteCc.some((d) => d.codigo === tipo) ||
    CATALOGO_PAUSAS_CC.some((d) => d.codigo === tipo)
  )
}

export function esPausaBloqueanteCc(pausa: Pick<PausaRegistroCc, 'bloqueaFormulario' | 'modoFormulario'> | null | undefined): boolean {
  if (!pausa) return false
  return pausa.bloqueaFormulario === true || pausa.modoFormulario === 'BLOQUEA'
}

export function requiereAutorizacionPausaCc(tipo: string): boolean {
  return getDefinicionPausaCc(tipo).requiereAutorizacion === true && esTipoPausaCcValido(tipo)
}

export function esPausaPendienteCc(p: Pick<PausaRegistroCc, 'authEstado' | 'endedAt'> | null | undefined): boolean {
  return !!p && p.authEstado === 'PENDIENTE' && !p.endedAt
}

/** Pausa que realmente ocurrió: excluye solicitudes pendientes, rechazadas y canceladas. */
export function esPausaEfectivaCc(p: Pick<PausaRegistroCc, 'authEstado'>): boolean {
  return p.authEstado !== 'PENDIENTE' && p.authEstado !== 'RECHAZADA' && p.authEstado !== 'CANCELADA'
}

/** Pausa vigente (abierta y autorizada): la que bloquea / cuenta tiempo. */
export function pausaVigenteCc(rows: PausaRegistroCc[]): PausaRegistroCc | null {
  return rows.find((p) => !p.endedAt && esPausaEfectivaCc(p)) ?? null
}

/** Solicitud abierta esperando autorización. */
export function pausaPendienteCc(rows: PausaRegistroCc[]): PausaRegistroCc | null {
  return rows.find((p) => esPausaPendienteCc(p)) ?? null
}

export function puedeAutorizarPausaCc(roles: readonly string[] | null | undefined): boolean {
  if (!roles) return false
  return roles.some((r) => rolesAutorizaVigentesCc.includes(r))
}

/**
 * Nombre de quien autorizó o rechazó una pausa, según registro («NOMBRES APELLIDOS»).
 * Sin directorio (o si el rol no puede listar `users`) usa el usuario del correo en mayúsculas.
 */
export function nombreAutorizadorPausaCc(
  email: string | null | undefined,
  dir?: DirectorioNombresColaboradores | null
): string {
  const e = String(email ?? '').trim()
  if (!e) return '—'
  return resolverNombreColaborador({ email: e }, dir) || '—'
}

/**
 * Texto para reportes / tablas ('' si la pausa no pasó por autorización).
 * Quien autorizó o rechazó se muestra con su nombre registrado, nunca con el correo.
 */
export function etiquetaAutorizacionPausaCc(
  p: Pick<PausaRegistroCc, 'authEstado' | 'autorizadoPorEmail' | 'endedAt'>,
  dir?: DirectorioNombresColaboradores | null
): string {
  switch (p.authEstado) {
    case 'PENDIENTE':
      return p.endedAt ? 'Solicitud cancelada' : 'Pendiente de autorización'
    case 'AUTORIZADA':
      return `Autorizada por ${nombreAutorizadorPausaCc(p.autorizadoPorEmail, dir)}`
    case 'RECHAZADA':
      return `Rechazada por ${nombreAutorizadorPausaCc(p.autorizadoPorEmail, dir)}`
    case 'CANCELADA':
      return 'Solicitud cancelada'
    default:
      return ''
  }
}

export function duracionPausaSeg(pausa: Pick<PausaRegistroCc, 'startedAt' | 'endedAt' | 'duracionSeg'>, nowMs = Date.now()): number {
  if (pausa.endedAt && typeof pausa.duracionSeg === 'number' && Number.isFinite(pausa.duracionSeg)) {
    return Math.max(0, Math.round(pausa.duracionSeg))
  }
  const ini = Date.parse(pausa.startedAt)
  if (!Number.isFinite(ini) || ini <= 0) return 0
  const fin = pausa.endedAt ? Date.parse(pausa.endedAt) : nowMs
  if (!Number.isFinite(fin) || fin <= ini) return 0
  return Math.max(0, Math.round((fin - ini) / 1000))
}

export function calcularExcedidoSeg(duracionSeg: number, limiteMin: number | null | undefined): number {
  if (limiteMin == null || !Number.isFinite(limiteMin) || limiteMin <= 0) return 0
  const maxSeg = Math.round(limiteMin * 60)
  return duracionSeg > maxSeg ? duracionSeg - maxSeg : 0
}

/**
 * Exceso de una pausa según la regla vigente cuando se registró:
 * - por tiempo: duración mayor que `limiteMin` (por pausa, o lo que quedaba de la bolsa / lo solicitado);
 * - por cantidad: `excedeCantidad` (la pausa superó la cantidad diaria y el tipo marca exceso).
 * `excedida` es true si ocurre cualquiera de las dos.
 */
export function excesoPausaCc(
  p: Pick<PausaRegistroCc, 'startedAt' | 'endedAt' | 'duracionSeg' | 'limiteMin' | 'excedeCantidad'>,
  nowMs = Date.now()
): { tiempoSeg: number; porCantidad: boolean; excedida: boolean } {
  const tiempoSeg = calcularExcedidoSeg(duracionPausaSeg(p, nowMs), p.limiteMin)
  const porCantidad = p.excedeCantidad === true
  return { tiempoSeg, porCantidad, excedida: tiempoSeg > 0 || porCantidad }
}

/**
 * Nota para el informe semanal: cómo se decide una pausa excedida. Los límites los define
 * Mantenimiento → Pausas (tiempo, cantidad y modo por tipo).
 */
export const NOTA_EXCESO_PAUSAS_CC =
  'Una pausa cuenta como excedida si dura más que su tiempo configurado (por pausa) o, en las de bolsa diaria (Descanso), más que los minutos solicitados / lo que quedaba de la bolsa al iniciarla; y también si supera la cantidad diaria cuando ese tipo está configurado para marcar exceso. Los límites se definen en Mantenimiento → Pausas.'

/** Texto corto del exceso para tablas/exportes: '' si no hay; «+02:10», «Cantidad (#4 de 3)» o ambos. */
export function textoExcesoPausaCc(
  p: Pick<PausaRegistroCc, 'startedAt' | 'endedAt' | 'duracionSeg' | 'limiteMin' | 'excedeCantidad' | 'numeroDelDia' | 'maxPorDia'>,
  nowMs = Date.now()
): string {
  const e = excesoPausaCc(p, nowMs)
  const partes: string[] = []
  if (e.tiempoSeg > 0) partes.push(`+${fmtDuracionSeg(e.tiempoSeg)}`)
  if (e.porCantidad) {
    partes.push(
      p.numeroDelDia && p.maxPorDia ? `Cantidad (#${p.numeroDelDia} de ${p.maxPorDia})` : 'Cantidad diaria'
    )
  }
  return partes.join(' · ')
}

export function fmtDuracionSeg(totalSeg: number): string {
  const seg = Math.max(0, Math.round(totalSeg))
  const h = Math.floor(seg / 3600)
  const m = Math.floor((seg % 3600) / 60)
  const s = seg % 60
  if (h > 0) {
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
  }
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

export function fmtHoraSv(iso?: string): string {
  if (!iso) return '—'
  const ms = Date.parse(iso)
  if (!Number.isFinite(ms)) return '—'
  return new Intl.DateTimeFormat('es-SV', {
    timeZone: 'America/El_Salvador',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).format(new Date(ms))
}

export function contarUsosPorTipo(registros: PausaRegistroCc[], tipo: TipoPausaCc): number {
  // Rechazadas / canceladas no consumen el cupo diario; las pendientes sí (evita pedir dos veces).
  return registros.filter(
    (r) => r.tipo === tipo && r.authEstado !== 'RECHAZADA' && r.authEstado !== 'CANCELADA'
  ).length
}

/** Bolsa diaria (min) vigente del tipo según el catálogo; null = el tipo no usa bolsa. */
export function bolsaDiariaMinTipoCc(tipo: string): number | null {
  const b = getDefinicionPausaCc(tipo).bolsaDiariaMin
  return typeof b === 'number' && Number.isFinite(b) && b > 0 ? b : null
}

/** Solicitud abierta (pendiente) o fracción en curso del mismo tipo. */
export function pausaAbiertaMismoTipoCc<T extends Pick<PausaRegistroCc, 'tipo' | 'endedAt' | 'authEstado'>>(
  registros: readonly T[],
  tipo: string
): T | null {
  return registros.find((r) => r.tipo === tipo && !r.endedAt && r.authEstado !== 'RECHAZADA' && r.authEstado !== 'CANCELADA') ?? null
}

/**
 * Segundos de bolsa usados hoy en un tipo: fracciones terminadas que ocurrieron (no rechazadas ni
 * canceladas) + lo transcurrido de una fracción en curso. Las solicitudes pendientes no suman.
 */
export function segundosUsadosBolsaCc(
  registros: readonly Pick<PausaRegistroCc, 'tipo' | 'startedAt' | 'endedAt' | 'duracionSeg' | 'authEstado'>[],
  tipo: string,
  nowMs = Date.now()
): number {
  let total = 0
  for (const r of registros) {
    if (r.tipo !== tipo || !esPausaEfectivaCc(r)) continue
    total += duracionPausaSeg(r, nowMs)
  }
  return total
}

export type EstadoBolsaPausaCc = {
  bolsaMin: number
  usadoSeg: number
  restanteSeg: number
  /** Minutos que quedan (puede tener decimales por segundos); es el límite de la próxima fracción. */
  restanteMin: number
  agotada: boolean
}

export function estadoBolsaPausaCc(
  registrosHoy: readonly Pick<PausaRegistroCc, 'tipo' | 'startedAt' | 'endedAt' | 'duracionSeg' | 'authEstado'>[],
  tipo: string,
  nowMs = Date.now(),
  bolsaMin = bolsaDiariaMinTipoCc(tipo)
): EstadoBolsaPausaCc | null {
  if (bolsaMin == null || !(bolsaMin > 0)) return null
  const bolsaSeg = Math.round(bolsaMin * 60)
  const usadoSeg = segundosUsadosBolsaCc(registrosHoy, tipo, nowMs)
  const restanteSeg = Math.max(0, bolsaSeg - usadoSeg)
  return {
    bolsaMin,
    usadoSeg,
    restanteSeg,
    restanteMin: restanteSeg / 60,
    agotada: restanteSeg <= 0,
  }
}

/** «Bolsa de 30 min: usados 20:00 · restan 10:00». */
export function textoBolsaPausaCc(e: Pick<EstadoBolsaPausaCc, 'bolsaMin' | 'usadoSeg'>): string {
  const bolsaSeg = Math.round(e.bolsaMin * 60)
  const restante = Math.max(0, bolsaSeg - e.usadoSeg)
  return `Bolsa de ${fmtMinutosCorto(e.bolsaMin)} min: usados ${fmtDuracionSeg(e.usadoSeg)} · restan ${fmtDuracionSeg(restante)}`
}

function fmtMinutosCorto(min: number): string {
  return Number.isInteger(min) ? String(min) : String(Math.round(min * 10) / 10)
}

/** Límite en mm:ss (admite minutos con decimales, p. ej. 10.5 → 10:30). */
export function fmtLimiteMinMmSs(limiteMin: number): string {
  return fmtDuracionSeg(Math.round(limiteMin * 60))
}

/**
 * Límite (min) que corresponde a una fracción nueva: con bolsa, lo que queda de la bolsa hoy;
 * sin bolsa, la duración máxima del tipo.
 */
export function limiteFraccionPausaCc(
  registrosHoy: readonly Pick<PausaRegistroCc, 'tipo' | 'startedAt' | 'endedAt' | 'duracionSeg' | 'authEstado'>[],
  tipo: string,
  nowMs = Date.now(),
  /** Bolsa guardada en la solicitud (si existe) para no depender de cambios posteriores del catálogo. */
  bolsaRegistro?: number | null
): { limiteMin: number | null; bolsaDiariaMin: number | null } {
  const bolsa =
    typeof bolsaRegistro === 'number' && bolsaRegistro > 0 ? bolsaRegistro : bolsaDiariaMinTipoCc(tipo)
  if (bolsa == null) return { limiteMin: getDefinicionPausaCc(tipo).duracionMaxMin, bolsaDiariaMin: null }
  const e = estadoBolsaPausaCc(registrosHoy, tipo, nowMs, bolsa)!
  return { limiteMin: e.restanteMin, bolsaDiariaMin: bolsa }
}

export function puedeIniciarPausaCc(
  registrosHoy: PausaRegistroCc[],
  tipo: TipoPausaCc,
  nowMs = Date.now()
): {
  ok: boolean
  motivo?: string
  usados: number
  maximo: number | null
  bolsa?: EstadoBolsaPausaCc
  /** true = esta pausa supera la cantidad diaria y el tipo marca exceso (se deja iniciar). */
  excedeCantidad?: boolean
} {
  const def = getDefinicionPausaCc(tipo)
  const usados = contarUsosPorTipo(registrosHoy, tipo)
  const bolsa = estadoBolsaPausaCc(registrosHoy, tipo, nowMs)
  const superaCantidad = def.maxPorDia != null && usados >= def.maxPorDia
  const marcaExceso = def.alSuperarCantidad === 'EXCESO'
  const motivoCantidad = `Límite diario alcanzado para ${def.label} (${usados}/${def.maxPorDia} hoy).`
  if (bolsa) {
    const abierta = pausaAbiertaMismoTipoCc(registrosHoy, tipo)
    if (abierta) {
      return {
        ok: false,
        motivo: esPausaPendienteCc(abierta)
          ? `Ya tienes una solicitud de ${def.label} pendiente de autorización.`
          : `Ya tienes un ${def.label.toLowerCase()} en curso. Finalízalo antes de pedir otro.`,
        usados,
        maximo: null,
        bolsa,
      }
    }
    if (bolsa.agotada) {
      return {
        ok: false,
        motivo: `Ya usaste tus ${fmtMinutosCorto(bolsa.bolsaMin)} minutos de ${def.label.toLowerCase()} de hoy.`,
        usados,
        maximo: null,
        bolsa,
      }
    }
    if (superaCantidad) {
      return marcaExceso
        ? { ok: true, usados, maximo: def.maxPorDia, bolsa, excedeCantidad: true }
        : { ok: false, motivo: motivoCantidad, usados, maximo: def.maxPorDia, bolsa }
    }
    return { ok: true, usados, maximo: def.maxPorDia, bolsa }
  }
  if (superaCantidad) {
    return marcaExceso
      ? { ok: true, usados, maximo: def.maxPorDia, excedeCantidad: true }
      : { ok: false, motivo: motivoCantidad, usados, maximo: def.maxPorDia }
  }
  return { ok: true, usados, maximo: def.maxPorDia }
}

/**
 * Minutos enteros que se pueden pedir para una fracción: el máximo es lo que queda de la bolsa,
 * redondeado hacia abajo; si queda menos de 1 minuto pero algo, se permite 1 (el límite real será
 * lo que quede).
 */
export function maxMinutosSolicitablesBolsa(restanteSeg: number): number {
  if (!(restanteSeg > 0)) return 0
  return Math.max(1, Math.floor(restanteSeg / 60 + 1e-9))
}

/** Sugerencia por defecto: 5 min si quedan más de 5; si no, lo que queda (mínimo 1 si queda algo). */
export function sugerenciaMinutosBolsa(restanteSeg: number): number {
  const max = maxMinutosSolicitablesBolsa(restanteSeg)
  return max > 5 ? 5 : max
}

export function validarMinutosSolicitadosBolsa(
  valor: unknown,
  restanteSeg: number
): { ok: boolean; minutos?: number; motivo?: string } {
  const n = typeof valor === 'number' ? valor : Number(String(valor ?? '').trim())
  if (valor == null || String(valor).trim() === '' || !Number.isFinite(n)) {
    return { ok: false, motivo: 'Indica cuántos minutos durará el descanso.' }
  }
  if (!Number.isInteger(n) || n < 1) {
    return { ok: false, motivo: 'Los minutos deben ser un número entero de 1 o más.' }
  }
  const max = maxMinutosSolicitablesBolsa(restanteSeg)
  if (max <= 0) return { ok: false, motivo: 'Ya no quedan minutos de descanso hoy.' }
  if (n > max) {
    return {
      ok: false,
      motivo: `Solo quedan ${fmtDuracionSeg(restanteSeg)} de descanso hoy; pide ${max} min como máximo.`,
    }
  }
  return { ok: true, minutos: n }
}

/**
 * Límite (min) de una fracción con bolsa: lo solicitado si cabe en lo que queda; si no, lo que queda.
 * Sin minutos solicitados (registros del cambio anterior), lo que queda.
 */
export function limiteFraccionSolicitadaMin(
  minutosSolicitados: number | null | undefined,
  restanteSegAlInicio: number
): number {
  const restanteMin = Math.max(0, restanteSegAlInicio) / 60
  if (typeof minutosSolicitados !== 'number' || !(minutosSolicitados > 0)) return restanteMin
  return Math.min(minutosSolicitados, restanteMin)
}

/** «Solicita 5 min (restan 25:00 de 30)». null si la pausa no usa bolsa o no indicó minutos. */
export function textoSolicitudBolsaCc(
  r: Pick<
    PausaRegistroCc,
    'bolsaDiariaMin' | 'limiteMin' | 'startedAt' | 'endedAt' | 'duracionSeg' | 'authEstado' | 'minutosSolicitados' | 'bolsaRestanteSegAlInicio'
  >
): string | null {
  if (!esRegistroConBolsaCc(r)) return null
  const sol = r.minutosSolicitados
  if (typeof sol !== 'number' || !(sol > 0)) return null
  const b = bolsaDeRegistroCc(r, Date.parse(r.startedAt) || Date.now())
  const restanteAlInicio = b ? Math.max(0, Math.round(b.bolsaMin * 60) - b.usadoAntesSeg) : 0
  return `Solicita ${sol} min (restan ${fmtDuracionSeg(restanteAlInicio)} de ${fmtMinutosCorto(r.bolsaDiariaMin as number)})`
}

export type BolsaFraccionCc = {
  bolsaMin: number
  /** Bolsa usada antes de iniciar esta fracción (seg). */
  usadoAntesSeg: number
  /** Límite de esta fracción = bolsa restante al iniciar (min). */
  limiteMin: number
  /** Bolsa usada contando esta fracción (terminada o transcurrida si está en curso). */
  usadoSeg: number
  restanteSeg: number
}

/**
 * Para cada registro de un tipo con bolsa: cuánto de la bolsa se había usado antes de esa
 * fracción y cuánto queda. Agrupa por colaborador + fecha + tipo y ordena por inicio.
 * Solo entran fracciones registradas con bolsa (`bolsaDiariaMin` en el registro): las anteriores
 * al cambio (2 × 15 min) conservan su límite por pausa.
 */
export function bolsasPorFraccionCc(
  registros: readonly PausaRegistroCc[],
  nowMs = Date.now()
): Map<string, BolsaFraccionCc> {
  const grupos = new Map<string, PausaRegistroCc[]>()
  for (const r of registros) {
    if (!(typeof r.bolsaDiariaMin === 'number' && r.bolsaDiariaMin > 0)) continue
    if (r.authEstado === 'RECHAZADA' || r.authEstado === 'CANCELADA') continue
    const k = `${r.agenteEmail.trim().toLowerCase()}|${r.fecha}|${r.tipo}`
    const arr = grupos.get(k) ?? []
    arr.push(r)
    grupos.set(k, arr)
  }
  const out = new Map<string, BolsaFraccionCc>()
  for (const arr of grupos.values()) {
    arr.sort((a, b) => String(a.startedAt).localeCompare(String(b.startedAt)))
    let acum = 0
    for (const r of arr) {
      const bolsaMin = r.bolsaDiariaMin as number
      const bolsaSeg = Math.round(bolsaMin * 60)
      const dur = esPausaEfectivaCc(r) ? duracionPausaSeg(r, nowMs) : 0
      const restanteAlIniciar = Math.max(0, bolsaSeg - acum)
      out.set(r.id, {
        bolsaMin,
        usadoAntesSeg: acum,
        limiteMin: restanteAlIniciar / 60,
        usadoSeg: acum + dur,
        restanteSeg: Math.max(0, bolsaSeg - acum - dur),
      })
      acum += dur
    }
  }
  return out
}

/** ¿La pausa se registró con bolsa diaria? (las anteriores al cambio no la tienen). */
export function esRegistroConBolsaCc(r: Pick<PausaRegistroCc, 'bolsaDiariaMin'>): boolean {
  return typeof r.bolsaDiariaMin === 'number' && r.bolsaDiariaMin > 0
}

/**
 * Bolsa de una sola fracción a partir de lo guardado en ella: `limiteMin` = lo que quedaba al
 * iniciar. Sirve cuando no se tiene la lista del día (p. ej. Supervisión → Agentes activos).
 * null si la pausa no usa bolsa.
 */
export function bolsaDeRegistroCc(
  r: Pick<
    PausaRegistroCc,
    'bolsaDiariaMin' | 'limiteMin' | 'startedAt' | 'endedAt' | 'duracionSeg' | 'authEstado' | 'bolsaRestanteSegAlInicio'
  >,
  nowMs = Date.now()
): BolsaFraccionCc | null {
  if (!esRegistroConBolsaCc(r)) return null
  const bolsaMin = r.bolsaDiariaMin as number
  const bolsaSeg = Math.round(bolsaMin * 60)
  // Con minutos solicitados, `limiteMin` ya no es lo que quedaba: se usa la foto guardada.
  const restanteAlInicioSeg =
    typeof r.bolsaRestanteSegAlInicio === 'number' && Number.isFinite(r.bolsaRestanteSegAlInicio)
      ? Math.max(0, Math.round(r.bolsaRestanteSegAlInicio))
      : r.limiteMin != null
        ? Math.round(r.limiteMin * 60)
        : bolsaSeg
  const usadoAntesSeg = Math.max(0, bolsaSeg - restanteAlInicioSeg)
  const dur = esPausaEfectivaCc(r) ? duracionPausaSeg(r, nowMs) : 0
  return {
    bolsaMin,
    usadoAntesSeg,
    limiteMin: r.limiteMin != null ? r.limiteMin : restanteAlInicioSeg / 60,
    usadoSeg: usadoAntesSeg + dur,
    restanteSeg: Math.max(0, bolsaSeg - usadoAntesSeg - dur),
  }
}

/** Texto de bolsa para una fila: «Bolsa 30 min: usados 20:00 · restan 10:00». */
export function textoBolsaFraccionCc(b: BolsaFraccionCc): string {
  return `Bolsa ${fmtMinutosCorto(b.bolsaMin)} min: usados ${fmtDuracionSeg(b.usadoSeg)} · restan ${fmtDuracionSeg(b.restanteSeg)}`
}

export type ResumenPausasColaboradorCc = {
  email: string
  nombre: string
  totalRegistros: number
  pausasBloqueantes: number
  calificaciones: number
  enCurso: number
  excedidas: number
  tiempoTotalSeg: number
  tiempoPausasSeg: number
  tiempoCorreoBuzonSeg: number
}

export type ResumenPausasPorTipoCc = {
  tipo: TipoPausaCc
  label: string
  categoria: CategoriaPausaCc
  estadoAgenteActivo: string
  cantidad: number
  enCurso: number
  excedidas: number
  tiempoTotalSeg: number
  promedioSeg: number
}

export type ResumenGeneralPausasCc = {
  total: number
  pausasBloqueantes: number
  calificaciones: number
  enCurso: number
  excedidas: number
  tiempoTotalSeg: number
  tiempoPromedioSeg: number
  porColaborador: ResumenPausasColaboradorCc[]
  porTipo: ResumenPausasPorTipoCc[]
}

/** Usuario del correo en mayúsculas (respaldo cuando no hay registro). */
export function nombreColaboradorDesdeEmail(email: string): string {
  return resolverNombreColaborador({ email }) || email.toUpperCase()
}

/** Nombre del colaborador de una pausa según registro, por correo. */
export function nombreColaboradorPausaCc(
  email: string | null | undefined,
  dir?: DirectorioNombresColaboradores | null
): string {
  const e = String(email ?? '').trim()
  if (!e) return '—'
  return resolverNombreColaborador({ email: e }, dir) || '—'
}

export function resumirPausasCc(
  registros: PausaRegistroCc[],
  nowMs = Date.now()
): ResumenGeneralPausasCc {
  let pausasBloqueantes = 0
  let calificaciones = 0
  let enCurso = 0
  let excedidas = 0
  let tiempoTotalSeg = 0

  const colMap = new Map<string, ResumenPausasColaboradorCc>()
  const tipoMap = new Map<TipoPausaCc, ResumenPausasPorTipoCc>()

  // Solo cuentan las pausas que ocurrieron (no solicitudes pendientes/rechazadas/canceladas).
  registros = registros.filter(esPausaEfectivaCc)

  for (const r of registros) {
    const dur = duracionPausaSeg(r, nowMs)
    const exc = excesoPausaCc(r, nowMs).excedida
    const abierta = !r.endedAt
    const bloquea = esPausaBloqueanteCc(r)

    if (bloquea) pausasBloqueantes += 1
    else calificaciones += 1
    if (abierta) enCurso += 1
    if (exc) excedidas += 1
    tiempoTotalSeg += dur

    const email = r.agenteEmail.trim().toLowerCase()
    const prevCol = colMap.get(email) ?? {
      email,
      nombre: nombreColaboradorDesdeEmail(email),
      totalRegistros: 0,
      pausasBloqueantes: 0,
      calificaciones: 0,
      enCurso: 0,
      excedidas: 0,
      tiempoTotalSeg: 0,
      tiempoPausasSeg: 0,
      tiempoCorreoBuzonSeg: 0,
    }
    prevCol.totalRegistros += 1
    if (bloquea) {
      prevCol.pausasBloqueantes += 1
      prevCol.tiempoPausasSeg += dur
    } else {
      prevCol.calificaciones += 1
      prevCol.tiempoCorreoBuzonSeg += dur
    }
    if (abierta) prevCol.enCurso += 1
    if (exc) prevCol.excedidas += 1
    prevCol.tiempoTotalSeg += dur
    colMap.set(email, prevCol)

    const def = getDefinicionPausaCc(r.tipo)
    const prevTipo = tipoMap.get(r.tipo) ?? {
      tipo: r.tipo,
      label: r.label || def.label,
      categoria: r.categoria || def.categoria,
      estadoAgenteActivo: r.estadoAgenteActivo || def.estadoAgenteActivo,
      cantidad: 0,
      enCurso: 0,
      excedidas: 0,
      tiempoTotalSeg: 0,
      promedioSeg: 0,
    }
    prevTipo.cantidad += 1
    if (abierta) prevTipo.enCurso += 1
    if (exc) prevTipo.excedidas += 1
    prevTipo.tiempoTotalSeg += dur
    prevTipo.promedioSeg = Math.round(prevTipo.tiempoTotalSeg / prevTipo.cantidad)
    tipoMap.set(r.tipo, prevTipo)
  }

  const porColaborador = Array.from(colMap.values()).sort(
    (a, b) => b.tiempoTotalSeg - a.tiempoTotalSeg || a.nombre.localeCompare(b.nombre, 'es')
  )
  const porTipo = Array.from(tipoMap.values()).sort(
    (a, b) => b.cantidad - a.cantidad || b.tiempoTotalSeg - a.tiempoTotalSeg
  )

  return {
    total: registros.length,
    pausasBloqueantes,
    calificaciones,
    enCurso,
    excedidas,
    tiempoTotalSeg,
    tiempoPromedioSeg: registros.length > 0 ? Math.round(tiempoTotalSeg / registros.length) : 0,
    porColaborador,
    porTipo,
  }
}

export function clasesBadgePausaCc(
  pausa: Pick<PausaRegistroCc, 'tipo' | 'modoFormulario'>,
  excedida = false
): string {
  if (excedida) return 'bg-rose-600 text-white'
  if (pausa.modoFormulario === 'EN_CORREO') return 'bg-sky-600 text-white'
  if (pausa.modoFormulario === 'EN_BUZON') return 'bg-indigo-600 text-white'
  const def = getDefinicionPausaCc(pausa.tipo)
  switch (def.tone) {
    case 'rose':
      return 'bg-rose-100 text-rose-950 border border-rose-300'
    case 'amber':
      return 'bg-amber-100 text-amber-950 border border-amber-300'
    default:
      return 'bg-slate-200 text-slate-900 border border-slate-300'
  }
}
