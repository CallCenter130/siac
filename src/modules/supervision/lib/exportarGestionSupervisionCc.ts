/**
 * Exportación CSV y PDF de Supervisión → Gestión de supervisión (evidencia para la jefatura).
 */
import { jsPDF } from 'jspdf'
import {
  COMPONENTES_NO_DISPONIBLES_SUP,
  ETIQUETAS_COMPONENTE_SUP,
  ORDEN_COMPONENTES_SUP,
  PESOS_INDICE_SUPERVISION,
  TEXTO_RETRO,
  csvGestionSupervisionCc,
  explicacionComponente,
  fmtMinSeg,
  type FilaCalidadColaborador,
  type FilaGestionSupervisionCc,
  type MetasSupervisionCc,
  type PersonaSup,
} from './gestionSupervisionCc'

export type ExportGestionSupOpts = {
  desde: string
  hasta: string
  generadoPor: string
  generadoEn: string
  metas: MetasSupervisionCc
  filas: FilaGestionSupervisionCc[]
  calidad: FilaCalidadColaborador[]
  sinEvaluar: PersonaSup[]
}

function descargar(blob: Blob, nombre: string): void {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = nombre
  a.click()
  URL.revokeObjectURL(url)
}

export function exportarCsvGestionSupervisionCc(o: ExportGestionSupOpts): void {
  const csv = csvGestionSupervisionCc(o)
  descargar(
    new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' }),
    `gestion_supervision_${o.desde}_${o.hasta}.csv`
  )
}

const SEM_TXT: Record<string, string> = {
  verde: 'Verde',
  amarillo: 'Amarillo',
  rojo: 'Rojo',
  sin_datos: 'Sin datos',
}

