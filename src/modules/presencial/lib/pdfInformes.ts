/**
 * Informes STT en jsPDF (F1.5) — reimpresión ticket, cierre diario cola, productividad.
 * No sustituye ESC/POS térmico (F06); es comprobante / acta en PDF A4 o ticket estrecho.
 */
import { jsPDF } from 'jspdf'
import type { Turno } from '@/types/turnos'
import type { ColaState } from '@/types/turnos'
import { urlConsultaTurno } from '@/modules/presencial/lib/consultaTurno'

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
  finalizados: number
  iniciados?: number
  reencolados?: number
  noPresentados?: number
}

/** Productividad de ventanilla / agentes del día (PDF A4). */
export function pdfProductividadVentanilla(input: {
  fecha: string
  sedeNombre: string
  filas: ProductividadFila[]
}): void {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' })
  const margin = 16
  let y = margin
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(14)
  doc.text('Productividad ventanilla — SIAC', margin, y)
  y += 8
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(10)
  doc.text(`Fecha: ${input.fecha}`, margin, y)
  y += 5
  doc.text(`Sede: ${input.sedeNombre}`, margin, y)
  y += 8
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(9)
  doc.text('Agente', margin, y)
  doc.text('Fin.', margin + 90, y)
  doc.text('Ini.', margin + 110, y)
  doc.text('Reenc.', margin + 130, y)
  doc.text('No pres.', margin + 155, y)
  y += 5
  doc.setFont('helvetica', 'normal')
  const ordenadas = input.filas.slice().sort((a, b) => b.finalizados - a.finalizados)
  for (const f of ordenadas) {
    if (y > 280) {
      doc.addPage()
      y = margin
    }
    doc.text((f.agenteEmail || '—').slice(0, 42), margin, y)
    doc.text(String(f.finalizados || 0), margin + 90, y)
    doc.text(String(f.iniciados || 0), margin + 110, y)
    doc.text(String(f.reencolados || 0), margin + 130, y)
    doc.text(String(f.noPresentados || 0), margin + 155, y)
    y += 5
  }
  if (!ordenadas.length) {
    doc.text('Sin métricas de agentes para este día.', margin, y)
    y += 5
  }
  y += 8
  doc.setFontSize(9)
  doc.text(`Generado ${new Date().toLocaleString('es-SV')} · SIAC`, margin, y)
  descargar(doc, `productividad-${input.fecha}.pdf`)
}
