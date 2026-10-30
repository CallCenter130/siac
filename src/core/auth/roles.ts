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
  'JEFE_CC',
  'CORREO_CC',
  'NORMATIVA',
  'CALCULO',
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
  ROOT: 'OWNER',
  ADMIN: 'ADMINISTRADOR',
  ADMIN_SEDE: 'SEDE ADMINISTRADOR',
  SUPERVISOR: 'SUPERVISOR SIAC',
  VENTANILLA: 'AGENTE SIAC',
  AUDITOR: 'AUDITOR',
  ADMIN_COMUNICACION: 'COMUNICACIONES',
  AGENTE_CC: 'AGENTE CC',
  SUPERVISOR_CC: 'SUPERVISOR CC',
  JEFE_CC: 'JEFE CC',
  CORREO_CC: 'CORREO CC',
  NORMATIVA: 'NORMATIVA',
  CALCULO: 'CALCULO',
  EDITOR_DG: 'EDITOR DIRECCIÓN',
  REVISOR_DG: 'REVISOR DIRECCIÓN',
  COLABORADOR: 'CONTACTO',
  ETICA: 'ETICA',
}

/**
 * Roles del cuadro con módulo futuro (contacto / ética).
 * AGENTE_CC / SUPERVISOR_CC / JEFE_CC / CORREO_CC abren CALLCENTER desde F2.1.
 * NORMATIVA abre Código de Trabajo y Calculadora Laboral (módulo NORMATIVA).
 * CALCULO abre la sección Cálculo (liquidación) dentro de Calculadora Laboral.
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

export const SIAC_MODULE_LABELS: Record<SiacModuleId, string> = {
  MANTENIMIENTO: 'Mantenimiento',
  VENTANILLA: 'Ventanilla',
  ATUS: 'ATUS (en Ventanilla)',
  SUPERVISION: 'Supervisión',
  CALLCENTER: 'Call Center 130',
  NORMATIVA: 'Normativa',
  CONOCIMIENTO: 'Conocimiento (fichas DG)',
  ALERTAS: 'Alertas',
  STT_PUBLIC: 'Público (kiosco / TV / consulta)',
}

/** Quién escribe operación viva (turnos, padrón, métricas) — paridad `canOperar()` en rules. */
export const ROLES_OPERAN_TURNOS = [
  'ROOT',
  'ADMIN',
  'ADMIN_SEDE',
  'SUPERVISOR',
  'VENTANILLA',
] as const

export type RolAlcanceTerritorial = 'NACIONAL' | 'SEDE' | 'DIRECCION' | 'N/A'

export type SiacRoleCatalogo = {
  codigo: SiacRole
  etiqueta: string
  descripcion: string
  alcance: RolAlcanceTerritorial
  alcanceDetalle: string
  reservado: boolean
  operaTurnos: boolean
  escribeCatalogo: boolean
  requiereSede: boolean
  requiereDireccionDg: boolean
}

