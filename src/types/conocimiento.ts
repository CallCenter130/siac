/**
 * Catálogo de conocimiento (F8) — diccionario Firestore.
 * Misma identidad `servicioId` que STT; esta colección NO infla `servicios/{id}`.
 * @see docs/35-catalogo-conocimiento-callcenter.md
 * @see docs/manuales/tecnicos/10-CATALOGO-CONOCIMIENTO.md
 */

export const KB_SEDE_CASA_DEFAULT = 'SS-CENTRAL'

export const KB_ESTADOS = [
  'BORRADOR',
  'EN_REVISION',
  'OBSERVADO',
  'APROBADO',
  'VIGENTE',
  'OBSOLETO',
] as const

export type KbEstado = (typeof KB_ESTADOS)[number]

export const KB_VISIBILIDAD = ['INTERNO', 'PUBLICO'] as const
export type KbVisibilidad = (typeof KB_VISIBILIDAD)[number]

export const KB_CANALES = ['PRESENCIAL', 'TELEFONO', 'CORREO', 'WEB'] as const
export type KbCanal = (typeof KB_CANALES)[number]

export const KB_REQUISITO_CLASE = ['OBLIGATORIO', 'OPCIONAL', 'SUBSANABLE'] as const
export type KbRequisitoClase = (typeof KB_REQUISITO_CLASE)[number]

export const KB_FAQ_AUDIENCIA = ['INTERNA', 'CIUDADANA'] as const
export type KbFaqAudiencia = (typeof KB_FAQ_AUDIENCIA)[number]

export const KB_TIEMPO_CLASE = [
  'ATENCION_CIUDADANO',
  'ESTIMADO_TRAMITE',
  'PLAZO_LEGAL',
  'ADMINISTRATIVO',
] as const
export type KbTiempoClase = (typeof KB_TIEMPO_CLASE)[number]

/** Taxonomía DGIT (§11 capacitación) — opcional en ficha de Inspección. */
export const KB_TAXONOMIA_INSPECCION = [
  'CONSULTA',
  'QUEJA',
  'DENUNCIA',
  'SOLICITUD',
  'SEGUIMIENTO',
] as const
export type KbTaxonomiaInspeccion = (typeof KB_TAXONOMIA_INSPECCION)[number]

export const KB_ESTADO_LABELS: Record<KbEstado, string> = {
  BORRADOR: 'Borrador',
  EN_REVISION: 'En revisión',
  OBSERVADO: 'Observado',
  APROBADO: 'Aprobado',
  VIGENTE: 'Vigente',
  OBSOLETO: 'Obsoleto',
}

export const KB_CANAL_LABELS: Record<KbCanal, string> = {
  PRESENCIAL: 'Presencial',
  TELEFONO: 'Teléfono (130)',
  CORREO: 'Correo',
  WEB: 'Web / en línea',
}

export const KB_PUBLICO_OBJETIVO = ['EMPLEADOR', 'TRABAJADOR', 'AMBOS'] as const
export type KbPublicoObjetivo = (typeof KB_PUBLICO_OBJETIVO)[number]

export const KB_PUBLICO_OBJETIVO_LABELS: Record<KbPublicoObjetivo, string> = {
  EMPLEADOR: 'Empleador',
  TRABAJADOR: 'Trabajador',
  AMBOS: 'Ambos',
}

/**
 * Identidad + cuerpo §18 de la ficha (`kbFichas/{servicioId}`).
 * Requisitos, ley, FAQ y escalamiento van en arrays del documento padre (un setDoc).
 */
