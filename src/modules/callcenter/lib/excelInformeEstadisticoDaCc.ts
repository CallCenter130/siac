/**
 * Export Excel del informe estadístico DA — Call Center (formato cuadros).
 */
import * as XLSX from 'xlsx'
import type { InformeEstadisticoDa } from './informeEstadisticoDaCc'

function aoaDesdeInforme(inf: InformeEstadisticoDa): (string | number)[][] {
  const rows: (string | number)[][] = [
    ['', 'Ministerio de Trabajo y Previsión Social'],
    ['', 'Dirección Administrativa'],
    [],
    ['', 'CALL CENTER'],
    [],
    ['', '', '', '', 'Oficina departamental:', '', inf.oficina],
    [],
    ['', '', '', '', 'Mes:', '', inf.mesNombre],
    [],
    ['', '', '', '', 'Año:', '', inf.anio],
    [],
    ['', 'SECCIÓN / UNIDAD / PROCESO', 'N', 'INDICADOR/ SERVICIO / ACTIVIDADES', 'SEXO', '', 'TOTAL'],
    ['', '', '', '', 'HOMBRES', 'MUJERES', ''],
  ]

  let seccionPrev = ''
  for (const ind of inf.indicadores) {
    const seccionCell = ind.seccion !== seccionPrev ? ind.seccion : ''
    seccionPrev = ind.seccion
    rows.push([
      '',
      seccionCell,
      ind.n,
      ind.etiqueta,
      ind.hombres,
      ind.mujeres,
      ind.hombres + ind.mujeres,
    ])
  }

  const tot = inf.indicadores.find((i) => i.n === 1)
  rows.push([])
  rows.push([
    '',
    'Total Gestiones Realizadas en',
    'Call Center',
    '',
    tot?.hombres ?? 0,
    tot?.mujeres ?? 0,
    (tot?.hombres ?? 0) + (tot?.mujeres ?? 0),
  ])
  rows.push([])
  rows.push([
    '',
    'Espacio para notas explicativas o relevantes',
    '',
    '',
    '',
    '',
    `Generado SIAC · ${inf.filasUsadas} gestiones · ${new Date().toLocaleString('es-SV')}`,
  ])

  const efi = inf.eficiencia
  if (efi?.ok && efi.filas.length) {
    rows.push([])
    rows.push(['', 'Eficiencia'])
    rows.push(['', 'Mes', 'Eficiencia'])
    for (const f of efi.filas) {
      rows.push(['', f.mesNombre, f.eficiencia])
    }
    rows.push(['', 'Total', efi.total.eficiencia])
  } else if (efi?.message) {
    rows.push([])
    rows.push(['', 'Eficiencia', efi.message])
  }

  return rows
}

/** Descarga .xlsx con el formato del informe estadístico DA. */
export function descargarExcelInformeEstadisticoDa(
  informe: InformeEstadisticoDa,
  nombreArchivo?: string
): void {
  const wb = XLSX.utils.book_new()
  const aoa = aoaDesdeInforme(informe)
  const ws = XLSX.utils.aoa_to_sheet(aoa)
  ws['!cols'] = [
    { wch: 2 },
    { wch: 48 },
    { wch: 4 },
    { wch: 62 },
    { wch: 10 },
    { wch: 10 },
    { wch: 10 },
  ]
  const sheetName = informe.mesNombre.slice(0, 31) || 'Informe'
  XLSX.utils.book_append_sheet(wb, ws, sheetName)
  const nombre =
    nombreArchivo ||
    `INFORME_ESTADISTICO_DA-CALL_CENTER_${informe.mesNombre.toUpperCase()}_${informe.anio}.xlsx`
  XLSX.writeFile(wb, nombre)
}
