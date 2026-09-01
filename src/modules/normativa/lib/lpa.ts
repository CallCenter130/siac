import { parsearArchivo } from './markdownNorma'
import type { CodigoNodo } from './parseCodigoTrabajo'

let cache: CodigoNodo[] | null = null

function noiseLpa(t: string): boolean {
  if (/^3\.$/.test(t)) return true
  return false
}

/** Ley de Procedimientos Administrativos (D.L. N° 856, 2018). */
export async function loadLpa(): Promise<CodigoNodo[]> {
  if (cache) return cache
  cache = await parsearArchivo('lpaLey.md', 'lpa', 'Ley de Procedimientos Administrativos', {
    extraNoise: noiseLpa,
  })
  return cache
}
