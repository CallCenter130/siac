/**
 * Export Excel del informe estadístico DA — Call Center (formato cuadros).
 */
import * as XLSX from 'xlsx'
import type { InformeEstadisticoDa } from './informeEstadisticoDaCc'

function aoaDesdeInforme(inf: InformeEstadisticoDa): (string | number)[][] {
  const efiMes =
    inf.eficienciaMes?.ok && inf.eficienciaMes.eficiencia != null
      ? inf.eficienciaMes.eficiencia
      : inf.eficiencia?.mes?.ok
        ? inf.eficiencia.mes.eficiencia
        : ''

  // Sin filas en blanco entre encabezado (sin «entre líneas»).
  const rows: (string | number)[][] = [
    ['', 'Ministerio de Trabajo y Previsión Social'],
    ['', 'Dirección Administrativa'],
    ['', 'CALL CENTER'],
    ['', '', '', '', 'Oficina departamental:', '', inf.oficina],
    ['', '', '', '', 'Mes:', '', inf.mesNombre],
    ['', '', '', '', 'Año:', '', inf.anio],
    ['', '', '', '', 'Eficiencia:', '', efiMes === '' ? '' : efiMes],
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
      // TOTAL = H+M (sinDato ya repartido equitativamente en el informe).
      ind.total,
    ])
  }

  const tot = inf.indicadores.find((i) => i.n === 1)
  rows.push([
    '',
    'Total Gestiones Realizadas en',
    'Call Center',
    '',
    tot?.hombres ?? 0,
    tot?.mujeres ?? 0,
    tot?.total ?? 0,
  ])
  rows.push([
    '',
    `Generado SIAC · ${inf.filasUsadas} gestiones · ${new Date().toLocaleString('es-SV')}`,
  ])
  rows.push([
    '',
    'Nota: en Cuadro 2 (Asesorías) y Cuadro 5 (motivos de inspección) se cuenta cada motivo de la gestión; ' +
      'sus totales (N 29 y N 62) pueden superar el total general de gestiones (N 1).',
  ])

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
