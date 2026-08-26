/**
 * Motor de plantilla PDF MTPS — tamaño carta, encabezado compacto.
 * Bloque derecho = ficha de quien genera (agente / sede / dirección).
 */
import { jsPDF } from 'jspdf'
import type { DocumentoPlantilla } from '@/types/documento'

export type PdfMetaBar = {
  codigo: string
  versionLabel: string
  unidadResponsable: string
  fecha: string
}

/** Datos del emisor (ficha / sesión) — bloque azul superior derecho. */
export type PdfEmisorFicha = {
  agenteNombre: string
  sedeNombre: string
  direccionNombre: string
}

function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '').trim()
  if (h.length !== 6) return [11, 31, 58]
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)]
}

async function loadImageDataUrl(url: string): Promise<string | null> {
  const src = url.trim()
  if (!src) return null
  try {
    const abs =
      src.startsWith('http') || src.startsWith('data:')
        ? src
        : typeof window !== 'undefined'
          ? new URL(src, window.location.origin).href
          : src
    const res = await fetch(abs)
    if (!res.ok) return null
    const blob = await res.blob()
    if (blob.type === 'image/webp' || src.toLowerCase().endsWith('.webp')) {
      const bitmap = await createImageBitmap(blob)
      const canvas = document.createElement('canvas')
      canvas.width = bitmap.width
      canvas.height = bitmap.height
      const g = canvas.getContext('2d')
      if (!g) return null
      g.drawImage(bitmap, 0, 0)
      bitmap.close()
      return canvas.toDataURL('image/png')
    }
    return await new Promise((resolve) => {
      const reader = new FileReader()
      reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : null)
      reader.onerror = () => resolve(null)
      reader.readAsDataURL(blob)
    })
  } catch {
    return null
  }
}

function imageFormat(dataUrl: string): 'PNG' | 'JPEG' {
  if (dataUrl.includes('image/jpeg') || dataUrl.includes('image/jpg')) return 'JPEG'
  return 'PNG'
}

async function imageNaturalSize(dataUrl: string): Promise<{ w: number; h: number } | null> {
  return await new Promise((resolve) => {
    const img = new Image()
    img.onload = () => resolve({ w: img.naturalWidth || img.width, h: img.naturalHeight || img.height })
    img.onerror = () => resolve(null)
    img.src = dataUrl
  })
}

export type PdfPageContext = {
  doc: jsPDF
  plantilla: DocumentoPlantilla
  pageW: number
  pageH: number
  contentTop: number
  contentBottom: number
  marginX: number
  compacto: boolean
  emisor?: PdfEmisorFicha
  colorAcento: [number, number, number]
}

/**
 * PDF tamaño carta (letter). Encabezado con logo + bloque ficha emisor.
 * Línea dorada bajo el encabezado, con aire antes del título.
 */
export async function crearPdfConPlantilla(opts: {
  plantilla: DocumentoPlantilla
  orientacion?: 'portrait' | 'landscape'
  titulo: string
  subtitulo?: string
  meta: PdfMetaBar
  compacto?: boolean
  emisor?: PdfEmisorFicha
}): Promise<PdfPageContext> {
  const orientacion = opts.orientacion || opts.plantilla.orientacionDefault || 'portrait'
  const compacto = opts.compacto !== false
  const doc = new jsPDF({ unit: 'mm', format: 'letter', orientation: orientacion })
  const pageW = doc.internal.pageSize.getWidth()
  const pageH = doc.internal.pageSize.getHeight()
  const plantilla = opts.plantilla
  const marginX = compacto ? 12 : 16
  const colorAcento = hexToRgb(plantilla.colorAcento)

  const escudo = await loadImageDataUrl(plantilla.escudoUrl || '/brand/logo-mtps-completo.webp')
  const headerBottom = await dibujarEstructuraGeometrica(
    doc,
    plantilla,
    pageW,
    escudo,
    opts.emisor,
    compacto
  )

  // Aire entre línea dorada y título (no pegados).
  let y = headerBottom + (compacto ? 7 : 9)
  doc.setTextColor(...hexToRgb(plantilla.colorPrimario))
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(compacto ? 12 : 14)
  doc.text(opts.titulo, pageW / 2, y, { align: 'center' })
  y += compacto ? 4.5 : 6
  if (opts.subtitulo) {
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(compacto ? 8 : 9)
    doc.setTextColor(90, 90, 90)
    doc.text(opts.subtitulo, pageW / 2, y, { align: 'center' })
    y += compacto ? 3.5 : 5
  }

  y = dibujarMetaBar(doc, plantilla, pageW, opts.meta, y + 1, marginX)
  y += compacto ? 3 : 5

  dibujarPiePagina(doc, plantilla, pageW, pageH, compacto)

  return {
    doc,
    plantilla,
    pageW,
    pageH,
    contentTop: y,
    contentBottom: pageH - (compacto ? 14 : 18),
    marginX,
    compacto,
    emisor: opts.emisor,
    colorAcento,
  }
}