export const SIAC_ROLE_CATALOG: Record<SiacRole, SiacRoleCatalogo> = {
  ROOT: {
    codigo: 'ROOT',
    etiqueta: SIAC_ROLE_LABELS.ROOT,
    descripcion:
      'Propietario del sistema (owner). Bypass global: todos los módulos, modo mantenimiento, borrados y cuentas owner. Invisible para el resto de perfiles.',
    alcance: 'NACIONAL',
    alcanceDetalle: 'Todas las sedes y direcciones.',
    reservado: false,
    operaTurnos: true,
    escribeCatalogo: true,
    requiereSede: false,
    requiereDireccionDg: false,
  },
  ADMIN: {
    codigo: 'ADMIN',
    etiqueta: SIAC_ROLE_LABELS.ADMIN,
    descripcion:
      'Administrador nacional operativo. Espejo del propietario en módulos y catálogo; no ve ni asigna esa cuenta, ni elimina perfiles.',
    alcance: 'NACIONAL',
    alcanceDetalle: 'Todas las sedes. No gestiona la cuenta de máximo privilegio.',
    reservado: false,
    operaTurnos: true,
    escribeCatalogo: true,
    requiereSede: false,
    requiereDireccionDg: false,
  },
  ADMIN_SEDE: {
    codigo: 'ADMIN_SEDE',
    etiqueta: SIAC_ROLE_LABELS.ADMIN_SEDE,
    descripcion: 'Configura catálogo, usuarios de su sede y operación local.',
    alcance: 'SEDE',
    alcanceDetalle: 'Filtra por users.sedeIds (≥ 1 sede).',
    reservado: false,
    operaTurnos: true,
    escribeCatalogo: true,
    requiereSede: true,
    requiereDireccionDg: false,
  },
  SUPERVISOR: {
    codigo: 'SUPERVISOR',
    etiqueta: SIAC_ROLE_LABELS.SUPERVISOR,
    descripcion: 'Supervisa la sede y asigna ventanillas. No abre Mantenimiento de catálogo.',
    alcance: 'SEDE',
    alcanceDetalle: 'Filtra por users.sedeIds. Asigna puestos en Supervisión.',
    reservado: false,
    operaTurnos: true,
    escribeCatalogo: false,
    requiereSede: true,
    requiereDireccionDg: false,
  },
  VENTANILLA: {
    codigo: 'VENTANILLA',
    etiqueta: SIAC_ROLE_LABELS.VENTANILLA,
    descripcion: 'Atiende cola(s): llamar, iniciar, finalizar, reencolar. ATUS de sala.',
    alcance: 'SEDE',
    alcanceDetalle: 'Sede + alcance integral / dirección / cola (unidadIds, colaIds).',
    reservado: false,
    operaTurnos: true,
    escribeCatalogo: false,
    requiereSede: true,
    requiereDireccionDg: false,
  },
  AUDITOR: {
    codigo: 'AUDITOR',
    etiqueta: SIAC_ROLE_LABELS.AUDITOR,
    descripcion: 'Solo lectura de Mantenimiento, Conocimiento y auditoría. No opera turnos.',
    alcance: 'NACIONAL',
    alcanceDetalle: 'Lectura; sin escritura de catálogo ni operación.',
    reservado: false,
    operaTurnos: false,
    escribeCatalogo: false,
    requiereSede: false,
    requiereDireccionDg: false,
  },
  ADMIN_COMUNICACION: {
    codigo: 'ADMIN_COMUNICACION',
    etiqueta: SIAC_ROLE_LABELS.ADMIN_COMUNICACION,
    descripcion: 'Identidad institucional (marca, textos). Lectura de Mantenimiento.',
    alcance: 'NACIONAL',
    alcanceDetalle: 'Publica identity; no opera ventanilla.',
    reservado: false,
    operaTurnos: false,
    escribeCatalogo: false,
    requiereSede: false,
    requiereDireccionDg: false,
  },
  AGENTE_CC: {
    codigo: 'AGENTE_CC',
    etiqueta: SIAC_ROLE_LABELS.AGENTE_CC,
    descripcion: 'Agente canal 130. Call Center + normativa. No escribe turnos presenciales.',
    alcance: 'NACIONAL',
    alcanceDetalle: 'Gestiones origen CALLCENTER.',
    reservado: false,
    operaTurnos: false,
    escribeCatalogo: false,
    requiereSede: false,
    requiereDireccionDg: false,
  },
  SUPERVISOR_CC: {
    codigo: 'SUPERVISOR_CC',
    etiqueta: SIAC_ROLE_LABELS.SUPERVISOR_CC,
    descripcion: 'Supervisión Call Center, buzones y propuestas de mensajes al canal 130.',
    alcance: 'NACIONAL',
    alcanceDetalle: 'CALLCENTER + buzones Gmail + Supervisión (Tablero CC). Mensajes CC requieren aprobación JEFE_CC/ADMIN.',
    reservado: false,
    operaTurnos: false,
    escribeCatalogo: false,
    requiereSede: false,
    requiereDireccionDg: false,
  },
  JEFE_CC: {
    codigo: 'JEFE_CC',
    etiqueta: SIAC_ROLE_LABELS.JEFE_CC,
    descripcion: 'Jefatura Call Center: aprueba mensajes a colaboradores y gestiona alertas del canal.',
    alcance: 'NACIONAL',
    alcanceDetalle: 'CALLCENTER + ALERTAS + Supervisión (Tablero CC). Publicar/aprobar mensajes CC.',
    reservado: false,
    operaTurnos: false,
    escribeCatalogo: false,
    requiereSede: false,
    requiereDireccionDg: false,
  },
  CORREO_CC: {
    codigo: 'CORREO_CC',
    etiqueta: SIAC_ROLE_LABELS.CORREO_CC,
    descripcion: 'Pestaña Buzones Gmail (asesorialaboral@).',
    alcance: 'NACIONAL',
    alcanceDetalle: 'Call Center acotado a correo.',
    reservado: false,
    operaTurnos: false,
    escribeCatalogo: false,
    requiereSede: false,
    requiereDireccionDg: false,
  },
  NORMATIVA: {
    codigo: 'NORMATIVA',
    etiqueta: SIAC_ROLE_LABELS.NORMATIVA,
    descripcion: 'Código de Trabajo, LGPRLT y Calculadora Laboral (/normativa).',
    alcance: 'NACIONAL',
    alcanceDetalle: 'Sin ventanilla ni mantenimiento.',
    reservado: false,
    operaTurnos: false,
    escribeCatalogo: false,
    requiereSede: false,
    requiereDireccionDg: false,
  },
  CALCULO: {
    codigo: 'CALCULO',
    etiqueta: SIAC_ROLE_LABELS.CALCULO,
    descripcion:
      'Sección Cálculo (liquidación laboral) en Calculadora Laboral. No abre OWNER ni listados históricos.',
    alcance: 'NACIONAL',
    alcanceDetalle: 'Misma puerta de módulo que NORMATIVA; panel Cálculo solo con este rol.',
    reservado: false,
    operaTurnos: false,
    escribeCatalogo: false,
    requiereSede: false,
    requiereDireccionDg: false,
  },
  EDITOR_DG: {
    codigo: 'EDITOR_DG',
    etiqueta: SIAC_ROLE_LABELS.EDITOR_DG,
    descripcion: 'Crea/edita fichas de conocimiento en borrador de su Dirección.',
    alcance: 'DIRECCION',
    alcanceDetalle: 'Recorta F8 por users.unidadIds (≥ 1 Dirección).',
    reservado: false,
    operaTurnos: false,
    escribeCatalogo: false,
    requiereSede: false,
    requiereDireccionDg: true,
  },
  REVISOR_DG: {
    codigo: 'REVISOR_DG',
    etiqueta: SIAC_ROLE_LABELS.REVISOR_DG,
    descripcion: 'Revisa, observa y publica fichas vigentes de su Dirección.',
    alcance: 'DIRECCION',
    alcanceDetalle: 'Recorta F8 por users.unidadIds (≥ 1 Dirección).',
    reservado: false,
    operaTurnos: false,
    escribeCatalogo: false,
    requiereSede: false,
    requiereDireccionDg: true,
  },
  COLABORADOR: {
    codigo: 'COLABORADOR',
    etiqueta: SIAC_ROLE_LABELS.COLABORADOR,
    descripcion: 'Reservado: alta asistida / contacto. No abre módulos del menú.',
    alcance: 'N/A',
    alcanceDetalle: 'Sin efecto hasta implementación de fase futura.',
    reservado: true,
    operaTurnos: false,
    escribeCatalogo: false,
    requiereSede: false,
    requiereDireccionDg: false,
  },
  ETICA: {
    codigo: 'ETICA',
    etiqueta: SIAC_ROLE_LABELS.ETICA,
    descripcion: 'Reservado: canal ético. No abre módulos del menú.',
    alcance: 'N/A',
    alcanceDetalle: 'Sin efecto hasta implementación de fase futura.',
    reservado: true,
    operaTurnos: false,
    escribeCatalogo: false,
    requiereSede: false,
    requiereDireccionDg: false,
  },
}

