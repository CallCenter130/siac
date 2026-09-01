import type { SiacUserProfile } from '@/types/siac'
import { hasAnyRole } from './roles'

export const NIVELES_PUESTO = [
  'Director',
  'Sub Director',
  'Jefe',
  'Supervisor',
  'Colaborador',
] as const

export type NivelPuesto = (typeof NIVELES_PUESTO)[number]

/** Niveles que pueden publicar alertas (Director → Supervisor). */
export const NIVELES_PUBLICAN_ALERTAS: readonly string[] = [
  'Director',
  'Sub Director',
  'Jefe',
  'Supervisor',
]

/** Solo rol NORMATIVA → no exige ficha de primer ingreso. */
export function requiresFichaPersonal(roles: string[] | undefined): boolean {
  if (!roles?.length) return false
  return roles.some((r) => r !== 'NORMATIVA')
}

/** ROOT / ADMIN (super admin) pueden entrar sin llenar; el resto no. */
export function canBypassFichaPersonal(roles: string[] | undefined): boolean {
  return hasAnyRole(roles, ['ROOT', 'ADMIN'])
}

export function fichaPersonalPendiente(
  profile: SiacUserProfile | null | undefined,
  configEnabled = true
): boolean {
  if (!configEnabled) return false
  if (!profile) return false
  if (!requiresFichaPersonal(profile.roles)) return false
  return !profile.fichaCompletadaAt
}

export function mustBlockOnFichaPersonal(
  profile: SiacUserProfile | null | undefined,
  configEnabled = true
): boolean {
  return fichaPersonalPendiente(profile, configEnabled) && !canBypassFichaPersonal(profile?.roles)
}

export function showFichaPersonalHeaderAlert(
  profile: SiacUserProfile | null | undefined,
  configEnabled = true
): boolean {
  return fichaPersonalPendiente(profile, configEnabled) && canBypassFichaPersonal(profile?.roles)
}

/** ¿Puede crear/editar alertas manuales? Roles admin/supervisor o nivel Director→Supervisor. */
export function canGestionarAlertas(profile: SiacUserProfile | null | undefined): boolean {
  if (!profile) return false
  if (hasAnyRole(profile.roles, ['ROOT', 'ADMIN', 'ADMIN_SEDE', 'SUPERVISOR'])) return true
  return Boolean(profile.nivelPuesto && NIVELES_PUBLICAN_ALERTAS.includes(profile.nivelPuesto))
}

export type FichaPersonalInput = {
  nombres: string
  apellidos: string
  nr: string
  dui: string
  sedeFichaId: string
  direccionId: string
  jefaturaId: string
  nivelPuesto: string
  extensionAsignada: string
  celularAsignado?: string
}

export function validateFichaPersonal(input: FichaPersonalInput): string | null {
  const req = [
    ['Nombres', input.nombres],
    ['Apellidos', input.apellidos],
    ['NR', input.nr],
    ['DUI', input.dui],
    ['Sede', input.sedeFichaId],
    ['Dirección', input.direccionId],
    ['Jefatura', input.jefaturaId],
    ['Nivel / puesto', input.nivelPuesto],
    ['Extensión asignada', input.extensionAsignada],
  ] as const
  for (const [label, val] of req) {
    if (!String(val || '').trim()) return `Completá el campo: ${label}.`
  }
  if (!NIVELES_PUESTO.includes(input.nivelPuesto as NivelPuesto)) {
    return 'Seleccioná un nivel de puesto válido.'
  }
  return null
}
