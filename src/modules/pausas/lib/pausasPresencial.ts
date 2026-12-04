/**
 * Pausas tipificadas de Ventanilla y Toma Turno (`pausasPresencial`). Funciones puras.
 *
 * - El agente inicia su pausa (con límite diario, duración y autorización según `configPausas`).
 * - «Pausar atención» de Supervisión queda como pausa IMPUESTA: el agente no la puede cerrar.
 * - La pausa vigente se refleja en `agentAssignments/{uid}.disponibilidad` (PAUSADO/ACTIVO).
 */
import type { AgentAssignment } from '@/types/turnos'
import { normalizarModoAtencionCola } from '../../../core/auth/alcance'
import type { AuthEstadoPausaCc } from '../../callcenter/lib/pausasCc'
import type { TipoPausaConfig } from './configPausas'

export type AreaPresencial = 'VENTANILLA' | 'TOMA_TURNO'

/** Tipo reservado para la pausa que impone Supervisión. No está en el catálogo. */
export const TIPO_PAUSA_IMPUESTA = 'IMPUESTA'

export type PausaPresencial = {
  id: string
  fecha: string
  area: AreaPresencial
  uid: string
  email: string
  sedeId: string
  colaId: string
  puestoEtiqueta: string
  tipo: string
  label: string
  detalle?: string
  startedAt: string
  endedAt?: string
  duracionSeg?: number
  excedidoSeg?: number
  limiteMin: number | null
  maxPorDia: number | null
  impuesta: boolean
  impuestaPorEmail?: string
  authEstado?: AuthEstadoPausaCc
  solicitadoEn?: string
  autorizadoPorEmail?: string
  autorizadoEn?: string
  rechazoMotivo?: string
  cerradoPorEmail?: string
  cierreForzado?: boolean
  cierreMotivo?: string
}

/**
 * Área de una pausa presencial según CÓMO opera el agente, no por el nombre de la cola:
 * - Atiende varias colas a la vez (integral de sede / de dirección) → TOMA_TURNO.
 * - Atiende una sola cola → según el `modoAtencion` de esa cola (Mantenimiento → Organización → Colas):
 *   `COLAB_INTEGRAL` (solo integral) → TOMA_TURNO; `VENTANILLA` (personal directo) o `MIXTO`
 *   (ventanilla propia + overflow) → VENTANILLA.
 * - Cola desconocida (`modoAtencion` null/undefined): TOMA_TURNO, el módulo desde el que supervisa Supervisión.
 */
export function areaPausaPresencial(input: {
  multiCola: boolean
  modoAtencion: string | null | undefined
}): AreaPresencial {
  if (input.multiCola) return 'TOMA_TURNO'
  if (input.modoAtencion === null || input.modoAtencion === undefined) return 'TOMA_TURNO'
  return normalizarModoAtencionCola(input.modoAtencion) === 'COLAB_INTEGRAL' ? 'TOMA_TURNO' : 'VENTANILLA'
}

export function esPendientePresencial(p: Pick<PausaPresencial, 'authEstado' | 'endedAt'>): boolean {
  return p.authEstado === 'PENDIENTE' && !p.endedAt
}

export function esEfectivaPresencial(p: Pick<PausaPresencial, 'authEstado'>): boolean {
  return p.authEstado !== 'PENDIENTE' && p.authEstado !== 'RECHAZADA' && p.authEstado !== 'CANCELADA'
}

export function pausaVigentePresencial(rows: readonly PausaPresencial[]): PausaPresencial | null {
  return rows.find((p) => !p.endedAt && esEfectivaPresencial(p)) ?? null
}

export function pausaPendientePresencial(rows: readonly PausaPresencial[]): PausaPresencial | null {
  return rows.find((p) => esPendientePresencial(p)) ?? null
}

/** Cupo diario por área: lo usado en Ventanilla no gasta el cupo de Toma Turno (y al revés). */
export function usosHoyPresencial(rows: readonly PausaPresencial[], tipo: string, area?: AreaPresencial): number {
  return rows.filter(
    (r) =>
      r.tipo === tipo &&
      (!area || r.area === area) &&
      r.authEstado !== 'RECHAZADA' &&
      r.authEstado !== 'CANCELADA'
  ).length
}

export function puedeIniciarPausaPresencial(
  rowsHoy: readonly PausaPresencial[],
  tipo: Pick<TipoPausaConfig, 'codigo' | 'label' | 'maxPorDia' | 'activo'>,
  area?: AreaPresencial
): { ok: boolean; motivo?: string; usados: number; maximo: number | null } {
  const usados = usosHoyPresencial(rowsHoy, tipo.codigo, area)
  if (!tipo.activo) return { ok: false, motivo: `${tipo.label} está desactivada.`, usados, maximo: tipo.maxPorDia }
  if (rowsHoy.some((r) => r.impuesta && !r.endedAt)) {
    return { ok: false, motivo: 'Supervisión pausó su atención.', usados, maximo: tipo.maxPorDia }
  }
  if (tipo.maxPorDia != null && usados >= tipo.maxPorDia) {
    return {
      ok: false,
      motivo: `Límite diario alcanzado para ${tipo.label} (${usados}/${tipo.maxPorDia} hoy).`,
      usados,
      maximo: tipo.maxPorDia,
    }
  }
  return { ok: true, usados, maximo: tipo.maxPorDia }
}

/**
 * Qué escribir en la asignación del agente para que coincida con su pausa propia.
 * Nunca toca una pausa impuesta por Supervisión (disponibilidadPorUid de otra persona).
 */
export function sincronizacionDisponibilidad(
  uid: string,
  vigente: Pick<PausaPresencial, 'id' | 'impuesta'> | null,
  asig: Pick<AgentAssignment, 'sedeId' | 'disponibilidad' | 'disponibilidadPorUid'> | null | undefined
): 'PAUSAR' | 'ACTIVAR' | null {
  if (!uid || !asig || !asig.sedeId) return null
  const propia = vigente && !vigente.impuesta ? vigente : null
  if (propia && asig.disponibilidad !== 'PAUSADO') return 'PAUSAR'
  if (!propia && asig.disponibilidad === 'PAUSADO' && asig.disponibilidadPorUid === uid) return 'ACTIVAR'
  return null
}
