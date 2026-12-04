/** Parsea leyes/reglamentos (markdown Asamblea / Diario Oficial) en bloques navegables. */

export type CodigoHeadingLevel = 1 | 2 | 3 | 4

/** Identificador de instrumento. Una norma nueva se agrega aquí, al catálogo y al corpus. */
export type NormaFuente =
  | 'codigo'
  | 'lpa'
  | 'lgprlt'
  | 'dec86'
  | 'dec89'
  | 'cj01'
  | 'cj05'
  | 'cj06'
  | 'cj07'
  | 'dl592'
  | 'dl593'
  | 'dl594'
  | 'lsc'
  | 'lem286'
  | 'lcam'
  | 'dl209'
  | 'constitucion'
  | 'lof682'
  | 'dl499'
  | 'inst012026'
  | 'insA032'
  | 'lisp'
  | 'dl761'
  | 'de11'
  | 'dl669'
  | 'isss2019'
  | 'isssLey'
  | 'isssInterp'
  | 'isssRegAplic'
  | 'isssRegAfil'
  | 'isssRegIncap'
  | 'isssRegEleccion'
  | 'isssRegInvert'
  | 'isssNormasInvert'
  | 'isssRegIVM'
  | 'isssRegIndep'
  | 'isssRegExterior'
  | 'isssReg787'
  | 'isssRegDomest'

export type FuenteFiltro = 'todos' | NormaFuente

export type CodigoNodo =
  | {
      kind: 'heading'
      id: string
      level: CodigoHeadingLevel
      label: string
      fuente?: NormaFuente
    }
  | { kind: 'article'; id: string; num: string; body: string; fuente?: NormaFuente }
  | { kind: 'prose'; id: string; body: string; fuente?: NormaFuente }

export type CodigoIndiceItem = {
  id: string
  level: CodigoHeadingLevel
  label: string
  fuente?: NormaFuente
}

export type ParseCodigoOptions = {
  idPrefix?: string
  extraNoise?: (cleaned: string) => boolean
}

const ROMAN_OR_ORD =
  '(?:PRELIMINAR|ÚNICO|UNICO|[IVXLCDM]+|PRIMERO|SEGUNDO|TERCERO|CUARTO|QUINTO|SEXTO|S[ÉE]PTIMO|OCTAVO|NOVENO|D[ÉE]CIMO)'
const SECCION_ORD =
  '(?:ÚNICA|UNICA|[IVXLCDM]+|PRIMERA|SEGUNDA|TERCERA|CUARTA|QUINTA|SEXTA|S[ÉE]PTIMA|OCTAVA|NOVENA|D[ÉE]CIMA)'

const STRUCT_CORE = [
  `LIBRO\\s+${ROMAN_OR_ORD}`,
  `T[IÍ]TULO\\s+${ROMAN_OR_ORD}`,
  `CAP[IÍ]TULO\\s+(?:ÚNICO|UNICO|[IVXLCDM]+)`,
  `SECCI[OÓ]N\\s+${SECCION_ORD}`,
  'DECRETO\\s+N',
  'ACUERDO\\s+N',
  'CÓDIGO DE TRABAJO',
  'LEY DE PROCEDIMIENTOS ADMINISTRATIVOS',
  'LEY GENERAL DE PREVENCI[OÓ]N',
  'LEY NACER CON CARI',
  'LEY CRECER JUNTOS',
  'LEY AMOR CONVERTIDO',
  'PROTOCOLOS DE ASISTENCIA',
  'REGLAMENTO\\s+(?:GENERAL|DE GESTI[OÓ]N|DE LA LEY)',
  'DISPOSICIONES\\s+(?:GENERALES|PRELIMINARES|FINALES|TRANSITORIAS|RELACIONADAS)',
  'CONSIDERANDO',
  'POR TANTO',
  'LEY DE SERVICIO CIVIL',
  'LEY ESPECIAL DE MIGRACI',
  'LEY REGULADORA DE LA PRESTACI',
  'LEY DE LA CARRERA ADMINISTRATIVA MUNICIPAL',
  'DISOLUCI[OÓ]N DEL ISDEM',
  'CONSTITUCI[OÓ]N',
  'LEY DE ORGANIZACI[OÓ]N Y FUNCIONES',
  'LEY DEL SEGURO SOCIAL',
  'REGLAMENTO\\s+PARA',
  'REGLAMENTO\\s+DE',
  'NORMAS PARA LA ELECCI',
].join('|')

