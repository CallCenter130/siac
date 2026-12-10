/**
 * Exportación Excel (.xlsx) y PDF (jsPDF) del Informe Semanal — Call Center 130.
 */
import * as XLSX from 'xlsx'
import { jsPDF } from 'jspdf'
import {
  DEPT_SHAPES_SV,
  etiquetaDiaCompleto,
  etiquetaDiaCorto,
  resumirPromediosColaboradorCc,
  type ConteoZonaSv,
  type DatosPlantaSemanalCc,
  type InformeSemanalCc,
} from './informeSemanalCc'
import {
  calcularMetaDiariaLlamadasCc,
  COLABORADORES_EVALUADOS_DEFAULT,
  describirFormulaMetaKpiCc,
  PISO_GESTIONES_DIA_DEFAULT,
  type ModoMetaDiariaCc,
} from './kpiSemanalCc'
import { fmtDuracionSeg } from './pausasCc'
import {
  LABEL_ESTADO_REVISION_QUEJA,
  LABEL_RESULTADO_MONITOREO_QUEJA,
  fechaHoraSvLegible,
} from './quejasRevisionCc'
import { notaExcluidasQuejasCc } from './quejasInformeSemanalCc'

export function exportarExcelInformeSemanalCc(inf: InformeSemanalCc): void {
  const wb = XLSX.utils.book_new()
  const p = inf.planta
  const c = inf.captura
  const colabLabel =
    inf.colaboradorFiltro === 'TODOS' ? 'Todos' : inf.colaboradorFiltro

  // Hoja 1: Resumen Ejecutivo (Planta + Captura + Pausas)
  const resumenAoA: (string | number)[][] = [
    ['MINISTERIO DE TRABAJO Y PREVISIÓN SOCIAL — CALL CENTER 130'],
    ['INFORME SEMANAL DE GESTIÓN Y OPERACIÓN'],
    ['Semana / Ciclo', `Semana #${inf.semanaNum} · Ciclo Jueves a Miércoles`],
    ['Período', `${etiquetaDiaCompleto(inf.desde)} al ${etiquetaDiaCompleto(inf.hasta)}`],
    ['Filtro colaborador', colabLabel],
    [],
    ['1. INFORMACIÓN SEGÚN PLANTA TELEFÓNICA', p.detalleFuente || p.fuente],
    ['Contestadas', p.contestadas],
    ['No contestadas', p.noContestadas],
    ['Total llamadas', p.totalLlamadas],
    ['Duración promedio llamada (seg)', p.duracionPromedioSeg],
    ['Total operación (horas)', p.totalOperacionHoras],
    ['Nivel de servicio (%)', p.nivelServicioPct],
    ['Completadas (%)', p.completadaPct],
    ['Abandonadas (%)', p.abandonadaPct],
    [],
    ['2. INFORMACIÓN SEGÚN CAPTURA DE DATOS (SIAC)'],
    ['Hombres atendidos', c.kpis.hombresAtendidos],
    ['Mujeres atendidas', c.kpis.mujeresAtendidas],
    ['Sin dato de sexo', c.kpis.sinDatoSexo],
    ['No contestan (Conmutador / No contesta)', c.kpis.noContestan],
    ['Usuarios atendidos (total gestiones)', c.kpis.usuariosAtendidos],
    ['Asesorías', c.kpis.asesorias],
    ['Denuncias (Solicitudes de inspección)', c.kpis.denuncias],
    ['Quejas', c.kpis.quejas],
    ['Otras gestiones', c.kpis.otras],
    [],
    ['3. ESTADÍSTICO DE PAUSAS Y ESTADOS DE CALIFICACIÓN'],
    ['Total registros', inf.pausas.total],
    ['Pausas bloqueantes', inf.pausas.pausasBloqueantes],
    [
      'Tiempo pausas bloqueantes',
      fmtDuracionSeg(
        inf.pausas.porColaborador.reduce((s, col) => s + col.tiempoPausasSeg, 0)
      ),
    ],
    ['Calificación Correo / Buzón', inf.pausas.calificaciones],
    [
      'Tiempo Correo / Buzón',
      fmtDuracionSeg(
        inf.pausas.porColaborador.reduce((s, col) => s + col.tiempoCorreoBuzonSeg, 0)
      ),
    ],
    ['Pausas excedidas', inf.pausas.excedidas],
    ['Tiempo promedio por registro', fmtDuracionSeg(inf.pausas.tiempoPromedioSeg)],
    [],
    ['5. QUEJAS (ver hoja «Quejas»)'],
    ['Quejas incluidas (aprobadas o monitoreadas)', inf.quejas.total],
    ...(inf.quejas.excluidas && inf.quejas.excluidas.total > 0
      ? [['Nota', notaExcluidasQuejasCc(inf.quejas.excluidas)]]
      : []),
  ]
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(resumenAoA), 'Resumen')

  // Hoja 2: Gestión por Colaborador (Matriz fecha × colaborador)
  const colHeaders = [
    'Colaborador',
    'Correo',
    ...c.porColaborador.fechas.map((f) => etiquetaDiaCorto(f)),
    'Total',
  ]
  const colRows = c.porColaborador.filas.map((row) => [
    row.nombre,
    row.email,
    ...c.porColaborador.fechas.map((f) => row.porDia[f] || 0),
    row.total,
  ])
  const colTotalRow: (string | number)[] = [
    'TOTAL GENERAL',
    '',
    ...c.porColaborador.fechas.map((f) => c.porColaborador.totalesDia[f] || 0),
    c.porColaborador.totalGeneral,
  ]
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.aoa_to_sheet([colHeaders, ...colRows, colTotalRow]),
    'CapturaColaborador'
  )

  // Hoja 3: Desgloses de Captura (Zona, Día, Hora, Servicio, Sexo, Canal)
  const desgloseAoA: (string | number)[][] = [
    ['ZONA GEOGRÁFICA (DEPARTAMENTO)', 'ISO', 'GESTIONES', '%'],
    ...c.porZona.map((z) => [z.label, z.iso, z.count, z.pct]),
    ['Extranjero / Troncal Intl.', 'EXTRANJERO', c.fueraSv, ''],
    ['Sin departamento registrado', 'SIN_DATO', c.sinZona, ''],
    [],
    ['GESTIÓN POR DÍA', 'FECHA', 'GESTIONES', '%'],
    ...c.porDia.map((d) => [d.label, d.fecha, d.count, d.pct]),
    [],
    ['GESTIÓN POR HORA (EL SALVADOR)', 'HORA', 'GESTIONES', '%'],
    ...c.porHora.map((h) => [h.label, h.hora, h.count, h.pct]),
    [],
    ['GESTIÓN POR TIPO DE SERVICIO', '', 'GESTIONES', '%'],
    ...c.porTipoServicio.map((t) => [t.label, t.key, t.count, t.pct]),
    [],
    ['GESTIÓN POR CANAL DE CONTACTO', '', 'GESTIONES', '%'],
    ...c.porCanal.map((ch) => [ch.label, ch.key, ch.count, ch.pct]),
    [],
    ['GESTIÓN POR SEXO', '', 'GESTIONES', '%'],
    ...c.porSexo.map((sx) => [sx.label, sx.key, sx.count, sx.pct]),
  ]
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.aoa_to_sheet(desgloseAoA),
    'DesglosesCaptura'
  )

  // Hoja 4: Estadístico de Pausas
  const pausasAoA: (string | number)[][] = [
    ['POR TIPO DE PAUSA / ESTADO', 'CATEGORÍA', 'CANTIDAD', 'EN CURSO', 'EXCEDIDAS', 'TIEMPO TOTAL', 'PROMEDIO'],
    ...inf.pausas.porTipo.map((t) => [
      t.label,
      t.categoria === 'CALIFICACION' ? 'Calificación (no bloquea)' : 'Pausa bloqueante',
      t.cantidad,
      t.enCurso,
      t.excedidas,
      fmtDuracionSeg(t.tiempoTotalSeg),
      fmtDuracionSeg(t.promedioSeg),
    ]),
    [],
    ['POR COLABORADOR', 'CORREO', 'REGISTROS', 'PAUSAS BLOQ.', 'CORREO/BUZÓN', 'EXCEDIDAS', 'T. PAUSAS', 'T. CORREO/BUZÓN', 'T. TOTAL'],
    ...inf.pausas.porColaborador.map((col) => [
      col.nombre,
      col.email,
      col.totalRegistros,
      col.pausasBloqueantes,
      col.calificaciones,
      col.excedidas,
      fmtDuracionSeg(col.tiempoPausasSeg),
      fmtDuracionSeg(col.tiempoCorreoBuzonSeg),
      fmtDuracionSeg(col.tiempoTotalSeg),
    ]),
  ]
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.aoa_to_sheet(pausasAoA),
    'EstadisticoPausas'
  )

  // Hoja 5: Planta Telefónica (Día / Hora)
  const plantaAoA: (string | number)[][] = [
    ['PLANTA TELEFÓNICA — DESGLOSE POR DÍA', 'COMPLETADAS', 'ABANDONADAS', 'TOTAL'],
    ...p.porDia.map((d) => [d.fecha, d.completadas, d.abandonadas, d.total]),
    [],
    ['PLANTA TELEFÓNICA — DESGLOSE POR HORA', 'COMPLETADAS', 'ABANDONADAS', 'TOTAL'],
    ...p.porHora.map((h) => [h.label, h.completadas, h.abandonadas, h.total]),
  ]
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.aoa_to_sheet(plantaAoA),
    'PlantaTelefonica'
  )

  // Hoja 6: Comentarios del Informe (Incidentes + Piso)
  const comHeader = [
    'Origen',
    'Folio',
    'Fecha',
    'Sem.',
    'Supervisor',
    'Categoría',
    'Prioridad',
    'KPI afectado',
    'Turno',
    'Agente(s)',
    'Descripción',
    'Acción / Solución',
    'Impacto en métricas',
    'Escalamiento',
    'Estado',
  ]
  const comRows = inf.comentariosUnificados.map((cItem) => [
    cItem.origen,
    cItem.folio,
    cItem.fecha,
    `Sem ${cItem.semanaNum}`,
    cItem.supervisor,
    cItem.categoria,
    cItem.prioridad,
    cItem.kpiAfectado,
    cItem.turno,
    cItem.agentes,
    cItem.descripcion,
    cItem.accion,
    cItem.impactoMetricas,
    cItem.requiereEscalamiento,
    cItem.estado,
  ])
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.aoa_to_sheet([comHeader, ...comRows]),
    'Comentarios'
  )

  // Hoja: Quejas (sección final del informe)
  const q = inf.quejas
  const pctTxt = (x: number) => Math.round(x * 10) / 10
  const rc = q.revisionConteo
  const quejasAoA: (string | number)[][] = [
    ['5. QUEJAS'],
    ['Quejas incluidas (aprobadas o monitoreadas)', q.total],
    ['Quejas registradas en el período', q.totalRegistradas ?? q.total],
    ...(q.revisionDisponible
      ? [
          ['Aprobadas por el supervisor', rc.APROBADA],
          ['Monitoreadas (con resultado)', rc.MONITOREADA],
          ...(q.excluidas && q.excluidas.total > 0 ? [['Nota', notaExcluidasQuejasCc(q.excluidas)]] : []),
        ]
      : [['Revisión de calidad', 'No disponible al generar el informe: se muestran todas las quejas registradas']]),
    ['Con datos incompletos (dirección, sede o motivo)', q.incompletas],
    [],
    ['POR DIRECCIÓN DENUNCIADA'],
    ['Dirección', 'Cantidad', '%'],
    ...q.porDireccion.map((r) => [r.label, r.count, pctTxt(r.pct)]),
    [],
    ['POR MOTIVO (una queja con varios motivos cuenta en cada uno)'],
    ['Motivo', 'Cantidad', '%'],
    ...q.porMotivo.map((r) => [r.label, r.count, pctTxt(r.pct)]),
    [],
    ['DETALLE DE LAS QUEJAS'],
    [
      'Fecha',
      'Hora',
      'Ticket',
      'Dirección',
      'Sede',
      'Motivos',
      'Canal',
      'Servicio',
      'Colaborador',
      'Resumen / comentario del usuario',
      'Comentario del agente',
      'Estado de revisión',
      'Revisado por',
      'Fecha de revisión',
      'Comentario del supervisor',
      'Resultado de Monitoreo',
      'Observación de Monitoreo',
      'Datos faltantes',
      'Modificada tras la revisión',
    ],
    ...q.detalle.map((d) => [
      d.fechaSv,
      d.hora,
      d.ticket,
      d.direccion,
      d.sede,
      d.motivos.join(' · '),
      d.canal,
      d.tipoServicio,
      d.colaborador,
      d.resumen,
      d.comentarioColaborador,
      d.estadoRevision ? LABEL_ESTADO_REVISION_QUEJA[d.estadoRevision] : '',
      d.revision?.revisadoPorNombre || d.revision?.revisadoPorEmail || '',
      d.revision?.revisadoEn ? fechaHoraSvLegible(d.revision.revisadoEn) : '',
      d.revision?.comentario || '',
      d.revision?.resultado ? LABEL_RESULTADO_MONITOREO_QUEJA[d.revision.resultado] : '',
      d.revision?.observacionMonitoreo || '',
      d.datosFaltantes.join(', '),
      d.revision?.modificadaTrasRevision ? 'Sí' : '',
    ]),
  ]
  const wsQuejas = XLSX.utils.aoa_to_sheet(quejasAoA)
  wsQuejas['!cols'] = [
    { wch: 12 }, { wch: 7 }, { wch: 24 }, { wch: 36 }, { wch: 28 }, { wch: 34 }, { wch: 18 }, { wch: 18 },
    { wch: 26 }, { wch: 70 }, { wch: 70 }, { wch: 22 }, { wch: 26 }, { wch: 17 }, { wch: 50 }, { wch: 20 },
    { wch: 50 }, { wch: 22 }, { wch: 14 },
  ]
  XLSX.utils.book_append_sheet(wb, wsQuejas, 'Quejas')

  XLSX.writeFile(wb, `INFORME_SEMANAL_CC_${inf.desde}_${inf.hasta}.xlsx`)
}

