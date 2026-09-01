import { parsearArchivo } from './markdownNorma'
import type { CodigoNodo } from './parseCodigoTrabajo'

let cache: CodigoNodo[] | null = null

function noiseConstitucion(t: string): boolean {
  if (/INDICE LEGISLATIVO/i.test(t)) return true
  if (/^ASAMBLEA LEGISLATIVA/i.test(t)) return true
  if (/_{5,}/.test(t)) return true
  return false
}

/** Constitución de la República de El Salvador (D.L. 38, 1983). */
export async function loadConstitucion(): Promise<CodigoNodo[]> {
  if (cache) return cache
  cache = await parsearArchivo(
    'constitucionRepublica.md',
    'constitucion',
    'Constitución de la República',
    { extraNoise: noiseConstitucion },
  )
  return cache
}
