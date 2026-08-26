/**
 * Export local de informes narrativos / mixtos → Word (.docx).
 * Para informes tabulares preferir Excel; Word resume criterios + listado.
 */
import {
  Document,
  Packer,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
  HeadingLevel,
} from 'docx'
import { formatDuracionMs } from '@/modules/presencial/lib/tiemposTurno'
import type { InformeProductividadDetalle } from '@/modules/presencial/lib/pdfInformes'
import type { CriteriosInformeExport } from './excelInformes'

function p(text: string, opts?: { bold?: boolean; heading?: (typeof HeadingLevel)[keyof typeof HeadingLevel] }) {
  return new Paragraph({
    heading: opts?.heading,
    children: [new TextRun({ text, bold: opts?.bold, size: 20 })],
    spacing: { after: 120 },
  })
}

function cell(text: string, bold = false) {
  return new TableCell({
    children: [
      new Paragraph({
        children: [new TextRun({ text: text || '—', bold, size: 16 })],
      }),
    ],
  })
}

function fmtTs(iso?: string): string {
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

/** Descarga .docx con criterios y tabla compacta de atenciones. */
export async function descargarWordProductividad(opts: {
  criterios: CriteriosInformeExport
  filas: InformeProductividadDetalle[]
  nombreArchivo?: string
}): Promise<void> {
  const headerRow = new TableRow({
    children: ['Fecha', 'Turno', 'Nombre', 'Estado', 'AWT', 'AST'].map((h) => cell(h, true)),
  })
  const dataRows = opts.filas.slice(0, 200).map(
    (f) =>
      new TableRow({
        children: [
          cell(f.fecha),
          cell(f.codigo),
          cell((f.nombre || '').slice(0, 28)),
          cell(f.estado),
          cell(formatDuracionMs(f.awtMs ?? null)),
          cell(formatDuracionMs(f.astMs ?? null)),
        ],
      })
  )

  const doc = new Document({
    sections: [
      {
        children: [
          p('Informe de productividad — SIAC', { bold: true, heading: HeadingLevel.HEADING_1 }),
          p(`Generado: ${new Date().toLocaleString('es-SV')}`),
          p('Criterios de búsqueda', { bold: true, heading: HeadingLevel.HEADING_2 }),
          p(`Sede: ${opts.criterios.sedeNombre}`),
          p(`Periodo: ${opts.criterios.desde} → ${opts.criterios.hasta}`),
          p(`Cola: ${opts.criterios.colaNombre}`),
          p(`Agente: ${opts.criterios.agenteLabel}`),
          p(`Documento: ${opts.criterios.documentoLabel || '(todos)'}`),
          p(`Nombre / búsqueda: ${opts.criterios.busquedaNombre || '—'}`),
          p(`Total atenciones: ${opts.filas.length}`),
          p('Detalle', { bold: true, heading: HeadingLevel.HEADING_2 }),
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            rows: [headerRow, ...dataRows],
          }),
          ...(opts.filas.length > 200
            ? [p(`… y ${opts.filas.length - 200} filas más (use Excel para el listado completo).`)]
            : []),
          p(''),
          p(
            `Notas: Registro/llamado/fin en Excel. Ejemplo primera fila — registro ${fmtTs(opts.filas[0]?.tomadoAt)}, fin ${fmtTs(opts.filas[0]?.finAtencionAt)}.`
          ),
        ],
      },
    ],
  })

  const blob = await Packer.toBlob(doc)
  const nombre =
    opts.nombreArchivo ||
    `productividad_${opts.criterios.desde}_${opts.criterios.hasta}.docx`
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = nombre
  a.click()
  URL.revokeObjectURL(url)
}
