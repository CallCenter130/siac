/** Roles y módulos — doc 06-rbac-acceso-modulos.md (+ cuadro operativo SIAC 2026-07) */

export const SIAC_ROLES = [
  'ROOT',
  'ADMIN',
  'ADMIN_SEDE',
  'SUPERVISOR',
  'VENTANILLA',
  'AUDITOR',
  'ADMIN_COMUNICACION',
  'AGENTE_CC',
  'SUPERVISOR_CC',
  'COLABORADOR',
  'ETICA',
] as const

export type SiacRole = (typeof SIAC_ROLES)[number]

export type SiacModuleId = 'MANTENIMIENTO' | 'VENTANILLA' | 'STT_PUBLIC'

/** Nombre a presentar en UI (código Firestore se mantiene estable). */
export const SIAC_ROLE_LABELS: Record<SiacRole, string> = {
  ROOT: 'ROOT',
  ADMIN: 'ADMINISTRADOR',
  ADMIN_SEDE: 'SEDE ADMINISTRADOR',
  SUPERVISOR: 'SUPERVISOR SIAC',
  VENTANILLA: 'AGENTE SIAC',
  AUDITOR: 'AUDITOR',
  ADMIN_COMUNICACION: 'COMUNICACIONES',
  AGENTE_CC: 'AGENTE CC',
  SUPERVISOR_CC: 'SUPERVISOR CC',
  COLABORADOR: 'CONTACTO',
  ETICA: 'ETICA',
}

/**
 * Roles del cuadro con módulo futuro (CC / contacto / ética).
 * Hoy no abren Mantenimiento ni Ventanilla → sin acceso al shell de personal.
 */
export const SIAC_ROLES_RESERVED = new Set<string>([
  'AGENTE_CC',
  'SUPERVISOR_CC',
  'COLABORADOR',
  'ETICA',
])

const WRITE_ROLES = new Set<string>(['ROOT', 'ADMIN', 'ADMIN_SEDE'])

const MODULE_ROLES: Record<SiacModuleId, string[]> = {
  MANTENIMIENTO: ['ROOT', 'ADMIN', 'ADMIN_SEDE', 'AUDITOR', 'ADMIN_COMUNICACION'],
  // SUPERVISOR = SUPERVISOR SIAC (todas las colas operativas del módulo ventanilla)
  VENTANILLA: ['ROOT', 'ADMIN', 'ADMIN_SEDE', 'SUPERVISOR', 'VENTANILLA'],
  STT_PUBLIC: [],
}

export function roleLabel(role: string): string {
  return (SIAC_ROLE_LABELS as Record<string, string>)[role] || role
}

export function isReservedRole(role: string): boolean {
  return SIAC_ROLES_RESERVED.has(role)
}

export function profileHasRoot(roles: string[] | undefined): boolean {
  return Boolean(roles?.includes('ROOT'))
}

/** Roles que el actor puede asignar en el formulario (ROOT solo lo asigna ROOT). */
export function assignableRoles(actorIsRoot: boolean): readonly SiacRole[] {
  return actorIsRoot ? SIAC_ROLES : SIAC_ROLES.filter((r) => r !== 'ROOT')
}

export function hasAnyRole(roles: string[] | undefined, wanted: string[]): boolean {
  if (!roles?.length || !wanted.length) return false
  return wanted.some((r) => roles.includes(r))
}

export function isWriteAdmin(roles: string[] | undefined): boolean {
  if (!roles?.length) return false
  return roles.some((r) => WRITE_ROLES.has(r))
}

export function canAccessModule(
  roles: string[] | undefined,
  moduleId: SiacModuleId
): boolean {
  if (moduleId === 'STT_PUBLIC') return true
  return hasAnyRole(roles, MODULE_ROLES[moduleId])
}

/**
 * ADMIN no visualiza/edita/agrega perfiles ROOT (cuadro operativo).
 * ROOT ve todo.
 */
export function canManageUserProfile(
  actorIsRoot: boolean,
  targetRoles: string[] | undefined
): boolean {
  if (actorIsRoot) return true
  return !profileHasRoot(targetRoles)
}
