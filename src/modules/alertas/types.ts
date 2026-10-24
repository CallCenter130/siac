/** Alertas SIAC — manuales (Firestore) + automáticas (cliente). */

export type SiacAlertaOrigen = 'manual' | 'automatica'

export type SiacAlertaAccion =
  | { tipo: 'ruta'; to: string }
  | { tipo: 'ficha' }
  | { tipo: 'ninguna' }
  | { tipo: 'confirmar_lectura' }

export type SiacEstadoPublicacion =
  | 'borrador'
  | 'pendiente_aprobacion'
  | 'publicado'
  | 'rechazado'

export type SiacAudienceMode = 'todos' | 'uids'

export type SiacAudienceSnapshotRow = {
  uid: string
  email: string
  nombre: string
}

export type SiacAlertaVista = {
  id: string
  origen: SiacAlertaOrigen
  titulo: string
  mensaje: string
  /** Sección / módulo relacionado (etiqueta UI). */
  seccion: string
  mostrarCintillo: boolean
  accion: SiacAlertaAccion
  prioridad: number
  /** ISO — solo manuales */
  updatedAt?: string
  /** Mensaje CC: exige botón Confirmar lectura. */
  requireAck?: boolean
  /** Id Firestore sin prefijo `manual:` */
  alertaId?: string
}

/** Documento Firestore `alertasSiac/{alertaId}` */
export type SiacAlertaManual = {
  alertaId: string
  titulo: string
  mensaje: string
  seccion: string
  linkTo: string
  activa: boolean
  mostrarCintillo: boolean
  /** Vacío = todo el personal staff. */
  rolesAudience: string[]
  /** Vacío = todas las sedes. Filtra por sedeFichaId / sedeIds del usuario. */
  sedeIds: string[]
  /** Vacío = todas. Filtra por direccionId de ficha. */
  direccionIds: string[]
  /** Vacío = todas. Filtra por jefaturaId de ficha. */
  jefaturaIds: string[]
  prioridad: number
  createdAt?: string
  updatedAt?: string
  createdBy?: string
  createdByUid?: string
  /** Mensaje Call Center con acuse obligatorio. */
  requireAck?: boolean
  /** `todos` = roles CC; `uids` = solo audienceUids. */
  audienceMode?: SiacAudienceMode
  /** Destinatarios concretos cuando audienceMode === 'uids'. */
  audienceUids?: string[]
  estadoPublicacion?: SiacEstadoPublicacion
  aprobadoPor?: string
  aprobadoAt?: string
  rechazoMotivo?: string
  /** Congelado al publicar (matriz de acuses). Documentos anteriores. */
  audienceSnapshot?: SiacAudienceSnapshotRow[]
  /** Conteo que queda en la bitácora. La lista no se copia a auditLog. */
  audienceSnapshotCount?: number
}

/** Evento de historial `alertaEventos/{id}` — no volátil. */
export type SiacAlertaEvento = {
  eventoId: string
  alertaKey: string
  tipo: 'visto' | 'atendido'
  uid: string
  email: string
  at: string
  accion?: string
  detalle?: string
}

/** Acción de acuse válido para mensajes `requireAck`. */
export const ACCION_CONFIRMAR_LECTURA = 'confirmar_lectura'

export const ALERTA_SECCIONES = [
  { id: 'SISTEMA', label: 'Sistema' },
  { id: 'FICHA', label: 'Ficha personal' },
  { id: 'USUARIOS', label: 'Usuarios' },
  { id: 'MANTENIMIENTO', label: 'Mantenimiento' },
  { id: 'CALLCENTER', label: 'Call Center' },
  { id: 'VENTANILLA', label: 'Ventanilla' },
  { id: 'NORMATIVA', label: 'Normativa' },
  { id: 'OTRO', label: 'Otro' },
] as const