const MODULE_ROLES: Record<SiacModuleId, string[]> = {
  MANTENIMIENTO: ['ROOT', 'ADMIN', 'ADMIN_SEDE', 'AUDITOR', 'ADMIN_COMUNICACION'],
  VENTANILLA: ['ROOT', 'ADMIN', 'ADMIN_SEDE', 'SUPERVISOR', 'VENTANILLA'],
  // Mismo perfil operativo que ventanilla: agentes de sala / registro
  ATUS: ['ROOT', 'ADMIN', 'ADMIN_SEDE', 'SUPERVISOR', 'VENTANILLA'],
  SUPERVISION: ['ROOT', 'ADMIN', 'ADMIN_SEDE', 'SUPERVISOR', 'SUPERVISOR_CC', 'JEFE_CC'],
  CALLCENTER: ['ROOT', 'ADMIN', 'AGENTE_CC', 'SUPERVISOR_CC', 'JEFE_CC', 'CORREO_CC'],
  // Código de Trabajo + Calculadora Laboral (/normativa). Roles dedicados: NORMATIVA, CALCULO.
  NORMATIVA: [
    'ROOT',
    'ADMIN',
    'ADMIN_SEDE',
    'SUPERVISOR',
    'VENTANILLA',
    'AGENTE_CC',
    'SUPERVISOR_CC',
    'JEFE_CC',
    'CORREO_CC',
    'NORMATIVA',
    'CALCULO',
  ],
  // Ficha institucional DG. ADMIN_SEDE no entra: oferta local es Org → Oferta / enlace (F8.6).
  CONOCIMIENTO: ['ROOT', 'ADMIN', 'EDITOR_DG', 'REVISOR_DG', 'AUDITOR'],
  // Acceso real también por nivelPuesto (canGestionarAlertas) en AuthProvider.
  ALERTAS: ['ROOT', 'ADMIN', 'ADMIN_SEDE', 'SUPERVISOR', 'SUPERVISOR_CC', 'JEFE_CC'],
  STT_PUBLIC: [],
}

