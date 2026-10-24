/** Motivos de la bitácora de alertas. No son los de alta de acceso. */
export const MOTIVOS_ALERTA = [
  'publicar alerta',
  'editar alerta',
  'eliminar alerta',
  'aprobar mensaje',
  'rechazar mensaje',
] as const

export function motivoAlertaValido(motivo: string): boolean {
  return (MOTIVOS_ALERTA as readonly string[]).includes(motivo.trim())
}
