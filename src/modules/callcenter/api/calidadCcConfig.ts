/**
 * Catálogos y reglas de Gestión de Calidad Operativa CC 130 (parametrizables).
 * Alineado funcionalmente a ISO 9001:2026 / 18295 / 10002 + Ley datos SV — no es certificación.
 */
export const ESCALA_CONDUCTUAL_QA = [
  { nivel: 0, label: 'Sin evaluar', pct: 0 },
  { nivel: 1, label: 'Incumplimiento crítico', pct: 20 },
  { nivel: 2, label: 'Cumplimiento insuficiente', pct: 40 },
  { nivel: 3, label: 'Cumplimiento esperado', pct: 60 },
  { nivel: 4, label: 'Cumplimiento superior', pct: 80 },
  { nivel: 5, label: 'Ejecución sobresaliente', pct: 100 },
] as const

export function pctDesdeNivel(nivel: number): number {
  const row = ESCALA_CONDUCTUAL_QA.find((e) => e.nivel === nivel)
  if (row) return row.pct
  if (!Number.isFinite(nivel) || nivel <= 0) return 0
  return Math.min(100, Math.max(0, Math.round((nivel / 5) * 100)))
}

/** Medio de la evaluación (cómo se obtuvo la evidencia). */
export const MEDIOS_EVALUACION_QA = [
  'escucha_tiempo_real',
  'escucha_grabacion',
  'verificacion_buzones',
  'queja_agente',
] as const

export type MedioEvaluacionQa = (typeof MEDIOS_EVALUACION_QA)[number]

export const LABEL_MEDIO_EVALUACION: Record<MedioEvaluacionQa, string> = {
  escucha_tiempo_real: 'Escucha en tiempo real',
  escucha_grabacion: 'Escucha de grabación',
  verificacion_buzones: 'Verificación de buzones',
  queja_agente: 'Queja a agente',
}

/** Canal de contacto del ciudadano / gestión. */
export const CANALES_CONTACTO_QA = ['telefono', 'correo'] as const
export type CanalContactoQa = (typeof CANALES_CONTACTO_QA)[number]

export const LABEL_CANAL_CONTACTO: Record<CanalContactoQa, string> = {
  telefono: 'Teléfono',
  correo: 'Correo electrónico',
}

/** Tipos de incumplimiento institucional (cumplimiento). */
export const TIPOS_INCUMPLIMIENTO_CC = [
  'servicio_incorrecto',
  'requisitos_incorrectos',
  'info_no_vigente',
  'procedimiento',
  'tiempo_respuesta',
  'registro',
  'derivacion',
  'documentacion',
  'protocolo',
  'proteccion_datos',
  'orientacion_incorrecta',
  'otro',
] as const

export type TipoIncumplimientoCc = (typeof TIPOS_INCUMPLIMIENTO_CC)[number]

export const LABEL_TIPO_INCUMPLIMIENTO: Record<TipoIncumplimientoCc, string> = {
  servicio_incorrecto: 'Identificación incorrecta del servicio',
  requisitos_incorrectos: 'Requisitos incorrectos',
  info_no_vigente: 'Información no vigente',
  procedimiento: 'Incumplimiento de procedimiento',
  tiempo_respuesta: 'Tiempo de respuesta',
  registro: 'Registro incompleto / incorrecto',
  derivacion: 'Derivación incorrecta',
  documentacion: 'Documentación incorrecta',
  protocolo: 'Incumplimiento de protocolo',
  proteccion_datos: 'Protección de datos',
  orientacion_incorrecta: 'Orientación incorrecta',
  otro: 'Otro',
}

export const TIPOS_INTERACCION_QA = [
  'consulta_laboral',
  'solicitud_inspeccion',
  'seguimiento',
  'orientacion',
  'queja_reclamo',
  'transferencia',
  'escalamiento',
  'info_institucional',
  'otro',
] as const

export type TipoInteraccionQa = (typeof TIPOS_INTERACCION_QA)[number]

export const LABEL_TIPO_INTERACCION: Record<TipoInteraccionQa, string> = {
  consulta_laboral: 'Consulta laboral',
  solicitud_inspeccion: 'Solicitud de inspección',
  seguimiento: 'Seguimiento',
  orientacion: 'Orientación sobre trámite',
  queja_reclamo: 'Queja / reclamo',
  transferencia: 'Transferencia',
  escalamiento: 'Escalamiento',
  info_institucional: 'Información institucional',
  otro: 'Otro',
}

