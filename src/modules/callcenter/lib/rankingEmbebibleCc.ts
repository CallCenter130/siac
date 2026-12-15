/**
 * Vista /ranking-cc (ranking en vivo para incrustar en la pantalla de pared).
 * Lógica pura: acceso por rol y relevo de día. Sin Firebase ni React.
 */
import { hasAnyRole } from '../../../core/auth/roles'

/**
 * Roles que pueden abrir /ranking-cc: jefatura y supervisión CC, ADMIN, ROOT y el agente CC.
 * Siempre con sesión iniciada: no existe acceso anónimo a esta vista.
 */
export const ROLES_RANKING_EMBEBIBLE_CC = [
  'ROOT',
  'ADMIN',
  'JEFE_CC',
  'SUPERVISOR_CC',
  'AGENTE_CC',
] as const

export function canVerRankingEmbebibleCc(roles: string[] | undefined): boolean {
  return hasAnyRole(roles, [...ROLES_RANKING_EMBEBIBLE_CC])
}

export type EstadoAccesoRankingCc =
  | 'cargando'
  | 'sin_sesion'
  | 'sin_registro'
  | 'sin_permiso'
  | 'ok'

export function estadoAccesoRankingCc(input: {
  ready: boolean
  profileReady: boolean
  isAuthenticated: boolean
  isStaffRegistered: boolean
  roles: string[] | undefined
}): EstadoAccesoRankingCc {
  if (!input.ready) return 'cargando'
  if (!input.isAuthenticated) return 'sin_sesion'
  if (!input.profileReady) return 'cargando'
  if (!input.isStaffRegistered) return 'sin_registro'
  if (!canVerRankingEmbebibleCc(input.roles)) return 'sin_permiso'
  return 'ok'
}

/** Día (YYYY-MM-DD) vigente en America/El_Salvador. A medianoche cambia la suscripción. */
export function diaRankingVigente(ahora: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/El_Salvador',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(ahora)
}
