/**
 * Cliente GAS para historial de liquidaciones (hoja Base en Google Sheets).
 * Solo OWNER consulta listados y reportes; rol CALCULO (o admin) puede registrar.
 */

import { siacApiPost, siacGasConfigured, siacGasMissingConfigMessage } from '@/core/siacGasClient'
import type { DatosLiquidacion, MotivoLiquidacion, ResultadoLiquidacion } from './calculoLiquidacion'

export type FilaCalculoLiquidacion = {
  no: number
  actividad: string
  empresa: string
  genero: string
  nombre: string
  ingreso: string
  salida: string
  salario: number
  montoTotal: number
  fechaCalculo: string
  motivo: string
  dui: string
  decreto: string
  agente: string
  diasServicio: number
  indemnizacion: number
  vacaciones: number
  aguinaldo: number
}

export type ReporteCalculoLiquidacion = {
  sector: string
  hombres: number
  montoHombres: number
  mujeres: number
  montoMujeres: number
}

export function calculoSheetsDisponible(): boolean {
  return siacGasConfigured()
}

export async function registrarCalculoLiquidacion(payload: {
  datos: DatosLiquidacion
  resultado: ResultadoLiquidacion
  etiquetaRubro: string
  agente: string
}): Promise<{ success: boolean; no?: number; message?: string }> {
  if (!siacGasConfigured()) {
    return { success: false, message: siacGasMissingConfigMessage() }
  }
  return siacApiPost({
    action: 'registrarCalculoLiquidacion',
    empresa: payload.datos.empresa,
    actividad: payload.etiquetaRubro,
    genero: payload.datos.genero,
    nombre: payload.datos.nombre,
    dui: payload.datos.dui,
    cargo: payload.datos.cargo,
    ingreso: payload.datos.ingresoIso,
    salida: payload.datos.salidaIso,
    salario: payload.datos.salarioMensual,
    montoTotal: payload.resultado.total,
    motivo: payload.resultado.motivoLabel,
    decreto: payload.datos.motivo,
    agente: payload.agente,
    diasServicio: payload.resultado.diasServicio,
    indemnizacion: payload.resultado.prestacion?.monto ?? 0,
    vacaciones: payload.resultado.vacaciones?.monto ?? 0,
    aguinaldo: payload.resultado.aguinaldo?.monto ?? 0,
  })
}

export async function listarCalculosLiquidacion(filtros: {
  q?: string
  desde?: string
  hasta?: string
}): Promise<{ success: boolean; filas?: FilaCalculoLiquidacion[]; message?: string }> {
  if (!siacGasConfigured()) {
    return { success: false, message: siacGasMissingConfigMessage() }
  }
  return siacApiPost({
    action: 'listarCalculosLiquidacion',
    q: filtros.q || '',
    desde: filtros.desde || '',
    hasta: filtros.hasta || '',
  })
}

export async function reporteCalculosLiquidacion(filtros: {
  desde?: string
  hasta?: string
}): Promise<{
  success: boolean
  filas?: ReporteCalculoLiquidacion[]
  message?: string
}> {
  if (!siacGasConfigured()) {
    return { success: false, message: siacGasMissingConfigMessage() }
  }
  return siacApiPost({
    action: 'reporteCalculosLiquidacion',
    desde: filtros.desde || '',
    hasta: filtros.hasta || '',
  })
}

export function decretoCorto(motivo: MotivoLiquidacion): string {
  switch (motivo) {
    case 'despido_58':
      return 'Art. 58'
    case 'renuncia_592':
      return 'D.L. 592'
    case 'renuncia_593':
      return 'D.L. 593'
    case 'renuncia_594':
      return 'D.L. 594'
    case 'renuncia_54':
      return 'Art. 54 CT'
    default:
      return motivo
  }
}
