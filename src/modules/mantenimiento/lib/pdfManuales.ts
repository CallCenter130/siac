import { fetchDocumentoCms, resolverPlantillaInforme } from '@/core'
import {
  agregarPaginaPlantilla,
  crearPdfConPlantilla,
  dibujarLineaAcento,
  type PdfEmisorFicha,
  type PdfPageContext,
} from '@/modules/presencial/lib/pdfPlantillaMtps'
import type { DocumentoPlantilla } from '@/types/documento'
import { resolverImagenManual } from './manualesImagenes'

const PLANTILLA_MANUAL_DEFAULT: DocumentoPlantilla = {
  plantillaId: 'manual-siac-default',
  nombre: 'Plantilla Institucional MTPS Manuales',
  codigo: 'MTPS-SIAC-MAN',
  versionLabel: 'Vigente',
  unidadResponsable: 'SIAC / Supervisión',
  orientacionDefault: 'portrait',
  direccion: '',
  telefono: '',
  correo: '',
  sitioWeb: 'www.mtps.gob.sv',
  eslogan: 'Ministerio de Trabajo y Previsión Social · SIAC',
  redesHandle: '',
  fondoUrl: '',
  escudoUrl: '/brand/logo-mtps-completo.webp',
  marcaAguaUrl: '',
  colorPrimario: '#0B1F3A',
  colorAcento: '#C89D28',
  notasInternas: '',
  activo: true,
}

type ImageLoaded = {
  dataUrl: string
  format: 'JPEG' | 'PNG'
  w: number
  h: number
}

function limpiarTextoInline(raw: string): string {
  return raw
    .replace(/!\[([^\]]*)\]\([^)]+\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*\n]+)\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\s+/g, ' ')
    .trim()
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

async function cargarImagenParaPdf(url: string): Promise<ImageLoaded | null> {
  try {
    const abs =
      url.startsWith('http') || url.startsWith('data:')
        ? url
        : new URL(url, window.location.origin).href
    const res = await fetch(abs)
    if (!res.ok) return null
    const blob = await res.blob()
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
    if (!dims) return null

    const isJpeg = dataUrl.includes('image/jpeg') || dataUrl.includes('image/jpg')
    if (!isJpeg && !dataUrl.includes('image/png')) {
      const img = new Image()
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve()
        img.onerror = () => reject(new Error('img error'))
        img.src = dataUrl
      })
      const canvas = document.createElement('canvas')
      canvas.width = dims.w
      canvas.height = dims.h
      const g = canvas.getContext('2d')
      if (!g) return null
      g.drawImage(img, 0, 0)
      return {
        dataUrl: canvas.toDataURL('image/png'),
        format: 'PNG',
        w: dims.w,
        h: dims.h,
      }
    }

    return {
      dataUrl,
      format: isJpeg ? 'JPEG' : 'PNG',
      w: dims.w,
      h: dims.h,
    }
  } catch {
    return null
  }
}

async function ensureSpace(ctx: PdfPageContext, state: { y: number }, neededMm: number): Promise<void> {
  if (state.y + neededMm <= ctx.contentBottom) return
  await agregarPaginaPlantilla(ctx)
  state.y = ctx.contentTop
}

function isTableSep(line: string): boolean {
  return /^\s*\|?(\s*:?-+:?\s*\|)+\s*:?-+:?\s*\|?\s*$/.test(line)
}

function splitRow(line: string): string[] {
  let s = line.trim()
  if (s.startsWith('|')) s = s.slice(1)
  if (s.endsWith('|')) s = s.slice(0, -1)
  return s.split('|').map((c) => limpiarTextoInline(c))
}

function calcularAnchosColumnas(cols: number, header: string[], rows: string[][], totalW: number): number[] {
  const weights = Array.from({ length: cols }, (_, ci) => {
    const hLen = (header[ci] || '').length
    const maxRowLen = rows.slice(0, 12).reduce((mx, r) => Math.max(mx, (r[ci] || '').length), 0)
    const raw = Math.max(8, Math.min(48, Math.round((hLen * 1.15 + maxRowLen * 0.85) / 2)))
    return raw
  })
  const sum = weights.reduce((a, b) => a + b, 0) || cols
  return weights.map((w) => (w / sum) * totalW)
}

