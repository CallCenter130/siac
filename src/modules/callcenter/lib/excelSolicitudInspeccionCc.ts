/**
 * Excel del informe Solicitudes de Inspección CC.
 */
import * as XLSX from 'xlsx'
import {
  HEADERS_SOLICITUD_INSPECCION,
  filaAArraySheet,
  type InformeSolicitudInspeccion,
} from './informeSolicitudInspeccionCc'

export function descargarExcelSolicitudInspeccion(inf: InformeSolicitudInspeccion): void {
  const wb = XLSX.utils.book_new()
  const header = [...HEADERS_SOLICITUD_INSPECCION.filter((h) => h !== 'gestionId')]
  const aoa: (string | number)[][] = [
    header,
    ...inf.filas.map((f) => {
      const full = filaAArraySheet(f)
      // sin gestionId en Excel público
      return full.slice(0, -1)
    }),
  ]
  const ws = XLSX.utils.aoa_to_sheet(aoa)
  ws['!cols'] = header.map((h) => ({ wch: Math.min(36, Math.max(10, h.length + 2)) }))
  XLSX.utils.book_append_sheet(wb, ws, 'SolicitudInspeccion')

  const d = inf.dashboard
  const resumen: (string | number)[][] = [
    ['SOLICITUDES DE INSPECCION · CALL CENTER 130'],
    ['Desde', inf.desde, 'Hasta', inf.hasta],
    [],
    ['SEXO', 'HOMBRE', 'MUJER', 'Total'],
    ['Total general', d.totales.hombres, d.totales.mujeres, d.totales.total],
    [],
    ['ANONIMO', 'HOMBRE', 'MUJER', 'Total'],
    [
      'PROPORCIONO',
      d.anonimo.proporciono.hombres,
      d.anonimo.proporciono.mujeres,
      d.anonimo.proporciono.total,
    ],
    ['ANONIMO', d.anonimo.anonimo.hombres, d.anonimo.anonimo.mujeres, d.anonimo.anonimo.total],
    [],
    ['Especiales', d.especiales, 'Anónimas', d.anonimas, 'Total filas', d.totalFilas],
    [],
    ['DEPARTAMENTO', 'HOMBRE', 'MUJER', 'Total'],
    ...d.porDepartamento.map((r) => [r.departamento, r.hombres, r.mujeres, r.total]),
    [],
    ['EMPRESA', 'SOLICITUDES'],
    ...d.topEmpresas.map((r) => [r.empresa, r.solicitudes]),
  ]
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(resumen), 'Dashboard')

  const nombre = `SOLICITUDES_INSPECCION_CC_${inf.desde}_${inf.hasta}.xlsx`
  XLSX.writeFile(wb, nombre)
}
