/**
 * Demanda alta — nivel A (alertas operativas en Supervisión).
 * Se evalúa en cliente sobre colaState + metricsDaily; sin escrituras extra.
 */

/** Personas en espera para marcar cola en alerta. */
export const DEMANDA_UMBRAL_ESPERA = 15

/** AWT promedio (ms) para marcar cola en alerta (muestras > 0). */
export const DEMANDA_UMBRAL_AWT_MS = 10 * 60 * 1000

export type AlertaDemandaCola = {
  colaId: string
  enEspera: number
  awtMs: number | null
  porEspera: boolean
  porAwt: boolean
}

export function evaluarDemandaCola(input: {
  colaId: string
  enEspera: number
  awtMs: number | null
  awtMuestras?: number
}): AlertaDemandaCola {
  const porEspera = input.enEspera >= DEMANDA_UMBRAL_ESPERA
  const porAwt =
    (input.awtMuestras || 0) > 0 &&
    input.awtMs != null &&
    input.awtMs >= DEMANDA_UMBRAL_AWT_MS
  return {
    colaId: input.colaId,
    enEspera: input.enEspera,
    awtMs: input.awtMs,
    porEspera,
    porAwt,
  }
}

export function colaEnDemandaAlta(a: AlertaDemandaCola): boolean {
  return a.porEspera || a.porAwt
}

export function resumenDemandaAlta(alertas: AlertaDemandaCola[]): {
  activas: AlertaDemandaCola[]
  totalEspera: number
} {
  const activas = alertas.filter(colaEnDemandaAlta)
  return {
    activas,
    totalEspera: activas.reduce((n, a) => n + a.enEspera, 0),
  }
}
