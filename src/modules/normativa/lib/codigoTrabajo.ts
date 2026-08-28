import { parseCodigoTrabajo } from './parseCodigoTrabajo'
import { conPortada, leerMarkdown } from './markdownNorma'
import type { CodigoNodo } from './parseCodigoTrabajo'

let cache: CodigoNodo[] | null = null

export async function loadCodigoTrabajo(): Promise<CodigoNodo[]> {
  if (cache) return cache
  const raw = await leerMarkdown('codigoTrabajo2025.md')
  cache = conPortada(
    parseCodigoTrabajo(raw, { idPrefix: 'codigo' }),
    'codigo',
    'Código de Trabajo',
  )
  return cache
}