export interface KbFicha {
  servicioId: string
  codigo: string
  nombre: string
  nombreCorto: string
  descripcion: string
  descripcionCiudadano: string
  /** Dirección General dueña (`orgUnidades` tipo DIRECCION). */
  direccionId: string
  /** Depto / jefatura / oficina responsable en Sede Central. */
  unidadResponsableId: string
  /** Casa del servicio. Default `SS-CENTRAL`. */
  sedeCasaId: string
  enlaceCentralNombre: string
  enlaceCentralTelefono: string
  enlaceCentralCelular: string
  enlaceCentralCorreo: string
  enlaceCentralExtension: string
  publicoObjetivo: string
  canales: KbCanal[]
  tipoContactoCc: string
  taxonomiaInspeccion: string
  estado: KbEstado
  visibilidadDefault: KbVisibilidad
  /** Si el trámite presencial ya existe en STT y el id coincide, igual a `servicioId`. */
  servicioSttId: string
  tramiteCod: string
  /** Proyección Call Center 130 (LIST_TRAM / LIST_MOTIV) al publicar. */
  operativo130?: KbOperativo130
  calculadoraKey: string
  keywords: string[]
  version: number
  pendienteValidacion: boolean
  notasInternas: string
  createdAt: string
  createdBy: string
  updatedAt: string
  updatedBy: string
  /** §18 — el enlace de la DG llena estos bloques. */
  requisitos: KbRequisito[]
  legal: KbBaseLegal[]
  tiempoRespuesta: string
  plazoLegal: string
  documentos: KbDocumento[]
  procesoTexto: string
  sistemas: KbSistema[]
  faq: KbFaq[]
  escalamiento: KbEscalamiento[]
}

/** Flags para sincronizar ficha KB → listasMaestras (#OP130#) al publicar. */
export type KbOperativo130 = {
  /** Crea/actualiza LIST_TRAM paraguas (requiere tramiteCod). */
  esTramiteParaguas?: boolean
  /** Crea/actualiza LIST_MOTIV motivo de consulta. */
  esMotivoConsulta?: boolean
  /** Título en selector 130 si difiere de ficha.nombre. */
  tituloListTram?: string
  /** Código LIST_MOTIV estable (ej. MOT_042); si vacío se asigna al publicar. */
  motivoCod?: string
  /** Trámite paraguas padre del motivo (REN_VOL, RNCAM…). */
  tramitePadreCod?: string
  /** LIST_DIREC para motivo/trámite. */
  direccionVinculada?: string
  cubreKb?: boolean
  patronesKb?: string[]
}

/** `kbFichas/{id}/requisitos/{reqId}` — F8.4 */
export interface KbRequisito {
  requisitoId: string
  texto: string
  clase: KbRequisitoClase
  orden: number
  visibilidad: KbVisibilidad
}

/** `kbFichas/{id}/legal/{legalId}` — F8.4 */
export interface KbBaseLegal {
  legalId: string
  instrumento: string
  articulo: string
  disposicion: string
  /** Id corpus Normativa (`codigo`, `lof682`, …) — enlace tipado al agente 130. */
  corpusFuente?: string
  relacionServicio: string
  driveFileId: string
  visibilidad: KbVisibilidad
}

/** `kbFichas/{id}/pasos/{pasoId}` — F8.4 */
export interface KbPasoProceso {
  pasoId: string
  orden: number
  texto: string
  quienRecibe: string
  quienRevisa: string
  quienProcesa: string
  quienAutoriza: string
  quienEmite: string
  visibilidad: KbVisibilidad
}

/** `kbFichas/{id}/tiempos/{tiempoId}` — F8.4; no mezclar clases. */
export interface KbTiempo {
  tiempoId: string
  clase: KbTiempoClase
  texto: string
  condiciones: string
  visibilidad: KbVisibilidad
}

/** `kbFichas/{id}/documentos/{docId}` — F8.4 */
export interface KbDocumento {
  documentoId: string
  tipo: 'REQUERIDO' | 'EMITIDO'
  nombre: string
  notas: string
  visibilidad: KbVisibilidad
}

/** `kbFichas/{id}/faq/{faqId}` — F8.5 */
export interface KbFaq {
  faqId: string
  pregunta: string
  respuesta: string
  audiencia: KbFaqAudiencia
  visibilidad: KbVisibilidad
}

