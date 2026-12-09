import {
  canAccessModule,
  hasAnyRole,
  profileHasRoot,
  type SiacModuleId,
} from '@/core'

export const MANUALES_ROUTE = '/manuales'

export type ManualSectionId = 'documentacion' | 'usuario' | 'tecnico'

export const MANUAL_SECTION_IDS: ManualSectionId[] = ['documentacion', 'usuario', 'tecnico']

export const MANUAL_SECTION_LABELS: Record<ManualSectionId, string> = {
  documentacion: 'Documentación',
  usuario: 'Manual de usuario',
  tecnico: 'Manual técnico',
}

export const MANUAL_SECTION_SHORT: Record<ManualSectionId, string> = {
  documentacion: 'Documentación',
  usuario: 'Usuario',
  tecnico: 'Técnico',
}

export interface ManualArticle {
  id: string
  title: string
  section: ManualSectionId
  source: string
  isPlantilla: boolean
  isIndex: boolean
}

type ManualAcl = {
  modules?: SiacModuleId[]
  roles?: string[]
  sectionIndex?: boolean
}

/**
 * SOP de usuario: visible si el perfil tiene alguno de los módulos o roles.
 * Los docs que no están en MANUALES_PUBLICOS no entran al bundle.
 */
const STAFF_WIDE_MANUALS = new Set(['00-enlaces-sistema.md'])

const USER_MANUAL_ACL: Record<string, ManualAcl> = {
  'manuales/usuarios/README.md': { sectionIndex: true },

  'manuales/usuarios/01-MANTENIMIENTO.md': { modules: ['MANTENIMIENTO'] },
  'manuales/usuarios/02-IDENTIDAD.md': { modules: ['MANTENIMIENTO'] },
  'manuales/usuarios/03-STT-KIOSCO.md': { modules: ['VENTANILLA', 'MANTENIMIENTO'] },
  'manuales/usuarios/04-STT-TV.md': { modules: ['VENTANILLA', 'MANTENIMIENTO'] },
  'manuales/usuarios/05-STT-VENTANILLA.md': { modules: ['VENTANILLA'] },
  'manuales/usuarios/06-STT-COLABORADOR.md': { modules: ['VENTANILLA'], roles: ['COLABORADOR'] },
  'manuales/usuarios/07-ATUS.md': { modules: ['ATUS'] },
  'manuales/usuarios/08-CALLCENTER.md': { modules: ['CALLCENTER'] },
  'manuales/usuarios/09-SATISFACCION.md': { modules: ['MANTENIMIENTO'] },
  'manuales/usuarios/10-NC-AC.md': { modules: ['MANTENIMIENTO'] },
  'manuales/usuarios/11-CANAL-ETICO.md': { roles: ['ETICA'] },
  'manuales/usuarios/12-INFORMES-USUARIO.md': { modules: ['SUPERVISION', 'CALLCENTER', 'MANTENIMIENTO'] },
  'manuales/usuarios/13-SUPERVISION.md': { modules: ['SUPERVISION', 'MANTENIMIENTO'] },
  'manuales/usuarios/14-FILA-VIRTUAL.md': { modules: ['VENTANILLA', 'MANTENIMIENTO'] },
  'manuales/usuarios/15-NORMATIVA.md': { modules: ['NORMATIVA'] },
  'manuales/usuarios/16-CATALOGO-CONOCIMIENTO.md': { modules: ['CONOCIMIENTO'] },
  'manuales/usuarios/17-ROLES-Y-USUARIOS.md': { modules: ['MANTENIMIENTO'] },
  'manuales/usuarios/18-DATOS-DATASTUDIO.md': {
    modules: ['SUPERVISION', 'CALLCENTER', 'MANTENIMIENTO'],
  },
  'manuales/usuarios/19-INFORME-MENSUAL-LOOKER.md': {
    modules: ['SUPERVISION', 'CALLCENTER', 'MANTENIMIENTO'],
  },
  'manuales/usuarios/20-CC-MAN-CAL.md': {
    modules: ['CALLCENTER', 'SUPERVISION', 'MANTENIMIENTO'],
  },
  'manuales/usuarios/21-CC-REQUISITOS-SERVICIO.md': {
    modules: ['CALLCENTER', 'SUPERVISION', 'MANTENIMIENTO'],
  },
  'manuales/usuarios/22-SUP-PISO-CC.md': {
    modules: ['CALLCENTER', 'SUPERVISION', 'MANTENIMIENTO'],
  },
  'manuales/usuarios/23-OPS-MAN-CC.md': {
    modules: ['CALLCENTER', 'SUPERVISION', 'MANTENIMIENTO'],
  },
  'manuales/usuarios/26-SUPERVISION-OPERACION-CC-DETALLE.md': {
    modules: ['SUPERVISION', 'MANTENIMIENTO'],
  },
  'manuales/usuarios/27-MANUAL-SUPERVISOR-CC.md': {
    modules: ['SUPERVISION', 'MANTENIMIENTO'],
  },
  'manuales/usuarios/28-MANUAL-JEFE-EVALUACION-SUPERVISORES-CC.md': {
    modules: ['SUPERVISION', 'MANTENIMIENTO'],
  },
}

