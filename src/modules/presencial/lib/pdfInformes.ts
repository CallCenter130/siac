/**
 * Informes STT en jsPDF (F1.5) — reimpresión ticket, cierre diario cola, productividad.
 * Los PDF A4 usan la plantilla CMS (`documento/current`) asignada al informe.
 */
import { jsPDF } from 'jspdf'
import { fetchDocumentoCms, resolverPlantillaInforme } from '@/core'
import type { Turno } from '@/types/turnos'
import type { ColaState } from '@/types/turnos'
import { urlConsultaTurno } from '@/modules/presencial/lib/consultaTurno'
import { formatDuracionMs } from '@/modules/presencial/lib/tiemposTurno'
import {
  agregarPaginaPlantilla,
  crearPdfConPlantilla,
  dibujarLineaAcento,
  type PdfPageContext,
} from '@/modules/presencial/lib/pdfPlantillaMtps'

function descargar(doc: jsPDF, nombre: string) {
  doc.save(nombre)
}

/** Ticket reimprimible (PDF 80 mm aprox.) — no ESC/POS. */
export function pdfReimpresionTicket(
  turno: Turno,
  opts?: { sedeNombre?: string; colaNombre?: string; pie?: string }
): void {
  const w = 80
  const doc = new jsPDF({ unit: 'mm', format: [w, 140] })
  let y = 8
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(11)
  doc.text(opts?.sedeNombre || turno.sedeId || 'SIAC', w / 2, y, { align: 'center' })
  y += 6
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(9)
  doc.text(opts?.colaNombre || turno.colaId, w / 2, y, { align: 'center' })
  y += 10
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(28)
  doc.text(turno.codigo, w / 2, y, { align: 'center' })
  y += 8
  doc.setFontSize(9)
  doc.setFont('helvetica', 'normal')
  if (turno.prioridad) {
    doc.text('PRIORIDAD', w / 2, y, { align: 'center' })
    y += 5
  }
  if (turno.zonaLabel || turno.edificio) {
    doc.text(
      turno.zonaLabel || `Edif. ${turno.edificio || ''} · Niv. ${turno.nivel || ''}`,
      w / 2,
      y,
      { align: 'center' }
    )
    y += 5
  }
  if (turno.ciudadanoNombre) {
    doc.text(turno.ciudadanoNombre.slice(0, 40), w / 2, y, { align: 'center' })
    y += 5
  }
  doc.setFontSize(8)
  doc.text(turno.tomadoAt ? new Date(turno.tomadoAt).toLocaleString('es-SV') : '', w / 2, y, {
    align: 'center',
  })
  y += 6
  const url = urlConsultaTurno(turno.turnoId)
  doc.setFontSize(7)
  doc.text(url.replace(/^https?:\/\//, '').slice(0, 48), w / 2, y, { align: 'center' })
  y += 8
  doc.setFontSize(7)
  doc.text(opts?.pie || 'Ministerio de Trabajo — SIAC', w / 2, y, { align: 'center' })
  descargar(doc, `ticket-${turno.codigo}.pdf`)
}

export type CierreDiarioFila = {
  codigo: string
  estado: string
  tomadoAt?: string
  finAtencionAt?: string
  ciudadanoNombre?: string
}

/** Acta de cierre diario de una cola (PDF A4). */
export function pdfCierreDiarioCola(input: {
  fecha: string
  sedeNombre: string
  colaNombre: string
  prefijo: string
  estado?: ColaState | null
  turnos: CierreDiarioFila[]
}): void {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' })
  const margin = 16
  let y = margin
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(14)
  doc.text('Cierre diario de cola — SIAC', margin, y)
  y += 8
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(10)
  doc.text(`Fecha: ${input.fecha}`, margin, y)
  y += 5
  doc.text(`Sede: ${input.sedeNombre}`, margin, y)
  y += 5
  doc.text(`Cola: ${input.colaNombre} (${input.prefijo})`, margin, y)
  y += 5
  if (input.estado) {
    doc.text(
      `Emitidos: ${input.estado.totalEmitidos} · Atendidos: ${input.estado.totalAtendidos} · En espera: ${input.estado.espera.length}`,
      margin,
      y
    )
    y += 8
  }
  doc.setFont('helvetica', 'bold')
  doc.text('Turnos del día', margin, y)
  y += 6
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8)
  for (const t of input.turnos.slice(0, 80)) {
    if (y > 280) {
      doc.addPage()
      y = margin
    }
    const linea = `${t.codigo}  ${t.estado.padEnd(12)}  ${(t.ciudadanoNombre || '—').slice(0, 28)}  ${
      t.finAtencionAt ? new Date(t.finAtencionAt).toLocaleTimeString('es-SV') : ''
    }`
    doc.text(linea, margin, y)
    y += 4
  }
  if (input.turnos.length > 80) {
    y += 2
    doc.text(`… y ${input.turnos.length - 80} más (ver HIST Sheet)`, margin, y)
  }
  y += 10
  doc.setFontSize(9)
  doc.text(`Generado ${new Date().toLocaleString('es-SV')} · SIAC`, margin, y)
  descargar(doc, `cierre-${input.fecha}-${input.prefijo}.pdf`)
}

export type ProductividadFila = {
  agenteEmail: string
  llamados?: number
  finalizados: number
  iniciados?: number
  reencolados?: number
  noPresentados?: number
  /** Promedio AWT (espera tras llamado) del día — ms. */
  awtMs?: number | null
  /** Promedio AST (atención) del día — ms. */
  astMs?: number | null
  /** Muestras usadas en AWT / AST. */
  awtN?: number
  astN?: number
}

/** Una atención/llamado del día (detalle bajo el resumen del agente). */
export type ProductividadAtencion = {
  agenteEmail: string
  codigo: string
  colaNombre: string
  estado: string
  puestoEtiqueta?: string
  awtMs?: number | null
  astMs?: number | null
  /** ISO — fin de atención o último evento relevante. */
  finAtencionAt?: string
  llamadoAt?: string
}

const MESES_ES = [
  'enero',
  'febrero',
  'marzo',
  'abril',
  'mayo',
  'junio',
  'julio',
  'agosto',
  'septiembre',
  'octubre',
  'noviembre',
  'diciembre',
]

/** "San Salvador, 24 de agosto de 2026" a partir de YYYY-MM-DD. */
export function formatoLugarFechaTexto(lugar: string, fechaIso: string): string {
  const lugarLimpio = (lugar || 'El Salvador').trim() || 'El Salvador'
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(fechaIso.trim())
  if (!m) return `${lugarLimpio}, ${fechaIso}`
  const anio = Number(m[1])
  const mes = Number(m[2])
  const dia = Number(m[3])
  const nombreMes = MESES_ES[mes - 1] || String(mes)
  return `${lugarLimpio}, ${dia} de ${nombreMes} de ${anio}`
}

function dibujarEncabezadoTabla(
  ctx: PdfPageContext,
  y: number,
  cols: { x: number; label: string }[],
  fontSize = 7
): number {
  const { doc } = ctx
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(fontSize)
  doc.setTextColor(11, 31, 58)
  for (const c of cols) doc.text(c.label, c.x, y)
  return y + 3.8
}

async function asegurarEspacio(
  ctx: PdfPageContext,
  y: number,
  needed: number,
  redibujarHeader: (ny: number) => number
): Promise<number> {
  if (y + needed <= ctx.contentBottom) return y
  await agregarPaginaPlantilla(ctx)
  return redibujarHeader(ctx.contentTop)
}

/** Productividad de agentes — carta vertical compacto + plantilla CMS MTPS. */
export async function pdfProductividadVentanilla(input: {
  fecha: string
  sedeNombre: string
  /** Departamento / municipio para la franja FECHA (ej. "San Salvador"). */
  lugar?: string
  /** Quien genera (ficha) — bloque azul. */
  emisor?: {
    agenteNombre: string
    sedeNombre: string
    direccionNombre: string
  }
  filas: ProductividadFila[]
  /** Detalle por llamado/atención; si se omite, solo va el resumen. */
  atenciones?: ProductividadAtencion[]
}): Promise<void> {
  const cms = await fetchDocumentoCms()
  const plantilla = resolverPlantillaInforme(cms, 'productividad')
  const fechaTexto = formatoLugarFechaTexto(input.lugar || 'San Salvador', input.fecha)
  const ctx = await crearPdfConPlantilla({
    plantilla,
    orientacion: 'portrait',
    compacto: true,
    titulo: 'Productividad de agentes',
    meta: {
      codigo: plantilla.codigo || 'MTPS-SIAC-PROD',
      versionLabel: plantilla.versionLabel || '01',
      unidadResponsable: plantilla.unidadResponsable || 'SIAC',
      fecha: fechaTexto,
    },
    emisor: input.emisor || {
      agenteNombre: '—',
      sedeNombre: input.sedeNombre,
      direccionNombre: '—',
    },
  })

  const { doc, marginX, contentBottom, pageW, colorAcento } = ctx
  let y = ctx.contentTop
  const usable = pageW - marginX * 2

  doc.setFont('helvetica', 'normal')
  doc.setFontSize(7)
  doc.setTextColor(50, 50, 50)
  doc.text(
    'AWT = espera promedio tras llamado · AST = atención promedio',
    pageW / 2,
    y,
    { align: 'center' }
  )
  y += 2.5
  y = dibujarLineaAcento(doc, colorAcento, marginX, pageW, y)
  y += 1.5

  // Resumen — columnas densas en carta portrait
  const colsResumen = [
    { x: marginX, label: 'Agente' },
    { x: marginX + usable * 0.42, label: 'Llam.' },
    { x: marginX + usable * 0.5, label: 'Ini.' },
    { x: marginX + usable * 0.57, label: 'Fin.' },
    { x: marginX + usable * 0.64, label: 'Reenc.' },
    { x: marginX + usable * 0.73, label: 'NoP.' },
    { x: marginX + usable * 0.81, label: 'AWT' },
    { x: marginX + usable * 0.9, label: 'AST' },
  ]
  const headerResumen = (ny: number) => dibujarEncabezadoTabla(ctx, ny, colsResumen, 6.5)
  y = headerResumen(y)

  const ordenadas = input.filas.slice().sort((a, b) => b.finalizados - a.finalizados)
  for (const f of ordenadas) {
    y = await asegurarEspacio(ctx, y, 5, headerResumen)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(7)
    doc.setTextColor(30, 30, 30)
    doc.text((f.agenteEmail || '—').slice(0, 32), colsResumen[0].x, y)
    doc.text(String(f.llamados ?? 0), colsResumen[1].x, y)
    doc.text(String(f.iniciados ?? 0), colsResumen[2].x, y)
    doc.text(String(f.finalizados || 0), colsResumen[3].x, y)
    doc.text(String(f.reencolados ?? 0), colsResumen[4].x, y)
    doc.text(String(f.noPresentados ?? 0), colsResumen[5].x, y)
    doc.text(formatDuracionMs(f.awtMs ?? null), colsResumen[6].x, y)
    doc.text(formatDuracionMs(f.astMs ?? null), colsResumen[7].x, y)
    y += 4
  }
  if (!ordenadas.length) {
    doc.text('Sin métricas de agentes para este día.', marginX, y)
    y += 4
  }

  const atenciones = (input.atenciones || []).slice().sort((a, b) => {
    const ae = (a.agenteEmail || '').localeCompare(b.agenteEmail || '', 'es')
    if (ae !== 0) return ae
    return (a.llamadoAt || a.finAtencionAt || '').localeCompare(b.llamadoAt || b.finAtencionAt || '')
  })

  y += 3
  y = await asegurarEspacio(ctx, y, 10, (ny) => ny)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(8)
  doc.setTextColor(11, 31, 58)
  doc.text(`Detalle de llamados / atenciones (${atenciones.length})`, marginX, y)
  y += 3.5

  if (!atenciones.length) {
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(7)
    doc.setTextColor(90, 90, 90)
    doc.text('No hay turnos con llamado registrado para el detalle.', marginX, y)
    y += 4
  } else {
    const colsDet = [
      { x: marginX, label: 'Agente' },
      { x: marginX + usable * 0.3, label: 'Turno' },
      { x: marginX + usable * 0.42, label: 'Cola' },
      { x: marginX + usable * 0.68, label: 'Estado' },
      { x: marginX + usable * 0.82, label: 'AWT' },
      { x: marginX + usable * 0.91, label: 'AST' },
    ]
    const headerDet = (ny: number) => dibujarEncabezadoTabla(ctx, ny, colsDet, 6.5)
    y = headerDet(y)

    for (const a of atenciones) {
      y = await asegurarEspacio(ctx, y, 8, headerDet)
      doc.setFont('helvetica', 'normal')
      doc.setFontSize(6.5)
      doc.setTextColor(30, 30, 30)
      const horaRef = a.finAtencionAt || a.llamadoAt
      const hora = horaRef
        ? new Date(horaRef).toLocaleTimeString('es-SV', { hour: '2-digit', minute: '2-digit' })
        : ''
      doc.text((a.agenteEmail || '—').slice(0, 22), colsDet[0].x, y)
      doc.text((a.codigo || '—').slice(0, 10), colsDet[1].x, y)
      doc.text((a.colaNombre || '—').slice(0, 22), colsDet[2].x, y)
      doc.text((a.estado || '—').slice(0, 12), colsDet[3].x, y)
      doc.text(formatDuracionMs(a.awtMs ?? null), colsDet[4].x, y)
      doc.text(formatDuracionMs(a.astMs ?? null), colsDet[5].x, y)
      y += 3.2
      doc.setFontSize(5.5)
      doc.setTextColor(100, 100, 100)
      const extra = [a.puestoEtiqueta, hora ? `hora ${hora}` : ''].filter(Boolean).join(' · ')
      if (extra) {
        doc.text(extra.slice(0, 70), colsDet[0].x, y)
        y += 3.2
      }
    }
  }

  y += 3
  if (y > contentBottom - 3) {
    await agregarPaginaPlantilla(ctx)
    y = ctx.contentTop
  }
  doc.setFontSize(6)
  doc.setTextColor(110, 110, 110)
  doc.text(
    `Generado ${new Date().toLocaleString('es-SV')} · SIAC · ${plantilla.nombre}`,
    marginX,
    Math.min(y, contentBottom)
  )
  descargar(doc, `productividad-${input.fecha}.pdf`)
}

export type InformeProductividadDetalle = {
  fecha: string
  codigo: string
  nombre: string
  /** Tipo + número (DUI / RES / DCA / PAS). */
  documento?: string
  colaNombre: string
  agente: string
  estado: string
  tomadoAt?: string
  llamadoAt?: string
  inicioAtencionAt?: string
  finAtencionAt?: string
  awtMs?: number | null
  astMs?: number | null
  estadosCadena: string
}

function fmtHora(iso?: string): string {
  if (!iso) return '—'
  try {
    return new Date(iso).toLocaleString('es-SV', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    })
  } catch {
    return '—'
  }
}

