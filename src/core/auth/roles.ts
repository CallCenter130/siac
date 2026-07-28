/** Roles y módulos — doc 06-rbac-acceso-modulos.md */

export const SIAC_ROLES = [
  'ROOT',
  'ADMIN',
  'ADMIN_SEDE',
  'SUPERVISOR',
  'AGENTE_CC',
  'VENTANILLA',
  'COLABORADOR',
  'AUDITOR',
  'ETICA',
  'ADMIN_COMUNICACION',
] as const

export type SiacRole = (typeof SIAC_ROLES)[number]

export type SiacModuleId = 'MANTENIMIENTO' | 'VENTANILLA' | 'STT_PUBLIC'

const WRITE_ROLES = new Set<string>(['ROOT', 'ADMIN', 'ADMIN_SEDE'])

const MODULE_ROLES: Record<SiacModuleId, string[]> = {
  // AUDITOR y ADMIN_COMUNICACION ya tienen permisos de lectura/escritura puntuales
  // en firestore.rules (identity/versions, auditLog); deben poder entrar al módulo.
  MANTENIMIENTO: ['ROOT', 'ADMIN', 'ADMIN_SEDE', 'AUDITOR', 'ADMIN_COMUNICACION'],
  VENTANILLA: ['ROOT', 'ADMIN', 'ADMIN_SEDE', 'SUPERVISOR', 'VENTANILLA'],
  STT_PUBLIC: [], // TV / Kiosco — sin rol de usuario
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