export const MANUALES_PUBLICOS = [
  '00-enlaces-sistema.md',
  'manuales/usuarios/README.md',
  'manuales/usuarios/01-MANTENIMIENTO.md',
  'manuales/usuarios/02-IDENTIDAD.md',
  'manuales/usuarios/03-STT-KIOSCO.md',
  'manuales/usuarios/04-STT-TV.md',
  'manuales/usuarios/05-STT-VENTANILLA.md',
  'manuales/usuarios/06-STT-COLABORADOR.md',
  'manuales/usuarios/07-ATUS.md',
  'manuales/usuarios/08-CALLCENTER.md',
  'manuales/usuarios/09-SATISFACCION.md',
  'manuales/usuarios/10-NC-AC.md',
  'manuales/usuarios/11-CANAL-ETICO.md',
  'manuales/usuarios/12-INFORMES-USUARIO.md',
  'manuales/usuarios/13-SUPERVISION.md',
  'manuales/usuarios/14-FILA-VIRTUAL.md',
  'manuales/usuarios/15-NORMATIVA.md',
  'manuales/usuarios/16-CATALOGO-CONOCIMIENTO.md',
  'manuales/usuarios/17-ROLES-Y-USUARIOS.md',
  'manuales/usuarios/18-DATOS-DATASTUDIO.md',
  'manuales/usuarios/19-INFORME-MENSUAL-LOOKER.md',
  'manuales/usuarios/20-CC-MAN-CAL.md',
  'manuales/usuarios/21-CC-REQUISITOS-SERVICIO.md',
  'manuales/usuarios/22-SUP-PISO-CC.md',
  'manuales/usuarios/23-OPS-MAN-CC.md',
  'manuales/usuarios/26-SUPERVISION-OPERACION-CC-DETALLE.md',
  'manuales/usuarios/27-MANUAL-SUPERVISOR-CC.md',
  'manuales/usuarios/28-MANUAL-JEFE-EVALUACION-SUPERVISORES-CC.md',
] as const

export function esManualPublico(id: string): boolean {
  return (MANUALES_PUBLICOS as readonly string[]).includes(id)
}

