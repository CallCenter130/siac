/**
 * Tipos dominio SIAC — F0.2 (+ citas DTIC preparadas)
 * @see docs/23-modelo-sedes-colas-servicios.md
 * @see docs/24-integracion-citas-dtic.md
 */

export type SedeTipo = 'CENTRAL' | 'REGIONAL' | 'DEPARTAMENTAL'

export type OrigenLlegada = 'CITA' | 'ESPONTANEO'

export type EstadoAtencionPersonal =
  | 'DISPONIBLE'
  | 'ATENDIENDO'
  | 'EN_PAUSA'

export type CodPausa =
  | 'PAUSA_ALIMENTICIA'
  | 'PAUSA_CAPACITACION'
  | 'PAUSA_MEDICA'
  | 'PAUSA_SANITARIA'
  | 'PAUSA_ADMINISTRATIVA'
  | 'PAUSA_MISION_OFICIAL'
  | string

export interface Sede {
  sedeId: string
  tipo: SedeTipo
  nombre: string
  activo: boolean
  departamentoGeo?: string
  orden?: number
}

export interface OrgUnidad {
  unidadId: string
  tipo: 'DIRECCION' | 'JEFATURA'
  parentId: string | null
  nombre: string
  activo: boolean
}

export interface Servicio {
  servicioId: string
  unidadId: string
  nombre: string
  descripcion?: string
  activo: boolean
}

/** Disposición: servicio disponible en sede → cola */
export interface SedeServicio {
  sedeId: string
  servicioId: string
  colaId: string
  activo: boolean
}

export interface Cola {
  colaId: string
  sedeId: string
  codigo: string
  nombre: string
  prefijoTicket: string
  modoAtencion: 'VENTANILLA' | 'COLAB_INTEGRAL' | 'MIXTO'
  activo: boolean
}

export interface Puesto {
  puestoId: string
  sedeId: string
  colaId: string
  etiqueta: string
  activo: boolean
}

export interface SiacUserProfile {
  uid: string
  email: string
  roles: string[]
  sedeIds: string[]
  unidadIds: string[]
  colaIds: string[]
  /** Baja lógica — default true si ausente */
  activo?: boolean
  estadoAtencion?: EstadoAtencionPersonal
  codPausa?: CodPausa
}

export type DeviceTipo = 'TV' | 'KIOSCO'

/** Dispositivo de sala (TV / Kiosco) — sin login Google */
export interface SiacDevice {
  deviceId: string
  deviceCode: string
  tipo: DeviceTipo
  /** Texto inventario TI (el navegador no lee MAC) */
  macInventario?: string
  sedeId: string
  colaId: string
  etiqueta: string
  activo: boolean
}

/** Resultado lookup Sheet (no es colección FS de citas) */
export interface CitaLookupResult {
  origen: OrigenLlegada
  citaCodigo?: string
  enVentana?: boolean
  servicioId?: string
  dependenciaCodigo?: string
  horaInicio?: string
  mensaje?: string
}

/** Campos de cita embebidos en turno (F05) */
export interface TurnoCitaFields {
  origenLlegada: OrigenLlegada
  citaCodigo?: string
  citaEnVentana?: boolean
  citaDependencia?: string
}

export interface ListasMeta {
  version: number
  publishedAt?: string
  publishedBy?: string
  sheetId?: string
}

export interface ListaMaestraDoc {
  codCategoria: string
  categoria: string
  codLista: string
  lista: string
  descripcion?: string
  valorExtra?: string
  orden: number
  activo: boolean
  sedeId?: string
}