const STRUCT_SPLIT = new RegExp(`(?=(?:${STRUCT_CORE})\\b)`, 'gi')
const STRUCT_START = new RegExp(`^(?:${STRUCT_CORE})\\b`, 'i')

const ART_RE =
  /^(?:Art(?:[íi]culo|\.)?)\s*(\d+(?:-[A-Za-z])?)\s*(?:\.-\s*|\.\s*|-\s+)(.*)$/i

function stripMarkup(raw: string): string {
  return raw
    .replace(/<!--[\s\S]*?-->/g, '\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/?sup>/gi, '')
}

function clean(line: string): string {
  return line
    .replace(/^\s*#+\s*/, '')
    .replace(/<\/?u>/gi, '')
    .replace(/\*\*/g, '')
    .replace(/^\s*/, '')
    .replace(/\s+/g, ' ')
    .trim()
}

function isNoise(raw: string, extra?: (cleaned: string) => boolean): boolean {
  const t = clean(raw)
  if (!t) return true
  if (/^ASAMBLEA LEGISLATIVA/i.test(t)) return true
  if (/Start of picture|End of picture/i.test(t)) return true
  if (/^MINISTERIO\s+DE\s+SALUD\.?$/i.test(t)) return true
  if (/ÍNDICE LEGISLATIVO/i.test(t)) return true
  if (/_{8,}/.test(t.replace(/\s/g, ''))) return true
  if (/^_{5,}/.test(t)) return true
  if (/^\d{1,3}$/.test(t)) return true
  if (/^ROM\s+\d/.test(t)) return true
  if (extra?.(t)) return true
  return false
}

function headingLevel(label: string): CodigoHeadingLevel {
  if (
    /^(LIBRO|DECRETO|ACUERDO|CÓDIGO DE TRABAJO|LEY DE PROCEDIMIENTOS|LEY GENERAL|LEY NACER|LEY CRECER|LEY AMOR|LEY DEL SEGURO|REGLAMENTO|PROTOCOLO|DISPOSICIONES|NORMAS PARA|GU[IÍ]A)/i.test(
      label
    )
  ) {
    return 1
  }
  if (/^T[IÍ]TULO/i.test(label)) return 2
  if (/^CAP[IÍ]TULO/i.test(label)) return 3
  if (/^SECCI[OÓ]N/i.test(label)) return 4
  return 1
}

function slug(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 72)
}

function articleId(num: string, prefix?: string): string {
  const base = `art-${num.toLowerCase()}`
  return prefix ? `${prefix}-${base}` : base
}

function splitStructural(text: string): string[] {
  const parts = text
    .split(STRUCT_SPLIT)
    .map((p) => p.trim())
    .filter(Boolean)
  return parts.length ? parts : [text]
}

/** «texto descriptivo CAPÍTULO II» → «CAPÍTULO II texto descriptivo». */
function mergeOrphanTitles(parts: string[]): string[] {
  const out: string[] = []
  for (let i = 0; i < parts.length; i++) {
    const p = parts[i]
    const next = parts[i + 1]
    if (next && /^CAP[IÍ]TULO\s+/i.test(next) && !STRUCT_START.test(p)) {
      out.push(`${next} ${p}`.replace(/\s+/g, ' ').trim())
      i += 1
      continue
    }
    out.push(p)
  }
  return out
}

export function foldQuery(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
}

export function parseCodigoTrabajo(raw: string, options: ParseCodigoOptions = {}): CodigoNodo[] {
  const { idPrefix, extraNoise } = options
  const nodes: CodigoNodo[] = []
  raw = stripMarkup(raw)
  const usedIds = new Set<string>()
  let currentArt: { num: string; parts: string[] } | null = null
  let currentProse: string[] = []
  let headingSeq = 0
  let proseSeq = 0

  function uniqueId(base: string): string {
    const rooted = idPrefix && !base.startsWith(`${idPrefix}-`) ? `${idPrefix}-${base}` : base
    let id = rooted || 'n'
    let n = 2
    while (usedIds.has(id)) {
      id = `${rooted}-${n}`
      n += 1
    }
    usedIds.add(id)
    return id
  }

  function flushArt() {
    if (!currentArt) return
    const body = currentArt.parts.join('\n').trim()
    nodes.push({
      kind: 'article',
      id: uniqueId(articleId(currentArt.num, idPrefix)),
      num: currentArt.num,
      body,
    })
    currentArt = null
  }

  function flushProse() {
    const body = currentProse.join('\n').trim()
    currentProse = []
    if (!body) return
    proseSeq += 1
    nodes.push({ kind: 'prose', id: uniqueId(`nota-${proseSeq}`), body })
  }

  function pushHeading(label: string) {
    const trimmed = label.replace(/:+\s*$/, '').replace(/\.-$/, '').trim()
    if (!trimmed) return
    flushArt()
    flushProse()
    headingSeq += 1
    nodes.push({
      kind: 'heading',
      id: uniqueId(`h-${headingSeq}-${slug(trimmed)}`),
      level: headingLevel(trimmed),
      label: trimmed,
    })
  }

  function lastHeading(): Extract<CodigoNodo, { kind: 'heading' }> | null {
    const last = nodes[nodes.length - 1]
    return last?.kind === 'heading' ? last : null
  }

  function appendHeadingTitle(piece: string): boolean {
    const last = lastHeading()
    if (!last) return false
    if (STRUCT_START.test(piece) || ART_RE.test(piece)) return false
    const corto = last.label.length < 48
    const continua =
      /^(DE |DEL |DE LA |DE LAS |DE LOS |CAUSALES |DISPOSICIONES |INDEMNIZACIÓN |INDEMNIZACION |MODO |OBJETO|COMPETENCIA|APLICACIÓN)/i.test(
        piece
      ) ||
      (/^[A-ZÁÉÍÓÚÑÜ0-9 ,.;()/-]{8,}$/.test(piece) && !/[a-z]/.test(piece)) ||
      (piece.length < 72 && piece.split(/\s+/).length <= 8 && /[a-z]/.test(piece))
    if (!corto || !continua) return false
    last.label = `${last.label} ${piece}`.replace(/\s+/g, ' ').trim()
    return true
  }

  function consumePiece(piece: string, fromHeading: boolean) {
    const art = piece.match(ART_RE)
    if (art) {
      flushArt()
      flushProse()
      currentArt = { num: art[1], parts: art[2] ? [art[2]] : [] }
      return
    }
    if (STRUCT_START.test(piece)) {
      pushHeading(piece)
      return
    }
    if (fromHeading && appendHeadingTitle(piece)) return
    if (currentArt) currentArt.parts.push(piece)
    else currentProse.push(piece)
  }

  for (const rawLine of raw.split(/\r?\n/)) {
    if (isNoise(rawLine, extraNoise)) continue
    const fromHeading = /^\s*#+\s/.test(rawLine)
    const line = clean(rawLine)
    if (!line) continue

    if (fromHeading) {
      for (const piece of mergeOrphanTitles(splitStructural(line))) {
        if (ART_RE.test(piece)) consumePiece(piece, false)
        else if (STRUCT_START.test(piece) || piece.length <= 160) pushHeading(piece)
        else consumePiece(piece, true)
      }
      continue
    }

    if (STRUCT_START.test(line) && line.length < 160) {
      for (const piece of mergeOrphanTitles(splitStructural(line))) {
        consumePiece(piece, true)
      }
      continue
    }

    consumePiece(line, false)
  }

  flushArt()
  flushProse()
  return nodes
}

export function tagFuente(nodos: CodigoNodo[], fuente: NormaFuente): CodigoNodo[] {
  return nodos.map((n) => ({ ...n, fuente }))
}

export function filtrarPorFuente(nodos: CodigoNodo[], filtro: FuenteFiltro): CodigoNodo[] {
  if (filtro === 'todos') return nodos
  if (filtro === 'isss2019') {
    return nodos.filter((n) => Boolean(n.fuente && String(n.fuente).startsWith('isss')))
  }
  return nodos.filter((n) => n.fuente === filtro)
}

export function etiquetaFuente(fuente?: NormaFuente): string {
  if (fuente === 'codigo') return 'Código'
  if (fuente === 'lpa') return 'LPA'
  if (fuente === 'lgprlt') return 'LGPRLT'
  if (fuente === 'dec86') return 'Dec. 86'
  if (fuente === 'dec89') return 'Dec. 89'
  if (fuente === 'cj01') return 'Ley NCC'
  if (fuente === 'cj05') return 'Guía Lact.'
  if (fuente === 'cj06') return 'Ley Amor'
  if (fuente === 'cj07') return 'Ley CJ'
  if (fuente === 'dl592') return 'D.L. 592'
  if (fuente === 'dl593') return 'D.L. 593'
  if (fuente === 'dl594') return 'D.L. 594'
  if (fuente === 'lsc') return 'LSC'
  if (fuente === 'lem286') return 'LEM 286'
  if (fuente === 'lcam') return 'LCAM'
  if (fuente === 'dl209') return 'D.L. 209'
  if (fuente === 'constitucion') return 'Constitución'
  if (fuente === 'lof682') return 'LOF D.L. 682'
  if (fuente === 'dl499') return 'LEQ25'
  if (fuente === 'inst012026') return 'Inst. 01/2026'
  if (fuente === 'insA032') return 'INS-A-032'
  if (fuente === 'lisp') return 'Ley Integral Pensiones'
  if (fuente === 'dl761') return 'D.L. 761'
  if (fuente === 'de11') return 'D.E. 11'
  if (fuente === 'dl669') return 'D.L. 669'
  if (fuente === 'isss2019') return 'ISSS'
  if (fuente === 'isssLey') return 'Ley ISSS'
  if (fuente === 'isssInterp') return 'Interp. auténtica'
  if (fuente === 'isssRegAplic') return 'Reg. aplicación'
  if (fuente === 'isssRegAfil') return 'Reg. afiliación'
  if (fuente === 'isssRegIncap') return 'Reg. incapacidades'
  if (fuente === 'isssRegEleccion') return 'Reg. elección CD'
  if (fuente === 'isssRegInvert') return 'Reg. inversiones'
  if (fuente === 'isssNormasInvert') return 'Normas comité inv.'
  if (fuente === 'isssRegIVM') return 'Reg. IVM'
  if (fuente === 'isssRegIndep') return 'Reg. independientes'
  if (fuente === 'isssRegExterior') return 'Reg. exterior'
  if (fuente === 'isssReg787') return 'Reg. D.L. 787'
  if (fuente === 'isssRegDomest') return 'Reg. doméstico'
  return ''
}

export const LPA_FILTROS: { id: FuenteFiltro; label: string }[] = [
  { id: 'lpa', label: 'LPA' },
]

export const LGPRLT_FILTROS: { id: FuenteFiltro; label: string }[] = [
  { id: 'todos', label: 'Todos' },
  { id: 'lgprlt', label: 'LGPRLT' },
  { id: 'dec86', label: 'Dec. 86' },
  { id: 'dec89', label: 'Dec. 89' },
]

export const CRECER_FILTROS: { id: FuenteFiltro; label: string }[] = [
  { id: 'todos', label: 'Todos' },
  { id: 'cj01', label: 'Ley NCC' },
  { id: 'cj05', label: 'Guía Lact.' },
  { id: 'cj06', label: 'Ley Amor' },
  { id: 'cj07', label: 'Ley CJ' },
]

/** Viñetas del tab Buscador: se alargan solas al registrar una fuente en CATALOGO_NORMATIVA. */
export const FILTROS_BUSCADOR: { id: FuenteFiltro; label: string }[] = [
  { id: 'todos', label: 'Todos' },
  { id: 'codigo', label: 'Código' },
  { id: 'lpa', label: 'LPA' },
  { id: 'lgprlt', label: 'LGPRLT' },
  { id: 'dec86', label: 'Dec. 86' },
  { id: 'dec89', label: 'Dec. 89' },
  { id: 'cj01', label: 'Ley NCC' },
  { id: 'cj05', label: 'Guía Lact.' },
  { id: 'cj06', label: 'Ley Amor' },
  { id: 'cj07', label: 'Ley CJ' },
  { id: 'dl592', label: 'D.L. 592' },
  { id: 'dl593', label: 'D.L. 593' },
  { id: 'dl594', label: 'D.L. 594' },
  { id: 'lsc', label: 'LSC' },
  { id: 'lem286', label: 'LEM 286' },
  { id: 'lcam', label: 'LCAM' },
  { id: 'dl209', label: 'D.L. 209' },
  { id: 'constitucion', label: 'Constitución' },
  { id: 'lof682', label: 'LOF D.L. 682' },
  { id: 'dl499', label: 'LEQ25' },
  { id: 'inst012026', label: 'Inst. 01/2026' },
  { id: 'insA032', label: 'INS-A-032' },
  { id: 'lisp', label: 'Ley Integral Pensiones' },
  { id: 'dl761', label: 'D.L. 761' },
  { id: 'de11', label: 'D.E. 11' },
  { id: 'dl669', label: 'D.L. 669' },
  { id: 'isss2019', label: 'ISSS (todos)' },
  { id: 'isssLey', label: 'Ley ISSS' },
  { id: 'isssInterp', label: 'Interp. auténtica' },
  { id: 'isssRegAplic', label: 'Reg. aplicación' },
  { id: 'isssRegAfil', label: 'Reg. afiliación' },
  { id: 'isssRegIncap', label: 'Reg. incapacidades' },
  { id: 'isssRegEleccion', label: 'Reg. elección CD' },
  { id: 'isssRegInvert', label: 'Reg. inversiones' },
  { id: 'isssNormasInvert', label: 'Normas comité inv.' },
  { id: 'isssRegIVM', label: 'Reg. IVM' },
  { id: 'isssRegIndep', label: 'Reg. independientes' },
  { id: 'isssRegExterior', label: 'Reg. exterior' },
  { id: 'isssReg787', label: 'Reg. D.L. 787' },
  { id: 'isssRegDomest', label: 'Reg. doméstico' },
]

export function indiceDesdeNodos(nodos: CodigoNodo[]): CodigoIndiceItem[] {
  return nodos
    .filter((n): n is Extract<CodigoNodo, { kind: 'heading' }> => n.kind === 'heading')
    .map((n) => ({ id: n.id, level: n.level, label: n.label, fuente: n.fuente }))
}

export function articulosDesdeNodos(
  nodos: CodigoNodo[]
): Extract<CodigoNodo, { kind: 'article' }>[] {
  return nodos.filter((n): n is Extract<CodigoNodo, { kind: 'article' }> => n.kind === 'article')
}

export function normalizarConsulta(query: string): string {
  return foldQuery(query).replace(/\s+/g, ' ').trim()
}

export function recorteCoincidencia(body: string, query: string, max = 220): string {
  const q = normalizarConsulta(query)
  const hay = foldQuery(body).replace(/\s+/g, ' ')
  const plano = body.replace(/\s+/g, ' ').trim()
  if (!q) return plano.slice(0, max) + (plano.length > max ? '…' : '')
  const i = hay.indexOf(q)
  if (i < 0) return plano.slice(0, max) + (plano.length > max ? '…' : '')
  const start = Math.max(0, i - 40)
  const end = Math.min(plano.length, i + q.length + 120)
  return `${start > 0 ? '…' : ''}${plano.slice(start, end)}${end < plano.length ? '…' : ''}`
}

export function buscarEnCodigo(
  nodos: CodigoNodo[],
  query: string
): Extract<CodigoNodo, { kind: 'article' }>[] {
  const q = normalizarConsulta(query)
  if (!q) return []
  const artDirecto = q.match(/^(?:art(?:iculo|\.)?\s*)?(\d+(?:-[a-z])?)$/i)
  const arts = articulosDesdeNodos(nodos)
  if (artDirecto) {
    const num = artDirecto[1].toLowerCase()
    const exactos = arts.filter((a) => a.num.toLowerCase() === num)
    if (exactos.length) return exactos
  }
  return arts.filter((a) => {
    const hay = foldQuery(`art. ${a.num} ${a.body}`).replace(/\s+/g, ' ')
    return hay.includes(q)
  })
}

export type HallazgoNormativa = {
  id: string
  fuente?: NormaFuente
  num?: string
  titulo: string
  body: string
}

/** Palabra o frase (oración) en artículos y títulos. Una norma futura entra al sumarse al corpus. */
export function buscarEnNormativa(nodos: CodigoNodo[], query: string): HallazgoNormativa[] {
  const q = normalizarConsulta(query)
  if (!q) return []
  const artDirecto = q.match(/^(?:art(?:iculo|\.)?\s*)?(\d+(?:-[a-z])?)$/i)
  const hallados: HallazgoNormativa[] = []
  const seen = new Set<string>()

  function push(h: HallazgoNormativa) {
    if (seen.has(h.id)) return
    seen.add(h.id)
    hallados.push(h)
  }

  if (artDirecto) {
    const num = artDirecto[1].toLowerCase()
    for (const a of articulosDesdeNodos(nodos)) {
      if (a.num.toLowerCase() === num) {
        push({ id: a.id, fuente: a.fuente, num: a.num, titulo: `Art. ${a.num}`, body: a.body })
      }
    }
    if (hallados.length) return hallados
  }

  let ultimoTitulo = ''
  for (const n of nodos) {
    if (n.kind === 'heading') {
      ultimoTitulo = n.label
      const hay = foldQuery(n.label).replace(/\s+/g, ' ')
      if (hay.includes(q)) {
        push({
          id: n.id,
          fuente: n.fuente,
          titulo: n.label,
          body: n.label,
        })
      }
      continue
    }
    if (n.kind === 'prose') {
      const cuerpo = n.body ?? ''
      const hay = foldQuery(`${cuerpo} ${ultimoTitulo}`).replace(/\s+/g, ' ')
      if (hay.includes(q)) {
        push({
          id: n.id,
          fuente: n.fuente,
          titulo: ultimoTitulo || 'Texto',
          body: cuerpo,
        })
      }
      continue
    }
    if (n.kind !== 'article') continue
    const cuerpo = n.body ?? ''
    const hay = foldQuery(`art. ${n.num} ${cuerpo} ${ultimoTitulo}`).replace(/\s+/g, ' ')
    if (hay.includes(q)) {
      push({
        id: n.id,
        fuente: n.fuente,
        num: n.num,
        titulo: `Art. ${n.num}`,
        body: cuerpo,
      })
    }
  }
  return hallados
}
