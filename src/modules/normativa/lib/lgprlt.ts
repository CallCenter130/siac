import { parsearArchivo } from './markdownNorma'
import type { CodigoNodo, FuenteFiltro, NormaFuente } from './parseCodigoTrabajo'

function noiseLey(t: string): boolean {
  if (/^LICENCIADO VICTOR MANUEL/i.test(t)) return true
  if (/^LEY GENERAL DE PREVENCIÓN DE RIESGOS EN LOS LUGARES DE TRABAJO\.?$/i.test(t)) return true
  if (/^DL N/i.test(t)) return true
  return false
}

function noiseDec86(t: string): boolean {
  return /FUNES CARTAGENA|CENTENO NAJARRO/i.test(t)
}

const PIEZAS: {
  id: NormaFuente
  archivo: string
  label: string
  extraNoise?: (t: string) => boolean
}[] = [
  {
    id: 'lgprlt',
    archivo: 'lgprltLey.md',
    label: 'Ley Previsión',
    extraNoise: noiseLey,
  },
  {
    id: 'dec86',
    archivo: 'lgprltDec86.md',
    label: 'Reglamento Dec. 86',
    extraNoise: noiseDec86,
  },
  {
    id: 'dec89',
    archivo: 'lgprltDec89.md',
    label: 'Reglamento Dec. 89',
  },
]

const cache = new Map<NormaFuente, CodigoNodo[]>()

async function loadUno(id: NormaFuente): Promise<CodigoNodo[]> {
  const hit = cache.get(id)
  if (hit) return hit
  const pieza = PIEZAS.find((p) => p.id === id)
  if (!pieza) return []
  const nodos = await parsearArchivo(pieza.archivo, pieza.id, pieza.label, {
    extraNoise: pieza.extraNoise,
  })
  cache.set(id, nodos)
  return nodos
}

export async function loadLgprlt(filtro: FuenteFiltro = 'todos'): Promise<CodigoNodo[]> {
  const ids = filtro === 'todos' ? PIEZAS.map((p) => p.id) : PIEZAS.filter((p) => p.id === filtro).map((p) => p.id)
  const partes = await Promise.all(ids.map(loadUno))
  return partes.flat()
}
