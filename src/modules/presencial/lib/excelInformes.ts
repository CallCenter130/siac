/**
 * Export local de informes tabulares → Excel (.xlsx).
 */
import * as XLSX from 'xlsx'
import { formatDuracionMs } from '@/modules/presencial/lib/tiemposTurno'
import type { InformeProductividadDetalle } from '@/modules/presencial/lib/pdfInformes'

export type CriteriosInformeExport = {
  sedeNombre: string
  desde: string
  hasta: string
  colaNombre: string
  agenteLabel: string
  /** Ej. `DUI 001234567`, `RES ABC12`, o vacío = todos. */
  documentoLabel: string
  busquedaNombre: string
}

function fmtTs(iso?: string): string {
  if (!iso) return ''
  try {
    return new Date(iso).toLocaleString('es-SV')
  } catch {
    return iso
  }
}

/** Descarga .xlsx con hoja Criterios + hoja Detalle. */
export function descargarExcelProductividad(opts: {
  criterios: CriteriosInformeExport
  filas: InformeProductividadDetalle[]
  nombreArchivo?: string
}): void {
  const wb = XLSX.utils.book_new()

  const criteriosAoA: (string | number)[][] = [
    ['Informe de productividad — SIAC'],
    ['Generado', new Date().toLocaleString('es-SV')],
    [],
    ['Criterio', 'Valor'],
    ['Sede', opts.criterios.sedeNombre],
    ['Desde', opts.criterios.desde],
    ['Hasta', opts.criterios.hasta],
    ['Cola', opts.criterios.colaNombre],
    ['Agente', opts.criterios.agenteLabel],
    ['Documento', opts.criterios.documentoLabel || '(todos)'],
    ['Nombre / búsqueda', opts.criterios.busquedaNombre || '—'],
    ['Total filas', opts.filas.length],
  ]
  const wsCrit = XLSX.utils.aoa_to_sheet(criteriosAoA)
  XLSX.utils.book_append_sheet(wb, wsCrit, 'Criterios')

  const headers = [
    'Fecha',
    'Registro',
    'Documento',
    'Nombre',
    'Turno',
    'Agente',
    'Cola',
    'Estado',
    'Inicio atención',
    'Fin atención',
    'AWT',
    'AST',
    'Estados',
  ]
  const rows = opts.filas.map((f) => [
    f.fecha,
    fmtTs(f.tomadoAt),
    f.documento || '',
    f.nombre,
    f.codigo,
    f.agente,
    f.colaNombre,
    f.estado,
    fmtTs(f.inicioAtencionAt),
    fmtTs(f.finAtencionAt),
    formatDuracionMs(f.awtMs ?? null),
    formatDuracionMs(f.astMs ?? null),
    f.estadosCadena,
  ])
  const wsDet = XLSX.utils.aoa_to_sheet([headers, ...rows])
  wsDet['!cols'] = headers.map((_, i) => ({ wch: i === 12 ? 40 : 14 }))
  XLSX.utils.book_append_sheet(wb, wsDet, 'Detalle')

  const nombre =
    opts.nombreArchivo ||
    `productividad_${opts.criterios.desde}_${opts.criterios.hasta}.xlsx`
  XLSX.writeFile(wb, nombre)
}
