import { parsearArchivo } from './markdownNorma'
import type { CodigoNodo } from './parseCodigoTrabajo'

let cache: CodigoNodo[] | null = null

function noiseInsA032(t: string): boolean {
  if (/^Página\s+\d+\/\d+$/i.test(t)) return true
  if (/^COD:\s*INS\s*-\s*A\s*-\s*032/i.test(t)) return true
  return false
}

/** Instructivo ISSS INS-A-032 (octubre 2015). Documenta el salario máximo de cotización de $1,000. */
export async function loadInsA032(): Promise<CodigoNodo[]> {
  if (cache) return cache
  cache = await parsearArchivo(
    'insA032SalarioMaximo.md',
    'insA032',
    'Instructivo ISSS INS-A-032 — salario máximo cotizable ($1,000)',
    { extraNoise: noiseInsA032 },
  )
  return cache
}
