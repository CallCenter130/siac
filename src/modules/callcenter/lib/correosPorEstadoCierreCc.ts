/**
 * Qué correos dispara cada «Estado al cerrar captura» (documentación / UI).
 * Lógica: FormularioCapturaCc + notificarCc + GAS NotificacionesCc + cierre buzones.
 */
import type { CcEstadoSistema } from '@/modules/mantenimiento/api/siacOperativo'

export type CorreoEstadoCierreInfo = {
  codigo: CcEstadoSistema
  cuando: string
  aQuien: string
  que: string
}

export const CORREOS_POR_ESTADO_CIERRE: Record<CcEstadoSistema, CorreoEstadoCierreInfo> = {
  CERRADA: {
    codigo: 'CERRADA',
    cuando: 'Al finalizar · si la captura viene de Buzones (hilo Gmail)',
    aQuien: 'Remitente del correo del buzón',
    que: 'Respuesta Gmail con el «Comentario del agente». Marca el hilo como leído. No avisa a oficina ni cita.',
  },
  ABIERTA: {
    codigo: 'ABIERTA',
    cuando:
      'Al finalizar · oficina si marca notificar y hay correo; siempre al remitente si hay correo de contacto',
    aQuien: 'Oficina vinculada al trámite · y remitente (ciudadano)',
    que: 'Aviso GAS a la oficina (gestión abierta). Correo al remitente informando que su caso quedó en el área correspondiente y debe estar pendiente de respuesta.',
  },
  DERIVADA_PRESENCIAL: {
    codigo: 'DERIVADA_PRESENCIAL',
    cuando: 'Al finalizar · cita con fecha, sede y correo de seguimiento',
    aQuien: 'Ciudadano (correo de seguimiento)',
    que: 'Correo GAS de cita con enlace de seguimiento. En buzones: marca el hilo leído.',
  },
  EN_PROCESO: {
    codigo: 'EN_PROCESO',
    cuando:
      'Al finalizar · requiere al menos un correo institucional de traslado; notifica también al remitente',
    aQuien:
      'Correos institucionales seleccionados/digitados · y remitente',
    que: 'A las áreas: comentario del agente + información del remitente. Al remitente: aviso de traslado al área correspondiente. La gestión queda abierta hasta respuesta del área.',
  },
}

export function correosDeEstadoCierre(codigo: string): CorreoEstadoCierreInfo | null {
  const c = String(codigo || '')
    .trim()
    .toUpperCase() as CcEstadoSistema
  return CORREOS_POR_ESTADO_CIERRE[c] || null
}

/** Texto fijo al ciudadano cuando el caso se traslada / queda en oficina o en proceso. */
export const TEXTO_AVISO_TRASLADO_REMITENTE =
  'Le informamos que su caso se ha trasladado al área correspondiente. ' +
  'Solicitamos estar pendiente de la respuesta que le hagan llegar por este medio o por los canales institucionales del Ministerio de Trabajo y Previsión Social.'
