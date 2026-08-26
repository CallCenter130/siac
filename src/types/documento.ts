/**
 * Plantillas de documentos PDF institucionales (CMS Identidad → Documento).
 * No almacena binarios: solo URLs + tokens de layout + asignación de usos.
 */

/** Informes SIAC que pueden usar una plantilla A4. */
export type InformePdfId = 'productividad' | 'cierreDiario' | 'ticketPdf'

export const INFORME_PDF_LABELS: Record<InformePdfId, string> = {
  productividad: 'Productividad de agentes (Supervisión)',
  cierreDiario: 'Cierre diario de cola (Ventanilla)',
  ticketPdf: 'Reimpresión de ticket PDF (Ventanilla)',
}

export type DocumentoOrientacion = 'portrait' | 'landscape'

/** Una plantilla editable — el diseñador aporta URLs de fondo/escudo según especificaciones. */
export interface DocumentoPlantilla {
  plantillaId: string
  nombre: string
  /** Código institucional mostrado en la franja de metadatos (ej. MTPS-SIAC-PROD). */
  codigo: string
  versionLabel: string
  unidadResponsable: string
  orientacionDefault: DocumentoOrientacion
  /** Contacto bloque superior derecho. */
  direccion: string
  telefono: string
  correo: string
  /** Pie. */
  sitioWeb: string
  eslogan: string
  redesHandle: string
  /**
   * Fondo de página completo (plantilla visual A4). Preferible WebP/PNG 2480×3508 @ 300dpi.
   * Si vacío, el motor dibuja la estructura MTPS por geometría.
   */
  fondoUrl: string
  /** Escudo / isotipo (opcional si el fondo ya lo incluye). */
  escudoUrl: string
  /** Marca de agua centrada (gris claro). */
  marcaAguaUrl: string
  colorPrimario: string
  colorAcento: string
  /** Notas internas para comunicación / diseñador. */
  notasInternas: string
  activo: boolean
}

/** Documento CMS `documento/current`. */
export interface DocumentoCmsDoc {
  plantillas: DocumentoPlantilla[]
  /**
   * Asignación informe → plantillaId.
   * Si falta o la plantilla no existe/activa, se usa la plantilla por defecto del sistema.
   */
  usos: Partial<Record<InformePdfId, string>>
  /** Texto de especificaciones para el diseñador (editable). */
  especificacionesDisenador: string
  version: number
  updatedAt?: string
  updatedBy?: string
}
