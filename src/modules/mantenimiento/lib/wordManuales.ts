import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
  Header,
  HeadingLevel,
  ImageRun,
  Packer,
  PageNumber,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from 'docx'
import type { PdfEmisorFicha } from '@/modules/presencial/lib/pdfPlantillaMtps'
import { resolverImagenManual } from './manualesImagenes'

const NAVY = '0B1F3A'
const GOLD = 'C89D28'
const SLATE = '1E293B'
const MUTED = '475569'
const LINE = 'CBD5E1'
const MIST = 'F1F5FA'
const ZEBRA = 'F4F7FB'

type LoadedBinaryImage = {
  bytes: Uint8Array
  type: 'jpg' | 'png'
  widthPx: number
  heightPx: number
}

function extraerMetadataManual(markdown: string): { version: string; fecha: string } {
  const vMatch = markdown.match(/\*\*Versión:\*\*\s*([^\n|]+)/i)
  const fMatch = markdown.match(/\*\*(?:Última actualización|Fecha):\*\*\s*([^\n|]+)/i)
  const hoy = new Date().toISOString().slice(0, 10)
  return {
    version: vMatch?.[1]?.trim() || 'Vigente',
    fecha: fMatch?.[1]?.trim() || hoy,
  }
}

function stripLinksOnly(text: string): string {
  return text
    .replace(/!\[([^\]]*)\]\([^)]+\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
}