const rawDocs = {
  ...import.meta.glob('../../../../docs/00-enlaces-sistema.md', {
    query: '?raw',
    import: 'default',
    eager: true,
  }),
  ...import.meta.glob('../../../../docs/manuales/usuarios/README.md', {
    query: '?raw',
    import: 'default',
    eager: true,
  }),
  ...import.meta.glob('../../../../docs/manuales/usuarios/01-MANTENIMIENTO.md', {
    query: '?raw',
    import: 'default',
    eager: true,
  }),
  ...import.meta.glob('../../../../docs/manuales/usuarios/02-IDENTIDAD.md', {
    query: '?raw',
    import: 'default',
    eager: true,
  }),
  ...import.meta.glob('../../../../docs/manuales/usuarios/03-STT-KIOSCO.md', {
    query: '?raw',
    import: 'default',
    eager: true,
  }),
  ...import.meta.glob('../../../../docs/manuales/usuarios/04-STT-TV.md', {
    query: '?raw',
    import: 'default',
    eager: true,
  }),
  ...import.meta.glob('../../../../docs/manuales/usuarios/05-STT-VENTANILLA.md', {
    query: '?raw',
    import: 'default',
    eager: true,
  }),
  ...import.meta.glob('../../../../docs/manuales/usuarios/06-STT-COLABORADOR.md', {
    query: '?raw',
    import: 'default',
    eager: true,
  }),
  ...import.meta.glob('../../../../docs/manuales/usuarios/07-ATUS.md', {
    query: '?raw',
    import: 'default',
    eager: true,
  }),
  ...import.meta.glob('../../../../docs/manuales/usuarios/08-CALLCENTER.md', {
    query: '?raw',
    import: 'default',
    eager: true,
  }),
  ...import.meta.glob('../../../../docs/manuales/usuarios/09-SATISFACCION.md', {
    query: '?raw',
    import: 'default',
    eager: true,
  }),
  ...import.meta.glob('../../../../docs/manuales/usuarios/10-NC-AC.md', {
    query: '?raw',
    import: 'default',
    eager: true,
  }),
  ...import.meta.glob('../../../../docs/manuales/usuarios/11-CANAL-ETICO.md', {
    query: '?raw',
    import: 'default',
    eager: true,
  }),
  ...import.meta.glob('../../../../docs/manuales/usuarios/12-INFORMES-USUARIO.md', {
    query: '?raw',
    import: 'default',
    eager: true,
  }),
  ...import.meta.glob('../../../../docs/manuales/usuarios/13-SUPERVISION.md', {
    query: '?raw',
    import: 'default',
    eager: true,
  }),
  ...import.meta.glob('../../../../docs/manuales/usuarios/14-FILA-VIRTUAL.md', {
    query: '?raw',
    import: 'default',
    eager: true,
  }),
  ...import.meta.glob('../../../../docs/manuales/usuarios/15-NORMATIVA.md', {
    query: '?raw',
    import: 'default',
    eager: true,
  }),
  ...import.meta.glob('../../../../docs/manuales/usuarios/16-CATALOGO-CONOCIMIENTO.md', {
    query: '?raw',
    import: 'default',
    eager: true,
  }),
  ...import.meta.glob('../../../../docs/manuales/usuarios/17-ROLES-Y-USUARIOS.md', {
    query: '?raw',
    import: 'default',
    eager: true,
  }),
  ...import.meta.glob('../../../../docs/manuales/usuarios/18-DATOS-DATASTUDIO.md', {
    query: '?raw',
    import: 'default',
    eager: true,
  }),
  ...import.meta.glob('../../../../docs/manuales/usuarios/19-INFORME-MENSUAL-LOOKER.md', {
    query: '?raw',
    import: 'default',
    eager: true,
  }),
  ...import.meta.glob('../../../../docs/manuales/usuarios/20-CC-MAN-CAL.md', {
    query: '?raw',
    import: 'default',
    eager: true,
  }),
  ...import.meta.glob('../../../../docs/manuales/usuarios/21-CC-REQUISITOS-SERVICIO.md', {
    query: '?raw',
    import: 'default',
    eager: true,
  }),
  ...import.meta.glob('../../../../docs/manuales/usuarios/22-SUP-PISO-CC.md', {
    query: '?raw',
    import: 'default',
    eager: true,
  }),
  ...import.meta.glob('../../../../docs/manuales/usuarios/23-OPS-MAN-CC.md', {
    query: '?raw',
    import: 'default',
    eager: true,
  }),
  ...import.meta.glob('../../../../docs/manuales/usuarios/26-SUPERVISION-OPERACION-CC-DETALLE.md', {
    query: '?raw',
    import: 'default',
    eager: true,
  }),
  ...import.meta.glob('../../../../docs/manuales/usuarios/27-MANUAL-SUPERVISOR-CC.md', {
    query: '?raw',
    import: 'default',
    eager: true,
  }),
  ...import.meta.glob('../../../../docs/manuales/usuarios/28-MANUAL-JEFE-EVALUACION-SUPERVISORES-CC.md', {
    query: '?raw',
    import: 'default',
    eager: true,
  }),
} as Record<string, string>

function normalizeViteKey(key: string): string {
  return key.replace(/\\/g, '/')
}

function toDocId(viteKey: string): string | null {
  const normalized = normalizeViteKey(viteKey)
  const marker = '/docs/'
  const idx = normalized.lastIndexOf(marker)
  if (idx < 0) return null
  return normalized.slice(idx + marker.length) || null
}

export function sectionOfId(id: string): ManualSectionId {
  if (id.startsWith('manuales/tecnicos/')) return 'tecnico'
  if (id.startsWith('manuales/usuarios/')) return 'usuario'
  return 'documentacion'
}