export function roleLabel(role: string): string {
  return (SIAC_ROLE_LABELS as Record<string, string>)[role] || role
}

export function isReservedRole(role: string): boolean {
  return SIAC_ROLES_RESERVED.has(role)
}

/** Código interno del owner. Nunca mostrarlo a quien no sea OWNER. */
export function esRolOwner(role: string): boolean {
  return role === 'ROOT'
}

export function profileHasRoot(roles: string[] | undefined): boolean {
  return Boolean(roles?.includes('ROOT'))
}

/** Catálogo / checkboxes: OWNER solo lo ve el propio OWNER. */
export function rolesVisiblesParaActor(actorIsRoot: boolean): readonly SiacRole[] {
  return actorIsRoot ? SIAC_ROLES : SIAC_ROLES.filter((r) => r !== 'ROOT')
}

/**
 * Roles nacionales que ADMIN_SEDE no puede asignar.
 * 
 */
export const ROLES_NO_ASIGNABLES_POR_ADMIN_SEDE = [
  'ROOT',
  'ADMIN',
  'ADMIN_SEDE',
  'AUDITOR',
  'ADMIN_COMUNICACION',
  'AGENTE_CC',
  'SUPERVISOR_CC',
  'JEFE_CC',
  'CORREO_CC',
  'NORMATIVA',
  'CALCULO',
  'EDITOR_DG',
  'REVISOR_DG',
] as const

/** ADMIN_SEDE puro: tiene ese rol y no es nacional ni trae otro rol operativo.  */
export function esAdminSedePuro(roles: string[] | undefined): boolean {
  if (!roles?.includes('ADMIN_SEDE')) return false
  if (roles.includes('ROOT') || roles.includes('ADMIN')) return false
  return !roles.some((r) => r !== 'ADMIN_SEDE')
}

/**
 * Matriz de asignación. La misma lista vive en gas/siac/UsuariosRolesSiac.js
 * (SIAC_MATRIZ_ASIGNACION_). Un test de paridad compara ambas.
 * 
 */
export function rolesAsignablesPor(actorRoles: string[] | undefined): readonly SiacRole[] {
  const roles = actorRoles || []
  if (roles.includes('ROOT')) return SIAC_ROLES
  if (roles.includes('ADMIN')) return SIAC_ROLES.filter((r) => r !== 'ROOT')
  if (roles.includes('ADMIN_SEDE')) return ['SUPERVISOR', 'VENTANILLA']
  return []
}

/** Roles que el actor puede asignar. Con `actorRoles` usa la matriz; si no, OWNER o ADMIN. */
export function assignableRoles(
  actorIsRoot: boolean,
  actorRoles?: readonly string[]
): readonly SiacRole[] {
  if (actorRoles) return rolesAsignablesPor([...actorRoles])
  return rolesAsignablesPor(actorIsRoot ? ['ROOT'] : ['ADMIN'])
}

