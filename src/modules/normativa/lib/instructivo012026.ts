import { parsearArchivo } from './markdownNorma'
import type { CodigoNodo } from './parseCodigoTrabajo'

let cache: CodigoNodo[] | null = null

function noiseInstructivo(t: string): boolean {
  if (/DIARIO OFICIAL SOLO PARA CONSULTA/i.test(t)) return true
  if (/NO TIENE VALIDEZ LEGAL/i.test(t)) return true
  if (/^Pág\.?$/i.test(t)) return true
  return false
}

/** Instructivo 01/2026. Criterios operativos de la Ley Especial Quincena Veinticinco. */
export async function loadInstructivo012026(): Promise<CodigoNodo[]> {
  if (cache) return cache
  cache = await parsearArchivo(
    'instructivo012026Quincena25.md',
    'inst012026',
    'Instructivo 01/2026 — complemento del D.L. 499',
    { extraNoise: noiseInstructivo },
  )
  return cache
}
