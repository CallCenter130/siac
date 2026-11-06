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
  /** WGS84 — validación GPS aproximada en TV/Kiosco (Mantenimiento → Sedes). */
  latitud?: number
  longitud?: number
  /** Radio permitido en metros; default según tipo de sede. */
  radioMetros?: number
}

export interface OrgUnidad {
  unidadId: string
  /** DIRECCION (Org) → DEPARTAMENTO / JEFATURA / OFICINA (catálogo DG) */
  tipo: 'DIRECCION' | 'DEPARTAMENTO' | 'JEFATURA' | 'OFICINA'
  parentId: string | null
  nombre: string
  activo: boolean
  telefonoOficina?: string
  correoOficina?: string
  encargadoNombre?: string
  encargadoTelefono?: string
  encargadoCorreo?: string
  enlaceNombre?: string
  enlaceTelefono?: string
  enlaceCorreo?: string
}

/** Unidad orgánica presente / activa en una sede */
export interface SedeUnidad {
  sedeId: string
  unidadId: string
  activo: boolean
}

export interface Servicio {
  servicioId: string
  unidadId: string
  nombre: string
  descripcion?: string
  activo: boolean
  /**
   * Puente F1.2 → `LIST_TRAM.codLista` (bitácora ATUS / gestiones).
   * Vacío = solo STT (kiosco); con valor = mismo trámite en turno y gestión.
   */
  tramiteCod?: string
  /**
   * Campos de visitante exigidos antes de emitir/reencolar a este servicio.
   * Vacío/ausente = documento + nombres + apellidos + sexo (histórico).
   */
  camposRequeridos?: Array<'documento' | 'nombres' | 'apellidos' | 'sexo'>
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
  /** Zona física (Central campus: edificio 2/3/4 + nivel). Opcional en regionales. */
  edificio?: string
  nivel?: string
  /** Texto legible para ticket / TV, ej. "Edificio 2 · Nivel 1" */
  zonaLabel?: string
  /**
   * TV de anuncio cuando no hay TV en la zona de la cola.
   * Si existen TVs con el mismo edificio+nivel, esas tienen prioridad (ver `resolveTvsAnuncio`).
   */
  tvAnuncioDeviceId?: string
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
  /** Ficha de primer ingreso (no aplica si solo rol NORMATIVA). */
  nombres?: string
  apellidos?: string
  nr?: string
  dui?: string
  /** Sede de ficha HR (también se refleja en sedeIds al completar). */
  sedeFichaId?: string
  /** Dirección org (tipo DIRECCION). */
  direccionId?: string
  /** Jefatura org (tipo JEFATURA) bajo la dirección. */
  jefaturaId?: string
  /**
   * Nivel orgánico del puesto (reemplaza puesto libre).
   * Director | Sub Director | Jefe | Supervisor | Colaborador
   */
  nivelPuesto?: string
  /** @deprecated preferir jefaturaId / nivelPuesto */
  oficina?: string
  /** @deprecated preferir nivelPuesto */
  puestoFuncional?: string
  extensionAsignada?: string
  celularAsignado?: string
  /** ISO — si falta y el usuario no es solo NORMATIVA/CALCULO, se pide el modal. */
  fichaCompletadaAt?: string
}

/**
 * Alta previa (sin UID Auth). Doc id = email en minúsculas.
 * Al primer login Google/@mtps se crea users/{uid} y status → linked.
 */
export interface SiacUserInvite {
  email: string
  roles: string[]
  sedeIds: string[]
  unidadIds: string[]
  colaIds: string[]
  activo: boolean
  status: 'pending' | 'linked'
  linkedUid?: string
  createdAt?: string
  updatedAt?: string
  createdBy?: string
  linkedAt?: string
}

/** Fila unificada del directorio (vinculado o pendiente de primer login). */
export type SiacDirectoryUser =
  | (SiacUserProfile & { kind: 'linked' })
  | (Omit<SiacUserProfile, 'uid'> & {
      kind: 'pending'
      uid: ''
      inviteEmail: string
    })

export type DeviceTipo = 'TV' | 'KIOSCO'

/** Alcance del menú de un kiosco (Central campus). */
export type AlcanceKiosco = 'SEDE' | 'ZONA' | 'COLA'

