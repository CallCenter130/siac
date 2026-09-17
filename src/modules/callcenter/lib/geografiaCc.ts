/**
 * Geografía SV en Call Center — agrupación dept/muni/distrito y clave compacta geoId.
 * Persistencia recomendada: geoId (ej. DIS-APOPA) + nombre corto del distrito.
 */
import type { ListaMaestraDoc } from '../../../types/siac'
import { listasPorCategoria } from '../../mantenimiento/lib/catalogoUnificado'
import { SEED_GEOGRAFIA_SV } from '../../mantenimiento/lib/seedGeografiaSv'
import { CC_CAT_DISTRITO, CC_DISTRITOS } from './catalogosCc'
import { regionIsoDeDepartamento } from './regionIsoSv'

export type GeoVinculoCc = {
  /** Clave estable Firestore geografia/{id} — ej. DIS-APOPA */
  geoId: string
  /** Nombre del distrito (sin municipio/departamento). */
  distrito: string
  municipio: string
  departamento: string
  /** ISO 3166-2:SV del departamento (ej. SV-SS). */
  regionIso?: string
  /** Label largo legacy (lista CRM): DISTRITO, MUNICIPIO, DEPARTAMENTO */
  labelLista?: string
}

export type GeoDistritoCc = GeoVinculoCc & {
  codLista: string
  /** true si proviene del catálogo SV completo (no fallback corto). */
  catalogoSv: boolean
}

export type GeoGrupoMunicipioCc = {
  municipio: string
  distritos: GeoDistritoCc[]
}

export type GeoGrupoDepartamentoCc = {
  departamento: string
  municipios: GeoGrupoMunicipioCc[]
}

function fold(s: string): string {
  return String(s || '')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .trim()
}

/** Distrito cuyo nombre corto es exactamente «San Salvador» (no el departamento). */
export function esDistritoSanSalvador(d: Pick<GeoDistritoCc, 'distrito' | 'codLista'>): boolean {
  if (fold(d.distrito) === 'san salvador') return true
  return fold(d.codLista).replace(/_/g, '-') === 'san-salvador'
}

/** Mantiene el resto del orden; pone San Salvador al inicio. */
export function priorizarDistritoSanSalvador(rows: GeoDistritoCc[]): GeoDistritoCc[] {
  if (rows.length < 2) return rows
  const first: GeoDistritoCc[] = []
  const rest: GeoDistritoCc[] = []
  for (const d of rows) {
    ;(esDistritoSanSalvador(d) ? first : rest).push(d)
  }
  return first.length ? [...first, ...rest] : rows
}

function compararDepartamentoPrioridad(a: string, b: string): number {
  const fa = fold(a)
  const fb = fold(b)
  if (fa === 'san salvador' && fb !== 'san salvador') return -1
  if (fb === 'san salvador' && fa !== 'san salvador') return 1
  return a.localeCompare(b, 'es')
}

export function geoIdDistrito(codLista: string): string {
  const c = String(codLista || '').trim().toUpperCase()
  if (!c) return ''
  return c.startsWith('DIS-') ? c : `DIS-${c}`
}

function metaDistritoRow(row: ListaMaestraDoc): { municipio: string; departamento: string } {
  const parts = String(row.valorExtra || '').split('|')
  return {
    municipio: (parts[0] || '').trim(),
    departamento: (parts[1] || row.descripcion || '').trim(),
  }
}

function seedComoLista(row: (typeof SEED_GEOGRAFIA_SV)[number]): ListaMaestraDoc {
  return {
    codCategoria: row.codCategoria,
    categoria: row.categoria,
    codLista: row.codLista,
    lista: row.lista,
    descripcion: row.descripcion || '',
    valorExtra: row.valorExtra || '',
    orden: row.orden,
    activo: row.activo !== false,
  }
}

function parseDistritoRow(row: ListaMaestraDoc): GeoDistritoCc | null {
  if (row.codCategoria !== CC_CAT_DISTRITO || row.activo === false) return null
  const codLista = String(row.codLista || '').trim()
  const meta = metaDistritoRow(row)
  const distrito = String(row.descripcion || '').trim() || String(row.lista || '').split(',')[0]?.trim()
  if (!distrito) return null
  const departamento = meta.departamento
  const municipio = meta.municipio
  if (!departamento && !municipio) return null
  const geoId = geoIdDistrito(codLista)
  return {
    geoId,
    codLista,
    distrito,
    municipio,
    departamento,
    regionIso: regionIsoDeDepartamento(departamento) || undefined,
    labelLista: String(row.lista || '').trim(),
    catalogoSv: true,
  }
}

