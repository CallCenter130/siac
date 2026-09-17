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