export function exportarPdfGestionSupervisionCc(o: ExportGestionSupOpts): void {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'letter' })
  const margin = 12
  const pageW = doc.internal.pageSize.getWidth()
  const pageH = doc.internal.pageSize.getHeight()
  const ancho = pageW - margin * 2
  let y = 15

  const salto = (n = 10) => {
    if (y + n > pageH - 12) {
      doc.addPage()
      y = 15
    }
  }
  const titulo = (t: string) => {
    salto(12)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(10)
    doc.setTextColor(22, 45, 92)
    doc.text(t, margin, y)
    y += 5
  }
  const parrafo = (t: string, size = 8) => {
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(size)
    doc.setTextColor(50, 50, 50)
    for (const linea of doc.splitTextToSize(t, ancho) as string[]) {
      salto(4)
      doc.text(linea, margin, y)
      y += 3.8
    }
  }
  const tabla = (cols: { h: string; w: number }[], rows: string[][]) => {
    const total = cols.reduce((a, c) => a + c.w, 0)
    const k = ancho / total
    const xs: number[] = []
    let x = margin
    for (const c of cols) {
      xs.push(x)
      x += c.w * k
    }
    const header = () => {
      doc.setFont('helvetica', 'bold')
      doc.setFontSize(7)
      doc.setFillColor(238, 242, 248)
      doc.rect(margin, y - 3.3, ancho, 5, 'F')
      doc.setTextColor(22, 45, 92)
      cols.forEach((c, i) => doc.text(c.h, xs[i] + 1, y))
      y += 4.5
    }
    salto(12)
    header()
    doc.setFont('helvetica', 'normal')
    doc.setTextColor(40, 40, 40)
    for (const r of rows) {
      const celdas = r.map((v, i) => doc.splitTextToSize(String(v ?? ''), cols[i].w * k - 2) as string[])
      const alto = Math.max(1, ...celdas.map((c) => c.length)) * 3.2 + 1
      if (y + alto > pageH - 12) {
        doc.addPage()
        y = 15
        header()
        doc.setFont('helvetica', 'normal')
        doc.setTextColor(40, 40, 40)
      }
      doc.setFontSize(7)
      celdas.forEach((c, i) => doc.text(c, xs[i] + 1, y))
      y += alto
    }
    y += 2
  }

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(12)
  doc.setTextColor(22, 45, 92)
  doc.text('MINISTERIO DE TRABAJO Y PREVISIÓN SOCIAL — CALL CENTER 130', margin, y)
  y += 6
  doc.setFontSize(11)
  doc.text('GESTIÓN DE SUPERVISIÓN — EVIDENCIA DEL EJERCICIO DE LA SUPERVISIÓN', margin, y)
  y += 6
  parrafo(
    `Período: ${o.desde} al ${o.hasta}  |  Generado por: ${o.generadoPor}  |  Fecha: ${o.generadoEn}. Datos tomados de los registros de SIAC (pausas, QA, coaching, PIP, piso, incidentes y capturas de planta). Ningún valor se ingresa a mano.`
  )
  y += 2

  titulo('1. Índice de supervisión por supervisor')
  tabla(
    [
      { h: 'Supervisor', w: 40 },
      { h: 'Índice', w: 14 },
      { h: 'Semáforo', w: 16 },
      { h: 'Días act.', w: 13 },
      { h: 'Pausas (resp. prom/máx)', w: 34 },
      { h: 'QA real./meta · cumpl. M/T · cob. diaria', w: 32 },
      { h: 'Coaching · retro', w: 28 },
      { h: 'Piso chk/huddle/flash', w: 28 },
      { h: 'PIP al día/venc.', w: 20 },
      { h: 'Incid. reg/cerr', w: 20 },
      { h: 'Alertas reacc.', w: 18 },
      { h: 'Sin datos', w: 40 },
    ],
    o.filas.map((f) => [
      f.nombre,
      f.indice == null ? '—' : String(f.indice),
      SEM_TXT[f.semaforo],
      String(f.diasConActividad),
      `${f.pausas.atendidas} (${fmtMinSeg(f.pausas.respuestaPromSeg)} / ${fmtMinSeg(f.pausas.respuestaMaxSeg)}) · exc. sin gest. ${f.pausas.excedidasSinGestionar}`,
      `${f.qa.realizados}/${f.qa.meta} · ${f.qa.cumplimientoMitadesPct ?? '—'} % · ${f.qa.coberturaPct} %`,
      `${f.coaching.sesiones}/${f.coaching.meta} · ${f.coaching.retroHechas}/${f.coaching.retroRequeridas}`,
      `${f.piso.diasConChecklist}/${f.piso.diasBase} · ${f.piso.huddles} · ${f.piso.flashes}`,
      `${f.pip.activosAlDia}/${f.pip.vencidos}`,
      `${f.incidentes.registrados}/${f.incidentes.cerrados}`,
      `${f.alertas.reaccionadas}/${f.alertas.alertas}`,
      f.sinDatos.map((id) => ETIQUETAS_COMPONENTE_SUP[id]).join(', ') || '—',
    ])
  )

  titulo('2. Cómo se calcula el índice')
  parrafo(
    'Índice = suma(peso × puntaje del componente) ÷ suma(pesos de los componentes con datos). Los componentes «Sin datos» no restan ni suman. ' +
      `Semáforo: verde desde ${o.metas.indiceVerdeMin}, amarillo desde ${o.metas.indiceAmarilloMin}, rojo por debajo.`
  )
  for (const id of ORDEN_COMPONENTES_SUP) {
    parrafo(`• ${ETIQUETAS_COMPONENTE_SUP[id]} (peso ${PESOS_INDICE_SUPERVISION[id]}): ${explicacionComponente(id, o.metas)}`)
  }
  parrafo('No disponible en SIAC (no entra al índice):')
  for (const c of COMPONENTES_NO_DISPONIBLES_SUP) parrafo(`• ${c.nombre}: ${c.motivo}`)
  y += 2

  titulo('2b. Monitoreos QA por día y supervisor (mañana / tarde / cobertura diaria)')
  {
    const rows: string[][] = []
    for (const f of o.filas) {
      for (const d of f.qa.dias) {
        rows.push([
          f.nombre,
          d.fecha,
          `${d.manana}/${o.metas.qaMananaPorDia}${d.estadoManana === 'en_curso' ? ' (en curso)' : ''}`,
          `${d.tarde}/${o.metas.qaTardePorDia}${d.estadoTarde === 'en_curso' ? ' (en curso)' : ''}`,
          String(d.activos),
          `${d.cubiertosSupervisor}/${d.activos}`,
          `${d.cubiertosEquipo}/${d.activos}`,
          String(d.metaDia),
        ])
      }
    }
    if (!rows.length) parrafo('Sin días hábiles transcurridos en el período.')
    else
      tabla(
        [
          { h: 'Supervisor', w: 40 },
          { h: 'Día', w: 22 },
          { h: `Mañana (antes ${o.metas.horaCorteManana})`, w: 26 },
          { h: 'Tarde', w: 22 },
          { h: 'Activos', w: 16 },
          { h: 'Cobertura suya', w: 22 },
          { h: 'Cobertura equipo', w: 24 },
          { h: 'Meta diaria', w: 18 },
        ],
        rows
      )
  }
  y += 2

  titulo('3. Calidad por colaborador (evaluaciones QA del período)')
  if (!o.calidad.length) parrafo('Sin evaluaciones QA en el período.')
  else
    tabla(
      [
        { h: 'Colaborador', w: 34 },
        { h: 'Fecha evento', w: 18 },
        { h: 'Folio', w: 22 },
        { h: 'Evaluador', w: 30 },
        { h: 'Puntaje', w: 13 },
        { h: 'Resultado', w: 26 },
        { h: 'Observaciones', w: 60 },
        { h: 'Retroalimentación / compromiso', w: 55 },
      ],
      o.calidad.map((c) => [
        c.colaborador,
        c.fechaEvento,
        c.folio,
        c.evaluador,
        String(c.score),
        `${c.clasificacion || (c.aprobado ? 'Aprobado' : 'No aprobado')}${c.critico ? ' · CRÍTICO' : ''}`,
        c.observaciones.slice(0, 300),
        `${TEXTO_RETRO[c.retro.estado]}${c.retro.coachingFolio ? ` (${c.retro.coachingFolio}, ${c.retro.coachingFecha})` : ''}${c.retro.compromiso ? ` — ${c.retro.compromiso.slice(0, 160)}` : ''}`,
      ])
    )

  titulo('4. Colaboradores sin evaluación QA en el período (cobertura pendiente)')
  parrafo(o.sinEvaluar.length ? o.sinEvaluar.map((p) => p.nombre).join(' · ') : 'Todos los colaboradores tienen al menos una evaluación.')

  const n = doc.getNumberOfPages()
  for (let i = 1; i <= n; i++) {
    doc.setPage(i)
    doc.setFontSize(7)
    doc.setTextColor(120, 120, 120)
    doc.text(`SIAC · Gestión de supervisión · ${o.desde} al ${o.hasta} · Página ${i} de ${n}`, margin, pageH - 6)
  }
  doc.save(`gestion_supervision_${o.desde}_${o.hasta}.pdf`)
}