function parseFallbackDistrito(raw: string): GeoDistritoCc {
  const label = String(raw || '').trim()
  const slash = label.indexOf(' / ')
  const distrito = slash >= 0 ? label.slice(0, slash).trim() : label
  return {
    geoId: '',
    codLista: '',
    distrito,
    municipio: '',
    departamento: slash >= 0 ? label.slice(slash + 3).trim() : '',
    regionIso: regionIsoDeDepartamento(slash >= 0 ? label.slice(slash + 3).trim() : '') || undefined,
    labelLista: label,
    catalogoSv: false,
  }
}

/** Filas DISTRITO desde listas Firestore o semilla SV. */
export function distritosCcDesdeListas(listas: ListaMaestraDoc[] | undefined): GeoDistritoCc[] {
  const fromDb = listasPorCategoria(listas || [], CC_CAT_DISTRITO)
  const rows =
    fromDb.length > 0
      ? fromDb
      : SEED_GEOGRAFIA_SV.filter((r) => r.codCategoria === CC_CAT_DISTRITO).map(seedComoLista)
  if (rows.length > 0) {
    const out: GeoDistritoCc[] = []
    for (const r of rows) {
      const d = parseDistritoRow(r)
      if (d) out.push(d)
    }
    return priorizarDistritoSanSalvador(
      out.sort(
        (a, b) =>
          a.departamento.localeCompare(b.departamento, 'es') ||
          a.municipio.localeCompare(b.municipio, 'es') ||
          a.distrito.localeCompare(b.distrito, 'es'),
      ),
    )
  }
  return priorizarDistritoSanSalvador(CC_DISTRITOS.map(parseFallbackDistrito))
}

export function filtrarDistritosCc(
  distritos: GeoDistritoCc[],
  query: string,
  max = 120
): GeoDistritoCc[] {
  const needle = fold(query)
  const base = !needle
    ? distritos
    : distritos.filter(
        (d) =>
          fold(d.distrito).includes(needle) ||
          fold(d.municipio).includes(needle) ||
          fold(d.departamento).includes(needle) ||
          fold(d.labelLista || '').includes(needle) ||
          fold(d.geoId).includes(needle),
      )
  return priorizarDistritoSanSalvador(base).slice(0, max)
}

export function agruparDistritosCc(distritos: GeoDistritoCc[]): GeoGrupoDepartamentoCc[] {
  const byDept = new Map<string, Map<string, GeoDistritoCc[]>>()
  for (const d of distritos) {
    const dept = d.departamento || '—'
    const mun = d.municipio || '—'
    if (!byDept.has(dept)) byDept.set(dept, new Map())
    const munMap = byDept.get(dept)!
    if (!munMap.has(mun)) munMap.set(mun, [])
    munMap.get(mun)!.push(d)
  }
  return Array.from(byDept.entries())
    .sort(([a], [b]) => compararDepartamentoPrioridad(a, b))
    .map(([departamento, munMap]) => ({
      departamento,
      municipios: Array.from(munMap.entries())
        .sort(([a], [b]) => {
          // Municipio que contiene el distrito San Salvador primero
          const aHas = (munMap.get(a) || []).some(esDistritoSanSalvador)
          const bHas = (munMap.get(b) || []).some(esDistritoSanSalvador)
          if (aHas && !bHas) return -1
          if (bHas && !aHas) return 1
          return a.localeCompare(b, 'es')
        })
        .map(([municipio, items]) => ({
          municipio,
          distritos: priorizarDistritoSanSalvador(
            items.slice().sort((a, b) => a.distrito.localeCompare(b.distrito, 'es')),
          ),
        })),
    }))
}

export function etiquetaGeoVinculo(v: GeoVinculoCc | null | undefined): string {
  if (!v) return ''
  if (v.municipio && v.departamento) {
    return `${v.distrito} · ${v.municipio}, ${v.departamento}`
  }
  return v.distrito
}
