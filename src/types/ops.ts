/**
 * Operación del sistema — auditoría de cambios admin + modo mantenimiento (F0.11).
 * @see docs/07-roadmap-fases.md (Fase 0 · "Auditoría de cambios admin" + "Modo mantenimiento del sistema")
 */

export type AuditAccion =
  | 'crear'
  | 'actualizar'
  | 'eliminar'
  | 'publicar'
  | 'restaurar'
  | 'descartar'
  | 'importar'

/** Un registro por acción de escritura admin — colección `auditLog`, append-only (sin update/delete). */
export interface AuditLogEntry {
  id?: string
  /** ISO 8601, seteado por el cliente al momento de la acción (orden de consulta). */
  ts: string
  actorEmail: string
  actorUid?: string
  /** Módulo de Mantenimiento donde ocurrió la acción (sedes/listas/organizacion/usuarios/dispositivos/identidad/uiCopy). */
  modulo: string
  accion: AuditAccion
  /** Tipo de entidad afectada (sede/cola/usuario/dispositivo/identity/uiCopy/listaMaestra/orgUnidad/sedeServicio/servicio). */
  entidad: string
  entidadId: string
  /** Resumen legible opcional (ej. nombre/etiqueta) para no tener que resolver el ID en la UI. */
  detalle?: string
}

/** `config/systemStatus` — banner/bloqueo global, editable solo por ROOT. Lectura pública (Kiosco/TV/Login lo consultan sin sesión). */
export interface SystemStatusDoc {
  enabled: boolean
  mensaje: string
  updatedAt?: string
  updatedBy?: string
}

/** `config/fichaPersonal` — switch global que activa la exigencia de llenar la ficha personal. Lectura pública; escritura solo ROOT. Default desactivado. */
export interface FichaPersonalConfigDoc {
  enabled: boolean
  updatedAt?: string
  updatedBy?: string
}
