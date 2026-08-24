/**
 * Transiciones de ficha (F8.7). El agente 130 solo verá VIGENTE vía kbPublicado.
 */
import { hasAnyRole } from '@/core'
import type { KbEstado } from '@/types/conocimiento'

export type KbAccionWorkflow =
  | 'ENVIAR_REVISION'
  | 'OBSERVAR'
  | 'APROBAR'
  | 'PUBLICAR'
  | 'OBSOLETAR'
  | 'NUEVA_VERSION'

export type KbAccionDef = {
  id: KbAccionWorkflow
  label: string
  to: KbEstado
  danger?: boolean
  requiereComentario?: boolean
  requiereCompletitud?: boolean
}

const ACCIONES: Record<KbAccionWorkflow, KbAccionDef> = {
  ENVIAR_REVISION: {
    id: 'ENVIAR_REVISION',
    label: 'Enviar a revisión',
    to: 'EN_REVISION',
    requiereCompletitud: true,
  },
  OBSERVAR: {
    id: 'OBSERVAR',
    label: 'Observar',
    to: 'OBSERVADO',
    requiereComentario: true,
  },
  APROBAR: {
    id: 'APROBAR',
    label: 'Aprobar',
    to: 'APROBADO',
  },
  PUBLICAR: {
    id: 'PUBLICAR',
    label: 'Publicar (vigente)',
    to: 'VIGENTE',
    requiereCompletitud: true,
  },
  OBSOLETAR: {
    id: 'OBSOLETAR',
    label: 'Marcar obsoleta',
    to: 'OBSOLETO',
    danger: true,
  },
  NUEVA_VERSION: {
    id: 'NUEVA_VERSION',
    label: 'Nueva versión (borrador)',
    to: 'BORRADOR',
  },
}

export function esKbNacional(roles: string[] | undefined): boolean {
  return hasAnyRole(roles, ['ROOT', 'ADMIN'])
}

export function canRevisarFichaConocimiento(roles: string[] | undefined): boolean {
  return hasAnyRole(roles, ['ROOT', 'ADMIN', 'REVISOR_DG'])
}

export function puedeEditarCuerpoFicha(
  estado: KbEstado,
  roles: string[] | undefined,
  esAlta: boolean
): boolean {
  if (esAlta) return hasAnyRole(roles, ['ROOT', 'ADMIN', 'EDITOR_DG'])
  if (esKbNacional(roles)) return estado !== 'OBSOLETO'
  if (!hasAnyRole(roles, ['EDITOR_DG'])) return false
  return estado === 'BORRADOR' || estado === 'OBSERVADO'
}

export function accionesWorkflow(
  estado: KbEstado,
  roles: string[] | undefined
): KbAccionDef[] {
  const nacional = esKbNacional(roles)
  const editor = nacional || hasAnyRole(roles, ['EDITOR_DG'])
  const revisor = nacional || hasAnyRole(roles, ['REVISOR_DG'])
  const out: KbAccionDef[] = []
  if (editor && (estado === 'BORRADOR' || estado === 'OBSERVADO')) {
    out.push(ACCIONES.ENVIAR_REVISION)
  }
  if (revisor && estado === 'EN_REVISION') {
    out.push(ACCIONES.OBSERVAR, ACCIONES.APROBAR)
  }
  if (revisor && estado === 'APROBADO') {
    out.push(ACCIONES.PUBLICAR)
  }
  if (revisor && estado === 'VIGENTE') {
    out.push(ACCIONES.OBSOLETAR)
  }
  if (editor && estado === 'VIGENTE') {
    out.push(ACCIONES.NUEVA_VERSION)
  }
  return out
}
