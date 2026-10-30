import { parsearArchivo } from './markdownNorma'
import type { CodigoNodo, FuenteFiltro, NormaFuente } from './parseCodigoTrabajo'

const cache = new Map<NormaFuente, CodigoNodo[]>()

export const RENUNCIA_FILTROS: { id: FuenteFiltro; label: string }[] = [
  { id: 'todos', label: 'Todos' },
  { id: 'dl592', label: 'D.L. 592' },
  { id: 'dl593', label: 'D.L. 593' },
  { id: 'dl594', label: 'D.L. 594' },
]

async function loadOne(
  fuente: NormaFuente,
  archivo: string,
  label: string,
): Promise<CodigoNodo[]> {
  const hit = cache.get(fuente)
  if (hit) return hit
  const nodos = await parsearArchivo(archivo, fuente, label)
  cache.set(fuente, nodos)
  return nodos
}

export async function loadDl592(): Promise<CodigoNodo[]> {
  return loadOne(
    'dl592',
    'dl592Renuncia.md',
    'Ley Reguladora de la Prestación Económica por Renuncia Voluntaria (D.L. 592)',
  )
}

export async function loadDl593(): Promise<CodigoNodo[]> {
  return loadOne(
    'dl593',
    'dl593Renuncia.md',
    'Prestación por renuncia — empleados públicos (D.L. 593)',
  )
}

export async function loadDl594(): Promise<CodigoNodo[]> {
  return loadOne(
    'dl594',
    'dl594Renuncia.md',
    'Prestación por renuncia — empleados municipales (D.L. 594)',
  )
}

export async function loadLsc(): Promise<CodigoNodo[]> {
  return loadOne('lsc', 'lscLey.md', 'Ley de Servicio Civil')
}

export async function loadLem286(): Promise<CodigoNodo[]> {
  return loadOne('lem286', 'lem286Ley.md', 'Ley Especial de Migración y Extranjería')
}

export async function loadDl761(): Promise<CodigoNodo[]> {
  return loadOne(
    'dl761',
    'dl761CompensacionAdicional.md',
    'Ley sobre la Compensación Adicional en Efectivo (D.L. 761)',
  )
}

export async function loadDl669(): Promise<CodigoNodo[]> {
  return loadOne(
    'dl669',
    'dl669Aguinaldo.md',
    'Reforma del aguinaldo (D.L. 669)',
  )
}

export async function loadDe11(): Promise<CodigoNodo[]> {
  return loadOne(
    'de11',
    'de11SalarioMinimo.md',
    'Tarifas de salarios mínimos (Decreto Ejecutivo No. 11)',
  )
}

export async function loadDl209(): Promise<CodigoNodo[]> {
  return loadOne(
    'dl209',
    'dl209Isdem.md',
    'Disolución del ISDEM y transferencia RNCAM (D.L. 209)',
  )
}

export async function loadRenuncias(filtro: FuenteFiltro = 'todos'): Promise<CodigoNodo[]> {
  if (filtro === 'dl592') return loadDl592()
  if (filtro === 'dl593') return loadDl593()
  if (filtro === 'dl594') return loadDl594()
  return [...(await loadDl592()), ...(await loadDl593()), ...(await loadDl594())]
}