export function dibujarPiePagina(
  doc: jsPDF,
  plantilla: DocumentoPlantilla,
  pageW: number,
  pageH: number,
  compacto = true
) {
  const [pr, pg, pb] = hexToRgb(plantilla.colorPrimario)
  const barH = compacto ? 9 : 12
  doc.setFillColor(pr, pg, pb)
  doc.rect(0, pageH - barH, pageW, barH, 'F')
  const [ar, ag, ab] = hexToRgb(plantilla.colorAcento)
  doc.setFillColor(ar, ag, ab)
  doc.triangle(0, pageH, 0, pageH - barH, 6, pageH, 'F')
  doc.setTextColor(255, 255, 255)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(compacto ? 6 : 7)
  doc.text(plantilla.sitioWeb || 'www.mtps.gob.sv', 10, pageH - 3.2)
  const slogan = (plantilla.eslogan || '').slice(0, compacto ? 55 : 70)
  doc.text(slogan, pageW - 6, pageH - 3.2, { align: 'right' })
}

export async function agregarPaginaPlantilla(ctx: PdfPageContext): Promise<void> {
  const { doc, plantilla, pageW, pageH, compacto, emisor } = ctx
  doc.addPage()
  const escudo = await loadImageDataUrl(plantilla.escudoUrl || '/brand/logo-mtps-completo.webp')
  const headerBottom = await dibujarEstructuraGeometrica(
    doc,
    plantilla,
    pageW,
    escudo,
    emisor,
    compacto
  )
  dibujarPiePagina(doc, plantilla, pageW, pageH, compacto)
  ctx.contentTop = headerBottom + (compacto ? 6 : 8)
}

/** Línea dorada a ancho útil (leyendas / separadores de cuerpo). */
export function dibujarLineaAcento(
  doc: jsPDF,
  colorAcento: [number, number, number],
  marginX: number,
  pageW: number,
  y: number
): number {
  const [ar, ag, ab] = colorAcento
  doc.setDrawColor(ar, ag, ab)
  doc.setLineWidth(0.35)
  doc.line(marginX, y, pageW - marginX, y)
  return y + 2.5
}

function dibujarMetaBar(
  doc: jsPDF,
  plantilla: DocumentoPlantilla,
  pageW: number,
  meta: PdfMetaBar,
  y: number,
  marginX: number
): number {
  const [ar, ag, ab] = hexToRgb(plantilla.colorAcento)
  const w = pageW - marginX * 2
  // Código y versión estrechos a la izq.; unidad amplia (hasta 2 líneas); fecha a la derecha.
  const fracs = [0.13, 0.09, 0.5, 0.28]
  const pad = 1.2

  doc.setFont('helvetica', 'normal')
  doc.setFontSize(5.5)
  const unidadColW = w * fracs[2]
  const unidadLabel = 'UNIDAD  '
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(5)
  const unidadLabelW = doc.getTextWidth(unidadLabel)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(5.5)
  const unidadLines = doc
    .splitTextToSize((meta.unidadResponsable || '—').trim(), Math.max(10, unidadColW - pad * 2 - unidadLabelW))
    .slice(0, 2) as string[]
  const barH = unidadLines.length > 1 ? 11 : 7.5

  doc.setDrawColor(ar, ag, ab)
  doc.setLineWidth(0.25)
  doc.line(marginX, y, marginX + w, y)
  doc.line(marginX, y + barH, marginX + w, y + barH)

  const items: { label: string; value: string; multiline?: string[] }[] = [
    { label: 'CÓDIGO', value: meta.codigo },
    { label: 'VERSIÓN', value: meta.versionLabel },
    { label: 'UNIDAD', value: meta.unidadResponsable, multiline: unidadLines },
    { label: 'FECHA', value: meta.fecha },
  ]

  let x = marginX
  items.forEach((it, i) => {
    const colW = w * fracs[i]
    if (i > 0) doc.line(x, y, x, y + barH)

    doc.setFont('helvetica', 'bold')
    doc.setFontSize(5)
    doc.setTextColor(110, 110, 110)
    const label = `${it.label} `
    const labelW = doc.getTextWidth(label)

    if (it.multiline && it.multiline.length) {
      doc.text(label, x + pad, y + 4)
      doc.setFont('helvetica', 'normal')
      doc.setFontSize(5.5)
      doc.setTextColor(20, 20, 20)
      it.multiline.forEach((line, li) => {
        doc.text(line, x + pad + (li === 0 ? labelW : unidadLabelW), y + 4 + li * 3.5)
      })
    } else {
      const baseline = y + barH / 2 + 1.1
      doc.text(label, x + pad, baseline)
      doc.setFont('helvetica', 'normal')
      doc.setFontSize(5.5)
      doc.setTextColor(20, 20, 20)
      const valor =
        doc.splitTextToSize((it.value || '—').trim(), Math.max(6, colW - pad * 2 - labelW))[0] || '—'
      doc.text(valor, x + pad + labelW, baseline)
    }
    x += colW
  })
  return y + barH
}