async function renderTablaPdf(
  ctx: PdfPageContext,
  state: { y: number },
  header: string[],
  rows: string[][],
): Promise<void> {
  const { doc, marginX, pageW } = ctx
  const usableW = pageW - marginX * 2
  const cols = Math.max(1, header.length)
  const colWidths = calcularAnchosColumnas(cols, header, rows, usableW)
  const padX = 2
  const lineH = 3.8

  const drawHeader = async () => {
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(8)
    const headerLines = header.map((cell, ci) =>
      doc.splitTextToSize(cell || ' ', Math.max(8, colWidths[ci] - padX * 2)) as string[],
    )
    const maxLines = Math.max(1, ...headerLines.map((l) => l.length))
    const rowH = maxLines * lineH + 3.2
    await ensureSpace(ctx, state, rowH + 6)

    doc.setFillColor(11, 31, 58)
    doc.rect(marginX, state.y, usableW, rowH, 'F')
    doc.setTextColor(255, 255, 255)
    let x = marginX
    for (let ci = 0; ci < cols; ci++) {
      headerLines[ci].forEach((ln, li) => {
        doc.text(ln, x + padX, state.y + 3.8 + li * lineH)
      })
      x += colWidths[ci]
    }
    state.y += rowH
  }

  await drawHeader()

  for (let ri = 0; ri < rows.length; ri++) {
    const row = rows[ri]
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(8)
    const cellLines = Array.from({ length: cols }, (_, ci) =>
      doc.splitTextToSize(row[ci] || '—', Math.max(8, colWidths[ci] - padX * 2)) as string[],
    )
    const maxLines = Math.max(1, ...cellLines.map((l) => l.length))
    const rowH = maxLines * lineH + 2.8

    if (state.y + rowH > ctx.contentBottom) {
      await agregarPaginaPlantilla(ctx)
      state.y = ctx.contentTop
      await drawHeader()
    }

    if (ri % 2 === 1) {
      doc.setFillColor(244, 247, 251)
      doc.rect(marginX, state.y, usableW, rowH, 'F')
    }
    doc.setDrawColor(219, 226, 236)
    doc.setLineWidth(0.2)
    doc.rect(marginX, state.y, usableW, rowH, 'S')

    let x = marginX
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(8)
    doc.setTextColor(30, 41, 59)
    for (let ci = 0; ci < cols; ci++) {
      if (ci > 0) doc.line(x, state.y, x, state.y + rowH)
      cellLines[ci].forEach((ln, li) => {
        doc.text(ln, x + padX, state.y + 3.6 + li * lineH)
      })
      x += colWidths[ci]
    }
    state.y += rowH
  }
  state.y += 3
}