function titleFromMarkdown(source: string, id: string): string {
  const heading = source.match(/^#\s+(.+)$/m)
  let title = heading?.[1]?.trim()
  if (!title) {
    const file = id.split('/').pop() ?? id
    title = file.replace(/\.md$/i, '').replace(/_/g, ' ').replace(/-/g, ' ')
  }
  return (
    title
      .replace(/^Manuales?\s*[—–-]\s*/i, '')
      .replace(/^Manual técnico\s*[—–-]\s*/i, '')
      .replace(/^Manual de usuario\s*[—–-]\s*/i, '')
      .replace(/\s*\*+$/g, '')
      .trim() || id
  )
}

function sortKey(article: ManualArticle): string {
  const file = article.id.split('/').pop()?.toLowerCase() ?? article.id
  if (file === 'readme.md') return `${article.section}-0-${article.id}`
  if (file.startsWith('_')) return `${article.section}-9-${article.id}`
  const num = file.match(/^(\d+)/)
  const n = num ? num[1].padStart(3, '0') : '800'
  return `${article.section}-1-${n}-${article.id}`
}

function buildCatalog(): ManualArticle[] {
  const articles: ManualArticle[] = []
  for (const [key, source] of Object.entries(rawDocs)) {
    const id = toDocId(key)
    if (!id || typeof source !== 'string') continue
    const file = id.split('/').pop() ?? id
    articles.push({
      id,
      title: titleFromMarkdown(source, id),
      section: sectionOfId(id),
      source,
      isPlantilla: file.startsWith('_PLANTILLA'),
      isIndex: file.toLowerCase() === 'readme.md',
    })
  }
  articles.sort((a, b) => sortKey(a).localeCompare(sortKey(b), 'es'))
  return articles
}

export const MANUALS_CATALOG: ManualArticle[] = buildCatalog()

export const MANUALS_BY_ID: Record<string, ManualArticle> = Object.fromEntries(
  MANUALS_CATALOG.map((article) => [article.id, article]),
)

export function isManualSectionId(value: string | null | undefined): value is ManualSectionId {
  return value === 'documentacion' || value === 'usuario' || value === 'tecnico'
}

function matchesUserManual(article: ManualArticle, roles: string[] | undefined): boolean {
  if (article.section !== 'usuario' || article.isPlantilla) return false
  const acl = USER_MANUAL_ACL[article.id]
  if (!acl || acl.sectionIndex) return false
  if (acl.roles && hasAnyRole(roles, acl.roles)) return true
  if (acl.modules?.some((m) => canAccessModule(roles, m))) return true
  return false
}

/** Qué artículos muestra la biblioteca para este perfil. */
export function manualsForRoles(roles: string[] | undefined): ManualArticle[] {
  if (profileHasRoot(roles)) return MANUALS_CATALOG
  const matched = new Set(
    MANUALS_CATALOG.filter((a) => matchesUserManual(a, roles)).map((a) => a.id),
  )
  return MANUALS_CATALOG.filter((a) => {
    if (STAFF_WIDE_MANUALS.has(a.id)) return true
    if (matched.has(a.id)) return true
    const acl = USER_MANUAL_ACL[a.id]
    if (!acl?.sectionIndex) return false
    return MANUALS_CATALOG.some((other) => other.section === 'usuario' && matched.has(other.id))
  })
}

export function canSeeManual(roles: string[] | undefined, article: ManualArticle): boolean {
  return manualsForRoles(roles).some((a) => a.id === article.id)
}

export function filterManualsCatalog(query: string, articles: ManualArticle[]): ManualArticle[] {
  const q = query.trim().toLowerCase()
  if (!q) return articles
  return articles.filter((article) => {
    const haystack = `${article.title}\n${article.id}\n${article.source.slice(0, 4000)}`.toLowerCase()
    return haystack.includes(q)
  })
}

export function manualsHref(id: string, hash = ''): string {
  const h = hash && !hash.startsWith('#') ? `#${hash}` : hash
  return `${MANUALES_ROUTE}?seccion=${sectionOfId(id)}&doc=${encodeURIComponent(id)}${h}`
}

export function defaultManualId(articles: ManualArticle[], section?: ManualSectionId): string | null {
  const pool = section ? articles.filter((a) => a.section === section) : articles
  const preferred = pool.find((a) => a.isIndex) ?? pool[0]
  return preferred?.id ?? null
}