/** `kbFichas/{id}/sistemas/{sisId}` — F8.5 */
export interface KbSistema {
  sistemaId: string
  nombre: string
  puedeCallCenter: boolean
  noPuedeCallCenter: string
  notas: string
  visibilidad: KbVisibilidad
}

/** `kbFichas/{id}/restricciones/{rId}` — F8.5 */
export interface KbRestriccion {
  restriccionId: string
  texto: string
  telefonica: boolean
  visibilidad: KbVisibilidad
}

/** `kbFichas/{id}/escalamiento/{escId}` — F8.5 */
export interface KbEscalamiento {
  escalamientoId: string
  cuando: string
  hacia: string
  visibilidad: KbVisibilidad
}

/** `kbVersiones/{servicioId}_v{n}` — snapshot al publicar. F8.7 */
export interface KbVersion {
  servicioId: string
  version: number
  nombre: string
  direccionId: string
  publicadoAt: string
  publicadoBy: string
  snapshot: Record<string, unknown>
}

/** `kbAprobaciones/{servicioId}_{ts}` — bitácora de transiciones. F8.7 */
export interface KbAprobacion {
  servicioId: string
  direccionId: string
  version: number
  deEstado: KbEstado
  aEstado: KbEstado
  comentario: string
  actorEmail: string
  ts: string
}

export function kbVersionDocId(servicioId: string, version: number): string {
  return `${servicioId}_v${version}`
}

export function kbAprobacionDocId(servicioId: string, ts: string): string {
  return `${servicioId}_${ts.replace(/[^0-9]/g, '').slice(0, 17) || String(Date.now())}`
}

/**
 * Proyección vigente para el agente (`kbPublicado/{servicioId}`).
 * Una lectura; no recorrer hijos. F8.7/F8.8.
 */
export interface KbPublicado {
  servicioId: string
  nombre: string
  nombreNorm: string
  keywords: string[]
  direccionId: string
  direccionNombre: string
  resumen: string
  version: number
  publicadoAt: string
  /** Copia compacta de la ficha vigente (sin enlaces internos si el canal es web). */
  ficha: Record<string, unknown>
}

/** `ofertaSede/{sedeId}_{servicioId}` — se brinda aquí; no implica kiosco. F8.6 */
export interface KbOfertaSede {
  sedeId: string
  servicioId: string
  direccionId: string
  activo: boolean
  /** Si true, el kiosco puede listarlo vía `sedeServicios` (otra colección). */
  kiosco: boolean
  unidadLocalId: string
  notas: string
  updatedAt: string
  updatedBy: string
}

/** `enlaceSedeDir/{sedeId}_{direccionId}` — un enlace por Dirección en la sede. F8.6 */
export interface KbEnlaceSedeDir {
  sedeId: string
  direccionId: string
  enlaceNombre: string
  telefono: string
  celular: string
  correo: string
  extension: string
  activo: boolean
  updatedAt: string
  updatedBy: string
}

export function ofertaSedeDocId(sedeId: string, servicioId: string): string {
  return `${sedeId}_${servicioId}`
}

export function enlaceSedeDirDocId(sedeId: string, direccionId: string): string {
  return `${sedeId}_${direccionId}`
}

export function etiquetaEstadoKb(estado: string): string {
  return (KB_ESTADO_LABELS as Record<string, string>)[estado] || estado
}

export function newKbItemId(prefix: string): string {
  return `${prefix}-${Math.random().toString(36).slice(2, 10)}`
}

export const KB_TIPO_AREA = ['DEPARTAMENTO', 'JEFATURA', 'OFICINA'] as const
export type KbTipoArea = (typeof KB_TIPO_AREA)[number]

export const KB_TIPO_AREA_LABELS: Record<KbTipoArea, string> = {
  DEPARTAMENTO: 'Departamento',
  JEFATURA: 'Jefatura',
  OFICINA: 'Oficina',
}
