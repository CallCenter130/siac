import { parsearArchivo } from './markdownNorma'
import type { CodigoNodo } from './parseCodigoTrabajo'
import { loadInstructivo012026 } from './instructivo012026'

let cache: CodigoNodo[] | null = null

/** Ley Especial Quincena Veinticinco (D.L. 499, 14 de enero de 2026). */
export async function loadDl499(): Promise<CodigoNodo[]> {
  if (cache) return cache
  cache = await parsearArchivo(
    'dl499Quincena25.md',
    'dl499',
    'Ley Especial Quincena Veinticinco (D.L. 499) — norma superior',
  )
  return cache
}

/**
 * La ley va primero. El Instructivo 01/2026 se lee después, como complemento
 * del Art. 7. Si discrepan, prevalece el D.L. 499 (Art. 8).
 */
export async function loadLeyYInstructivoQuincena25(): Promise<CodigoNodo[]> {
  return [...(await loadDl499()), ...(await loadInstructivo012026())]
}
