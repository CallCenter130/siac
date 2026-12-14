/**
 * Exportación a Excel (.xlsx) y PDF (jsPDF) del Reporte de Pausas — Call Center 130.
 */
import * as XLSX from 'xlsx'
import type { DirectorioNombresColaboradores } from '../../../core/colaboradores/nombreColaboradorRegistrado'
import { jsPDF } from 'jspdf'
import {
  bolsaDeRegistroCc,
  duracionPausaSeg,
  excesoPausaCc,
  textoExcesoPausaCc,
  esPausaBloqueanteCc,
  etiquetaAutorizacionPausaCc,
  fmtDuracionSeg,
  fmtHoraSv,
  nombreColaboradorDesdeEmail,
  type PausaRegistroCc,
  type ResumenGeneralPausasCc,
  type BolsaFraccionCc,
} from './pausasCc'

/** Columnas de bolsa diaria (Descanso 30 min) en el detalle; vacías si la pausa no usa bolsa. */
function columnasBolsa(b: BolsaFraccionCc | null, minutosSolicitados?: number | null): (string | number)[] {
  if (!b) return ['', '', '', '']
  return [
    b.bolsaMin,
    typeof minutosSolicitados === 'number' ? minutosSolicitados : '',
    fmtDuracionSeg(b.usadoSeg),
    fmtDuracionSeg(b.restanteSeg),
  ]
}

export type CriteriosReportePausasCc = {
  desde: string
  hasta: string
  colaborador: string
  tipoPausa: string
  filtroEstado: string
}

export function exportarExcelPausasCc(opts: {
  registros: PausaRegistroCc[]
  resumen: ResumenGeneralPausasCc
  criterios: CriteriosReportePausasCc
  nowMs?: number
  /** Nombre del colaborador según registro (por correo). */
  nombreColaborador?: (email: string) => string
  /** Directorio de nombres registrados, para «Autorizada por <nombre>». */
  directorioNombres?: DirectorioNombresColaboradores | null
}): void {
  const nowMs = opts.nowMs ?? Date.now()
  const nombreDe = (email: string) =>
    opts.nombreColaborador ? opts.nombreColaborador(email) : nombreColaboradorDesdeEmail(email)
  const wb = XLSX.utils.book_new()

  const criteriosAoA: (string | number)[][] = [
    ['MINISTERIO DE TRABAJO Y PREVISIÓN SOCIAL — CALL CENTER 130'],
    ['REPORTE DE PAUSAS Y ESTADOS DE CALIFICACIÓN'],
    [],
    ['Desde', opts.criterios.desde],
    ['Hasta', opts.criterios.hasta],
    ['Colaborador', opts.criterios.colaborador || 'Todos'],
    ['Pausa / Estado', opts.criterios.tipoPausa || 'Todas'],
    ['Filtro adicional', opts.criterios.filtroEstado || 'Todos'],
    ['Total registros', opts.resumen.total],
    ['Pausas bloqueantes', opts.resumen.pausasBloqueantes],
    ['Calificación Correo / Buzón', opts.resumen.calificaciones],
    ['En curso', opts.resumen.enCurso],
    ['Excedidas', opts.resumen.excedidas],
    ['Tiempo total acumulado', fmtDuracionSeg(opts.resumen.tiempoTotalSeg)],
    ['Tiempo promedio', fmtDuracionSeg(opts.resumen.tiempoPromedioSeg)],
  ]
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(criteriosAoA), 'Criterios')

  const colHeader = [
    'Colaborador',
    'Correo',
    'Total registros',
    'Pausas bloqueantes',
    'Correo / Buzón',
    'En curso',
    'Excedidas',
    'Tiempo pausas',
    'Tiempo Correo/Buzón',
    'Tiempo total',
  ]
  const colRows = opts.resumen.porColaborador.map((c) => [
    opts.nombreColaborador ? nombreDe(c.email) : c.nombre,
    c.email,
    c.totalRegistros,
    c.pausasBloqueantes,
    c.calificaciones,
    c.enCurso,
    c.excedidas,
    fmtDuracionSeg(c.tiempoPausasSeg),
    fmtDuracionSeg(c.tiempoCorreoBuzonSeg),
    fmtDuracionSeg(c.tiempoTotalSeg),
  ])
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.aoa_to_sheet([colHeader, ...colRows]),
    'ResumenColaborador'
  )

  const tipoHeader = [
    'Pausa / Estado',
    'Estado Agente Activo',
    'Categoría',
    'Cantidad',
    'En curso',
    'Excedidas',
    'Tiempo total',
    'Promedio',
  ]
  const tipoRows = opts.resumen.porTipo.map((t) => [
    t.label,
    t.estadoAgenteActivo,
    t.categoria === 'CALIFICACION' ? 'Calificación (no bloquea)' : 'Pausa (bloquea)',
    t.cantidad,
    t.enCurso,
    t.excedidas,
    fmtDuracionSeg(t.tiempoTotalSeg),
    fmtDuracionSeg(t.promedioSeg),
  ])
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.aoa_to_sheet([tipoHeader, ...tipoRows]),
    'ResumenTipo'
  )

  const detHeader = [
    'Fecha',
    'Colaborador',
    'Correo',
    'Pausa / Estado',
    'Estado Agente Activo',
    'Comportamiento',
    'Tema / Misión / Detalle',
    'Hora inicio',
    'Hora fin',
    'Duración',
    'Límite (min)',
    'Exceso',
    'Estado',
    'Autorización',
    'Bolsa diaria (min)',
    'Minutos solicitados',
    'Bolsa usada',
    'Bolsa restante',
  ]
  const detRows = opts.registros.map((r) => {
    const dur = duracionPausaSeg(r, nowMs)
    const exc = excesoPausaCc(r, nowMs)
    return [
      r.fecha,
      nombreDe(r.agenteEmail),
      r.agenteEmail,
      r.label,
      r.estadoAgenteActivo,
      esPausaBloqueanteCc(r) ? 'Bloquea formulario' : 'Operativo (no bloquea)',
      r.detalle || '',
      fmtHoraSv(r.startedAt),
      r.endedAt ? fmtHoraSv(r.endedAt) : 'En curso',
      fmtDuracionSeg(dur),
      r.limiteMin != null ? r.limiteMin : 'Sin límite',
      exc.excedida ? textoExcesoPausaCc(r, nowMs) : 'En tiempo',
      r.endedAt ? 'Finalizada' : 'En curso',
      etiquetaAutorizacionPausaCc(r, opts.directorioNombres),
      ...columnasBolsa(bolsaDeRegistroCc(r, nowMs), r.minutosSolicitados),
    ]
  })
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.aoa_to_sheet([detHeader, ...detRows]),
    'Detalle'
  )

  XLSX.writeFile(wb, `REPORTE_PAUSAS_CC_${opts.criterios.desde}_${opts.criterios.hasta}.xlsx`)
}