function parseInlineRuns(
  rawText: string,
  opts?: { size?: number; color?: string; baseBold?: boolean; baseItalics?: boolean },
): TextRun[] {
  const clean = stripLinksOnly(rawText)
  const size = opts?.size ?? 21
  const color = opts?.color ?? SLATE
  const runs: TextRun[] = []
  const tokenRegex = /(\*\*[^*]+\*\*|\*[^*\n]+\*|`[^`]+`)/g
  let lastIdx = 0
  let match: RegExpExecArray | null

  while ((match = tokenRegex.exec(clean)) !== null) {
    if (match.index > lastIdx) {
      runs.push(
        new TextRun({
          text: clean.slice(lastIdx, match.index),
          size,
          color,
          bold: opts?.baseBold,
          italics: opts?.baseItalics,
          font: 'Calibri',
        }),
      )
    }
    const token = match[0]
    if (token.startsWith('**') && token.endsWith('**')) {
      runs.push(
        new TextRun({
          text: token.slice(2, -2),
          size,
          color,
          bold: true,
          italics: opts?.baseItalics,
          font: 'Calibri',
        }),
      )
    } else if (token.startsWith('*') && token.endsWith('*')) {
      runs.push(
        new TextRun({
          text: token.slice(1, -1),
          size,
          color,
          bold: opts?.baseBold,
          italics: true,
          font: 'Calibri',
        }),
      )
    } else if (token.startsWith('`') && token.endsWith('`')) {
      runs.push(
        new TextRun({
          text: token.slice(1, -1),
          size: Math.max(17, size - 2),
          color: NAVY,
          bold: opts?.baseBold,
          font: 'Consolas',
          shading: { type: ShadingType.CLEAR, color: 'auto', fill: MIST },
        }),
      )
    }
    lastIdx = match.index + token.length
  }

  if (lastIdx < clean.length) {
    runs.push(
      new TextRun({
        text: clean.slice(lastIdx),
        size,
        color,
        bold: opts?.baseBold,
        italics: opts?.baseItalics,
        font: 'Calibri',
      }),
    )
  }

  return runs.length
    ? runs
    : [new TextRun({ text: ' ', size, color, font: 'Calibri' })]
}

async function cargarImagenWord(url: string): Promise<LoadedBinaryImage | null> {
  try {
    const abs =
      url.startsWith('http') || url.startsWith('data:')
        ? url
        : new URL(url, window.location.origin).href
    const res = await fetch(abs)
    if (!res.ok) return null
    const blob = await res.blob()
    const mime = blob.type.toLowerCase()

    const dataUrl = await new Promise<string | null>((resolve) => {
      const reader = new FileReader()
      reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : null)
      reader.onerror = () => resolve(null)
      reader.readAsDataURL(blob)
    })
    if (!dataUrl) return null

    const dims = await new Promise<{ w: number; h: number } | null>((resolve) => {
      const img = new Image()
      img.onload = () => resolve({ w: img.naturalWidth || 1600, h: img.naturalHeight || 900 })
      img.onerror = () => resolve(null)
      img.src = dataUrl
    })
    const natW = dims?.w || 1600
    const natH = dims?.h || 900

    let finalBlob = blob
    let imgType: 'jpg' | 'png' = mime.includes('png') ? 'png' : 'jpg'

    if (!mime.includes('jpeg') && !mime.includes('jpg') && !mime.includes('png')) {
      const img = new Image()
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve()
        img.onerror = () => reject(new Error('No se pudo leer imagen'))
        img.src = dataUrl
      })
      const canvas = document.createElement('canvas')
      canvas.width = natW
      canvas.height = natH
      const g = canvas.getContext('2d')
      if (!g) return null
      g.drawImage(img, 0, 0)
      const converted = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((b) => resolve(b), 'image/png'),
      )
      if (!converted) return null
      finalBlob = converted
      imgType = 'png'
    }

    const buf = await finalBlob.arrayBuffer()
    const maxDrawW = 580
    const ratio = natH > 0 ? natW / natH : 16 / 9
    const widthPx = maxDrawW
    const heightPx = Math.round(maxDrawW / ratio)

    return {
      bytes: new Uint8Array(buf),
      type: imgType,
      widthPx,
      heightPx,
    }
  } catch {
    return null
  }
}

function isTableSep(line: string): boolean {
  return /^\s*\|?(\s*:?-+:?\s*\|)+\s*:?-+:?\s*\|?\s*$/.test(line)
}

function splitRow(line: string): string[] {
  let s = line.trim()
  if (s.startsWith('|')) s = s.slice(1)
  if (s.endsWith('|')) s = s.slice(0, -1)
  return s.split('|').map((c) => c.trim())
}

function buildTable(header: string[], rows: string[][]): Table {
  const cols = Math.max(1, header.length)
  const cellBorders = {
    top: { style: BorderStyle.SINGLE, size: 4, color: LINE },
    bottom: { style: BorderStyle.SINGLE, size: 4, color: LINE },
    left: { style: BorderStyle.SINGLE, size: 4, color: LINE },
    right: { style: BorderStyle.SINGLE, size: 4, color: LINE },
  }

  const headerRow = new TableRow({
    tableHeader: true,
    cantSplit: true,
    children: Array.from({ length: cols }, (_, ci) =>
      new TableCell({
        shading: { type: ShadingType.CLEAR, color: 'auto', fill: NAVY },
        borders: cellBorders,
        margins: { top: 80, bottom: 80, left: 110, right: 110 },
        children: [
          new Paragraph({
            children: parseInlineRuns(header[ci] || ' ', {
              size: 18,
              color: 'FFFFFF',
              baseBold: true,
            }),
            spacing: { before: 20, after: 20 },
          }),
        ],
      }),
    ),
  })

  const dataRows = rows.map(
    (row, ri) =>
      new TableRow({
        cantSplit: true,
        children: Array.from({ length: cols }, (_, ci) =>
          new TableCell({
            shading:
              ri % 2 === 1
                ? { type: ShadingType.CLEAR, color: 'auto', fill: ZEBRA }
                : undefined,
            borders: cellBorders,
            margins: { top: 70, bottom: 70, left: 110, right: 110 },
            children: [
              new Paragraph({
                children: parseInlineRuns(row[ci] || '—', {
                  size: 18,
                  color: SLATE,
                }),
                spacing: { before: 15, after: 15 },
              }),
            ],
          }),
        ),
      }),
  )

  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [headerRow, ...dataRows],
  })
}

function nombreArchivoWord(docId: string, title: string): string {
  if (docId.includes('13-SUPERVISION')) return 'MTPS-SIAC-Manual-Supervisor-General.docx'
  if (docId.includes('26-SUPERVISION-OPERACION-CC-DETALLE')) {
    return 'MTPS-SIAC-Manual-Detallado-Modulos-Supervision-CC.docx'
  }
  const slug = title
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .replace(/[^A-Za-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
  return `MTPS-SIAC-${slug || 'Manual'}.docx`
}

export async function descargarManualWord(opts: {
  docId: string
  title: string
  source: string
  emisor?: PdfEmisorFicha
}): Promise<void> {
  const metaDoc = extraerMetadataManual(opts.source)
  const codigo = opts.docId.includes('26-') ? 'MTPS-CC-SUP-26' : 'MTPS-SIAC-MAN'
  const blocks: (Paragraph | Table)[] = []

  // Portada compacta / Encabezado institucional editable
  blocks.push(
    new Paragraph({
      children: [
        new TextRun({
          text: 'MINISTERIO DE TRABAJO Y PREVISIÓN SOCIAL · SIAC',
          bold: true,
          size: 18,
          color: GOLD,
          font: 'Calibri',
        }),
      ],
      spacing: { after: 60 },
    }),
    new Paragraph({
      heading: HeadingLevel.HEADING_1,
      children: [
        new TextRun({
          text: opts.title,
          bold: true,
          size: 32,
          color: NAVY,
          font: 'Calibri',
        }),
      ],
      border: {
        bottom: { style: BorderStyle.SINGLE, size: 14, color: GOLD },
      },
      spacing: { after: 140 },
    }),
  )

  blocks.push(
    buildTable(
      ['Código', 'Versión', 'Unidad responsable', 'Fecha'],
      [[codigo, metaDoc.version, 'Supervisión SIAC · Call Center 130', metaDoc.fecha]],
    ),
    new Paragraph({ text: '', spacing: { after: 120 } }),
  )

  if (opts.emisor) {
    blocks.push(
      new Paragraph({
        children: [
          new TextRun({
            text: `Generado por: ${opts.emisor.agenteNombre} · ${opts.emisor.sedeNombre}`,
            size: 18,
            color: MUTED,
            italics: true,
            font: 'Calibri',
          }),
        ],
        spacing: { after: 160 },
      }),
    )
  }

  const lines = opts.source.replace(/\r\n/g, '\n').split('\n')
  let i = 0
  let skippedFirstH1 = false

  while (i < lines.length) {
    const line = lines[i]
    const trimmed = line.trim()

    if (!trimmed) {
      i++
      continue
    }

    if (!skippedFirstH1 && /^#\s+/.test(trimmed)) {
      skippedFirstH1 = true
      i++
      continue
    }

    // Separador horizontal
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      blocks.push(
        new Paragraph({
          text: '',
          border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: LINE } },
          spacing: { before: 80, after: 140 },
        }),
      )
      i++
      continue
    }

    // Imagen en línea independiente ![alt](href)
    const imgMatch = trimmed.match(/^!\[([^\]]*)\]\(([^)]+)\)$/)
    if (imgMatch) {
      const alt = imgMatch[1].trim()
      const href = imgMatch[2].trim()
      const semantic = resolverImagenManual(href)
      if (semantic) {
        const loaded = await cargarImagenWord(semantic.url)
        if (loaded) {
          blocks.push(
            new Paragraph({
              alignment: AlignmentType.CENTER,
              spacing: { before: 140, after: 60 },
              children: [
                new ImageRun({
                  data: loaded.bytes,
                  type: loaded.type,
                  transformation: {
                    width: loaded.widthPx,
                    height: loaded.heightPx,
                  },
                }),
              ],
            }),
            new Paragraph({
              alignment: AlignmentType.CENTER,
              spacing: { after: 180 },
              children: [
                new TextRun({
                  text: alt || semantic.titulo,
                  italics: true,
                  size: 18,
                  color: MUTED,
                  font: 'Calibri',
                }),
              ],
            }),
          )
        }
      }
      i++
      continue
    }

    // Encabezados ##, ###, ####
    const hMatch = trimmed.match(/^(#{1,4})\s+(.+)$/)
    if (hMatch) {
      const level = hMatch[1].length
      const headingText = stripLinksOnly(hMatch[2].trim()).replace(/\*\*/g, '')
      const headingMap: Record<number, (typeof HeadingLevel)[keyof typeof HeadingLevel]> = {
        1: HeadingLevel.HEADING_1,
        2: HeadingLevel.HEADING_2,
        3: HeadingLevel.HEADING_3,
        4: HeadingLevel.HEADING_4,
      }
      const sizeMap: Record<number, number> = { 1: 28, 2: 26, 3: 23, 4: 21 }
      blocks.push(
        new Paragraph({
          heading: headingMap[level] ?? HeadingLevel.HEADING_3,
          keepNext: true,
          border:
            level === 2
              ? { bottom: { style: BorderStyle.SINGLE, size: 8, color: GOLD } }
              : undefined,
          spacing: { before: level === 2 ? 240 : 180, after: 100 },
          children: [
            new TextRun({
              text: headingText,
              bold: true,
              size: sizeMap[level] ?? 22,
              color: NAVY,
              font: 'Calibri',
            }),
          ],
        }),
      )
      i++
      continue
    }

    // Bloques de código ```
    if (trimmed.startsWith('```')) {
      const codeBuf: string[] = []
      i++
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeBuf.push(lines[i])
        i++
      }
      if (i < lines.length) i++
      blocks.push(
        new Paragraph({
          shading: { type: ShadingType.CLEAR, color: 'auto', fill: MIST },
          border: {
            left: { style: BorderStyle.SINGLE, size: 12, color: LINE },
          },
          spacing: { before: 80, after: 120 },
          indent: { left: 200, right: 200 },
          children: [
            new TextRun({
              text: codeBuf.join('\n') || ' ',
              size: 18,
              color: SLATE,
              font: 'Consolas',
            }),
          ],
        }),
      )
      continue
    }

    // Tablas Markdown
    if (line.includes('|') && i + 1 < lines.length && isTableSep(lines[i + 1])) {
      const header = splitRow(line)
      let j = i + 2
      const rows: string[][] = []
      while (j < lines.length && lines[j].includes('|') && !isTableSep(lines[j]) && lines[j].trim() !== '') {
        rows.push(splitRow(lines[j]))
        j++
      }
      blocks.push(buildTable(header, rows), new Paragraph({ text: '', spacing: { after: 100 } }))
      i = j
      continue
    }

    // Blockquotes >
    if (trimmed.startsWith('>')) {
      const qBuf: string[] = []
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        qBuf.push(lines[i].trim().replace(/^>\s?/, ''))
        i++
      }
      blocks.push(
        new Paragraph({
          shading: { type: ShadingType.CLEAR, color: 'auto', fill: MIST },
          border: {
            left: { style: BorderStyle.SINGLE, size: 18, color: GOLD },
          },
          indent: { left: 220, right: 160 },
          spacing: { before: 90, after: 130 },
          children: parseInlineRuns(qBuf.join(' '), { size: 20, color: NAVY }),
        }),
      )
      continue
    }

    // Listas - / * / 1.
    if (/^\s*(?:[-*+]|\d+\.)\s+/.test(line)) {
      while (i < lines.length && /^\s*(?:[-*+]|\d+\.)\s+/.test(lines[i])) {
        const rawItem = lines[i]
        const indentSpaces = rawItem.match(/^(\s*)/)?.[1].length ?? 0
        const level = Math.min(2, Math.floor(indentSpaces / 2))
        const numMatch = rawItem.match(/^\s*(\d+\.)\s+(.*)$/)
        if (numMatch) {
          blocks.push(
            new Paragraph({
              indent: { left: 360 + level * 260, hanging: 240 },
              spacing: { after: 70 },
              children: [
                new TextRun({
                  text: `${numMatch[1]} `,
                  bold: true,
                  size: 21,
                  color: NAVY,
                  font: 'Calibri',
                }),
                ...parseInlineRuns(numMatch[2], { size: 21, color: SLATE }),
              ],
            }),
          )
        } else {
          const itemText = rawItem.replace(/^\s*[-*+]\s+/, '')
          blocks.push(
            new Paragraph({
              bullet: { level },
              spacing: { after: 70 },
              children: parseInlineRuns(itemText, { size: 21, color: SLATE }),
            }),
          )
        }
        i++
      }
      blocks.push(new Paragraph({ text: '', spacing: { after: 40 } }))
      continue
    }

    // Párrafo normal
    const pBuf = [trimmed]
    i++
    while (
      i < lines.length &&
      lines[i].trim() !== '' &&
      !/^#{1,4}\s+/.test(lines[i].trim()) &&
      !lines[i].trim().startsWith('```') &&
      !lines[i].trim().startsWith('>') &&
      !/^\s*(?:[-*+]|\d+\.)\s+/.test(lines[i]) &&
      !(lines[i].includes('|') && i + 1 < lines.length && isTableSep(lines[i + 1])) &&
      !/^!\[[^\]]*\]\([^)]+\)$/.test(lines[i].trim()) &&
      !/^(-{3,}|\*{3,}|_{3,})$/.test(lines[i].trim())
    ) {
      pBuf.push(lines[i].trim())
      i++
    }
    const joinedP = pBuf.join(' ').trim()
    if (joinedP) {
      blocks.push(
        new Paragraph({
          spacing: { after: 120 },
          children: parseInlineRuns(joinedP, { size: 21, color: SLATE }),
        }),
      )
    }
  }

  const wordDoc = new Document({
    title: opts.title,
    creator: 'SIAC · Ministerio de Trabajo y Previsión Social',
    description: 'Manual de usuario editable generado desde SIAC',
    sections: [
      {
        properties: {
          page: {
            margin: { top: 1134, right: 1134, bottom: 1134, left: 1134 },
          },
        },
        headers: {
          default: new Header({
            children: [
              new Paragraph({
                alignment: AlignmentType.RIGHT,
                children: [
                  new TextRun({
                    text: `MTPS · SIAC — ${opts.title}`,
                    size: 16,
                    color: MUTED,
                    font: 'Calibri',
                  }),
                ],
              }),
            ],
          }),
        },
        footers: {
          default: new Footer({
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new TextRun({
                    text: 'Ministerio de Trabajo y Previsión Social · www.mtps.gob.sv   |   Página ',
                    size: 16,
                    color: MUTED,
                    font: 'Calibri',
                  }),
                  new TextRun({
                    children: [PageNumber.CURRENT],
                    size: 16,
                    color: MUTED,
                    font: 'Calibri',
                  }),
                  new TextRun({
                    text: ' de ',
                    size: 16,
                    color: MUTED,
                    font: 'Calibri',
                  }),
                  new TextRun({
                    children: [PageNumber.TOTAL_PAGES],
                    size: 16,
                    color: MUTED,
                    font: 'Calibri',
                  }),
                ],
              }),
            ],
          }),
        },
        children: blocks,
      },
    ],
  })

  const blob = await Packer.toBlob(wordDoc)
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = nombreArchivoWord(opts.docId, opts.title)
  a.click()
  URL.revokeObjectURL(url)
}
