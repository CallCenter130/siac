/**
 * Unidades bajo una Dirección (depto / jefatura) para el enlace de Sede Central.
 */
import type { OrgUnidad, Servicio } from '@/types/siac'
import { claveNombreDireccion, slugCode, tituloNombreUnidad } from '@/modules/mantenimiento/lib/ids'

export type AliasDireccion = {
  canonPorId: Map<string, OrgUnidad>
  idsPorCanon: Map<string, string[]>
}

/**
 * Una dirección de LIST_DIREC y otra creada a mano (p. ej. DIR-ADMIN vs DIR-DIRECCIO,
 * o «Empleo» vs «Dirección General de Empleo») deben verse como una sola.
 */
export function aliasDirecciones(
  org: OrgUnidad[],
  preferIds?: Iterable<string>
): AliasDireccion {
  const prefer = new Set([...preferIds || []].filter(Boolean))
  const grupos = new Map<string, OrgUnidad[]>()
  for (const u of org) {
    if (u.tipo !== 'DIRECCION') continue
    const k = claveNombreDireccion(u.nombre)
    if (!k) continue
    const list = grupos.get(k) || []
    list.push(u)
    grupos.set(k, list)
  }
  const canonPorId = new Map<string, OrgUnidad>()
  const idsPorCanon = new Map<string, string[]>()
  for (const list of grupos.values()) {
    const canon = elegirDireccionCanon(list, prefer)
    const ids = list.map((d) => d.unidadId)
    idsPorCanon.set(canon.unidadId, ids)
    for (const d of list) canonPorId.set(d.unidadId, canon)
  }
  return { canonPorId, idsPorCanon }
}

function esIdAutogeneradoPorNombre(u: OrgUnidad): boolean {
  const slug = `DIR-${slugCode(u.nombre, 8)}`
  return u.unidadId === slug || u.unidadId.startsWith(`${slug}-`)
}

function elegirDireccionCanon(list: OrgUnidad[], prefer: Set<string>): OrgUnidad {
  return [...list].sort((a, b) => {
    const aa = a.activo === false ? 1 : 0
    const ab = b.activo === false ? 1 : 0
    if (aa !== ab) return aa - ab
    const pa = prefer.has(a.unidadId) ? 0 : 1
    const pb = prefer.has(b.unidadId) ? 0 : 1
    if (pa !== pb) return pa - pb
    const ga = esIdAutogeneradoPorNombre(a) ? 1 : 0
    const gb = esIdAutogeneradoPorNombre(b) ? 1 : 0
    if (ga !== gb) return ga - gb
    const ra = a.parentId ? 1 : 0
    const rb = b.parentId ? 1 : 0
    if (ra !== rb) return ra - rb
    return a.unidadId.localeCompare(b.unidadId)
  })[0]
}

export function idsEquivalentesDireccion(alias: AliasDireccion, unidadId: string): string[] {
  const canon = alias.canonPorId.get(unidadId)
  const id = canon?.unidadId || unidadId
  return alias.idsPorCanon.get(id) || [unidadId]
}

/** Direcciones activas, una por nombre (canónica de LIST_DIREC si existe). */
export function direccionesUnicas(org: OrgUnidad[], preferIds?: Iterable<string>): OrgUnidad[] {
  const alias = aliasDirecciones(org, preferIds)
  const seen = new Set<string>()
  const out: OrgUnidad[] = []
  for (const u of org) {
    if (u.tipo !== 'DIRECCION' || u.activo === false) continue
    const canon = alias.canonPorId.get(u.unidadId) || u
    if (seen.has(canon.unidadId)) continue
    seen.add(canon.unidadId)
    out.push(canon)
  }
  return out.sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))
}

/** Servicios activos agrupados por Dirección canónica (incluye alias LIST_DIREC). */
export function serviciosAgrupadosPorDireccion(
  org: OrgUnidad[],
  servicios: Servicio[]
): { direccion: OrgUnidad; servicios: Servicio[] }[] {
  const alias = aliasDirecciones(org)
  const dirs = direccionesUnicas(org)
  return dirs
    .map((direccion) => {
      const grupo = new Set(idsEquivalentesDireccion(alias, direccion.unidadId))
      const kids = unidadesBajoDireccion(org, direccion.unidadId).map((u) => u.unidadId)
      const unidadIds = new Set([...grupo, ...kids])
      const list = servicios
        .filter((s) => s.activo !== false && unidadIds.has(s.unidadId))
        .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))
      return { direccion, servicios: list }
    })
    .sort((a, b) => a.direccion.nombre.localeCompare(b.direccion.nombre, 'es'))
}

