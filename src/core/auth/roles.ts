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
  'CORREO_CC',
  'NORMATIVA',
  'EDITOR_DG',
  'REVISOR_DG',
  'COLABORADOR',
  'ETICA',
] as const

export type SiacRole = (typeof SIAC_ROLES)[number]

export type SiacModuleId =
  | 'MANTENIMIENTO'
  | 'VENTANILLA'
  | 'ATUS'
  | 'SUPERVISION'
  | 'CALLCENTER'
  | 'NORMATIVA'
  | 'CONOCIMIENTO'
  | 'ALERTAS'
  | 'STT_PUBLIC'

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
  CORREO_CC: 'CORREO CC',
  NORMATIVA: 'NORMATIVA',
  EDITOR_DG: 'EDITOR DIRECCIÓN',
  REVISOR_DG: 'REVISOR DIRECCIÓN',
  COLABORADOR: 'CONTACTO',
  ETICA: 'ETICA',
}

/**
 * Roles del cuadro con módulo futuro (contacto / ética).
 * AGENTE_CC / SUPERVISOR_CC / CORREO_CC abren CALLCENTER desde F2.1.
 * NORMATIVA abre solo Calculadora Laboral (módulo NORMATIVA).
 * EDITOR_DG / REVISOR_DG abren CONOCIMIENTO (F8); alcance por `unidadIds`.
 */
export const SIAC_ROLES_RESERVED = new Set<string>(['COLABORADOR', 'ETICA'])

const WRITE_ROLES = new Set<string>(['ROOT', 'ADMIN', 'ADMIN_SEDE'])

/** Quién puede crear/editar fichas en atusEspejo (agentes de registro + admin). */
const ESPEJO_WRITE_ROLES = new Set<string>([
  'ROOT',
  'ADMIN',
  'ADMIN_SEDE',
  'SUPERVISOR',
  'VENTANILLA',
])

const MODULE_ROLES: Record<SiacModuleId, string[]> = {
  MANTENIMIENTO: ['ROOT', 'ADMIN', 'ADMIN_SEDE', 'AUDITOR', 'ADMIN_COMUNICACION'],
  VENTANILLA: ['ROOT', 'ADMIN', 'ADMIN_SEDE', 'SUPERVISOR', 'VENTANILLA'],
  // Mismo perfil operativo que ventanilla: agentes de sala / registro
  ATUS: ['ROOT', 'ADMIN', 'ADMIN_SEDE', 'SUPERVISOR', 'VENTANILLA'],
  SUPERVISION: ['ROOT', 'ADMIN', 'ADMIN_SEDE', 'SUPERVISOR'],
  CALLCENTER: ['ROOT', 'ADMIN', 'AGENTE_CC', 'SUPERVISOR_CC', 'CORREO_CC'],
  // Solo Calculadora Laboral (/normativa, /calculadora). Rol dedicado: NORMATIVA.
  NORMATIVA: [
    'ROOT',
    'ADMIN',
    'ADMIN_SEDE',
    'SUPERVISOR',
    'VENTANILLA',
    'AGENTE_CC',
    'SUPERVISOR_CC',
    'CORREO_CC',
    'NORMATIVA',
  ],
  // Ficha institucional DG. ADMIN_SEDE no entra: oferta local es Org → Oferta / enlace (F8.6).
  CONOCIMIENTO: ['ROOT', 'ADMIN', 'EDITOR_DG', 'REVISOR_DG', 'AUDITOR'],
  // Acceso real también por nivelPuesto (canGestionarAlertas) en AuthProvider.
  ALERTAS: ['ROOT', 'ADMIN', 'ADMIN_SEDE', 'SUPERVISOR', 'SUPERVISOR_CC'],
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

/** Alta/edición espejo ATUS (agentes ventanilla/registro + admin). */
export function canWriteAtusEspejo(roles: string[] | undefined): boolean {
  if (!roles?.length) return false
  return roles.some((r) => ESPEJO_WRITE_ROLES.has(r))
}

export function canAccessModule(
  roles: string[] | undefined,
  moduleId: SiacModuleId
): boolean {
  if (moduleId === 'STT_PUBLIC') return true
  return hasAnyRole(roles, MODULE_ROLES[moduleId])
}

/**
 * Pestaña Buzones (Gmail asesorialaboral@): no todos los agentes CC.
 * Paridad CRM: mailboxAccess → rol SIAC `CORREO_CC` (+ supervisores/admin).
 */
export function canAccessBuzonesCc(roles: string[] | undefined): boolean {
  return hasAnyRole(roles, ['ROOT', 'ADMIN', 'SUPERVISOR_CC', 'CORREO_CC'])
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

/**
 * Roles cuyo alcance operativo se filtra por `users.sedeIds` (doc 06 §5).
 * ROOT y ADMIN ven nacional; el resto de operadores solo ven las sedes asignadas.
 */
export const ROLES_ALCANCE_SEDE = ['ADMIN_SEDE', 'SUPERVISOR', 'VENTANILLA'] as const

export function veTodasLasSedes(roles: string[] | undefined): boolean {
  return hasAnyRole(roles, ['ROOT', 'ADMIN'])
}

/** Alta/edición de agente o supervisor sin sede deja Ventanilla y Supervisión sin opciones. */
export function rolesRequierenSede(roles: string[] | undefined): boolean {
  return hasAnyRole(roles, [...ROLES_ALCANCE_SEDE])
}

/** EDITOR/REVISOR de Dirección: el catálogo F8 se recorta por `users.unidadIds`. */
export const ROLES_ALCANCE_DIRECCION_DG = ['EDITOR_DG', 'REVISOR_DG'] as const

export function rolesRequierenDireccionDg(roles: string[] | undefined): boolean {
  return hasAnyRole(roles, [...ROLES_ALCANCE_DIRECCION_DG])
}

/** Crear/editar cuerpo de ficha (borrador u observado). REVISOR aprueba/publica (F8.7). */
export function canWriteFichaConocimiento(roles: string[] | undefined): boolean {
  return hasAnyRole(roles, ['ROOT', 'ADMIN', 'EDITOR_DG'])
}

/** Filtra el catálogo de sedes al alcance del perfil. */
export function filtrarSedesPorAlcance<T extends { sedeId: string }>(
  sedes: T[],
  roles: string[] | undefined,
  sedeIds: string[] | undefined
): T[] {
  if (veTodasLasSedes(roles)) return sedes
  if (!sedeIds?.length) return []
  return sedes.filter((s) => sedeIds.includes(s.sedeId))
}

/**
 * Mensaje accionable cuando el selector de sede queda vacío.
 * Distingue «sin sedes en el catálogo» de «perfil sin asignación».
 */
export function mensajeSinSedesAlcance(
  roles: string[] | undefined,
  sedeIds: string[] | undefined,
  sedesEnCatalogo: number,
  sedesVisibles: number
): string | null {
  if (sedesVisibles > 0) return null
  if (sedesEnCatalogo === 0) {
    return 'No hay sedes activas en el catálogo. Revisá Mantenimiento → Sedes.'
  }
  if (veTodasLasSedes(roles)) return null
  if (!sedeIds?.length) {
    return (
      'Tu perfil no tiene sedes asignadas. Pedí a un administrador que te asigne al menos una sede ' +
      'en Mantenimiento → Usuarios. Sin eso no aparece ninguna opción en el selector.'
    )
  }
  return (
    'Las sedes de tu perfil no coinciden con ninguna sede activa. Pedí a un administrador ' +
    'que revise tu asignación en Mantenimiento → Usuarios.'
  )
}