export type OpcionesPdfInformeSemanalCc = {
  soloDiasHabiles?: boolean
  excluirMaxGestiones?: number
  kpiExigidoMeta?: {
    metaPorAgenteDia: number
    fuente: string
    totalRecibidas: number
    dias: number
    agentesActivos: number
    metaPorDemanda?: number
    pisoGestionesDia?: number
    pisoAplicado?: boolean
    modo?: ModoMetaDiariaCc
  } | null
}

type Rgb = readonly [number, number, number]

const PDF_COLORS = {
  NAVY: [17, 61, 145] as Rgb,
  NAVY_DARK: [15, 45, 107] as Rgb,
  SLATE_900: [15, 23, 42] as Rgb,
  SLATE_800: [30, 41, 59] as Rgb,
  SLATE_700: [51, 65, 85] as Rgb,
  SLATE_500: [100, 116, 139] as Rgb,
  SLATE_400: [148, 163, 184] as Rgb,
  LINE: [203, 213, 225] as Rgb,
  LINE_SOFT: [226, 232, 240] as Rgb,
  BG_SOFT: [248, 250, 252] as Rgb,
  BG_TRACK: [241, 245, 249] as Rgb,
  MIST: [239, 246, 255] as Rgb,
  WHITE: [255, 255, 255] as Rgb,
  EMERALD: [22, 163, 74] as Rgb,
  EMERALD_TEXT: [21, 128, 61] as Rgb,
  EMERALD_BG: [236, 253, 245] as Rgb,
  EMERALD_LINE: [167, 243, 208] as Rgb,
  ROSE: [220, 38, 38] as Rgb,
  ROSE_TEXT: [190, 18, 60] as Rgb,
  ROSE_BG: [255, 241, 242] as Rgb,
  AMBER: [217, 119, 6] as Rgb,
  AMBER_TEXT: [146, 64, 14] as Rgb,
  AMBER_BG: [255, 251, 235] as Rgb,
  AMBER_LINE: [253, 230, 138] as Rgb,
  BLUE_BAR: [37, 99, 235] as Rgb,
  INDIGO_BAR: [79, 70, 229] as Rgb,
  SKY_BAR: [3, 105, 161] as Rgb,
}

function pdfSafeText(s: string): string {
  return String(s || '')
    .replace(/≤/g, '<=')
    .replace(/≥/g, '>=')
    .replace(/→/g, '->')
    .replace(/↔/g, '<->')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
}

function fmtNum(n: number): string {
  return (Number(n) || 0).toLocaleString('es-SV', {
    maximumFractionDigits: 2,
  })
}

function truncText(
  doc: jsPDF,
  text: string,
  maxWidth: number
): string {
  const clean = pdfSafeText(text)
  if (doc.getTextWidth(clean) <= maxWidth) return clean
  let out = clean
  while (out.length > 1 && doc.getTextWidth(`${out}…`) > maxWidth) {
    out = out.slice(0, -1)
  }
  return `${out}…`
}

function renderDonutEventosDataUrl(planta: DatosPlantaSemanalCc): string | null {
  if (typeof document === 'undefined') return null
  try {
    const size = 320
    const canvas = document.createElement('canvas')
    canvas.width = size
    canvas.height = size
    const ctx = canvas.getContext('2d')
    if (!ctx) return null

    const cx = size / 2
    const cy = size / 2
    const radius = 116
    const ringW = 36

    ctx.clearRect(0, 0, size, size)

    // Base ring
    ctx.beginPath()
    ctx.arc(cx, cy, radius, 0, Math.PI * 2)
    ctx.strokeStyle = '#e2e8f0'
    ctx.lineWidth = ringW
    ctx.stroke()

    if (planta.totalLlamadas > 0) {
      const start = -Math.PI / 2
      const compAngle = (Math.max(0, Math.min(100, planta.completadaPct)) / 100) * Math.PI * 2
      const abanAngle = (Math.max(0, Math.min(100, planta.abandonadaPct)) / 100) * Math.PI * 2

      if (compAngle > 0.001) {
        ctx.beginPath()
        ctx.arc(cx, cy, radius, start, start + compAngle)
        ctx.strokeStyle = '#16a34a'
        ctx.lineWidth = ringW
        ctx.stroke()
      }
      if (abanAngle > 0.001) {
        ctx.beginPath()
        ctx.arc(cx, cy, radius, start + compAngle, start + compAngle + abanAngle)
        ctx.strokeStyle = '#dc2626'
        ctx.lineWidth = ringW
        ctx.stroke()
      }
    }

    // Center text
    ctx.fillStyle = '#113d91'
    ctx.font = 'bold 46px Helvetica, Arial, sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(fmtNum(planta.totalLlamadas), cx, cy - 10)

    ctx.fillStyle = '#64748b'
    ctx.font = 'bold 20px Helvetica, Arial, sans-serif'
    ctx.fillText('TOTAL', cx, cy + 26)

    return canvas.toDataURL('image/png')
  } catch {
    return null
  }
}

function colorFondoDeptMapa(count: number, max: number): string {
  if (!count || max <= 0) return '#e2e8f0'
  const r = count / max
  if (r >= 0.75) return '#93c5fd'
  if (r >= 0.45) return '#bfdbfe'
  if (r >= 0.15) return '#dbeafe'
  return '#eff6ff'
}

function renderMapaElSalvadorDataUrl(
  zonas: ConteoZonaSv[],
  fueraSv: number,
  sinZona: number
): string | null {
  if (typeof document === 'undefined') return null
  try {
    const w = 1240
    const h = 640
    const scale = 2
    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    const ctx = canvas.getContext('2d')
    if (!ctx) return null

    const byIso = new Map(zonas.map((z) => [z.iso, z]))
    const maxCount = Math.max(1, ...zonas.map((z) => z.count))

    // Fondo cartográfico suave estilo DataStudio / OSM claro
    ctx.fillStyle = '#f1f5f9'
    ctx.fillRect(0, 0, w, h)

    // Cuadrícula sutil
    ctx.strokeStyle = '#e2e8f0'
    ctx.lineWidth = 1
    for (let gx = 80; gx < w; gx += 120) {
      ctx.beginPath()
      ctx.moveTo(gx, 0)
      ctx.lineTo(gx, h - 54)
      ctx.stroke()
    }
    for (let gy = 60; gy < h - 54; gy += 120) {
      ctx.beginPath()
      ctx.moveTo(0, gy)
      ctx.lineTo(w, gy)
      ctx.stroke()
    }

    // Dibujar los 14 polígonos departamentales
    for (const shape of DEPT_SHAPES_SV) {
      const info = byIso.get(shape.iso)
      const count = info?.count || 0

      ctx.beginPath()
      shape.points.forEach(([px, py], idx) => {
        const sx = px * scale
        const sy = py * scale + 10
        if (idx === 0) ctx.moveTo(sx, sy)
        else ctx.lineTo(sx, sy)
      })
      ctx.closePath()
      ctx.fillStyle = colorFondoDeptMapa(count, maxCount)
      ctx.fill()
      ctx.lineWidth = 2.4
      ctx.strokeStyle = '#ffffff'
      ctx.stroke()
      ctx.lineWidth = 0.8
      ctx.strokeStyle = '#cbd5e1'
      ctx.stroke()
    }

    // Dibujar burbujas proporcionales estilo DataStudio/OSM ordenadas de menor a mayor para que las pequeñas no queden ocultas
    const sortedShapes = [...DEPT_SHAPES_SV].sort((a, b) => {
      const ca = byIso.get(a.iso)?.count || 0
      const cb = byIso.get(b.iso)?.count || 0
      return cb - ca
    })

    for (const shape of sortedShapes) {
      const info = byIso.get(shape.iso)
      const count = info?.count || 0
      const cx = shape.cx * scale
      const cy = shape.cy * scale + 10

      if (count > 0) {
        const radius = 14 + Math.sqrt(count / maxCount) * 48
        ctx.beginPath()
        ctx.arc(cx, cy, radius, 0, Math.PI * 2)
        ctx.fillStyle = 'rgba(37, 99, 235, 0.48)'
        ctx.fill()
        ctx.lineWidth = 2.6
        ctx.strokeStyle = '#1d4ed8'
        ctx.stroke()

        // Número de gestiones
        ctx.font = 'bold 21px Helvetica, Arial, sans-serif'
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillStyle = radius >= 24 ? '#ffffff' : '#0f2d6b'
        const textY = radius >= 24 ? cy : cy - radius - 13
        if (radius < 24) {
          // Etiqueta limpia con contorno blanco para legibilidad
          ctx.lineWidth = 4
          ctx.strokeStyle = 'rgba(255,255,255,0.9)'
          ctx.strokeText(String(count), cx, textY)
        }
        ctx.fillText(String(count), cx, textY)
      } else {
        ctx.beginPath()
        ctx.arc(cx, cy, 7, 0, Math.PI * 2)
        ctx.fillStyle = 'rgba(148, 163, 184, 0.35)'
        ctx.fill()
        ctx.lineWidth = 1.5
        ctx.strokeStyle = '#94a3b8'
        ctx.stroke()
      }
    }

    // Barra inferior de leyenda
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, h - 54, w, 54)
    ctx.strokeStyle = '#e2e8f0'
    ctx.lineWidth = 1.5
    ctx.beginPath()
    ctx.moveTo(0, h - 54)
    ctx.lineTo(w, h - 54)
    ctx.stroke()

    // Burbuja pequeña
    ctx.beginPath()
    ctx.arc(36, h - 27, 9, 0, Math.PI * 2)
    ctx.fillStyle = 'rgba(59, 130, 246, 0.5)'
    ctx.fill()
    ctx.lineWidth = 2
    ctx.strokeStyle = '#2563eb'
    ctx.stroke()

    ctx.fillStyle = '#475569'
    ctx.font = '21px Helvetica, Arial, sans-serif'
    ctx.textAlign = 'left'
    ctx.textBaseline = 'middle'
    ctx.fillText('Menor volumen', 56, h - 26)

    // Burbuja grande
    ctx.beginPath()
    ctx.arc(248, h - 27, 15, 0, Math.PI * 2)
    ctx.fillStyle = 'rgba(59, 130, 246, 0.5)'
    ctx.fill()
    ctx.lineWidth = 2
    ctx.strokeStyle = '#2563eb'
    ctx.stroke()
    ctx.fillStyle = '#475569'
    ctx.fillText('Mayor volumen', 274, h - 26)

    if (fueraSv > 0 || sinZona > 0) {
      const partes: string[] = []
      if (fueraSv > 0) partes.push(`Extranjero: ${fueraSv}`)
      if (sinZona > 0) partes.push(`Sin especificar: ${sinZona}`)
      ctx.textAlign = 'right'
      ctx.fillStyle = '#475569'
      ctx.fillText(partes.join(' · '), w - 26, h - 26)
    }

    return canvas.toDataURL('image/png')
  } catch {
    return null
  }
}