export function unidadesBajoDireccion(org: OrgUnidad[], direccionId: string): OrgUnidad[] {
  if (!direccionId) return []
  const byId = new Map(org.map((u) => [u.unidadId, u]))
  const alias = aliasDirecciones(org)
  const grupo = new Set(idsEquivalentesDireccion(alias, direccionId))
  const canon = alias.canonPorId.get(direccionId) || byId.get(direccionId)
  const out: OrgUnidad[] = []
  if (canon) out.push(canon)
  for (const u of org) {
    if (u.tipo === 'DIRECCION') continue
    if (perteneceAGrupo(u, grupo, byId)) out.push(u)
  }
  return out.sort((a, b) => a.nombre.localeCompare(b.nombre))
}

function perteneceAGrupo(
  u: OrgUnidad,
  grupo: Set<string>,
  byId: Map<string, OrgUnidad>
): boolean {
  let cur: OrgUnidad | undefined = u
  const seen = new Set<string>()
  while (cur && !seen.has(cur.unidadId)) {
    seen.add(cur.unidadId)
    if (grupo.has(cur.unidadId) || (cur.parentId && grupo.has(cur.parentId))) return true
    cur = cur.parentId ? byId.get(cur.parentId) : undefined
  }
  return false
}

/**
 * Si una dirección tiene al menos un servicio, también se ven depto / jefatura / oficina
 * vacíos debajo (para poder crearlos antes del servicio).
 */
export function ampliarUnidadesVisibles(org: OrgUnidad[], visibleFromServicios: Set<string>): Set<string> {
  const alias = aliasDirecciones(org)
  const dirs = new Set<string>()
  for (const id of visibleFromServicios) {
    const c = cadenaOrganica(org, id)
    if (!c.direccion) continue
    for (const eq of idsEquivalentesDireccion(alias, c.direccion.unidadId)) dirs.add(eq)
  }
  const out = new Set(visibleFromServicios)
  for (const d of dirs) out.add(d)
  for (const u of org) {
    if (u.activo === false) continue
    if (dirs.has(u.unidadId)) {
      out.add(u.unidadId)
      continue
    }
    const c = cadenaOrganica(org, u.unidadId)
    if (c.direccion && dirs.has(c.direccion.unidadId)) out.add(u.unidadId)
  }
  return out
}

export function direccionesVisiblesKb(
  org: OrgUnidad[],
  _roles: string[] | undefined,
  unidadIds: string[] | undefined,
  veNacional: boolean
): OrgUnidad[] {
  const alias = aliasDirecciones(org)
  const dirs = direccionesUnicas(org)
  if (veNacional) return dirs
  const allowed = new Set(unidadIds || [])
  if (!allowed.size) return []
  return dirs.filter((d) => idsEquivalentesDireccion(alias, d.unidadId).some((id) => allowed.has(id)))
}

/** Nombre para UI: texto de LIST_DIREC si hay vínculo, en tipo título. */
export function nombreVisibleDireccion(
  u: OrgUnidad,
  listasDirec: { unidadId?: string; lista: string }[]
): string {
  const item = listasDirec.find(
    (l) =>
      (l.unidadId && l.unidadId === u.unidadId) ||
      claveNombreDireccion(l.lista) === claveNombreDireccion(u.nombre)
  )
  return tituloNombreUnidad(item?.lista || u.nombre)
}

/**
 * Combo de Dirección: catálogo LIST_DIREC + direcciones que sí tienen servicios.
 * Excluye unidades sueltas mal tipadas (p. ej. «Orientación General de Trabajo»).
 */
