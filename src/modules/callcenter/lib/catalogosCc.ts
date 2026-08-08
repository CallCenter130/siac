/** Catálogos CRM 130 (espejo del prototipo CallCenter) — F2.2+ escritorio nativo */

export const CC_CANALES = [
  'LLAMADA ENTRANTE',
  'LLAMADA SALIENTE',
  'MEDIOS DIGITALES',
  'CORREO DE VOZ',
  'PRESENCIAL',
  'EMAIL',
  'REDES SOCIALES',
] as const

export const CC_TIPOS_SERVICIO = [
  'ASESORIA',
  'SOLICITUD DE INSPECCION',
  'CONMUTADOR',
  'BUZON DE QUEJAS',
  'SOLICITUD DE TRAMITE',
  'CENTROS DE RECREACION',
  'CALCULO PRESENCIAL',
  'DEFENSA DEL VOTO',
  'ENCUESTAS',
  'ALCALDIA MUNICIPAL',
] as const

export const CC_ESTADOS = ['ABIERTA', 'EN_PROCESO', 'DERIVADA_PRESENCIAL', 'CERRADA'] as const

export const CC_PRIORIDADES = ['NORMAL', 'URGENTE'] as const

/** Opciones conmutador (CRM hoja CONMUTADOR — valores frecuentes). */
export const CC_OPCIONES_CONMUTADOR = [
  'TRANSFERENCIA INTERNA',
  'INFORMACION GENERAL',
  'NO CONTESTA',
  'NUMERO EQUIVOCADO',
  'OTRO',
] as const

/**
 * Tipos que requieren panel de sección (CRM `PANEL_TIPO_SERVICIO`).
 * El resto solo marca detalle genérico.
 */
export type CcPanelSeccion =
  | 'asesoria'
  | 'inspeccion'
  | 'conmutador'
  | 'centroRecre'
  | 'alcaldia'
  | 'quejas'
  | 'sinPanel'

export function panelParaTipoServicio(tipo: string): CcPanelSeccion {
  const t = tipo.trim().toUpperCase()
  if (t === 'ASESORIA' || t === 'SOLICITUD DE TRAMITE') return 'asesoria'
  if (t === 'SOLICITUD DE INSPECCION') return 'inspeccion'
  if (t === 'CONMUTADOR') return 'conmutador'
  if (t === 'CENTROS DE RECREACION') return 'centroRecre'
  if (t === 'ALCALDIA MUNICIPAL') return 'alcaldia'
  if (t === 'BUZON DE QUEJAS') return 'quejas'
  return 'sinPanel'
}

export type CcCanal = (typeof CC_CANALES)[number]
export type CcTipoServicio = (typeof CC_TIPOS_SERVICIO)[number]
export type CcEstado = (typeof CC_ESTADOS)[number]
export type CcPrioridad = (typeof CC_PRIORIDADES)[number]

/** Distritos de donde llama (CRM `getDistritosDefault_`) — F2.2c. */
export const CC_DISTRITOS = [
  'SAN SALVADOR / SS',
  'SANTA ANA / SA',
  'SAN MIGUEL / SM',
  'SOYAPANGO / SS',
  'SANTA TECLA / LL',
  'MEJICANOS / SS',
  'ILOPANGO / SS',
  'USULUTAN / US',
  'INTERNACIONAL o N/A',
] as const

export type CcDistrito = (typeof CC_DISTRITOS)[number]
