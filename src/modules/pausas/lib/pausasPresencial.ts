/**
 * Pausas tipificadas de Ventanilla y Toma Turno (`pausasPresencial`). Funciones puras.
 *
 * - El agente inicia su pausa (con límite diario, duración y autorización según `configPausas`).
 * - «Pausar atención» de Supervisión queda como pausa IMPUESTA: el agente no la puede cerrar.
 * - La pausa vigente se refleja en `agentAssignments/{uid}.disponibilidad` (PAUSADO/ACTIVO).
 */
import type { AgentAssignment } from '@/types/turnos'
import { normalizarModoAtencionCola } from '../../../core/auth/alcance'
import { duracionPausaSeg, type AuthEstadoPausaCc } from '../../callcenter/lib/pausasCc'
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
  /** Superó la cantidad diaria del tipo y el tipo marca exceso (ver `alSuperarCantidad`). */
  excedeCantidad?: boolean
  numeroDelDia?: number
  limiteMin: number | null
  maxPorDia: number | null
  /** Bolsa diaria (min) con la que se registró; presente = `limiteMin` es lo que quedaba de la bolsa. */
  bolsaDiariaMin?: number | null
  /** Minutos que el agente indicó que durará la fracción (tipos con bolsa). */
  minutosSolicitados?: number | null
  /** Bolsa (seg) que quedaba al iniciar la fracción. */
  bolsaRestanteSegAlInicio?: number | null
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

export type EstadoBolsaPresencial = { bolsaMin: number; usadoSeg: number; restanteSeg: number; restanteMin: number }

/** Bolsa diaria usada hoy (fracciones que ocurrieron + la que está en curso), por área. */
export function estadoBolsaPresencial(
  rows: readonly PausaPresencial[],
  tipo: string,
  bolsaMin: number,
  area?: AreaPresencial,
  nowMs = Date.now()
): EstadoBolsaPresencial {
  let usadoSeg = 0
  for (const r of rows) {
    if (r.tipo !== tipo || (area && r.area !== area) || !esEfectivaPresencial(r)) continue
    usadoSeg += duracionPausaSeg(r, nowMs)
  }
  const restanteSeg = Math.max(0, Math.round(bolsaMin * 60) - usadoSeg)
  return { bolsaMin, usadoSeg, restanteSeg, restanteMin: restanteSeg / 60 }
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
  tipo: Pick<TipoPausaConfig, 'codigo' | 'label' | 'maxPorDia' | 'activo'> &
    Partial<Pick<TipoPausaConfig, 'bolsaDiariaMin' | 'alSuperarCantidad'>>,
  area?: AreaPresencial,
  nowMs = Date.now()
): {
  ok: boolean
  motivo?: string
  usados: number
  maximo: number | null
  bolsa?: EstadoBolsaPresencial
  /** true = supera la cantidad diaria y el tipo marca exceso (se deja iniciar). */
  excedeCantidad?: boolean
} {
  const usados = usosHoyPresencial(rowsHoy, tipo.codigo, area)
  const superaCantidad = tipo.maxPorDia != null && usados >= tipo.maxPorDia
  const marcaExceso = tipo.alSuperarCantidad === 'EXCESO'
  const bolsaMin = tipo.bolsaDiariaMin
  if (typeof bolsaMin === 'number' && bolsaMin > 0 && tipo.activo) {
    const bolsa = estadoBolsaPresencial(rowsHoy, tipo.codigo, bolsaMin, area, nowMs)
    if (rowsHoy.some((r) => r.impuesta && !r.endedAt)) {
      return { ok: false, motivo: 'Supervisión pausó su atención.', usados, maximo: null, bolsa }
    }
    const abierta = rowsHoy.find(
      (r) =>
        r.tipo === tipo.codigo &&
        (!area || r.area === area) &&
        !r.endedAt &&
        r.authEstado !== 'RECHAZADA' &&
        r.authEstado !== 'CANCELADA'
    )
    if (abierta) {
      return {
        ok: false,
        motivo: esPendientePresencial(abierta)
          ? `Ya tiene una solicitud de ${tipo.label} pendiente de autorización.`
          : `Ya tiene un ${tipo.label.toLowerCase()} en curso. Finalícelo antes de pedir otro.`,
        usados,
        maximo: null,
        bolsa,
      }
    }
    if (bolsa.restanteSeg <= 0) {
      return {
        ok: false,
        motivo: `Ya usó sus ${bolsaMin} minutos de ${tipo.label.toLowerCase()} de hoy.`,
        usados,
        maximo: null,
        bolsa,
      }
    }
    if (superaCantidad) {
      return marcaExceso
        ? { ok: true, usados, maximo: tipo.maxPorDia, bolsa, excedeCantidad: true }
        : {
            ok: false,
            motivo: `Límite diario alcanzado para ${tipo.label} (${usados}/${tipo.maxPorDia} hoy).`,
            usados,
            maximo: tipo.maxPorDia,
            bolsa,
          }
    }
    return { ok: true, usados, maximo: tipo.maxPorDia, bolsa }
  }
  if (!tipo.activo) return { ok: false, motivo: `${tipo.label} está desactivada.`, usados, maximo: tipo.maxPorDia }
  if (rowsHoy.some((r) => r.impuesta && !r.endedAt)) {
    return { ok: false, motivo: 'Supervisión pausó su atención.', usados, maximo: tipo.maxPorDia }
  }
  if (superaCantidad && marcaExceso) {
    return { ok: true, usados, maximo: tipo.maxPorDia, excedeCantidad: true }
  }
  if (superaCantidad) {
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