function nombreArchivoPdf(docId: string, title: string): string {
  if (docId.includes('13-SUPERVISION')) return 'MTPS-SIAC-Manual-Supervisor-General.pdf'
  if (docId.includes('26-SUPERVISION-OPERACION-CC-DETALLE')) {
    return 'MTPS-SIAC-Manual-Detallado-Modulos-Supervision-CC.pdf'
  }
  const slug = title
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .replace(/[^A-Za-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
  return `MTPS-SIAC-${slug || 'Manual'}.pdf`
}

export async function descargarManualPdf(opts: {
  docId: string
  title: string
  source: string
  emisor?: PdfEmisorFicha
}): Promise<void> {
  let plantilla = PLANTILLA_MANUAL_DEFAULT
  try {
    const cms = await fetchDocumentoCms()
    plantilla = resolverPlantillaInforme(cms, 'productividad')
  } catch {
    /* fallback a plantilla por defecto */
  }

  const metaDoc = extraerMetadataManual(opts.source)
  const ctx = await crearPdfConPlantilla({
    plantilla,
    orientacion: 'portrait',
    titulo: opts.title,
    subtitulo: 'Manual de Usuario Institucional · SIAC / MTPS',
    meta: {
      codigo: opts.docId.includes('26-') ? 'MTPS-CC-SUP-26' : 'MTPS-SIAC-MAN',
      versionLabel: metaDoc.version,
      unidadResponsable: 'Supervisión SIAC · Call Center 130',
      fecha: metaDoc.fecha,
    },
    compacto: true,
    emisor: opts.emisor,
  })

  const { doc, marginX, pageW } = ctx
  const usableW = pageW - marginX * 2
  const state = { y: ctx.contentTop + 1 }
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

    // Saltar el H1 principal porque ya va en el encabezado oficial del PDF
    if (!skippedFirstH1 && /^#\s+/.test(trimmed)) {
      skippedFirstH1 = true
      i++
      continue
    }

    // Línea horizontal
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      await ensureSpace(ctx, state, 5)
      state.y = dibujarLineaAcento(doc, ctx.colorAcento, marginX, pageW, state.y + 1)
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
        const loaded = await cargarImagenParaPdf(semantic.url)
        if (loaded) {
          const maxImgW = usableW
          const ratio = loaded.w / loaded.h
          let drawW = maxImgW
          let drawH = drawW / ratio
          const maxAllowedH = ctx.contentBottom - ctx.contentTop - 16
          if (drawH > maxAllowedH) {
            drawH = maxAllowedH
            drawW = drawH * ratio
          }
          await ensureSpace(ctx, state, drawH + 12)
          const imgX = marginX + (usableW - drawW) / 2
          doc.setDrawColor(203, 213, 225)
          doc.setLineWidth(0.3)
          doc.rect(imgX - 0.5, state.y - 0.5, drawW + 1, drawH + 1, 'S')
          doc.addImage(loaded.dataUrl, loaded.format, imgX, state.y, drawW, drawH)
          state.y += drawH + 4
          doc.setFont('helvetica', 'italic')
          doc.setFontSize(8)
          doc.setTextColor(71, 85, 105)
          const capLines = doc.splitTextToSize(alt || semantic.titulo, usableW) as string[]
          for (const cl of capLines) {
            doc.text(cl, pageW / 2, state.y, { align: 'center' })
            state.y += 3.8
          }
          state.y += 3
        }
      }
      i++
      continue
    }

    // Encabezados ##, ###, ####
    const hMatch = trimmed.match(/^(#{1,4})\s+(.+)$/)
    if (hMatch) {
      const level = hMatch[1].length
      const text = limpiarTextoInline(hMatch[2])
      const fontSize = level === 2 ? 11.5 : level === 3 ? 10 : 9.2
      doc.setFont('helvetica', 'bold')
      doc.setFontSize(fontSize)
      const wrapped = doc.splitTextToSize(text, usableW) as string[]
      const needed = wrapped.length * (fontSize * 0.45) + 12
      await ensureSpace(ctx, state, needed)
      state.y += level === 2 ? 3 : 2
      doc.setTextColor(11, 31, 58)
      for (const wLine of wrapped) {
        doc.text(wLine, marginX, state.y)
        state.y += fontSize * 0.43
      }
      if (level === 2) {
        doc.setDrawColor(200, 157, 40)
        doc.setLineWidth(0.35)
        doc.line(marginX, state.y + 0.5, marginX + usableW, state.y + 0.5)
        state.y += 3.5
      } else {
        state.y += 1.5
      }
      i++
      continue
    }

    // Bloques de código
    if (trimmed.startsWith('```')) {
      const codeBuf: string[] = []
      i++
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeBuf.push(lines[i])
        i++
      }
      if (i < lines.length) i++
      doc.setFont('courier', 'normal')
      doc.setFontSize(7.5)
      const wrapped = doc.splitTextToSize(codeBuf.join('\n') || ' ', usableW - 6) as string[]
      const boxH = wrapped.length * 3.6 + 5
      await ensureSpace(ctx, state, Math.min(boxH, 40))
      doc.setFillColor(241, 245, 249)
      doc.rect(marginX, state.y, usableW, boxH, 'F')
      doc.setTextColor(30, 41, 59)
      let cy = state.y + 4
      for (const cl of wrapped) {
        if (cy + 4 > ctx.contentBottom) {
          await agregarPaginaPlantilla(ctx)
          state.y = ctx.contentTop
          cy = state.y + 4
        }
        doc.text(cl, marginX + 3, cy)
        cy += 3.6
      }
      state.y = cy + 2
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
      await renderTablaPdf(ctx, state, header, rows)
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
      const cleanQ = limpiarTextoInline(qBuf.join(' '))
      doc.setFont('helvetica', 'normal')
      doc.setFontSize(8.5)
      const qLines = doc.splitTextToSize(cleanQ, usableW - 8) as string[]
      const boxH = qLines.length * 4 + 4.5
      await ensureSpace(ctx, state, boxH + 2)
      doc.setFillColor(241, 245, 250)
      doc.rect(marginX, state.y, usableW, boxH, 'F')
      doc.setFillColor(200, 157, 40)
      doc.rect(marginX, state.y, 1.3, boxH, 'F')
      doc.setTextColor(11, 31, 58)
      qLines.forEach((ql, qi) => {
        doc.text(ql, marginX + 4, state.y + 4 + qi * 4)
      })
      state.y += boxH + 2.5
      continue
    }

    // Listas - / * / 1.
    if (/^\s*(?:[-*+]|\d+\.)\s+/.test(line)) {
      while (i < lines.length && /^\s*(?:[-*+]|\d+\.)\s+/.test(lines[i])) {
        const rawItem = lines[i]
        const indentSpaces = rawItem.match(/^(\s*)/)?.[1].length ?? 0
        const indentMm = Math.min(12, Math.floor(indentSpaces / 2) * 4)
        const numMatch = rawItem.match(/^\s*(\d+\.)\s+(.*)$/)
        const bullet = numMatch ? numMatch[1] : '•'
        const bodyText = limpiarTextoInline(
          numMatch ? numMatch[2] : rawItem.replace(/^\s*[-*+]\s+/, ''),
        )
        doc.setFont('helvetica', 'normal')
        doc.setFontSize(8.8)
        const itemLines = doc.splitTextToSize(bodyText, usableW - indentMm - 7) as string[]
        await ensureSpace(ctx, state, itemLines.length * 4.1 + 1.5)
        doc.setTextColor(11, 31, 58)
        doc.setFont('helvetica', 'bold')
        doc.text(bullet, marginX + indentMm + 1, state.y)
        doc.setFont('helvetica', 'normal')
        doc.setTextColor(30, 41, 59)
        itemLines.forEach((il) => {
          doc.text(il, marginX + indentMm + 6, state.y)
          state.y += 4.1
        })
        state.y += 0.6
        i++
      }
      state.y += 1.5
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
    const cleanP = limpiarTextoInline(pBuf.join(' '))
    if (cleanP) {
      doc.setFont('helvetica', 'normal')
      doc.setFontSize(9)
      doc.setTextColor(30, 41, 59)
      const pLines = doc.splitTextToSize(cleanP, usableW) as string[]
      for (const pl of pLines) {
        await ensureSpace(ctx, state, 4.5)
        doc.text(pl, marginX, state.y)
        state.y += 4.2
      }
      state.y += 2
    }
  }

  // Numeración de páginas discreta en la franja inferior
  const totalPages = doc.getNumberOfPages()
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(6.5)
    doc.setTextColor(255, 255, 255)
    doc.text(`Página ${p} de ${totalPages}`, pageW / 2, ctx.pageH - 3.2, { align: 'center' })
  }

  doc.save(nombreArchivoPdf(opts.docId, opts.title))
}
