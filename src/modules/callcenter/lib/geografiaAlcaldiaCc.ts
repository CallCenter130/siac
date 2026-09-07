/**
 * Alcaldía municipal (RNCAM): municipio → distritos vinculados.
 * Fuente: listas MUNICIPIO / DISTRITO (geografía SV) o semilla local.
 */
import type { ListaMaestraDoc } from '../../../types/siac'
import {
  listasPorCategoria,
  type OpcionLista,
} from '../../mantenimiento/lib/catalogoUnificado'
import { SEED_GEOGRAFIA_SV } from '../../mantenimiento/lib/seedGeografiaSv'
import { CC_CAT_DISTRITO, CC_CAT_MUNICIPIO } from './catalogosCc'

function fold(s: string): string {
  return String(s || '')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .trim()
}

function municipioDeDistrito(row: ListaMaestraDoc): string {
  const parts = String(row.valorExtra || '').split('|')
  return (parts[0] || '').trim()
}

function seedComoLista(
  row: (typeof SEED_GEOGRAFIA_SV)[number]
): ListaMaestraDoc {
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

export function municipiosAlcaldia(listas: ListaMaestraDoc[] | undefined): OpcionLista[] {
  const fromDb = listasPorCategoria(listas || [], CC_CAT_MUNICIPIO)
  const rows =
    fromDb.length > 0
      ? fromDb
      : SEED_GEOGRAFIA_SV.filter((r) => r.codCategoria === 'MUNICIPIO').map(seedComoLista)
  const seen = new Set<string>()
  const out: OpcionLista[] = []
  for (const r of rows) {
    if (r.activo === false) continue
    const label = r.lista.trim()
    if (!label || seen.has(fold(label))) continue
    seen.add(fold(label))
    out.push({ value: label, label })
  }
  return out.sort((a, b) => a.label.localeCompare(b.label, 'es'))
}

export function distritosPorMunicipioAlcaldia(
  listas: ListaMaestraDoc[] | undefined,
  municipio: string
): OpcionLista[] {
  const m = fold(municipio)
  if (!m) return []
  const fromDb = listasPorCategoria(listas || [], CC_CAT_DISTRITO)
  const rows =
    fromDb.length > 0
      ? fromDb
      : SEED_GEOGRAFIA_SV.filter((r) => r.codCategoria === 'DISTRITO').map(seedComoLista)
  return rows
    .filter((r) => r.activo !== false && fold(municipioDeDistrito(r)) === m)
    .map((r) => {
      const label = r.lista.trim()
      return { value: label, label }
    })
    .sort((a, b) => {
      const aSs = fold(a.label.split(',')[0] || a.label) === 'san salvador'
      const bSs = fold(b.label.split(',')[0] || b.label) === 'san salvador'
      if (aSs && !bSs) return -1
      if (bSs && !aSs) return 1
      return a.label.localeCompare(b.label, 'es')
    })
}
