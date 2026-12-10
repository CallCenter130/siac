/**
 * Reglas de captura Call Center: campos obligatorios y exención Conmutador / No contesta.
 */

import { panelParaTipoServicio } from './catalogosCc'

/** CONMUTADOR + NO CONTESTA: sin contacto real → anónimo, sin sexo/tipo contacto/trámites/motivos. */
export function esConmutadorNoContesta(
  tipoServicio: string,
  tipoLlamada?: string | null
): boolean {
  if (panelParaTipoServicio(tipoServicio) !== 'conmutador') return false
  return String(tipoLlamada || '')
    .trim()
    .toUpperCase() === 'NO CONTESTA'
}

/** Paneles donde el agente elige trámite y motivos. */
export function panelRequiereTramitesMotivos(tipoServicio: string): boolean {
  const panel = panelParaTipoServicio(tipoServicio)
  return panel === 'asesoria' || panel === 'inspeccion'
}

/** Largo mínimo de los comentarios de una queja (evita «ok», «queja», «.»). */
export const QUEJA_MIN_COMENTARIO_USUARIO = 20
export const QUEJA_MIN_COMENTARIO_COLABORADOR = 10

/**
 * Control de calidad al capturar un «Buzón de quejas»: el informe y la revisión del supervisor
 * necesitan sede, dirección, motivo y comentarios con contenido. Devuelve el mensaje o null.
 */
export function validarQuejaCaptura(args: {
  tipoServicio: string
  sede?: string
  direccion?: string
  motivos?: string[]
  comentarioUsuario: string
  respuestaColaborador: string
}): string | null {
  if (panelParaTipoServicio(args.tipoServicio) !== 'quejas') return null
  if (!(args.sede || '').trim()) return 'Queja: seleccione la sede denunciada'
  if (!(args.direccion || '').trim()) return 'Queja: seleccione la dirección denunciada'
  if (!(args.motivos || []).some((m) => String(m || '').trim())) {
    return 'Queja: seleccione al menos un motivo de la queja'
  }
  const cu = args.comentarioUsuario.trim()
  if (cu.length < QUEJA_MIN_COMENTARIO_USUARIO) {
    return `Queja: describa lo que reclama el usuario en el comentario del usuario (mínimo ${QUEJA_MIN_COMENTARIO_USUARIO} caracteres)`
  }
  const rc = args.respuestaColaborador.trim()
  if (rc.length < QUEJA_MIN_COMENTARIO_COLABORADOR) {
    return `Queja: indique en el comentario del agente qué se le respondió o qué se hizo (mínimo ${QUEJA_MIN_COMENTARIO_COLABORADOR} caracteres)`
  }
  return null
}