export function direccionesParaSelectKb(
  alcance: OrgUnidad[],
  org: OrgUnidad[],
  servicios: Servicio[],
  listasDirec: { unidadId?: string; lista: string }[]
): OrgUnidad[] {
  const prefer = listasDirec.map((l) => l.unidadId).filter((id): id is string => Boolean(id))
  const alias = aliasDirecciones(org, prefer)
  const idsLista = new Set(prefer)
  const clavesLista = new Set(listasDirec.map((l) => claveNombreDireccion(l.lista)).filter(Boolean))
  const conServicio = new Set<string>()
  for (const s of servicios) {
    if (s.activo === false) continue
    const c = cadenaOrganica(org, s.unidadId)
    if (!c.direccion) continue
    for (const id of idsEquivalentesDireccion(alias, c.direccion.unidadId)) conServicio.add(id)
  }
  return alcance
    .filter((d) => {
      if (idsLista.has(d.unidadId)) return true
      if (idsEquivalentesDireccion(alias, d.unidadId).some((id) => idsLista.has(id))) return true
      if (clavesLista.has(claveNombreDireccion(d.nombre))) return true
      return idsEquivalentesDireccion(alias, d.unidadId).some((id) => conServicio.has(id))
    })
    .map((d) => ({ ...d, nombre: nombreVisibleDireccion(d, listasDirec) }))
}

export type CadenaOrganica = {
  direccion?: OrgUnidad
  departamento?: OrgUnidad
  jefatura?: OrgUnidad
  oficina?: OrgUnidad
  unidad?: OrgUnidad
}

/** Recorre padres: Dirección → (depto) → (jefatura/oficina). Los niveles intermedios pueden faltar. */
export function cadenaOrganica(org: OrgUnidad[], unidadId: string): CadenaOrganica {
  const byId = new Map(org.map((u) => [u.unidadId, u]))
  let cur: OrgUnidad | undefined = byId.get(unidadId)
  const out: CadenaOrganica = { unidad: cur }
  const seen = new Set<string>()
  while (cur && !seen.has(cur.unidadId)) {
    seen.add(cur.unidadId)
    if (cur.tipo === 'DIRECCION') out.direccion = cur
    else if (cur.tipo === 'DEPARTAMENTO') out.departamento = cur
    else if (cur.tipo === 'JEFATURA') out.jefatura = cur
    else if (cur.tipo === 'OFICINA') out.oficina = cur
    cur = cur.parentId ? byId.get(cur.parentId) : undefined
  }
  return out
}

/** Departamento / jefatura / oficina juntos, según cuelgue el servicio. */
export function etiquetaOficinaResponsable(org: OrgUnidad[], unidadId: string): string {
  if (!unidadId) return 'Misma Dirección'
  const c = cadenaOrganica(org, unidadId)
  const bits: string[] = []
  if (c.departamento) bits.push(`Depto: ${c.departamento.nombre}`)
  if (c.jefatura) bits.push(`Jefatura: ${c.jefatura.nombre}`)
  if (c.oficina) bits.push(`Oficina: ${c.oficina.nombre}`)
  if (!bits.length) return c.direccion ? 'Misma Dirección' : '—'
  return bits.join(' · ')
}

/** Unidades (y ancestros) que cuelgan de las Direcciones indicadas. */
export function unidadIdsAlcanceServicios(
  org: OrgUnidad[],
  servicios: Servicio[],
  includeServicio: (s: Servicio) => boolean
): Set<string> {
  const byId = new Map(org.map((u) => [u.unidadId, u]))
  const out = new Set<string>()
  for (const s of servicios) {
    if (s.activo === false || !includeServicio(s)) continue
    let cur: OrgUnidad | undefined = byId.get(s.unidadId)
    const seen = new Set<string>()
    while (cur && !seen.has(cur.unidadId)) {
      seen.add(cur.unidadId)
      out.add(cur.unidadId)
      cur = cur.parentId ? byId.get(cur.parentId) : undefined
    }
  }
  return out
}

/** Unidades (y ancestros) que cuelgan de las Direcciones indicadas. */
export function unidadIdsBajoDirecciones(org: OrgUnidad[], direccionIds: string[]): Set<string> {
  const allowed = new Set(direccionIds.filter(Boolean))
  const out = new Set<string>()
  if (!allowed.size) return out
  for (const u of org) {
    const c = cadenaOrganica(org, u.unidadId)
    if (c.direccion && allowed.has(c.direccion.unidadId)) out.add(u.unidadId)
  }
  return out
}

