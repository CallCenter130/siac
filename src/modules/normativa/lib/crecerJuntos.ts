import { parsearArchivo } from './markdownNorma'
import type { CodigoNodo, FuenteFiltro, NormaFuente } from './parseCodigoTrabajo'

function noiseCrecer(t: string): boolean {
  if (/^EL SALVADOR\.?$/i.test(t)) return true
  if (/^D\.E\.?\s*No\.?\s*\d/i.test(t) && t.length < 48) return true
  if (/^San Salvador, El Salvador/i.test(t)) return true
  if (/^Ley Crecer Juntos para la Protecci/i.test(t) && t.length < 130 && /[a-z]/.test(t)) return true
  if (/^Ley Nacer con Cari/i.test(t) && t.length < 90) return true
  if (/^Ley Amor Convertido/i.test(t) && t.length < 90) return true
  if (/conCarino|otPEL LACT/i.test(t)) return true
  if (/^Atribuci[oó]n-NoComerci|^Attribuci[oó]n-NoComerci/i.test(t)) return true
  return false
}

const PIEZAS: { id: NormaFuente; archivo: string; label: string }[] = [
  {
    id: 'cj01',
    archivo: 'cj01-ley-ncc.md',
    label: 'Ley Nacer con Cariño',
  },
  {
    id: 'cj05',
    archivo: 'cj05-guia-lact.md',
    label: 'Guía Salas Lactancia',
  },
  {
    id: 'cj06',
    archivo: 'cj06-ley-amor.md',
    label: 'Ley Amor Convertido en Alimento',
  },
  {
    id: 'cj07',
    archivo: 'cj07-ley-cj.md',
    label: 'Ley Crecer Juntos',
  },
]

const cache = new Map<NormaFuente, CodigoNodo[]>()
const opts = { extraNoise: noiseCrecer }

async function loadUno(id: NormaFuente): Promise<CodigoNodo[]> {
  const hit = cache.get(id)
  if (hit) return hit
  const pieza = PIEZAS.find((p) => p.id === id)
  if (!pieza) return []
  const nodos = await parsearArchivo(pieza.archivo, pieza.id, pieza.label, opts)
  cache.set(id, nodos)
  return nodos
}

export async function loadCrecerJuntos(filtro: FuenteFiltro = 'todos'): Promise<CodigoNodo[]> {
  const ids =
    filtro === 'todos' ? PIEZAS.map((p) => p.id) : PIEZAS.filter((p) => p.id === filtro).map((p) => p.id)
  const partes = await Promise.all(ids.map(loadUno))
  return partes.flat()
}
