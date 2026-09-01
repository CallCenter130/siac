import { parsearArchivo } from './markdownNorma'
import type { CodigoNodo } from './parseCodigoTrabajo'

let cache: CodigoNodo[] | null = null

function noiseLof682(t: string): boolean {
  if (/INDICE LEGISLATIVO/i.test(t)) return true
  if (/^ASAMBLEA LEGISLATIVA/i.test(t)) return true
  if (/_{5,}/.test(t)) return true
  return false
}

/** Ley de Organización y Funciones del Sector Trabajo y Previsión Social (D.L. 682). */
export async function loadLof682(): Promise<CodigoNodo[]> {
  if (cache) return cache
  cache = await parsearArchivo(
    'lof682SectorTrabajo.md',
    'lof682',
    'Ley de Organización y Funciones del Sector Trabajo',
    { extraNoise: noiseLof682 },
  )
  return cache
}
