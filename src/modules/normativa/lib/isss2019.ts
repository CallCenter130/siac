import { leerMarkdown, conPortada } from './markdownNorma'
import {
  parseCodigoTrabajo,
  type CodigoNodo,
  type FuenteFiltro,
  type NormaFuente,
} from './parseCodigoTrabajo'

function noiseIsss(t: string): boolean {
  if (/ÍNDICE|INDICE/i.test(t) && t.length < 40) return true
  if (/^Ley del Seguro Social y sus Reglamentos$/i.test(t)) return true
  if (/_{5,}/.test(t)) return true
  if (/^\|.*\|$/.test(t) && /CAPITULO|Reglamento/i.test(t)) return true
  return false
}

/** Marcos normativos dentro de la compilación ISSS v.2019 (un identificador por instrumento). */
export const ISSS_PIEZAS: {
  id: NormaFuente
  label: string
  titulo: string
  /** Primera coincidencia tras la Ley (evita TOC). */
  start: RegExp
}[] = [
  {
    id: 'isssLey',
    label: 'Ley ISSS',
    titulo: 'Ley del Seguro Social',
    start: /^#{1,3}\s*LEY DEL SEGURO SOCIAL\b/gim,
  },
  {
    id: 'isssInterp',
    label: 'Interp. auténtica',
    titulo: 'Interpretación auténtica (D.L. 55)',
    start: /^#{1,3}\s*INTERPRETACI[OÓ]N AUT[EÉ]NTICA\b/gim,
  },
  {
    id: 'isssRegAplic',
    label: 'Reg. aplicación',
    titulo: 'Reglamento de aplicación del régimen del Seguro Social',
    start: /^#{1,3}\s*REGLAMENTO PARA LA APLICACI[OÓ]N DEL R[EÉ]GIMEN DEL SEGURO SOCIAL\b/gim,
  },
  {
    id: 'isssRegAfil',
    label: 'Reg. afiliación',
    titulo: 'Reglamento de afiliación, inspección y estadística',
    start: /^["“]?REGLAMENTO PARA LA AFILIACI[OÓ]N,\s*INSPECCI[OÓ]N Y ESTAD[IÍ]STICA/gim,
  },
  {
    id: 'isssRegIncap',
    label: 'Reg. incapacidades',
    titulo: 'Reglamento de evaluación de incapacidades por riesgo profesional',
    start: /^#{0,3}\s*\*{0,2}["“]?REGLAMENTO DE EVALUACI[OÓ]N DE INCAPACIDADES/gim,
  },
  {
    id: 'isssRegEleccion',
    label: 'Reg. elección CD',
    titulo: 'Reglamento de elección de representantes al Consejo Directivo',
    start: /^[\s*#-]*REGLAMENTO PARA LA ELECCI[OÓ]N DE REPRESENTANTES/gim,
  },
  {
    id: 'isssRegInvert',
    label: 'Reg. inversiones',
    titulo: 'Reglamento de inversiones de las reservas técnicas',
    start: /^[\s#]*REGLAMENTO DE INVERSIONES DE LAS RESERVAS/gim,
  },
  {
    id: 'isssNormasInvert',
    label: 'Normas comité inv.',
    titulo: 'Normas para la elección en el comité de inversiones',
    start: /^[\s#]*NORMAS PARA LA ELECCI[OÓ]N DEL REPRESENTANTE DE LOS PATRONOS/gim,
  },
  {
    id: 'isssRegIVM',
    label: 'Reg. IVM',
    titulo: 'Reglamento de aplicación de los seguros de invalidez, vejez y muerte',
    start: /^#{1,3}\s*REGLAMENTO DE APLICACI[OÓ]N DE LOS SEGUROS DE INVALIDEZ/gim,
  },
  {
    id: 'isssRegIndep',
    label: 'Reg. independientes',
    titulo: 'Régimen especial de salud — trabajadores independientes',
    start: /^#{1,3}\s*REGLAMENTO DE APLICACI[OÓ]N DEL R[EÉ]GIMEN ESPECIAL DE SALUD DEL SEGURO SOCIAL PARA LAS PERSONAS TRABAJADORAS INDEPENDIENTES/gim,
  },
  {
    id: 'isssRegExterior',
    label: 'Reg. exterior',
    titulo: 'Régimen especial de salud — salvadoreños en el exterior',
    start: /^#{1,3}\s*REGLAMENTO DE CREACI[OÓ]N Y APLICACI[OÓ]N DEL R[EÉ]GIMEN ESPECIAL.*EXTERIOR/gim,
  },
  {
    id: 'isssReg787',
    label: 'Reg. D.L. 787',
    titulo: 'Reglamento de aplicación del D.L. 787 (no pensionados SAP)',
    start: /^[\s#]*REGLAMENTO DE APLICACI[OÓ]N DEL DECRETO LEGISLATIVO N[°º.]?\s*787/gim,
  },
  {
    id: 'isssRegDomest',
    label: 'Reg. doméstico',
    titulo: 'Régimen especial de salud y maternidad — sector doméstico',
    start: /^[\s#]*REGLAMENTO DE CREACI[OÓ]N Y APLICACI[OÓ]N DEL R[EÉ]GIMEN ESPECIAL DE SALUD Y MATERNIDAD PARA LOS TRABAJADORES DEL SECTOR DOM[EÉ]STICO/gim,
  },
]

export const ISSS_FILTROS: { id: FuenteFiltro; label: string }[] = [
  { id: 'isss2019', label: 'ISSS (todos)' },
  ...ISSS_PIEZAS.map((p) => ({ id: p.id as FuenteFiltro, label: p.label })),
]

export function esFuenteIsss(fuente?: string): boolean {
  return Boolean(fuente && (fuente === 'isss2019' || fuente.startsWith('isss')))
}

const cache = new Map<string, CodigoNodo[]>()
const opts = { extraNoise: noiseIsss }

function primeraTras(raw: string, re: RegExp, minIndex: number): number {
  const flags = re.flags.includes('g') ? re.flags : `${re.flags}g`
  const rx = new RegExp(re.source, flags)
  let m: RegExpExecArray | null
  while ((m = rx.exec(raw))) {
    if (m.index >= minIndex) return m.index
  }
  return -1
}

function trozosDesdeCompilacion(raw: string): { id: NormaFuente; label: string; titulo: string; texto: string }[] {
  const leyIdx = primeraTras(raw, ISSS_PIEZAS[0].start, 0)
  const desde = leyIdx >= 0 ? leyIdx : 0

  const hits = ISSS_PIEZAS.map((p) => ({
    ...p,
    // Tras el inicio de la Ley: evita el índice/TOC al inicio del PDF.
    index: primeraTras(raw, p.start, p.id === 'isssLey' ? 0 : desde),
  })).filter((h) => h.index >= 0)

  hits.sort((a, b) => a.index - b.index)

  return hits.map((h, i) => {
    const end = i + 1 < hits.length ? hits[i + 1].index : raw.length
    return {
      id: h.id,
      label: h.label,
      titulo: h.titulo,
      texto: raw.slice(h.index, end).trim(),
    }
  })
}

async function loadUno(id: NormaFuente): Promise<CodigoNodo[]> {
  const hit = cache.get(id)
  if (hit) return hit

  const raw = await leerMarkdown('leyIsss2019.md')
  const trozos = trozosDesdeCompilacion(raw)
  const pieza = trozos.find((t) => t.id === id)
  if (!pieza || !pieza.texto) {
    cache.set(id, [])
    return []
  }

  const nodos = conPortada(
    parseCodigoTrabajo(pieza.texto, { idPrefix: id, ...opts }),
    id,
    pieza.titulo,
  )
  cache.set(id, nodos)
  return nodos
}

/**
 * Carga ISSS v.2019 por marco normativo.
 * - `isss2019` / `todos`: todos los instrumentos, cada nodo con su `fuente` identificadora.
 * - `isssLey`, `isssRegAplic`, …: un solo marco.
 */
export async function loadIsss2019(filtro: FuenteFiltro = 'isss2019'): Promise<CodigoNodo[]> {
  const clave = filtro === 'todos' ? 'isss2019' : filtro
  const hit = cache.get(`bundle:${clave}`)
  if (hit) return hit

  const ids =
    clave === 'isss2019'
      ? ISSS_PIEZAS.map((p) => p.id)
      : ISSS_PIEZAS.some((p) => p.id === clave)
        ? [clave as NormaFuente]
        : []

  if (!ids.length) return []

  const partes = await Promise.all(ids.map(loadUno))
  const nodos = partes.flat()
  cache.set(`bundle:${clave}`, nodos)
  return nodos
}