/**
 * Alcance de anuncio de una TV.
 * - `RECEPCION`: lobby / hall — escucha **todas** las colas de la sede y locuta con destino
 *   (edificio·nivel). Sirve para usuarios desorientados.
 * - `ZONA`: sala de un edificio+nivel — solo esas colas; locución corta (puesto).
 */
export type AlcanceTv = 'RECEPCION' | 'ZONA'

/** Dispositivo de sala (TV / Kiosco) — sin login Google */
export interface SiacDevice {
  deviceId: string
  deviceCode: string
  tipo: DeviceTipo
  /** MAC de la PC/mini-PC (inventario TI). Obligatoria en TV; el navegador no la lee en runtime. */
  macInventario?: string
  sedeId: string
  /**
   * Legacy / ancla única.
   * - TV: no usar; el anuncio se resuelve por zona o `cola.tvAnuncioDeviceId`.
   * - KIOSCO `COLA`: preferir `colaIds`; si solo hay uno puede ir aquí también.
   */
  colaId?: string
  /**
   * Kiosco con alcance `COLA`: una o más colas cuyo menú/servicios muestra.
   * TV: vacío.
   */
  colaIds?: string[]
  etiqueta: string
  activo: boolean
  edificio?: string
  nivel?: string
  zonaLabel?: string
  /** Solo KIOSCO. Default efectivo: SEDE */
  alcanceKiosco?: AlcanceKiosco
  /** Solo TV. Default efectivo: ZONA si tiene edificio+nivel; si no, RECEPCION. */
  alcanceTv?: AlcanceTv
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
  /**
   * Clasificador de formulario ATUS:
   * VISITA | AUDIENCIA | CORRESPONDENCIA
   */
  valorExtra?: string
  /**
   * Solo LIST_TRAM: código de LIST_DIREC (ej. DGE).
   * Vacío / ausente = el agente debe seleccionar dirección.
   */
  direccionVinculada?: string
  /**
   * Solo LIST_DIREC: enlace a orgUnidades/{unidadId}.
   * Evita una segunda taxonomía de direcciones.
   */
  unidadId?: string
  orden: number
  activo: boolean
  sedeId?: string
}

/** Sexo en padrón SIAC: H = Hombre, M = Mujer. */
export type SexoCiudadano = 'H' | 'M'

/** Característica opcional (legado ATUS; PII sensible). */
export type CaracteristicaCiudadano =
  | 'NINGUNA'
  | 'DISC'
  | 'MEMB'
  | 'MLACT'
  | 'AMAY'
  | 'ECRON'
  | 'SINDI'
  | 'ADOLE'
  | 'LGBTQI'
  | 'ANONIMO'

/**
 * Padrón ciudadano SIAC (colección `ciudadanos/{keyAtus}`).
 * Lectura solo staff — no exponer al kiosco anónimo.
 */
export interface CiudadanoDoc {
  keyAtus: string
  tipoDoc: string
  docNorm: string
  nombres: string
  apellidos: string
  nombreCompleto: string
  sexo?: SexoCiudadano
  telefono?: string
  correo?: string
  caracteristica?: CaracteristicaCiudadano
  paisId?: string
  /** ISO date YYYY-MM-DD (opcional). */
  fechaNacimiento?: string
  /** Código de lista ESTADO_CIVIL o valor libre acotado. */
  estadoCivil?: string
  departamento?: string
  municipio?: string
  distrito?: string
  /** Clave geo DISTRITO (ej. DIS-APOPA), si aplica. */
  geoId?: string
  /** Dirección de residencia / notificación. */
  direccion?: string
  /** Área de servicio declarada por el visitante. */
  areaServicio?: string
  origen: 'ATUS_LEGACY' | 'SIAC'
  activo: boolean
  creadoEn: string
  actualizadoEn: string
  creadoPor?: string
  actualizadoPor?: string
}

/** Snapshot inmutable del Sheet ATUS (`ciudadanosLegacy/{keyAtus}`). */
export interface CiudadanoLegacyDoc {
  keyAtus: string
  tipoDoc: string
  docNorm: string
  nombres: string
  apellidos: string
  sexoRaw?: string
  caracteristica?: string
  paisId?: string
  fechaReg?: string
  agenteReg?: string
  fechaMod?: string
  agenteMod?: string
  congeladoEn: string
  fuente: 'ATUS_SHEET'
}
