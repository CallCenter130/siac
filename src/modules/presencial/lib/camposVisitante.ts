/**
 * Campos de visitante requeridos por servicio (MVP).
 * Si el servicio no define `camposRequeridos`, se exige el set completo (comportamiento histórico).
 */

export const CAMPOS_VISITANTE = [
  { id: 'documento', label: 'Documento' },
  { id: 'nombres', label: 'Nombres' },
  { id: 'apellidos', label: 'Apellidos' },
  { id: 'sexo', label: 'Sexo' },
] as const

export type CampoVisitanteId = (typeof CAMPOS_VISITANTE)[number]['id']

export const CAMPOS_VISITANTE_DEFAULT: CampoVisitanteId[] = [
  'documento',
  'nombres',
  'apellidos',
  'sexo',
]

export function normalizarCamposRequeridos(
  raw: unknown
): CampoVisitanteId[] | undefined {
  if (!Array.isArray(raw) || raw.length === 0) return undefined
  const allowed = new Set<string>(CAMPOS_VISITANTE.map((c) => c.id))
  const out: CampoVisitanteId[] = []
  for (const item of raw) {
    const id = String(item || '').trim()
    if (allowed.has(id) && !out.includes(id as CampoVisitanteId)) {
      out.push(id as CampoVisitanteId)
    }
  }
  return out.length ? out : undefined
}

/**
 * Campos efectivos del servicio. `sexo` siempre es obligatorio
 * aunque el catálogo del servicio lo omita.
 */
export function camposEfectivosServicio(
  camposRequeridos?: CampoVisitanteId[] | null
): CampoVisitanteId[] {
  const base = camposRequeridos?.length ? [...camposRequeridos] : [...CAMPOS_VISITANTE_DEFAULT]
  if (!base.includes('sexo')) base.push('sexo')
  return base
}

export type DatosVisitanteParcial = {
  documento?: string
  nombres?: string
  apellidos?: string
  sexo?: string
}

export function faltantesVisitante(
  datos: DatosVisitanteParcial,
  requeridos?: CampoVisitanteId[] | null
): CampoVisitanteId[] {
  const req = camposEfectivosServicio(requeridos)
  const faltan: CampoVisitanteId[] = []
  for (const id of req) {
    const v = String(datos[id] || '').trim()
    if (!v) faltan.push(id)
  }
  return faltan
}

export function etiquetaCamposFaltantes(faltan: CampoVisitanteId[]): string {
  if (!faltan.length) return ''
  const labels = faltan.map(
    (id) => CAMPOS_VISITANTE.find((c) => c.id === id)?.label || id
  )
  return `Faltan: ${labels.join(', ')}`
}
