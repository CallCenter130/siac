import { parsearArchivo } from './markdownNorma'
import type { CodigoNodo } from './parseCodigoTrabajo'

let cache: CodigoNodo[] | null = null

/** Ley Integral del Sistema de Pensiones (D.L. N.º 614, 2022; consolidado con reformas a 2026). */
export async function loadLisp(): Promise<CodigoNodo[]> {
  if (cache) return cache
  cache = await parsearArchivo(
    'leyIntegralPensiones.md',
    'lisp',
    'Ley Integral del Sistema de Pensiones',
  )
  return cache
}