async function dibujarEstructuraGeometrica(
  doc: jsPDF,
  plantilla: DocumentoPlantilla,
  pageW: number,
  escudo: string | null,
  emisor: PdfEmisorFicha | undefined,
  compacto: boolean
): Promise<number> {
  const [pr, pg, pb] = hexToRgb(plantilla.colorPrimario)
  const [ar, ag, ab] = hexToRgb(plantilla.colorAcento)
  // Bloque ficha más estrecho; altura justa para 3 renglones.
  const contactW = compacto ? 46 : 52
  const headerH = compacto ? 20 : 24

  doc.setFillColor(pr, pg, pb)
  doc.rect(pageW - contactW, 0, contactW, headerH, 'F')
  doc.setFillColor(ar, ag, ab)
  doc.triangle(pageW - contactW, 0, pageW - contactW + 5, 0, pageW - contactW, 5, 'F')

  const cx = pageW - contactW + 2.5
  const maxTextW = contactW - 5
  doc.setTextColor(255, 255, 255)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(5.5)

  const agente = (emisor?.agenteNombre || '—').trim() || '—'
  const sede = (emisor?.sedeNombre || '—').trim() || '—'
  const dir = (emisor?.direccionNombre || '—').trim() || '—'

  const aLines = doc.splitTextToSize(agente, maxTextW).slice(0, 1)
  const sLines = doc.splitTextToSize(sede, maxTextW).slice(0, 1)
  const dLines = doc.splitTextToSize(dir, maxTextW).slice(0, 1)
  doc.text(aLines[0] || '—', cx, 6.5)
  doc.text(sLines[0] || '—', cx, 11.5)
  doc.text(dLines[0] || '—', cx, 16.5)

  let textLeft = 10
  if (escudo) {
    try {
      const size = await imageNaturalSize(escudo)
      const maxW = compacto ? 26 : 30
      const maxH = compacto ? 10 : 12
      let lw = maxW
      let lh = maxH
      if (size && size.w > 0 && size.h > 0) {
        const ratio = size.w / size.h
        lh = maxH
        lw = lh * ratio
        if (lw > maxW) {
          lw = maxW
          lh = lw / ratio
        }
      }
      doc.addImage(escudo, imageFormat(escudo), 9, (headerH - lh) / 2 - 0.5, lw, lh)
      textLeft = 9 + lw + 2.5
    } catch {
      // skip
    }
  }

  const textMax = pageW - contactW - textLeft - 3
  doc.setTextColor(pr, pg, pb)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(compacto ? 7.5 : 8.5)
  // Dos líneas mínimas — sin «GOBIERNO DE EL SALVADOR».
  doc.text('MINISTERIO DE TRABAJO', textLeft, compacto ? 8 : 9)
  doc.text('Y PREVISIÓN SOCIAL', textLeft, compacto ? 12.5 : 14)
  void textMax

  // Línea dorada bajo el encabezado (separada del título por el aire en crearPdfConPlantilla).
  doc.setDrawColor(ar, ag, ab)
  doc.setLineWidth(0.45)
  doc.line(0, headerH, pageW, headerH)

  return headerH
}