export function exportarPdfInformeSemanalCc(
  inf: InformeSemanalCc,
  opts?: OpcionesPdfInformeSemanalCc
): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'letter' })
  const margin = 11
  const pageW = doc.internal.pageSize.getWidth()
  const pageH = doc.internal.pageSize.getHeight()
  const contentW = pageW - margin * 2
  const bottomLimit = pageH - 13
  let y = 12

  const setColor = (rgb: Rgb) => doc.setTextColor(rgb[0], rgb[1], rgb[2])
  const setFill = (rgb: Rgb) => doc.setFillColor(rgb[0], rgb[1], rgb[2])
  const setDraw = (rgb: Rgb) => doc.setDrawColor(rgb[0], rgb[1], rgb[2])

  const drawContHeader = () => {
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(7.5)
    setColor(PDF_COLORS.NAVY)
    doc.text('MTPS · CALL CENTER 130 — INFORME SEMANAL', margin, 9)
    doc.setFont('helvetica', 'normal')
    setColor(PDF_COLORS.SLATE_500)
    doc.text(
      `Semana #${inf.semanaNum} · ${etiquetaDiaCompleto(inf.desde)} — ${etiquetaDiaCompleto(inf.hasta)}`,
      pageW - margin,
      9,
      { align: 'right' }
    )
    setDraw(PDF_COLORS.LINE_SOFT)
    doc.setLineWidth(0.25)
    doc.line(margin, 11, pageW - margin, 11)
  }

  const checkPage = (needed = 12): boolean => {
    if (y + needed > bottomLimit) {
      doc.addPage()
      drawContHeader()
      y = 15
      return true
    }
    return false
  }

  const drawSectionHeader = (titulo: string, subtitulo?: string) => {
    checkPage(subtitulo ? 16 : 11)
    setFill(PDF_COLORS.NAVY)
    doc.roundedRect(margin, y, contentW, 6.8, 1.2, 1.2, 'F')
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(9)
    setColor(PDF_COLORS.WHITE)
    doc.text(pdfSafeText(titulo), margin + 3, y + 4.7)
    y += 8.6
    if (subtitulo) {
      doc.setFont('helvetica', 'normal')
      doc.setFontSize(7.5)
      setColor(PDF_COLORS.SLATE_500)
      const lines = doc.splitTextToSize(pdfSafeText(subtitulo), contentW)
      doc.text(lines, margin, y + 2)
      y += lines.length * 3.4 + 1.5
    }
  }

  const drawKpiCard = (
    x: number,
    cardY: number,
    w: number,
    h: number,
    label: string,
    value: string,
    optsCard?: {
      valueColor?: Rgb
      bgColor?: Rgb
      borderColor?: Rgb
      labelColor?: Rgb
      subText?: string
      fontSizeVal?: number
    }
  ) => {
    setFill(optsCard?.bgColor ?? PDF_COLORS.BG_SOFT)
    setDraw(optsCard?.borderColor ?? PDF_COLORS.LINE)
    doc.setLineWidth(0.25)
    doc.roundedRect(x, cardY, w, h, 1.6, 1.6, 'FD')

    doc.setFont('helvetica', 'bold')
    doc.setFontSize(6.2)
    setColor(optsCard?.labelColor ?? PDF_COLORS.SLATE_500)
    doc.text(truncText(doc, label.toUpperCase(), w - 4), x + 2.5, cardY + 4.4)

    doc.setFont('helvetica', 'bold')
    doc.setFontSize(optsCard?.fontSizeVal ?? 13)
    setColor(optsCard?.valueColor ?? PDF_COLORS.NAVY)
    doc.text(truncText(doc, value, w - 4), x + 2.5, cardY + 10.8)

    if (optsCard?.subText) {
      doc.setFont('helvetica', 'normal')
      doc.setFontSize(6.2)
      setColor(PDF_COLORS.SLATE_500)
      doc.text(truncText(doc, optsCard.subText, w - 4), x + 2.5, cardY + h - 2.3)
    }
  }

  const drawBarListCard = (
    x: number,
    cardY: number,
    w: number,
    h: number,
    titulo: string,
    items: Array<{ label: string; count: number; pct: number }>,
    barRgb: Rgb,
    emptyText = 'Sin datos en el período.'
  ) => {
    setFill(PDF_COLORS.WHITE)
    setDraw(PDF_COLORS.LINE)
    doc.setLineWidth(0.25)
    doc.roundedRect(x, cardY, w, h, 1.8, 1.8, 'FD')

    doc.setFont('helvetica', 'bold')
    doc.setFontSize(7.8)
    setColor(PDF_COLORS.NAVY)
    doc.text(truncText(doc, titulo.toUpperCase(), w - 6), x + 3, cardY + 5.2)

    setDraw(PDF_COLORS.LINE_SOFT)
    doc.line(x + 3, cardY + 6.8, x + w - 3, cardY + 6.8)

    if (items.length === 0) {
      doc.setFont('helvetica', 'normal')
      doc.setFontSize(7.5)
      setColor(PDF_COLORS.SLATE_400)
      doc.text(pdfSafeText(emptyText), x + w / 2, cardY + h / 2 + 2, {
        align: 'center',
      })
      return
    }

    const maxCount = Math.max(1, ...items.map((i) => i.count))
    let rowY = cardY + 11.2
    for (const item of items) {
      const rightStr = `${fmtNum(item.count)} (${item.pct}%)`
      doc.setFont('helvetica', 'bold')
      doc.setFontSize(7)
      const rightW = doc.getTextWidth(rightStr) + 3
      const labelW = w - 6 - rightW

      doc.setFont('helvetica', 'normal')
      setColor(PDF_COLORS.SLATE_700)
      doc.text(truncText(doc, item.label, labelW), x + 3, rowY)

      doc.setFont('helvetica', 'bold')
      setColor(PDF_COLORS.NAVY)
      doc.text(fmtNum(item.count), x + w - 3 - doc.getTextWidth(` (${item.pct}%)`), rowY, {
        align: 'right',
      })
      doc.setFont('helvetica', 'normal')
      setColor(PDF_COLORS.SLATE_400)
      doc.text(` (${item.pct}%)`, x + w - 3, rowY, { align: 'right' })

      const barY = rowY + 1.3
      const barW = w - 6
      setFill(PDF_COLORS.BG_TRACK)
      doc.roundedRect(x + 3, barY, barW, 1.9, 0.9, 0.9, 'F')
      if (item.count > 0) {
        const fillW = Math.max(2, (item.count / maxCount) * barW)
        setFill(barRgb)
        doc.roundedRect(x + 3, barY, fillW, 1.9, 0.9, 0.9, 'F')
      }
      rowY += 6.8
    }
  }

  // =====================================================================
  // CABECERA PRINCIPAL
  // =====================================================================
  const colabLabel =
    inf.colaboradorFiltro === 'TODOS'
      ? 'Todos los colaboradores'
      : inf.colaboradorFiltro

  setFill(PDF_COLORS.WHITE)
  setDraw(PDF_COLORS.LINE)
  doc.setLineWidth(0.3)
  doc.roundedRect(margin, y, contentW, 21.5, 2, 2, 'FD')

  // Banda lateral azul
  setFill(PDF_COLORS.NAVY)
  doc.roundedRect(margin, y, 2.5, 21.5, 1, 1, 'F')

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(7.5)
  setColor(PDF_COLORS.SLATE_500)
  doc.text(
    'MINISTERIO DE TRABAJO Y PREVISIÓN SOCIAL · CALL CENTER 130',
    margin + 5.5,
    y + 5.5
  )

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(13.5)
  setColor(PDF_COLORS.NAVY)
  doc.text('CALL CENTER — INFORME SEMANAL', margin + 5.5, y + 11.5)

  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8)
  setColor(PDF_COLORS.SLATE_700)
  doc.text(
    pdfSafeText(
      `Semana #${inf.semanaNum} · Ciclo Jueves a Miércoles  |  Período: ${etiquetaDiaCompleto(
        inf.desde
      )} — ${etiquetaDiaCompleto(inf.hasta)} (${inf.fechas.length} ${
        inf.fechas.length === 1 ? 'día' : 'días'
      })`
    ),
    margin + 5.5,
    y + 16.5
  )
  setColor(PDF_COLORS.SLATE_500)
  doc.setFontSize(7.5)
  doc.text(
    pdfSafeText(`Filtro colaborador: ${colabLabel}`),
    margin + 5.5,
    y + 19.8
  )
  y += 25

  // =====================================================================
  // SECCIÓN 1: INFORMACIÓN SEGÚN PLANTA TELEFÓNICA
  // =====================================================================
  const p = inf.planta
  const fuentePlantaTexto =
    p.detalleFuente ||
    (p.fuente === 'sin_datos'
      ? 'Sin datos en Google Sheet (tbl_transacciones) ni snapshots para este rango.'
      : p.fuente)
  drawSectionHeader(
    '1. INFORMACIÓN SEGÚN PLANTA TELEFÓNICA',
    `Fuente actual: ${fuentePlantaTexto}`
  )

  // 6 KPI Cards en una fila
  const gap1 = 2.4
  const kpi1W = (contentW - gap1 * 5) / 6
  const kpi1H = 15.5
  drawKpiCard(margin, y, kpi1W, kpi1H, 'Contestadas', fmtNum(p.contestadas), {
    valueColor: PDF_COLORS.EMERALD_TEXT,
  })
  drawKpiCard(
    margin + (kpi1W + gap1) * 1,
    y,
    kpi1W,
    kpi1H,
    'No contestadas',
    fmtNum(p.noContestadas),
    { valueColor: PDF_COLORS.ROSE_TEXT }
  )
  drawKpiCard(
    margin + (kpi1W + gap1) * 2,
    y,
    kpi1W,
    kpi1H,
    'Total llamadas',
    fmtNum(p.totalLlamadas),
    { valueColor: PDF_COLORS.NAVY }
  )
  drawKpiCard(
    margin + (kpi1W + gap1) * 3,
    y,
    kpi1W,
    kpi1H,
    'Duración (seg)',
    fmtNum(p.duracionPromedioSeg),
    { valueColor: PDF_COLORS.SLATE_800 }
  )
  drawKpiCard(
    margin + (kpi1W + gap1) * 4,
    y,
    kpi1W,
    kpi1H,
    'Operación (hrs)',
    fmtNum(p.totalOperacionHoras),
    { valueColor: PDF_COLORS.SLATE_800 }
  )
  drawKpiCard(
    margin + (kpi1W + gap1) * 5,
    y,
    kpi1W,
    kpi1H,
    'Nivel servicio',
    `${fmtNum(p.nivelServicioPct)}%`,
    {
      valueColor: PDF_COLORS.NAVY,
      bgColor: PDF_COLORS.MIST,
      labelColor: PDF_COLORS.NAVY,
    }
  )
  y += kpi1H + 3.5

  // 3 tarjetas visuales Planta: Donut | Distribución Día/Hora | Eficiencia
  const seriePlanta = p.porDia.length > 0 ? p.porDia : p.porHora
  const tituloSeriePlanta =
    p.porDia.length > 0
      ? 'DISTRIBUCIÓN POR DÍA (PLANTA)'
      : 'DISTRIBUCIÓN POR HORA (PLANTA)'
  const serieRowsMax = Math.min(seriePlanta.length, 8)
  const cardPlantaH = Math.max(42, 13 + serieRowsMax * 4.2 + 3)

  checkPage(cardPlantaH + 4)
  const col3Gap = 2.6
  const col3W = (contentW - col3Gap * 2) / 3

  // Tarjeta 1: Composición por Evento (Donut)
  setFill(PDF_COLORS.WHITE)
  setDraw(PDF_COLORS.LINE)
  doc.setLineWidth(0.25)
  doc.roundedRect(margin, y, col3W, cardPlantaH, 1.8, 1.8, 'FD')
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(7.4)
  setColor(PDF_COLORS.NAVY)
  doc.text('COMPOSICIÓN POR EVENTO', margin + 3, y + 5.2)

  const donutUrl = renderDonutEventosDataUrl(p)
  if (donutUrl) {
    doc.addImage(donutUrl, 'PNG', margin + 3, y + 8, 22, 22)
  }
  const legX = margin + 26.5
  doc.setFontSize(7.2)
  // Completada legend
  setFill(PDF_COLORS.EMERALD)
  doc.roundedRect(legX, y + 13.5, 2.4, 2.4, 0.5, 0.5, 'F')
  doc.setFont('helvetica', 'bold')
  setColor(PDF_COLORS.SLATE_700)
  doc.text('Completada', legX + 3.6, y + 15.6)
  doc.setFont('helvetica', 'normal')
  setColor(PDF_COLORS.SLATE_500)
  doc.text(
    `${fmtNum(p.contestadas)} (${p.completadaPct}%)`,
    legX + 3.6,
    y + 19.2
  )
  // Abandonada legend
  setFill(PDF_COLORS.ROSE)
  doc.roundedRect(legX, y + 23.5, 2.4, 2.4, 0.5, 0.5, 'F')
  doc.setFont('helvetica', 'bold')
  setColor(PDF_COLORS.SLATE_700)
  doc.text('Abandonada', legX + 3.6, y + 25.6)
  doc.setFont('helvetica', 'normal')
  setColor(PDF_COLORS.SLATE_500)
  doc.text(
    `${fmtNum(p.noContestadas)} (${p.abandonadaPct}%)`,
    legX + 3.6,
    y + 29.2
  )

  // Tarjeta 2: Distribución por Día / Hora (Planta)
  const c2X = margin + col3W + col3Gap
  setFill(PDF_COLORS.WHITE)
  setDraw(PDF_COLORS.LINE)
  doc.roundedRect(c2X, y, col3W, cardPlantaH, 1.8, 1.8, 'FD')
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(7.4)
  setColor(PDF_COLORS.NAVY)
  doc.text(tituloSeriePlanta, c2X + 3, y + 5.2)

  if (seriePlanta.length === 0) {
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(6.8)
    setColor(PDF_COLORS.SLATE_400)
    const msg = doc.splitTextToSize(
      'Sin serie diaria/horaria (carga Sheet tbl_transacciones para ver barras).',
      col3W - 8
    )
    doc.text(msg, c2X + col3W / 2, y + cardPlantaH / 2, { align: 'center' })
  } else {
    const maxS = Math.max(1, ...seriePlanta.map((r) => r.total))
    let sy = y + 10.5
    for (const r of seriePlanta.slice(0, 8)) {
      doc.setFont('helvetica', 'normal')
      doc.setFontSize(6.5)
      setColor(PDF_COLORS.SLATE_700)
      doc.text(truncText(doc, r.label, 12), c2X + 3, sy)

      const barX = c2X + 16
      const barW = col3W - 26.5
      setFill(PDF_COLORS.BG_TRACK)
      doc.roundedRect(barX, sy - 2.3, barW, 2.5, 0.7, 0.7, 'F')
      const cW = (r.completadas / maxS) * barW
      const aW = (r.abandonadas / maxS) * barW
      if (cW > 0.3) {
        setFill(PDF_COLORS.EMERALD)
        doc.rect(barX, sy - 2.3, cW, 2.5, 'F')
      }
      if (aW > 0.3) {
        setFill(PDF_COLORS.ROSE)
        doc.rect(barX + cW, sy - 2.3, aW, 2.5, 'F')
      }

      doc.setFont('helvetica', 'bold')
      doc.setFontSize(6.5)
      setColor(PDF_COLORS.SLATE_700)
      doc.text(String(r.total), c2X + col3W - 3, sy, { align: 'right' })
      sy += 4.2
    }
  }

  // Tarjeta 3: Eficiencia de Atención (Planta)
  const c3X = margin + (col3W + col3Gap) * 2
  setFill(PDF_COLORS.WHITE)
  setDraw(PDF_COLORS.LINE)
  doc.roundedRect(c3X, y, col3W, cardPlantaH, 1.8, 1.8, 'FD')
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(7.4)
  setColor(PDF_COLORS.NAVY)
  doc.text('EFICIENCIA DE ATENCIÓN', c3X + 3, y + 5.2)

  if (p.totalLlamadas === 0) {
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(7)
    setColor(PDF_COLORS.SLATE_400)
    doc.text('Sin llamadas registradas.', c3X + col3W / 2, y + cardPlantaH / 2, {
      align: 'center',
    })
  } else {
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(6.8)
    setColor(PDF_COLORS.EMERALD_TEXT)
    doc.text(`Comp: ${p.completadaPct}%`, c3X + 3, y + 11.5)
    setColor(PDF_COLORS.ROSE_TEXT)
    doc.text(`Aban: ${p.abandonadaPct}%`, c3X + col3W - 3, y + 11.5, {
      align: 'right',
    })

    const efW = col3W - 6
    setFill(PDF_COLORS.BG_TRACK)
    doc.roundedRect(c3X + 3, y + 13.2, efW, 5.5, 1, 1, 'F')
    const compW = (Math.max(0, Math.min(100, p.completadaPct)) / 100) * efW
    const abanW = (Math.max(0, Math.min(100, p.abandonadaPct)) / 100) * efW
    if (compW > 0.4) {
      setFill(PDF_COLORS.EMERALD)
      doc.rect(c3X + 3, y + 13.2, compW, 5.5, 'F')
      if (p.completadaPct >= 18) {
        doc.setFontSize(6.5)
        setColor(PDF_COLORS.WHITE)
        doc.text(`${p.completadaPct}%`, c3X + 3 + compW / 2, y + 16.9, {
          align: 'center',
        })
      }
    }
    if (abanW > 0.4) {
      setFill(PDF_COLORS.ROSE)
      doc.rect(c3X + 3 + compW, y + 13.2, abanW, 5.5, 'F')
      if (p.abandonadaPct >= 18) {
        doc.setFontSize(6.5)
        setColor(PDF_COLORS.WHITE)
        doc.text(`${p.abandonadaPct}%`, c3X + 3 + compW + abanW / 2, y + 16.9, {
          align: 'center',
        })
      }
    }

    setDraw(PDF_COLORS.LINE_SOFT)
    doc.line(c3X + 3, y + 23, c3X + col3W - 3, y + 23)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(6.6)
    setColor(PDF_COLORS.SLATE_500)
    doc.text('Atendidas', c3X + 3, y + 27.5)
    doc.text('Abandonadas', c3X + col3W / 2 + 1, y + 27.5)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(8.5)
    setColor(PDF_COLORS.SLATE_800)
    doc.text(fmtNum(p.contestadas), c3X + 3, y + 32)
    doc.text(fmtNum(p.noContestadas), c3X + col3W / 2 + 1, y + 32)
  }

  y += cardPlantaH + 5

  // =====================================================================
  // SECCIÓN 2: INFORMACIÓN SEGÚN CAPTURA DE DATOS (SIAC)
  // =====================================================================
  drawSectionHeader(
    '2. INFORMACIÓN SEGÚN CAPTURA DE DATOS (SIAC)',
    'Datos consolidados desde las gestiones registradas en SIAC Call Center 130 y fichas ciudadanas.'
  )

  const k = inf.captura.kpis
  const gap2 = 2.6
  const kpi2W = (contentW - gap2 * 3) / 4
  const kpi2H = 14.5

  checkPage(kpi2H * 2 + 6)
  // Fila 1 de KPIs (4)
  drawKpiCard(margin, y, kpi2W, kpi2H, 'Hombres atendidos', fmtNum(k.hombresAtendidos))
  drawKpiCard(
    margin + (kpi2W + gap2) * 1,
    y,
    kpi2W,
    kpi2H,
    'Mujeres atendidas',
    fmtNum(k.mujeresAtendidas)
  )
  drawKpiCard(
    margin + (kpi2W + gap2) * 2,
    y,
    kpi2W,
    kpi2H,
    'No contestan',
    fmtNum(k.noContestan),
    { valueColor: PDF_COLORS.SLATE_800 }
  )
  drawKpiCard(
    margin + (kpi2W + gap2) * 3,
    y,
    kpi2W,
    kpi2H,
    'Usuarios atendidos',
    fmtNum(k.usuariosAtendidos),
    { bgColor: PDF_COLORS.MIST, labelColor: PDF_COLORS.NAVY }
  )
  y += kpi2H + gap2

  // Fila 2 de KPIs (4)
  drawKpiCard(margin, y, kpi2W, kpi2H, 'Asesorías', fmtNum(k.asesorias), {
    bgColor: PDF_COLORS.WHITE,
    valueColor: PDF_COLORS.SLATE_800,
    fontSizeVal: 12,
  })
  drawKpiCard(
    margin + (kpi2W + gap2) * 1,
    y,
    kpi2W,
    kpi2H,
    'Denuncias (Inspección)',
    fmtNum(k.denuncias),
    { bgColor: PDF_COLORS.WHITE, valueColor: PDF_COLORS.SLATE_800, fontSizeVal: 12 }
  )
  drawKpiCard(margin + (kpi2W + gap2) * 2, y, kpi2W, kpi2H, 'Quejas', fmtNum(k.quejas), {
    bgColor: PDF_COLORS.WHITE,
    valueColor: PDF_COLORS.SLATE_800,
    fontSizeVal: 12,
  })
  drawKpiCard(
    margin + (kpi2W + gap2) * 3,
    y,
    kpi2W,
    kpi2H,
    'Otras (Conmutador / CR / Alc.)',
    fmtNum(k.otras),
    { bgColor: PDF_COLORS.WHITE, valueColor: PDF_COLORS.SLATE_800, fontSizeVal: 12 }
  )
  y += kpi2H + 5

  // 2A. Gestión por Zona Geográfica (Mapa El Salvador + Tabla completa 14 deptos)
  const extraZonas =
    (inf.captura.fueraSv > 0 ? 1 : 0) + (inf.captura.sinZona > 0 ? 1 : 0)
  const totalFilasZona = inf.captura.porZona.length + extraZonas
  const tablaZonaH = 7.5 + totalFilasZona * 4.25 + 2
  const mapaCardH = Math.max(66, tablaZonaH)

  checkPage(mapaCardH + 9)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(8.2)
  setColor(PDF_COLORS.NAVY)
  doc.text('GESTIÓN POR ZONA GEOGRÁFICA', margin, y + 3)
  y += 5

  const mapW = 94
  const tblZonaW = contentW - mapW - 3.5

  // Card izquierda: Mapa departamental El Salvador
  setFill(PDF_COLORS.BG_SOFT)
  setDraw(PDF_COLORS.LINE)
  doc.setLineWidth(0.25)
  doc.roundedRect(margin, y, mapW, mapaCardH, 1.8, 1.8, 'FD')
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(7.2)
  setColor(PDF_COLORS.NAVY)
  doc.text('MAPA DEPARTAMENTAL (EL SALVADOR)', margin + 3, y + 5)

  const mapDataUrl = renderMapaElSalvadorDataUrl(
    inf.captura.porZona,
    inf.captura.fueraSv,
    inf.captura.sinZona
  )
  const imgW = mapW - 4
  const imgH = imgW * (640 / 1240)
  if (mapDataUrl) {
    setDraw(PDF_COLORS.LINE_SOFT)
    doc.addImage(mapDataUrl, 'PNG', margin + 2, y + 7.5, imgW, imgH)
    doc.rect(margin + 2, y + 7.5, imgW, imgH, 'S')
  }
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(6.5)
  setColor(PDF_COLORS.SLATE_500)
  doc.text(
    'Distribución proporcional por departamento (14 deptos. El Salvador)',
    margin + 3,
    y + 7.5 + imgH + 4.5
  )

  // Card derecha: Tabla 14 departamentos + barra participación
  const tzX = margin + mapW + 3.5
  setFill(PDF_COLORS.WHITE)
  setDraw(PDF_COLORS.LINE)
  doc.roundedRect(tzX, y, tblZonaW, mapaCardH, 1.8, 1.8, 'FD')

  // Header tabla departamentos
  setFill(PDF_COLORS.BG_SOFT)
  doc.rect(tzX + 0.3, y + 0.3, tblZonaW - 0.6, 6.2, 'F')
  setDraw(PDF_COLORS.LINE)
  doc.line(tzX, y + 6.5, tzX + tblZonaW, y + 6.5)

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(6.3)
  setColor(PDF_COLORS.SLATE_500)
  doc.text('DEPARTAMENTO', tzX + 2.5, y + 4.4)
  doc.text('GEST.', tzX + 46, y + 4.4, { align: 'right' })
  doc.text('PARTICIPACIÓN', tzX + 49, y + 4.4)

  const maxZona = Math.max(1, ...inf.captura.porZona.map((z) => z.count))
  let zy = y + 10
  for (const z of inf.captura.porZona) {
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(6.8)
    setColor(PDF_COLORS.SLATE_800)
    doc.text(truncText(doc, z.label, 33), tzX + 2.5, zy)

    doc.setFont('helvetica', 'bold')
    setColor(PDF_COLORS.NAVY)
    doc.text(fmtNum(z.count), tzX + 46, zy, { align: 'right' })

    const barX = tzX + 49
    const barMaxW = tblZonaW - 63.5
    setFill(PDF_COLORS.BG_TRACK)
    doc.roundedRect(barX, zy - 2.1, barMaxW, 1.9, 0.8, 0.8, 'F')
    if (z.count > 0) {
      const bw = Math.max(1.5, (z.count / maxZona) * barMaxW)
      setFill(PDF_COLORS.NAVY)
      doc.roundedRect(barX, zy - 2.1, bw, 1.9, 0.8, 0.8, 'F')
    }

    doc.setFont('helvetica', 'normal')
    doc.setFontSize(6.3)
    setColor(PDF_COLORS.SLATE_500)
    doc.text(`${z.pct}%`, tzX + tblZonaW - 2.5, zy, { align: 'right' })

    setDraw(PDF_COLORS.BG_TRACK)
    doc.setLineWidth(0.15)
    doc.line(tzX + 1.5, zy + 1.1, tzX + tblZonaW - 1.5, zy + 1.1)
    zy += 4.25
  }

  if (inf.captura.fueraSv > 0) {
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(6.6)
    setColor(PDF_COLORS.SLATE_700)
    doc.text('Extranjero / Troncal intl.', tzX + 2.5, zy)
    doc.setFont('helvetica', 'bold')
    doc.text(fmtNum(inf.captura.fueraSv), tzX + 46, zy, { align: 'right' })
    zy += 4.25
  }
  if (inf.captura.sinZona > 0) {
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(6.6)
    setColor(PDF_COLORS.SLATE_500)
    doc.text('Sin departamento registrado', tzX + 2.5, zy)
    doc.setFont('helvetica', 'bold')
    doc.text(fmtNum(inf.captura.sinZona), tzX + 46, zy, { align: 'right' })
  }

  y += mapaCardH + 5

  // 2B. Pares de gráficos de barras horizontales lado a lado
  const drawBarListPair = (
    left: {
      titulo: string
      items: Array<{ label: string; count: number; pct: number }>
      color: Rgb
      emptyText?: string
    },
    right: {
      titulo: string
      items: Array<{ label: string; count: number; pct: number }>
      color: Rgb
      emptyText?: string
    }
  ) => {
    const leftShown = left.items.slice(0, 14)
    const rightShown = right.items.slice(0, 14)
    const maxRows = Math.max(leftShown.length, rightShown.length, 3)
    const cardH = 11.5 + maxRows * 6.8 + 2
    checkPage(cardH + 3)

    const pairGap = 3.5
    const halfW = (contentW - pairGap) / 2
    drawBarListCard(
      margin,
      y,
      halfW,
      cardH,
      left.titulo,
      leftShown,
      left.color,
      left.emptyText
    )
    drawBarListCard(
      margin + halfW + pairGap,
      y,
      halfW,
      cardH,
      right.titulo,
      rightShown,
      right.color,
      right.emptyText
    )
    y += cardH + 3.8
  }

  // Par 1: Día | Hora
  drawBarListPair(
    {
      titulo: 'Gestión por Día',
      items: inf.captura.porDia.map((d) => ({
        label: `${d.label} (${d.fecha})`,
        count: d.count,
        pct: d.pct,
      })),
      color: PDF_COLORS.NAVY,
    },
    {
      titulo: 'Gestión por Hora (El Salvador)',
      items: inf.captura.porHora.map((h) => ({
        label: h.label,
        count: h.count,
        pct: h.pct,
      })),
      color: PDF_COLORS.NAVY,
    }
  )

  // Par 2: Tipo de Asesoría | Top Motivos
  drawBarListPair(
    {
      titulo: 'Gestión por Tipo de Asesoría / Servicio',
      items: inf.captura.porTipoServicio,
      color: PDF_COLORS.NAVY,
    },
    {
      titulo: 'Top Motivos de Asesoría',
      items: inf.captura.topMotivosAsesoria,
      color: PDF_COLORS.BLUE_BAR,
      emptyText: 'Sin motivos de asesoría registrados en el período.',
    }
  )

  // Par 3: Sexo | Canal de Contacto
  drawBarListPair(
    {
      titulo: 'Gestión por Sexo',
      items: inf.captura.porSexo,
      color: PDF_COLORS.INDIGO_BAR,
    },
    {
      titulo: 'Gestión por Canal de Contacto',
      items: inf.captura.porCanal,
      color: PDF_COLORS.SKY_BAR,
    }
  )

  // 2C. Matriz Gestión por Colaborador × Día
  y += 1
  checkPage(26)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(8.2)
  setColor(PDF_COLORS.NAVY)
  doc.text('GESTIÓN POR COLABORADOR', margin, y + 3)
  y += 5

  const fechasAll = inf.captura.porColaborador.fechas
  // Mostrar hasta 14 columnas diarias cómodamente (en un rango estándar Jue-Mié son 7)
  const fechasCols = fechasAll.slice(0, 14)
  const numW = 7
  const totalColW = 16
  const colabNameW = fechasCols.length > 9 ? 44 : 56
  const fechaAreaW = contentW - numW - colabNameW - totalColW
  const fechaColW = fechasCols.length > 0 ? fechaAreaW / fechasCols.length : 0

  const drawColabHeader = () => {
    setFill(PDF_COLORS.BG_SOFT)
    setDraw(PDF_COLORS.LINE)
    doc.setLineWidth(0.25)
    doc.rect(margin, y, contentW, 6.2, 'FD')

    doc.setFont('helvetica', 'bold')
    doc.setFontSize(fechasCols.length > 9 ? 5.8 : 6.6)
    setColor(PDF_COLORS.SLATE_700)
    doc.text('#', margin + 2.5, y + 4.3)
    doc.text('COLABORADOR', margin + numW + 1.5, y + 4.3)
    fechasCols.forEach((f, idx) => {
      const cx = margin + numW + colabNameW + idx * fechaColW + fechaColW - 1.5
      const lbl =
        fechasCols.length > 9 ? f.slice(5).replace('-', '/') : etiquetaDiaCorto(f)
      doc.text(lbl.toUpperCase(), cx, y + 4.3, { align: 'right' })
    })
    setColor(PDF_COLORS.NAVY)
    doc.text('TOTAL', margin + contentW - 2.5, y + 4.3, { align: 'right' })
    y += 6.2
  }

  drawColabHeader()

  if (inf.captura.porColaborador.filas.length === 0) {
    setFill(PDF_COLORS.WHITE)
    setDraw(PDF_COLORS.LINE)
    doc.rect(margin, y, contentW, 9, 'FD')
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(7.5)
    setColor(PDF_COLORS.SLATE_400)
    doc.text('Sin gestiones registradas en el período.', margin + contentW / 2, y + 5.7, {
      align: 'center',
    })
    y += 11
  } else {
    inf.captura.porColaborador.filas.forEach((row, idx) => {
      if (checkPage(5.4)) {
        drawColabHeader()
      }
      setFill(idx % 2 === 1 ? PDF_COLORS.BG_SOFT : PDF_COLORS.WHITE)
      setDraw(PDF_COLORS.LINE_SOFT)
      doc.setLineWidth(0.18)
      doc.rect(margin, y, contentW, 5.2, 'FD')

      // Fondo suave columna Total
      setFill(PDF_COLORS.MIST)
      doc.rect(margin + contentW - totalColW, y + 0.1, totalColW - 0.1, 5.0, 'F')

      doc.setFont('helvetica', 'normal')
      doc.setFontSize(6.8)
      setColor(PDF_COLORS.SLATE_400)
      doc.text(String(idx + 1), margin + 2.5, y + 3.6)

      doc.setFont('helvetica', 'bold')
      setColor(PDF_COLORS.SLATE_800)
      doc.text(
        truncText(doc, row.nombre, colabNameW - 3),
        margin + numW + 1.5,
        y + 3.6
      )

      doc.setFont('helvetica', 'normal')
      setColor(PDF_COLORS.SLATE_700)
      fechasCols.forEach((f, fIdx) => {
        const cx = margin + numW + colabNameW + fIdx * fechaColW + fechaColW - 1.5
        doc.text(String(row.porDia[f] || 0), cx, y + 3.6, { align: 'right' })
      })

      doc.setFont('helvetica', 'bold')
      setColor(PDF_COLORS.NAVY)
      doc.text(fmtNum(row.total), margin + contentW - 2.5, y + 3.6, { align: 'right' })
      y += 5.2
    })

    // Fila TOTAL
    if (checkPage(6.2)) {
      drawColabHeader()
    }
    setFill(PDF_COLORS.BG_SOFT)
    setDraw(PDF_COLORS.LINE)
    doc.setLineWidth(0.3)
    doc.rect(margin, y, contentW, 5.8, 'FD')
    setFill(PDF_COLORS.MIST)
    doc.rect(margin + contentW - totalColW, y + 0.1, totalColW - 0.1, 5.6, 'F')

    doc.setFont('helvetica', 'bold')
    doc.setFontSize(7.2)
    setColor(PDF_COLORS.NAVY)
    doc.text('TOTAL', margin + numW + 1.5, y + 4.0)
    fechasCols.forEach((f, fIdx) => {
      const cx = margin + numW + colabNameW + fIdx * fechaColW + fechaColW - 1.5
      doc.text(
        fmtNum(inf.captura.porColaborador.totalesDia[f] || 0),
        cx,
        y + 4.0,
        { align: 'right' }
      )
    })
    doc.text(
      fmtNum(inf.captura.porColaborador.totalGeneral),
      margin + contentW - 2.5,
      y + 4.0,
      { align: 'right' }
    )
    y += 8.5
  }

  // 2D. Gráfico Promedio diario por colaborador (Más alto vs. Más bajo) + KPI exigido
  const promediosColab = resumirPromediosColaboradorCc(
    inf.captura.porColaborador.filas,
    inf.captura.porColaborador.fechas,
    {
      soloDiasHabiles: opts?.soloDiasHabiles ?? true,
      excluirMaxGestiones: opts?.excluirMaxGestiones ?? 0,
    }
  )

  if (promediosColab.ranking.length > 0) {
    const kpiMeta =
      opts?.kpiExigidoMeta ??
      (() => {
        const res = calcularMetaDiariaLlamadasCc({
          modo: 'AUTO_RANGO',
          manualUmbral: 0,
          totalLlamadasPlanta: inf.planta.totalLlamadas,
          totalLlamadasSiac: 0,
          totalGestiones: promediosColab.totalEquipo,
          dias: promediosColab.diasPeriodo,
          agentesActivos: promediosColab.ranking.length,
          colaboradoresEvaluados: COLABORADORES_EVALUADOS_DEFAULT,
          pisoGestionesDia: PISO_GESTIONES_DIA_DEFAULT,
        })
        return {
          metaPorAgenteDia: res.metaPorAgenteDia,
          fuente: res.fuente,
          totalRecibidas: res.totalRecibidas,
          dias: res.dias,
          agentesActivos: res.agentesActivos,
          metaPorDemanda: res.metaPorDemanda,
          pisoGestionesDia: res.pisoGestionesDia,
          pisoAplicado: res.pisoAplicado,
          modo: res.modo,
        }
      })()

    const headerPromH = 38
    checkPage(headerPromH + 22)

    // Tarjeta contenedora superior (Título, KPI exigido, y tarjetas Más alto / Más bajo)
    setFill(PDF_COLORS.WHITE)
    setDraw(PDF_COLORS.LINE)
    doc.setLineWidth(0.25)

    // Encabezado + KPI badge
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(8.2)
    setColor(PDF_COLORS.NAVY)
    doc.text(
      'PROMEDIO DIARIO POR COLABORADOR (MÁS ALTO VS. MÁS BAJO)',
      margin,
      y + 3
    )

    const baseTexto =
      promediosColab.soloDiasHabiles && promediosColab.diasHabiles > 0
        ? `${promediosColab.diasPeriodo} días hábiles L–V (${promediosColab.diasCalendario} cal., sin Sáb–Dom)`
        : `${promediosColab.diasPeriodo} días calendario`
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(7.2)
    setColor(PDF_COLORS.SLATE_500)
    doc.text(
      pdfSafeText(
        `Base: ${baseTexto} · Equipo: ${promediosColab.promedioEquipoDiarioTotal} gest./día (${promediosColab.promedioEquipo} gest./día por gestor)`
      ),
      margin,
      y + 7.2
    )

    // Caja KPI exigido al colaborador
    const kpiBoxW = 72
    const kpiBoxX = margin + contentW - kpiBoxW
    setFill(PDF_COLORS.MIST)
    setDraw(PDF_COLORS.NAVY)
    doc.setLineWidth(0.25)
    doc.roundedRect(kpiBoxX, y, kpiBoxW, 11.5, 1.5, 1.5, 'FD')
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(6.2)
    setColor(PDF_COLORS.NAVY)
    doc.text('KPI EXIGIDO AL COLABORADOR', kpiBoxX + kpiBoxW - 2.5, y + 3.8, {
      align: 'right',
    })
    doc.setFontSize(8.8)
    doc.text(
      `${kpiMeta.metaPorAgenteDia} gest./día`,
      kpiBoxX + kpiBoxW - 2.5,
      y + 8,
      { align: 'right' }
    )
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(5.9)
    setColor(PDF_COLORS.SLATE_500)
    doc.text(
      pdfSafeText(
        `${kpiMeta.fuente}: ${describirFormulaMetaKpiCc({
          modo: kpiMeta.modo ?? 'AUTO_RANGO',
          totalRecibidas: kpiMeta.totalRecibidas,
          dias: kpiMeta.dias,
          agentesActivos: kpiMeta.agentesActivos,
          metaPorAgenteDia: kpiMeta.metaPorAgenteDia,
          metaPorDemanda: kpiMeta.metaPorDemanda,
          pisoGestionesDia: kpiMeta.pisoGestionesDia,
          pisoAplicado: kpiMeta.pisoAplicado,
        })}`
      ),
      kpiBoxX + kpiBoxW - 2.5,
      y + 10.6,
      { align: 'right' }
    )

    y += 14

    // Dos tarjetas: Más alto (verde) y Más bajo (ámbar)
    const halfW = (contentW - 3.5) / 2
    const hlH = 15.5
    if (promediosColab.masAlto) {
      setFill(PDF_COLORS.EMERALD_BG)
      setDraw(PDF_COLORS.EMERALD_LINE)
      doc.setLineWidth(0.25)
      doc.roundedRect(margin, y, halfW, hlH, 1.6, 1.6, 'FD')

      doc.setFont('helvetica', 'bold')
      doc.setFontSize(6.5)
      setColor(PDF_COLORS.EMERALD_TEXT)
      doc.text('PROMEDIO DIARIO MÁS ALTO', margin + 3, y + 4.5)

      doc.setFontSize(9.5)
      setColor(PDF_COLORS.SLATE_900)
      doc.text(
        truncText(doc, promediosColab.masAlto.nombre, halfW - 28),
        margin + 3,
        y + 10
      )
      doc.setFontSize(11)
      setColor(PDF_COLORS.EMERALD_TEXT)
      doc.text(
        `${promediosColab.masAlto.promedioDiario} /día`,
        margin + halfW - 3,
        y + 10,
        { align: 'right' }
      )
      doc.setFont('helvetica', 'normal')
      doc.setFontSize(6.8)
      setColor(PDF_COLORS.SLATE_700)
      doc.text(
        `${fmtNum(promediosColab.masAlto.total)} gestiones · ${promediosColab.masAlto.diasActivos} día(s) con actividad`,
        margin + 3,
        y + 13.7
      )
    }

    if (promediosColab.masBajo) {
      const rx = margin + halfW + 3.5
      setFill(PDF_COLORS.AMBER_BG)
      setDraw(PDF_COLORS.AMBER_LINE)
      doc.setLineWidth(0.25)
      doc.roundedRect(rx, y, halfW, hlH, 1.6, 1.6, 'FD')

      doc.setFont('helvetica', 'bold')
      doc.setFontSize(6.5)
      setColor(PDF_COLORS.AMBER_TEXT)
      doc.text('PROMEDIO DIARIO MÁS BAJO', rx + 3, y + 4.5)

      doc.setFontSize(9.5)
      setColor(PDF_COLORS.SLATE_900)
      doc.text(
        truncText(doc, promediosColab.masBajo.nombre, halfW - 28),
        rx + 3,
        y + 10
      )
      doc.setFontSize(11)
      setColor(PDF_COLORS.AMBER_TEXT)
      doc.text(
        `${promediosColab.masBajo.promedioDiario} /día`,
        rx + halfW - 3,
        y + 10,
        { align: 'right' }
      )
      doc.setFont('helvetica', 'normal')
      doc.setFontSize(6.8)
      setColor(PDF_COLORS.SLATE_700)
      doc.text(
        `${fmtNum(promediosColab.masBajo.total)} gestiones · ${promediosColab.masBajo.diasActivos} día(s) con actividad`,
        rx + 3,
        y + 13.7
      )
    }

    y += hlH + 4

    // Ranking de barras horizontales por colaborador
    const metaReq = kpiMeta.metaPorAgenteDia || 0
    const maxProm = Math.max(
      0.1,
      metaReq,
      ...promediosColab.ranking.map((r) => r.promedioDiario)
    )

    promediosColab.ranking.forEach((r, idx) => {
      checkPage(8.5)
      const esMax = promediosColab.masAlto?.email === r.email
      const esMin =
        promediosColab.ranking.length > 1 &&
        promediosColab.masBajo?.email === r.email
      const cumpleKpi = metaReq > 0 ? r.promedioDiario >= metaReq : true

      doc.setFont('helvetica', 'normal')
      doc.setFontSize(7.2)
      setColor(PDF_COLORS.SLATE_400)
      doc.text(`${idx + 1}.`, margin, y + 3)

      doc.setFont('helvetica', 'bold')
      setColor(PDF_COLORS.SLATE_800)
      const nombreClip = truncText(doc, r.nombre, 78)
      doc.text(nombreClip, margin + 6, y + 3)

      let badgeX = margin + 8 + doc.getTextWidth(nombreClip)
      const drawMiniBadge = (txt: string, bg: Rgb, fg: Rgb) => {
        doc.setFont('helvetica', 'bold')
        doc.setFontSize(5.8)
        const bw = doc.getTextWidth(txt) + 3.2
        setFill(bg)
        doc.roundedRect(badgeX, y + 0.1, bw, 3.6, 0.8, 0.8, 'F')
        setColor(fg)
        doc.text(txt, badgeX + 1.6, y + 2.8)
        badgeX += bw + 1.5
      }

      if (esMax) {
        drawMiniBadge('Más alto', PDF_COLORS.EMERALD_BG, PDF_COLORS.EMERALD_TEXT)
      }
      if (esMin) {
        drawMiniBadge('Más bajo', PDF_COLORS.AMBER_BG, PDF_COLORS.AMBER_TEXT)
      }
      if (metaReq > 0) {
        drawMiniBadge(
          cumpleKpi ? `Sobre KPI (${metaReq})` : `Bajo KPI (${metaReq})`,
          cumpleKpi ? PDF_COLORS.MIST : PDF_COLORS.ROSE_BG,
          cumpleKpi ? PDF_COLORS.NAVY : PDF_COLORS.ROSE_TEXT
        )
      }

      // Valores a la derecha
      const totalStr = ` (${fmtNum(r.total)} total)`
      doc.setFont('helvetica', 'normal')
      doc.setFontSize(6.8)
      setColor(PDF_COLORS.SLATE_400)
      doc.text(totalStr, margin + contentW, y + 3, { align: 'right' })
      const totStrW = doc.getTextWidth(totalStr)

      doc.setFont('helvetica', 'bold')
      doc.setFontSize(7.5)
      setColor(PDF_COLORS.NAVY)
      doc.text(`${r.promedioDiario} /día`, margin + contentW - totStrW, y + 3, {
        align: 'right',
      })

      // Barra de progreso
      const barY = y + 4.3
      setFill(PDF_COLORS.BG_TRACK)
      doc.roundedRect(margin, barY, contentW, 2.3, 1, 1, 'F')
      const barFillW = Math.max(3, (r.promedioDiario / maxProm) * contentW)
      setFill(
        esMax
          ? PDF_COLORS.EMERALD
          : esMin
            ? PDF_COLORS.AMBER
            : PDF_COLORS.NAVY
      )
      doc.roundedRect(margin, barY, barFillW, 2.3, 1, 1, 'F')

      y += 8.2
    })
    y += 3
  }

  // =====================================================================
  // SECCIÓN 3: ESTADÍSTICO DE PAUSAS Y ESTADOS DE CALIFICACIÓN
  // =====================================================================
  const rp = inf.pausas
  const totalPausasSeg = rp.porColaborador.reduce(
    (s, col) => s + col.tiempoPausasSeg,
    0
  )
  const totalCorreoBuzonSeg = rp.porColaborador.reduce(
    (s, col) => s + col.tiempoCorreoBuzonSeg,
    0
  )
  const cumplimientoPausasPct =
    rp.total === 0
      ? 100
      : Math.round(((Math.max(0, rp.total - rp.excedidas)) / rp.total) * 1000) / 10

  drawSectionHeader(
    '3. ESTADÍSTICO DE PAUSAS Y ESTADOS DE CALIFICACIÓN',
    'Consolidado semanal de pausas bloqueantes (Alimentación, Baño, Descanso, Capacitación, Misión Oficial, Clínica) y estados de calificación (En Correo / En Buzón). Descanso: bolsa de 30 minutos diarios en fracciones; una fracción cuenta como excedida solo si supera lo que quedaba de la bolsa al iniciarla.'
  )

  const gap5 = 2.4
  const kpi5W = (contentW - gap5 * 4) / 5
  const kpi5H = 16.5
  checkPage(kpi5H + 4)

  drawKpiCard(margin, y, kpi5W, kpi5H, 'Total registros', fmtNum(rp.total), {
    subText: `Acumulado: ${fmtDuracionSeg(rp.tiempoTotalSeg)}`,
  })
  drawKpiCard(
    margin + (kpi5W + gap5) * 1,
    y,
    kpi5W,
    kpi5H,
    'Pausas bloq.',
    fmtNum(rp.pausasBloqueantes),
    {
      valueColor: PDF_COLORS.SLATE_800,
      subText: `Tiempo: ${fmtDuracionSeg(totalPausasSeg)}`,
    }
  )
  drawKpiCard(
    margin + (kpi5W + gap5) * 2,
    y,
    kpi5W,
    kpi5H,
    'En Correo / Buzón',
    fmtNum(rp.calificaciones),
    {
      valueColor: PDF_COLORS.NAVY,
      subText: `Tiempo: ${fmtDuracionSeg(totalCorreoBuzonSeg)}`,
    }
  )
  drawKpiCard(
    margin + (kpi5W + gap5) * 3,
    y,
    kpi5W,
    kpi5H,
    'Pausas excedidas',
    fmtNum(rp.excedidas),
    {
      valueColor: rp.excedidas > 0 ? PDF_COLORS.ROSE_TEXT : PDF_COLORS.EMERALD_TEXT,
      subText: `Cumplimiento: ${cumplimientoPausasPct}%`,
    }
  )
  drawKpiCard(
    margin + (kpi5W + gap5) * 4,
    y,
    kpi5W,
    kpi5H,
    'Prom. / registro',
    fmtDuracionSeg(rp.tiempoPromedioSeg),
    {
      valueColor: PDF_COLORS.SLATE_800,
      subText: `En curso: ${rp.enCurso}`,
      fontSizeVal: 11.5,
    }
  )
  y += kpi5H + 4

  // Tabla: Por tipo de pausa / estado
  const drawPausaTipoHeader = () => {
    setFill(PDF_COLORS.BG_SOFT)
    setDraw(PDF_COLORS.LINE)
    doc.setLineWidth(0.25)
    doc.rect(margin, y, contentW, 6.2, 'FD')
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(7.2)
    setColor(PDF_COLORS.NAVY)
    doc.text('POR TIPO DE PAUSA / ESTADO', margin + 2.5, y + 4.3)
    y += 6.2

    setFill(PDF_COLORS.BG_SOFT)
    doc.rect(margin, y, contentW, 5.4, 'FD')
    doc.setFontSize(6.5)
    setColor(PDF_COLORS.SLATE_500)
    doc.text('PAUSA / ESTADO', margin + 2.5, y + 3.8)
    doc.text('CANT.', margin + 122, y + 3.8, { align: 'right' })
    doc.text('EXCED.', margin + 144, y + 3.8, { align: 'right' })
    doc.text('T. TOTAL', margin + 170, y + 3.8, { align: 'right' })
    doc.text('PROM.', margin + contentW - 2.5, y + 3.8, { align: 'right' })
    y += 5.4
  }

  checkPage(18)
  drawPausaTipoHeader()
  if (rp.porTipo.length === 0) {
    setFill(PDF_COLORS.WHITE)
    setDraw(PDF_COLORS.LINE)
    doc.rect(margin, y, contentW, 8, 'FD')
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(7.2)
    setColor(PDF_COLORS.SLATE_400)
    doc.text('Sin pausas registradas en el período.', margin + contentW / 2, y + 5.2, {
      align: 'center',
    })
    y += 10.5
  } else {
    rp.porTipo.forEach((t, idx) => {
      if (checkPage(5.4)) drawPausaTipoHeader()
      setFill(idx % 2 === 1 ? PDF_COLORS.BG_SOFT : PDF_COLORS.WHITE)
      setDraw(PDF_COLORS.LINE_SOFT)
      doc.setLineWidth(0.18)
      doc.rect(margin, y, contentW, 5.2, 'FD')

      doc.setFont('helvetica', 'bold')
      doc.setFontSize(7)
      setColor(PDF_COLORS.SLATE_800)
      const catTag = t.categoria === 'CALIFICACION' ? 'Calificación' : 'Bloqueante'
      doc.text(truncText(doc, `${t.label} (${catTag})`, 104), margin + 2.5, y + 3.6)

      setColor(PDF_COLORS.NAVY)
      doc.text(String(t.cantidad), margin + 122, y + 3.6, { align: 'right' })

      doc.setFont('helvetica', t.excedidas > 0 ? 'bold' : 'normal')
      setColor(t.excedidas > 0 ? PDF_COLORS.ROSE_TEXT : PDF_COLORS.SLATE_500)
      doc.text(String(t.excedidas), margin + 144, y + 3.6, { align: 'right' })

      doc.setFont('helvetica', 'normal')
      setColor(PDF_COLORS.SLATE_700)
      doc.text(fmtDuracionSeg(t.tiempoTotalSeg), margin + 170, y + 3.6, {
        align: 'right',
      })
      doc.text(fmtDuracionSeg(t.promedioSeg), margin + contentW - 2.5, y + 3.6, {
        align: 'right',
      })
      y += 5.2
    })
    y += 3.5
  }

  // Tabla: Pausas por colaborador
  const drawPausaColabHeader = () => {
    setFill(PDF_COLORS.BG_SOFT)
    setDraw(PDF_COLORS.LINE)
    doc.setLineWidth(0.25)
    doc.rect(margin, y, contentW, 6.2, 'FD')
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(7.2)
    setColor(PDF_COLORS.NAVY)
    doc.text('PAUSAS POR COLABORADOR', margin + 2.5, y + 4.3)
    y += 6.2

    setFill(PDF_COLORS.BG_SOFT)
    doc.rect(margin, y, contentW, 5.4, 'FD')
    doc.setFontSize(6.5)
    setColor(PDF_COLORS.SLATE_500)
    doc.text('COLABORADOR', margin + 2.5, y + 3.8)
    doc.text('PAUSAS', margin + 114, y + 3.8, { align: 'right' })
    doc.text('CORREO/BUZÓN', margin + 148, y + 3.8, { align: 'right' })
    doc.text('EXCED.', margin + 167, y + 3.8, { align: 'right' })
    doc.text('TIEMPO TOTAL', margin + contentW - 2.5, y + 3.8, { align: 'right' })
    y += 5.4
  }

  checkPage(18)
  drawPausaColabHeader()
  if (rp.porColaborador.length === 0) {
    setFill(PDF_COLORS.WHITE)
    setDraw(PDF_COLORS.LINE)
    doc.rect(margin, y, contentW, 8, 'FD')
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(7.2)
    setColor(PDF_COLORS.SLATE_400)
    doc.text(
      'Sin actividad de pausas por colaborador.',
      margin + contentW / 2,
      y + 5.2,
      { align: 'center' }
    )
    y += 10.5
  } else {
    rp.porColaborador.forEach((c, idx) => {
      if (checkPage(5.4)) drawPausaColabHeader()
      setFill(idx % 2 === 1 ? PDF_COLORS.BG_SOFT : PDF_COLORS.WHITE)
      setDraw(PDF_COLORS.LINE_SOFT)
      doc.setLineWidth(0.18)
      doc.rect(margin, y, contentW, 5.2, 'FD')

      doc.setFont('helvetica', 'bold')
      doc.setFontSize(7)
      setColor(PDF_COLORS.SLATE_800)
      doc.text(truncText(doc, c.nombre, 78), margin + 2.5, y + 3.6)

      doc.setFont('helvetica', 'normal')
      setColor(PDF_COLORS.SLATE_700)
      doc.text(
        `${c.pausasBloqueantes} (${fmtDuracionSeg(c.tiempoPausasSeg)})`,
        margin + 114,
        y + 3.6,
        { align: 'right' }
      )
      doc.text(
        `${c.calificaciones} (${fmtDuracionSeg(c.tiempoCorreoBuzonSeg)})`,
        margin + 148,
        y + 3.6,
        { align: 'right' }
      )

      doc.setFont('helvetica', c.excedidas > 0 ? 'bold' : 'normal')
      setColor(c.excedidas > 0 ? PDF_COLORS.ROSE_TEXT : PDF_COLORS.SLATE_500)
      doc.text(String(c.excedidas), margin + 167, y + 3.6, { align: 'right' })

      doc.setFont('helvetica', 'bold')
      setColor(PDF_COLORS.NAVY)
      doc.text(fmtDuracionSeg(c.tiempoTotalSeg), margin + contentW - 2.5, y + 3.6, {
        align: 'right',
      })
      y += 5.2
    })
    y += 4
  }

  // =====================================================================
  // SECCIÓN 4: COMENTARIOS DEL INFORME (INCIDENTES Y PISO)
  // =====================================================================
  drawSectionHeader(
    '4. COMENTARIOS DEL INFORME (INCIDENTES Y PISO)',
    `Consolidado desde Incidentes (formulario semanal) y Piso (Checklists, Flash intradía y Huddle) · ${inf.comentariosUnificados.length} registro(s).`
  )

  const comCols = [
    { key: 'origen', label: 'ORIGEN', w: 16 },
    { key: 'folio', label: 'FOLIO / SEM.', w: 23 },
    { key: 'fecha', label: 'FECHA', w: 17 },
    { key: 'cat', label: 'CATEGORÍA / KPI', w: 27 },
    { key: 'prio', label: 'PRIO.', w: 10 },
    { key: 'ag', label: 'AGENTE(S)', w: 23 },
    { key: 'desc', label: 'DESCRIPCIÓN', w: 38 },
    { key: 'acc', label: 'ACCIÓN / IMPACTO', w: 26 },
    { key: 'est', label: 'ESTADO', w: contentW - 180 },
  ] as const

  const drawComHeader = () => {
    setFill(PDF_COLORS.BG_SOFT)
    setDraw(PDF_COLORS.LINE)
    doc.setLineWidth(0.25)
    doc.rect(margin, y, contentW, 6, 'FD')
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(6.1)
    setColor(PDF_COLORS.SLATE_700)
    let cx = margin
    for (const col of comCols) {
      doc.text(col.label, cx + 1.5, y + 4.1)
      cx += col.w
    }
    y += 6
  }

  checkPage(16)
  drawComHeader()

  if (inf.comentariosUnificados.length === 0) {
    setFill(PDF_COLORS.WHITE)
    setDraw(PDF_COLORS.LINE)
    doc.rect(margin, y, contentW, 8.5, 'FD')
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(7.5)
    setColor(PDF_COLORS.SLATE_400)
    doc.text(
      'Sin comentarios de Incidentes ni Piso en este período.',
      margin + contentW / 2,
      y + 5.5,
      { align: 'center' }
    )
    y += 10
  } else {
    doc.setFontSize(6.3)
    inf.comentariosUnificados.forEach((com, idx) => {
      doc.setFont('helvetica', 'normal')
      const accionTexto =
        com.impactoMetricas && com.impactoMetricas !== '—'
          ? `${com.accion}\nImpacto: ${com.impactoMetricas}${
              com.requiereEscalamiento === 'Si' ? ' · Escalar' : ''
            }`
          : com.accion

      const cells: string[][] = [
        doc.splitTextToSize(pdfSafeText(com.origen), comCols[0].w - 2.5),
        doc.splitTextToSize(
          pdfSafeText(`${com.folio}\nSem ${com.semanaNum}`),
          comCols[1].w - 2.5
        ),
        doc.splitTextToSize(pdfSafeText(com.fecha), comCols[2].w - 2.5),
        doc.splitTextToSize(
          pdfSafeText(
            com.kpiAfectado && com.kpiAfectado !== '—'
              ? `${com.categoria}\n${com.kpiAfectado}`
              : com.categoria
          ),
          comCols[3].w - 2.5
        ),
        doc.splitTextToSize(pdfSafeText(com.prioridad), comCols[4].w - 2.5),
        doc.splitTextToSize(pdfSafeText(com.agentes), comCols[5].w - 2.5),
        doc.splitTextToSize(pdfSafeText(com.descripcion), comCols[6].w - 2.5),
        doc.splitTextToSize(pdfSafeText(accionTexto), comCols[7].w - 2.5),
        doc.splitTextToSize(pdfSafeText(com.estado), comCols[8].w - 2.5),
      ]

      const maxLinesCell = Math.max(1, ...cells.map((c) => c.length))
      const rowH = Math.max(6, maxLinesCell * 3.1 + 2.4)

      if (checkPage(rowH + 1)) {
        drawComHeader()
      }

      setFill(idx % 2 === 1 ? PDF_COLORS.BG_SOFT : PDF_COLORS.WHITE)
      setDraw(PDF_COLORS.LINE_SOFT)
      doc.setLineWidth(0.18)
      doc.rect(margin, y, contentW, rowH, 'FD')

      let cx = margin
      cells.forEach((lines, cIdx) => {
        if (cIdx === 0 || cIdx === 1 || cIdx === 4) {
          doc.setFont('helvetica', 'bold')
          setColor(cIdx === 0 || cIdx === 1 ? PDF_COLORS.NAVY : PDF_COLORS.SLATE_800)
        } else {
          doc.setFont('helvetica', 'normal')
          setColor(PDF_COLORS.SLATE_700)
        }
        doc.text(lines, cx + 1.5, y + 3.6)
        cx += comCols[cIdx].w
      })

      y += rowH
    })
  }

  // =====================================================================
  // SECCIÓN 5: QUEJAS
  // =====================================================================
  const quejas = inf.quejas
  y += 4
  drawSectionHeader(
    '5. QUEJAS',
    `Quejas registradas en SIAC (tipo de servicio «Buzón de quejas») en el período del informe · ${quejas.total} queja(s) incluida(s)${typeof quejas.totalRegistradas === 'number' && quejas.totalRegistradas !== quejas.total ? ` de ${quejas.totalRegistradas} registrada(s)` : ''}. Solo se incluyen las quejas ya revisadas (aprobadas o monitoreadas). Una queja con varios motivos cuenta en cada motivo.`
  )
  {
    const nota = quejas.excluidas ? notaExcluidasQuejasCc(quejas.excluidas) : ''
    const aviso = !quejas.revisionDisponible && quejas.total > 0
      ? 'No se pudo leer el estado de revisión: se muestran todas las quejas registradas.'
      : nota
    if (aviso) {
      doc.setFont('helvetica', 'bold')
      doc.setFontSize(7)
      setColor(PDF_COLORS.AMBER_TEXT)
      const lines = doc.splitTextToSize(pdfSafeText(aviso), contentW) as string[]
      doc.text(lines, margin, y + 2)
      y += lines.length * 3.2 + 2
    }
  }

  const drawMiniTabla = (
    x: number,
    w: number,
    titulo: string,
    col: string,
    filas: Array<{ key: string; label: string; count: number; pct: number }>
  ): number => {
    let yy = y
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(7.5)
    setColor(PDF_COLORS.NAVY)
    doc.text(pdfSafeText(titulo), x, yy + 3)
    yy += 4.5
    setFill(PDF_COLORS.BG_SOFT)
    setDraw(PDF_COLORS.LINE)
    doc.setLineWidth(0.25)
    doc.rect(x, yy, w, 5.5, 'FD')
    doc.setFontSize(6.3)
    setColor(PDF_COLORS.SLATE_700)
    doc.text(col, x + 1.5, yy + 3.8)
    doc.text('CANT.', x + w - 16, yy + 3.8, { align: 'right' })
    doc.text('%', x + w - 2, yy + 3.8, { align: 'right' })
    yy += 5.5
    doc.setFont('helvetica', 'normal')
    if (filas.length === 0) {
      doc.rect(x, yy, w, 6, 'D')
      setColor(PDF_COLORS.SLATE_400)
      doc.text('Sin quejas en este período.', x + w / 2, yy + 4, { align: 'center' })
      yy += 6
    }
    for (const f of filas) {
      const lines: string[] = doc.splitTextToSize(pdfSafeText(f.label), w - 22)
      const h = Math.max(5, lines.length * 3 + 2)
      doc.rect(x, yy, w, h, 'D')
      setColor(PDF_COLORS.SLATE_700)
      doc.text(lines, x + 1.5, yy + 3.4)
      doc.text(String(f.count), x + w - 16, yy + 3.4, { align: 'right' })
      doc.text(`${f.pct.toLocaleString('es-SV', { maximumFractionDigits: 1 })} %`, x + w - 2, yy + 3.4, { align: 'right' })
      yy += h
    }
    return yy
  }

  checkPage(30)
  {
    const gap = 4
    const w = (contentW - gap) / 2
    const y1 = drawMiniTabla(margin, w, 'Por dirección denunciada', 'DIRECCIÓN', quejas.porDireccion)
    const y2 = drawMiniTabla(margin + w + gap, w, 'Por motivo', 'MOTIVO', quejas.porMotivo)
    y = Math.max(y1, y2) + 5
  }

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(7.5)
  setColor(PDF_COLORS.NAVY)
  checkPage(16)
  doc.text('Detalle de las quejas', margin, y + 3)
  y += 5
  if (quejas.revisionDisponible && quejas.total > 0) {
    const rcp = quejas.revisionConteo
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(6.8)
    setColor(PDF_COLORS.SLATE_700)
    const txt = `Revisión de calidad: aprobadas ${rcp.APROBADA} · monitoreadas ${rcp.MONITOREADA} · con datos incompletos ${quejas.incompletas}`
    doc.text(pdfSafeText(txt), margin, y + 2)
    y += 5
  }
  if (quejas.detalle.length === 0) {
    doc.rect(margin, y, contentW, 8, 'D')
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(7.5)
    setColor(PDF_COLORS.SLATE_400)
    doc.text('Sin quejas en este período.', margin + contentW / 2, y + 5.2, { align: 'center' })
    y += 10
  } else {
    const LH = 3.1
    // Escribe texto completo, con ajuste de línea y salto de página línea por línea (nunca se recorta).
    const escribir = (texto: string, x: number, w: number, bold = false, color: Rgb = PDF_COLORS.SLATE_700) => {
      doc.setFont('helvetica', bold ? 'bold' : 'normal')
      doc.setFontSize(6.6)
      setColor(color)
      const lines = doc.splitTextToSize(pdfSafeText(texto), w) as string[]
      for (const ln of lines) {
        checkPage(LH + 1)
        doc.text(ln, x, y + 2.4)
        y += LH
      }
    }
    quejas.detalle.forEach((d, idx) => {
      checkPage(34)
      // Encabezado de la queja: fondo suave
      setFill(idx % 2 === 1 ? PDF_COLORS.BG_SOFT : PDF_COLORS.MIST)
      setDraw(PDF_COLORS.LINE)
      doc.setLineWidth(0.2)
      doc.rect(margin, y, contentW, 6.4, 'FD')
      doc.setFont('helvetica', 'bold')
      doc.setFontSize(7)
      setColor(PDF_COLORS.NAVY)
      doc.text(pdfSafeText(`${idx + 1}. ${d.fechaSv}${d.hora ? ' ' + d.hora : ''}`), margin + 1.5, y + 4.3)
      // Ticket completo en una sola línea (se reduce la letra hasta que quepa)
      doc.setFont('courier', 'normal')
      let fs = 7
      const maxTicketW = 62
      doc.setFontSize(fs)
      while (fs > 4.5 && doc.getTextWidth(d.ticket || '—') > maxTicketW) {
        fs -= 0.3
        doc.setFontSize(fs)
      }
      setColor(PDF_COLORS.SLATE_800)
      doc.text(d.ticket || '—', margin + 34, y + 4.3)
      doc.setFont('helvetica', 'bold')
      doc.setFontSize(6.6)
      const estadoTxt = d.estadoRevision ? LABEL_ESTADO_REVISION_QUEJA[d.estadoRevision] : 'Revisión no disponible'
      setColor(d.estadoRevision === 'APROBADA' ? PDF_COLORS.EMERALD_TEXT : d.estadoRevision === 'PENDIENTE_REVISION' ? PDF_COLORS.AMBER_TEXT : PDF_COLORS.NAVY)
      doc.text(pdfSafeText(estadoTxt), pageW - margin - 1.5, y + 4.3, { align: 'right' })
      y += 7.2
      const w = contentW - 3
      const x = margin + 1.5
      escribir(`Dirección: ${d.direccion}${d.sede ? ` · Sede: ${d.sede}` : ''}`, x, w, true)
      escribir(`Motivos: ${d.motivos.length ? d.motivos.join(' · ') : '—'}`, x, w)
      escribir(`Canal / servicio: ${d.canal || '—'} / ${d.tipoServicio || '—'} · Colaborador: ${d.colaborador || '—'}`, x, w)
      if (d.datosFaltantes.length) escribir(`Datos incompletos: falta ${d.datosFaltantes.join(', ')}`, x, w, true, PDF_COLORS.ROSE_TEXT)
      escribir('Resumen / comentario del usuario:', x, w, true, PDF_COLORS.SLATE_500)
      escribir(d.resumen || '—', x + 2, w - 2)
      escribir('Comentario del agente:', x, w, true, PDF_COLORS.SLATE_500)
      escribir(d.comentarioColaborador || '—', x + 2, w - 2)
      const r = d.revision
      if (r) {
        escribir(
          `Revisión: ${LABEL_ESTADO_REVISION_QUEJA[r.estado]} · ${r.revisadoPorNombre || r.revisadoPorEmail}${r.revisadoEn ? ' · ' + fechaHoraSvLegible(r.revisadoEn) : ''}`,
          x, w, true, PDF_COLORS.SLATE_500
        )
        if (r.comentario) escribir(`Comentario del supervisor: ${r.comentario}`, x + 2, w - 2)
        if (r.resultado) escribir(`Resultado de Monitoreo: ${LABEL_RESULTADO_MONITOREO_QUEJA[r.resultado]}${r.observacionMonitoreo ? ' — ' + r.observacionMonitoreo : ''}`, x + 2, w - 2)
        if (r.modificadaTrasRevision) escribir('Modificada después de esta revisión: conviene revisarla de nuevo.', x + 2, w - 2, true, PDF_COLORS.AMBER_TEXT)
      } else if (d.estadoRevision) {
        escribir('Sin revisión del supervisor todavía.', x, w, false, PDF_COLORS.AMBER_TEXT)
      }
      y += 2.5
    })
  }

  // Pie de página en todas las páginas
  const totalPages = doc.getNumberOfPages()
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i)
    setDraw(PDF_COLORS.LINE_SOFT)
    doc.setLineWidth(0.25)
    doc.line(margin, pageH - 10, pageW - margin, pageH - 10)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(7)
    setColor(PDF_COLORS.SLATE_500)
    doc.text(
      `Ministerio de Trabajo y Previsión Social · SIAC Call Center 130 · Semana #${inf.semanaNum}`,
      margin,
      pageH - 6
    )
    doc.text(`Página ${i} de ${totalPages}`, pageW - margin, pageH - 6, {
      align: 'right',
    })
  }

  doc.save(`INFORME_SEMANAL_CC_${inf.desde}_${inf.hasta}.pdf`)
}