export type FilaMatriz = {
  key: string
  direccion?: OrgUnidad
  departamento?: OrgUnidad
  jefatura?: OrgUnidad
  oficina?: OrgUnidad
  unidadPadreId: string
  servicio?: Servicio
}

function nombreCadena(c: CadenaOrganica): string {
  return [
    c.direccion?.nombre || '',
    c.departamento?.nombre || '',
    c.jefatura?.nombre || '',
    c.oficina?.nombre || '',
  ].join('\u0001')
}

/**
 * Filas planas Dirección | Depto | Jefatura | Oficina | Servicio.
 * Niveles que no existen quedan vacíos. `incluirSlotAlta` agrega una fila sin servicio
 * por unidad (botón crear servicio).
 */
export function buildFilasMatriz(input: {
  unidades: OrgUnidad[]
  servicios: Servicio[]
  visibleUnidadIds: Set<string>
  includeServicio: (s: Servicio) => boolean
  incluirSlotAlta?: boolean
}): FilaMatriz[] {
  const { unidades, servicios, visibleUnidadIds, includeServicio, incluirSlotAlta } = input
  const alias = aliasDirecciones(unidades)
  const cadenaVista = (unidadId: string): CadenaOrganica => {
    const c = cadenaOrganica(unidades, unidadId)
    const direccion = c.direccion
      ? alias.canonPorId.get(c.direccion.unidadId) || c.direccion
      : undefined
    let departamento = c.departamento
    let jefatura = c.jefatura
    if (!departamento && jefatura && /depto\.?|departamento/i.test(jefatura.nombre)) {
      departamento = jefatura
      jefatura = undefined
    }
    return { ...c, direccion, departamento, jefatura }
  }
  const visibles = unidades
    .filter((u) => u.activo !== false && visibleUnidadIds.has(u.unidadId))
    .sort((a, b) =>
      nombreCadena(cadenaVista(a.unidadId)).localeCompare(nombreCadena(cadenaVista(b.unidadId)), 'es')
    )

  const filas: FilaMatriz[] = []
  for (const u of visibles) {
    const cadena = cadenaVista(u.unidadId)
    const mine = servicios
      .filter((s) => s.unidadId === u.unidadId && s.activo !== false && includeServicio(s))
      .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))
    for (const servicio of mine) {
      filas.push({
        key: `srv-${servicio.servicioId}`,
        direccion: cadena.direccion,
        departamento: cadena.departamento,
        jefatura: cadena.jefatura,
        oficina: cadena.oficina,
        unidadPadreId: u.unidadId,
        servicio,
      })
    }
    if (incluirSlotAlta && mine.length) {
      filas.push({
        key: `new-${u.unidadId}`,
        direccion: cadena.direccion,
        departamento: cadena.departamento,
        jefatura: cadena.jefatura,
        oficina: cadena.oficina,
        unidadPadreId: u.unidadId,
      })
    }
  }
  return filas
}

/** Rowspan: 0 = pintar con span, -1 = no pintar (cubierto). */
export function rowspansMatriz(
  filas: FilaMatriz[],
  col: 'direccion' | 'departamento' | 'jefatura' | 'oficina'
): number[] {
  const keyOf = (f: FilaMatriz): string => {
    const dirNom = f.direccion ? claveNombreDireccion(f.direccion.nombre) : ''
    const dir = dirNom || f.direccion?.unidadId || ''
    if (col === 'direccion') return dir
    const dep = f.departamento?.unidadId || ''
    if (col === 'departamento') return `${dir}|${dep}`
    const jef = f.jefatura?.unidadId || ''
    if (col === 'jefatura') return `${dir}|${dep}|${jef}`
    return `${dir}|${dep}|${jef}|${f.oficina?.unidadId || ''}`
  }
  const spans = filas.map(() => 0)
  let i = 0
  while (i < filas.length) {
    const k = keyOf(filas[i])
    let j = i + 1
    while (j < filas.length && keyOf(filas[j]) === k) j++
    spans[i] = j - i
    for (let t = i + 1; t < j; t++) spans[t] = -1
    i = j
  }
  return spans
}