/** Quita OWNER de listas pintadas en UI. */
export function rolesSinOwner(roles: string[] | undefined, actorIsRoot: boolean): string[] {
  const list = roles || []
  if (actorIsRoot) return list
  return list.filter((r) => r !== 'ROOT')
}

export function hasAnyRole(roles: string[] | undefined, wanted: string[]): boolean {
  if (!roles?.length || !wanted.length) return false
  return wanted.some((r) => roles.includes(r))
}

export function isWriteAdmin(roles: string[] | undefined): boolean {
  if (!roles?.length) return false
  return roles.some((r) => WRITE_ROLES.has(r))
}

/** Corrige nombres ya guardados en el padrón. El alta y los campos vacíos no usan esto. */
const ROLES_MODIFICAN_FICHA_ATUS = new Set<string>([
  'ROOT',
  'ADMIN',
  'ADMIN_SEDE',
  'SUPERVISOR',
])

export function canModificarFichaAtus(roles: string[] | undefined): boolean {
  if (!roles?.length) return false
  return roles.some((r) => ROLES_MODIFICAN_FICHA_ATUS.has(r))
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

export const SIAC_MODULE_IDS: SiacModuleId[] = [
  'MANTENIMIENTO',
  'VENTANILLA',
  'ATUS',
  'SUPERVISION',
  'CALLCENTER',
  'NORMATIVA',
  'CONOCIMIENTO',
  'ALERTAS',
  'STT_PUBLIC',
]

/** Módulos que abre un rol (contrato UI = `MODULE_ROLES`). */
export function modulesForRole(role: string): SiacModuleId[] {
  return SIAC_MODULE_IDS.filter(
    (m) => m === 'STT_PUBLIC' || MODULE_ROLES[m].includes(role)
  )
}

export function roleCatalogEntry(role: string): SiacRoleCatalogo | null {
  if ((SIAC_ROLES as readonly string[]).includes(role)) {
    return SIAC_ROLE_CATALOG[role as SiacRole]
  }
  return null
}

/**
 * Pestaña Buzones (Gmail asesorialaboral@): no todos los agentes CC.
 * Paridad CRM: mailboxAccess → rol SIAC `CORREO_CC` (+ supervisores/admin).
 */
export function canAccessBuzonesCc(roles: string[] | undefined): boolean {
  return hasAnyRole(roles, ['ROOT', 'ADMIN', 'SUPERVISOR_CC', 'JEFE_CC', 'CORREO_CC'])
}

/** Tablero híbrido CC (Supervisión): SUPERVISOR_CC / JEFE_CC hacia arriba. */
export function canAccessTableroCc(roles: string[] | undefined): boolean {
  return hasAnyRole(roles, ['ROOT', 'ADMIN', 'JEFE_CC', 'SUPERVISOR_CC'])
}

/**
 * Sección Cálculo (liquidación) dentro de Calculadora Laboral.
 * Rol dedicado CALCULO (misma lógica de asignación que NORMATIVA) + admin.
 */
export const ROLES_CALCULO_LIQUIDACION = ['ROOT', 'ADMIN', 'CALCULO'] as const

export function canAccessCalculoLiquidacion(roles: string[] | undefined): boolean {
  return hasAnyRole(roles, [...ROLES_CALCULO_LIQUIDACION])
}

/**
 * Captura de pantalla hacia Chat. Solo personal de Call Center.
 * No incluye ROOT/ADMIN: entran al módulo, pero no son planta CC.
 * No hay rol «coordinador»: la jefatura es JEFE_CC y el piso es SUPERVISOR_CC.
 */
export const ROLES_CAPTURA_PANTALLA_CC = [
  'AGENTE_CC',
  'SUPERVISOR_CC',
  'JEFE_CC',
  'CORREO_CC',
] as const

export function puedeCapturarPantallaCc(roles: string[] | undefined): boolean {
  return hasAnyRole(roles, [...ROLES_CAPTURA_PANTALLA_CC])
}

/** Roles destinatarios de mensajes Call Center (broadcast). */
export const ROLES_AUDIENCE_MENSAJE_CC = ['AGENTE_CC', 'SUPERVISOR_CC', 'CORREO_CC'] as const

/**
 * ADMIN no visualiza/edita/agrega perfiles OWNER (código ROOT).
 * OWNER ve todo.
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