export function exportarPdfPausasCc(opts: {
  registros: PausaRegistroCc[]
  resumen: ResumenGeneralPausasCc
  criterios: CriteriosReportePausasCc
  nowMs?: number
  /** Nombre del colaborador según registro (por correo). */
  nombreColaborador?: (email: string) => string
}): void {
  const nowMs = opts.nowMs ?? Date.now()
  const nombreDe = (email: string) =>
    opts.nombreColaborador ? opts.nombreColaborador(email) : nombreColaboradorDesdeEmail(email)
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'letter' })
  const margin = 14
  const pageW = doc.internal.pageSize.getWidth()
  const pageH = doc.internal.pageSize.getHeight()
  let y = 16

  const checkPage = (needed = 12) => {
    if (y + needed > pageH - 14) {
      doc.addPage()
      y = 16
    }
  }

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(13)
  doc.setTextColor(22, 45, 92)
  doc.text('MINISTERIO DE TRABAJO Y PREVISIÓN SOCIAL — CALL CENTER 130', margin, y)
  y += 6
  doc.setFontSize(11)
  doc.text('REPORTE DE PAUSAS Y ESTADOS DE CALIFICACIÓN', margin, y)
  y += 6

  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8.5)
  doc.setTextColor(60, 60, 60)
  doc.text(
    `Período: ${opts.criterios.desde} al ${opts.criterios.hasta}  |  Colaborador: ${
      opts.criterios.colaborador || 'Todos'
    }  |  Pausa: ${opts.criterios.tipoPausa || 'Todas'}`,
    margin,
    y
  )
  y += 5
  doc.text(
    `Registros: ${opts.resumen.total}  |  Pausas bloqueantes: ${opts.resumen.pausasBloqueantes}  |  Correo/Buzón: ${opts.resumen.calificaciones}  |  Excedidas: ${opts.resumen.excedidas}  |  Tiempo total: ${fmtDuracionSeg(opts.resumen.tiempoTotalSeg)}`,
    margin,
    y
  )
  y += 6

  // Resumen por colaborador
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(9.5)
  doc.setTextColor(22, 45, 92)
  doc.text('Resumen por colaborador', margin, y)
  y += 4.5

  doc.setFontSize(8)
  doc.setFillColor(238, 242, 248)
  doc.rect(margin, y - 3.5, pageW - margin * 2, 5.5, 'F')
  doc.text('Colaborador', margin + 2, y)
  doc.text('Reg.', margin + 88, y)
  doc.text('Pausas', margin + 104, y)
  doc.text('Correo/Buzón', margin + 124, y)
  doc.text('Exced.', margin + 154, y)
  doc.text('T. Pausas', margin + 174, y)
  doc.text('T. Correo/Buzón', margin + 204, y)
  doc.text('T. Total', margin + 236, y)
  y += 4.5

  doc.setFont('helvetica', 'normal')
  doc.setTextColor(30, 30, 30)
  for (const c of opts.resumen.porColaborador) {
    checkPage(6)
    doc.text(`${opts.nombreColaborador ? nombreDe(c.email) : c.nombre} (${c.email})`.slice(0, 48), margin + 2, y)
    doc.text(String(c.totalRegistros), margin + 88, y)
    doc.text(String(c.pausasBloqueantes), margin + 104, y)
    doc.text(String(c.calificaciones), margin + 124, y)
    doc.text(String(c.excedidas), margin + 154, y)
    doc.text(fmtDuracionSeg(c.tiempoPausasSeg), margin + 174, y)
    doc.text(fmtDuracionSeg(c.tiempoCorreoBuzonSeg), margin + 204, y)
    doc.text(fmtDuracionSeg(c.tiempoTotalSeg), margin + 236, y)
    y += 4.8
  }

  y += 4
  checkPage(14)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(9.5)
  doc.setTextColor(22, 45, 92)
  doc.text('Detalle de registros', margin, y)
  y += 4.5

  doc.setFontSize(8)
  doc.setFillColor(238, 242, 248)
  doc.rect(margin, y - 3.5, pageW - margin * 2, 5.5, 'F')
  doc.text('Fecha', margin + 2, y)
  doc.text('Colaborador', margin + 24, y)
  doc.text('Pausa / Estado', margin + 74, y)
  doc.text('Tema / Misión / Detalle', margin + 114, y)
  doc.text('Inicio', margin + 178, y)
  doc.text('Fin', margin + 198, y)
  doc.text('Duración', margin + 218, y)
  doc.text('Cumplim.', margin + 238, y)
  y += 4.5

  doc.setFont('helvetica', 'normal')
  doc.setTextColor(30, 30, 30)
  for (const r of opts.registros) {
    checkPage(6)
    const dur = duracionPausaSeg(r, nowMs)
    const exc = excesoPausaCc(r, nowMs)
    doc.text(r.fecha, margin + 2, y)
    doc.text(nombreDe(r.agenteEmail).slice(0, 26), margin + 24, y)
    doc.text(r.label.slice(0, 22), margin + 74, y)
    doc.text((r.detalle || '—').slice(0, 34), margin + 114, y)
    doc.text(fmtHoraSv(r.startedAt), margin + 178, y)
    doc.text(r.endedAt ? fmtHoraSv(r.endedAt) : 'En curso', margin + 198, y)
    doc.text(fmtDuracionSeg(dur), margin + 218, y)
    doc.text(exc.excedida ? textoExcesoPausaCc(r, nowMs) : r.endedAt ? 'OK' : 'Activo', margin + 238, y)
    const bolsa = bolsaDeRegistroCc(r, nowMs)
    if (bolsa) {
      doc.setFontSize(6.5)
      doc.text(
        `Bolsa ${bolsa.bolsaMin} min${typeof r.minutosSolicitados === 'number' ? ` · solicitó ${r.minutosSolicitados} min` : ''} · usados ${fmtDuracionSeg(bolsa.usadoSeg)} · restan ${fmtDuracionSeg(bolsa.restanteSeg)}`,
        margin + 74,
        y + 2.6
      )
      doc.setFontSize(8)
      y += 2.8
    }
    y += 4.8
  }

  doc.save(`REPORTE_PAUSAS_CC_${opts.criterios.desde}_${opts.criterios.hasta}.pdf`)
}
