import type { SiacModuleId } from '@/core'

export type StaffNavItem = {
  to: string
  label: string
  /** Si falta, visible para cualquier personal registrado (Inicio, Manuales). */
  module?: SiacModuleId
  /** Abre fuera del shell SIAC (p.ej. Normativa standalone). */
  openInNewTab?: boolean
  /** Texto corto opcional (Inicio / 404). */
  desc?: string
}

/**
 * Catálogo único de navegación del personal.
 * Filtrar siempre con canAccess(module) antes de mostrar enlaces.
 * No incluir rutas de dispositivos públicos (kiosco/TV/consulta).
 */
export const STAFF_NAV_ITEMS: StaffNavItem[] = [
  { to: '/', label: 'Inicio', desc: 'Panel de accesos según su perfil.' },
  { to: '/manuales', label: 'Manuales', desc: 'Guías de operación de cada módulo.' },
  {
    to: '/mantenimiento',
    label: 'Mantenimiento',
    module: 'MANTENIMIENTO',
    desc: 'Sedes, organización, colas, usuarios y dispositivos.',
  },
  {
    to: '/conocimiento',
    label: 'Conocimiento',
    module: 'CONOCIMIENTO',
    desc: 'Fichas institucionales de cada Dirección.',
  },
  {
    to: '/alertas',
    label: 'Alertas',
    module: 'ALERTAS',
    desc: 'Gestión de alertas institucionales.',
  },
  {
    to: '/ventanilla',
    label: 'Ventanilla',
    module: 'VENTANILLA',
    desc: 'Atención de turnos en sede.',
  },
  {
    to: '/supervision',
    label: 'Supervisión',
    module: 'SUPERVISION',
    desc: 'Dashboard del día y asignación de ventanillas.',
  },
  {
    to: '/callcenter',
    label: 'Call Center',
    module: 'CALLCENTER',
    desc: 'Canal 130 — CRM y gestiones remotas.',
  },
  {
    to: '/normativa',
    label: 'Normativa',
    module: 'NORMATIVA',
    openInNewTab: true,
    desc: 'Corpus, buscador y Calculadora Laboral.',
  },
]

/** Ítems que el perfil puede ver (sin catálogo completo). */
export function filterStaffNavItems(
  items: StaffNavItem[],
  canAccess: (module: SiacModuleId) => boolean,
): StaffNavItem[] {
  return items.filter((item) => !item.module || canAccess(item.module))
}
