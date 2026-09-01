import { parsearArchivo } from './markdownNorma'
import type { CodigoNodo } from './parseCodigoTrabajo'

let cache: CodigoNodo[] | null = null

function noiseLcam(t: string): boolean {
  if (/INDICE LEGISLATIVO/i.test(t)) return true
  if (/^ASAMBLEA LEGISLATIVA/i.test(t)) return true
  if (/_{5,}/.test(t)) return true
  return false
}

/** Ley de la Carrera Administrativa Municipal (D.L. 1039, 2006). */
export async function loadLcam(): Promise<CodigoNodo[]> {
  if (cache) return cache
  cache = await parsearArchivo(
    'lcamLey.md',
    'lcam',
    'Ley de la Carrera Administrativa Municipal',
    { extraNoise: noiseLcam },
  )
  return cache
}