/**
 * Informe de productividad / detalle por consulta (rango + filtros).
 * Carta vertical, plantilla MTPS.
 */
export async function pdfInformeProductividadConsulta(input: {
  criterios: {
    sedeNombre: string
    desde: string
    hasta: string
    colaNombre: string
    agenteLabel: string
    documentoLabel: string
    busquedaNombre: string
  }
  lugar?: string
  emisor?: {
    agenteNombre: string
    sedeNombre: string
    direccionNombre: string
  }
  filas: InformeProductividadDetalle[]
}): Promise<void> {
  const cms = await fetchDocumentoCms()
  const plantilla = resolverPlantillaInforme(cms, 'productividad')
  const fechaMeta =
    input.criterios.desde === input.criterios.hasta
      ? formatoLugarFechaTexto(input.lugar || 'San Salvador', input.criterios.desde)
      : `${formatoLugarFechaTexto(input.lugar || 'San Salvador', input.criterios.desde)} — ${input.criterios.hasta}`

  const ctx = await crearPdfConPlantilla({
    plantilla,
    orientacion: 'portrait',
    compacto: true,
    titulo: 'Informe de productividad',
    meta: {
      codigo: plantilla.codigo || 'MTPS-SIAC-PROD',
      versionLabel: plantilla.versionLabel || '01',
      unidadResponsable: plantilla.unidadResponsable || 'SIAC',
      fecha: fechaMeta,
    },
    emisor: input.emisor || {
      agenteNombre: '—',
      sedeNombre: input.criterios.sedeNombre,
      direccionNombre: '—',
    },
  })

  const { doc, marginX, contentBottom, pageW, colorAcento } = ctx
  let y = ctx.contentTop

  doc.setFont('helvetica', 'normal')
  doc.setFontSize(7)
  doc.setTextColor(50, 50, 50)
  doc.text(
    'AWT = espera tras llamado · AST = tiempo de atención',
    pageW / 2,
    y,
    { align: 'center' }
  )
  y += 2.5
  y = dibujarLineaAcento(doc, colorAcento, marginX, pageW, y)
  y += 2

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(8)
  doc.setTextColor(11, 31, 58)
  doc.text('Criterios de búsqueda', marginX, y)
  y += 4
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(7)
  doc.setTextColor(40, 40, 40)
  const crit = [
    `Sede: ${input.criterios.sedeNombre}`,
    `Periodo: ${input.criterios.desde} → ${input.criterios.hasta}`,
    `Cola: ${input.criterios.colaNombre}`,
    `Agente: ${input.criterios.agenteLabel}`,
    `Documento: ${input.criterios.documentoLabel || '(todos)'}`,
    `Nombre / búsqueda: ${input.criterios.busquedaNombre || '—'}`,
  ]
  for (const line of crit) {
    doc.text(line, marginX, y)
    y += 3.5
  }
  y += 1
  y = dibujarLineaAcento(doc, colorAcento, marginX, pageW, y)
  y += 2

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(8)
  doc.setTextColor(11, 31, 58)
  doc.text(`Detalle de atenciones (${input.filas.length})`, marginX, y)
  y += 4

  if (!input.filas.length) {
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(7)
    doc.setTextColor(90, 90, 90)
    doc.text('Sin turnos para los criterios indicados.', marginX, y)
  } else {
    for (const f of input.filas) {
      y = await asegurarEspacio(ctx, y, 22, (ny) => ny)
      doc.setFont('helvetica', 'bold')
      doc.setFontSize(7.5)
      doc.setTextColor(11, 31, 58)
      doc.text(
        `${f.fecha} · ${f.codigo} · ${(f.nombre || '—').slice(0, 36)}`,
        marginX,
        y
      )
      y += 3.5
      doc.setFont('helvetica', 'normal')
      doc.setFontSize(6.5)
      doc.setTextColor(40, 40, 40)
      const lineas = [
        `Doc: ${f.documento || '—'} · Cola: ${(f.colaNombre || '—').slice(0, 28)} · Agente: ${(f.agente || '—').slice(0, 28)}`,
        `Estado: ${f.estado} · Registro: ${fmtHora(f.tomadoAt)} · Llamado: ${fmtHora(f.llamadoAt)}`,
        `Inicio att.: ${fmtHora(f.inicioAtencionAt)} · Fin: ${fmtHora(f.finAtencionAt)} · AWT: ${formatDuracionMs(f.awtMs ?? null)} · AST: ${formatDuracionMs(f.astMs ?? null)}`,
        `Estados: ${(f.estadosCadena || '—').slice(0, 110)}`,
      ]
      for (const ln of lineas) {
        doc.text(ln, marginX, y)
        y += 3.2
      }
      y += 1.5
    }
  }

  y += 2
  if (y > contentBottom - 3) {
    await agregarPaginaPlantilla(ctx)
    y = ctx.contentTop
  }
  doc.setFontSize(6)
  doc.setTextColor(110, 110, 110)
  doc.text(
    `Generado ${new Date().toLocaleString('es-SV')} · SIAC · ${plantilla.nombre}`,
    marginX,
    Math.min(y, contentBottom)
  )
  descargar(
    doc,
    `productividad-${input.criterios.desde}_${input.criterios.hasta}.pdf`
  )
}