export const RESULTADOS_INTERACCION_QA = [
  'resuelto_primer_contacto',
  'orientacion_brindada',
  'transferido',
  'escalado',
  'solicitud_registrada',
  'pendiente',
  'abandono',
  'otro',
] as const

export type ResultadoInteraccionQa = (typeof RESULTADOS_INTERACCION_QA)[number]

export const LABEL_RESULTADO_INTERACCION: Record<ResultadoInteraccionQa, string> = {
  resuelto_primer_contacto: 'Resuelto en primer contacto',
  orientacion_brindada: 'Orientación brindada',
  transferido: 'Transferido',
  escalado: 'Escalado',
  solicitud_registrada: 'Solicitud registrada',
  pendiente: 'Pendiente',
  abandono: 'Abandono',
  otro: 'Otro',
}

export const CAUSAS_COACHING = [
  'falta_conocimiento',
  'falta_habilidad',
  'falta_atencion',
  'procedimiento_ambiguo',
  'herramienta_tecnologica',
  'carga_operativa',
  'comunicacion_interna',
  'capacitacion_insuficiente',
  'otro',
] as const

export type CausaCoaching = (typeof CAUSAS_COACHING)[number]

export const LABEL_CAUSA_COACHING: Record<CausaCoaching, string> = {
  falta_conocimiento: 'Falta de conocimiento',
  falta_habilidad: 'Falta de habilidad',
  falta_atencion: 'Falta de atención',
  procedimiento_ambiguo: 'Procedimiento ambiguo',
  herramienta_tecnologica: 'Herramienta tecnológica',
  carga_operativa: 'Carga operativa',
  comunicacion_interna: 'Comunicación interna',
  capacitacion_insuficiente: 'Capacitación insuficiente',
  otro: 'Otro',
}

export const AREAS_DESARROLLO_COACHING = [
  'conocimiento',
  'comunicacion',
  'procedimiento',
  'siac',
  'documentacion',
  'proteccion_datos',
  'gestion_llamada',
  'escalamiento',
  'otro',
] as const

export type AreaDesarrolloCoaching = (typeof AREAS_DESARROLLO_COACHING)[number]

export const LABEL_AREA_DESARROLLO: Record<AreaDesarrolloCoaching, string> = {
  conocimiento: 'Conocimiento',
  comunicacion: 'Comunicación',
  procedimiento: 'Procedimiento',
  siac: 'SIAC',
  documentacion: 'Documentación',
  proteccion_datos: 'Protección de datos',
  gestion_llamada: 'Gestión de llamada',
  escalamiento: 'Escalamiento',
  otro: 'Otro',
}

/** Umbrales de recomendación (configurables; no son metas institucionales cerradas). */
export const UMBRALES_RECOMENDACION_QA = {
  seguimientoNormalMin: 86,
  retroMin: 75,
  coachingMin: 60,
} as const

export function recomendacionDesdeScore(score: number, critico: boolean): string {
  if (critico) return 'Intervención formal / alerta de integridad'
  if (score >= UMBRALES_RECOMENDACION_QA.seguimientoNormalMin) return 'Seguimiento normal'
  if (score >= UMBRALES_RECOMENDACION_QA.retroMin) return 'Retroalimentación recomendada'
  if (score >= UMBRALES_RECOMENDACION_QA.coachingMin) return 'Coaching recomendado'
  return 'Intervención formal de calidad'
}

/** Mensaje amigable ante denegación Firestore (nunca mostrar stack crudo al usuario). */
export function mensajePermisoFirestore(err: unknown, recurso: string): string {
  const m = err instanceof Error ? err.message : String(err)
  if (/permission|insufficient|Missing/i.test(m)) {
    return `No tiene autorización para ${recurso}, o faltan reglas Firestore desplegadas. Rol requerido: SUPERVISOR_CC / JEFE_CC / ADMIN. Si el rol es correcto, desplegar workflow «Deploy SIAC — Firestore rules/indexes».`
  }
  return m
}

export function folioCc(prefijo: string, fecha: string, seqHint?: number): string {
  const y = fecha.slice(0, 4) || '0000'
  const n = String(seqHint ?? Date.now() % 100000).padStart(5, '0')
  return `${prefijo}-${y}-${n}`
}
