/**
 * Agregado diario por sede (`metricsDaily/{sedeId}_{fecha}`).
 * Se escribe en la misma transacción que mueve el turno — Supervisión escucha 1 doc.
 */
import { doc, type Transaction } from 'firebase/firestore'
import { getSiacFirestore } from '@/core'
import type {
  MetricasAgenteDia,
  MetricasColaDia,
  MetricsDaily,
  Turno,
  TurnoEvento,
  TurnoEventoTipo,
} from '@/types/turnos'

const MAX_EVENTOS = 12

export function metricsDailyDocId(sedeId: string, fecha: string): string {
  return `${sedeId}_${fecha}`
}

export function metricsDailyRef(sedeId: string, fecha: string) {
  return doc(getSiacFirestore(), 'metricsDaily', metricsDailyDocId(sedeId, fecha))
}

function colaVacia(): MetricasColaDia {
  return {
    emitidos: 0,
    iniciados: 0,
    finalizados: 0,
    reencolados: 0,
    noPresentados: 0,
    esperaMsSuma: 0,
    esperaMsN: 0,
    atencionMsSuma: 0,
    atencionMsN: 0,
  }
}

function agenteVacio(email?: string): MetricasAgenteDia {
  return {
    llamados: 0,
    iniciados: 0,
    finalizados: 0,
    reencolados: 0,
    noPresentados: 0,
    esperaMsSuma: 0,
    esperaMsN: 0,
    atencionMsSuma: 0,
    atencionMsN: 0,
    ...(email ? { email } : {}),
  }
}

export function metricsDailyVacio(sedeId: string, fecha: string): MetricsDaily {
  return {
    sedeId,
    fecha,
    porCola: {},
    porAgente: {},
    reencoladosA: {},
    version: 0,
    actualizadoEn: new Date().toISOString(),
  }
}

export function mapMetricsDaily(data: Record<string, unknown>): MetricsDaily {
  return {
    sedeId: String(data.sedeId || ''),
    fecha: String(data.fecha || ''),
    porCola: (data.porCola as Record<string, MetricasColaDia>) || {},
    porAgente: (data.porAgente as Record<string, MetricasAgenteDia>) || {},
    reencoladosA: (data.reencoladosA as Record<string, number>) || {},
    version: Number(data.version || 0),
    actualizadoEn: String(data.actualizadoEn || ''),
  }
}

export async function leerMetricsDaily(
  tx: Transaction,
  sedeId: string,
  fecha: string
): Promise<MetricsDaily> {
  const snap = await tx.get(metricsDailyRef(sedeId, fecha))
  if (!snap.exists()) return metricsDailyVacio(sedeId, fecha)
  const mapped = mapMetricsDaily(snap.data() as Record<string, unknown>)
  if (mapped.fecha !== fecha) return metricsDailyVacio(sedeId, fecha)
  return mapped
}

export type MetricsDelta = {
  colaId?: string
  agenteUid?: string
  agenteEmail?: string
  emitidos?: number
  llamados?: number
  iniciados?: number
  finalizados?: number
  reencolados?: number
  noPresentados?: number
  reencoladoA?: string
  /** AWT cerrado (ms) — se suma una vez por turno. */
  esperaMs?: number
  /** AST cerrado (ms) — solo si hubo atención. */
  atencionMs?: number
}

export function aplicarMetricsDelta(base: MetricsDaily, delta: MetricsDelta): MetricsDaily {
  const next: MetricsDaily = {
    ...base,
    porCola: { ...base.porCola },
    porAgente: { ...base.porAgente },
    reencoladosA: { ...base.reencoladosA },
    version: base.version + 1,
    actualizadoEn: new Date().toISOString(),
  }

  if (delta.colaId) {
    const c = { ...(next.porCola[delta.colaId] || colaVacia()) }
    c.emitidos += delta.emitidos || 0
    c.iniciados += delta.iniciados || 0
    c.finalizados += delta.finalizados || 0
    c.reencolados += delta.reencolados || 0
    c.noPresentados += delta.noPresentados || 0
    if (typeof delta.esperaMs === 'number' && delta.esperaMs >= 0) {
      c.esperaMsSuma = (c.esperaMsSuma || 0) + delta.esperaMs
      c.esperaMsN = (c.esperaMsN || 0) + 1
    }
    if (typeof delta.atencionMs === 'number' && delta.atencionMs >= 0) {
      c.atencionMsSuma = (c.atencionMsSuma || 0) + delta.atencionMs
      c.atencionMsN = (c.atencionMsN || 0) + 1
    }
    next.porCola[delta.colaId] = c
  }

  if (delta.agenteUid) {
    const a = {
      ...(next.porAgente[delta.agenteUid] || agenteVacio(delta.agenteEmail)),
    }
    if (delta.agenteEmail) a.email = delta.agenteEmail
    a.llamados += delta.llamados || 0
    a.iniciados += delta.iniciados || 0
    a.finalizados += delta.finalizados || 0
    a.reencolados += delta.reencolados || 0
    a.noPresentados += delta.noPresentados || 0
    if (typeof delta.esperaMs === 'number' && delta.esperaMs >= 0) {
      a.esperaMsSuma = (a.esperaMsSuma || 0) + delta.esperaMs
      a.esperaMsN = (a.esperaMsN || 0) + 1
    }
    if (typeof delta.atencionMs === 'number' && delta.atencionMs >= 0) {
      a.atencionMsSuma = (a.atencionMsSuma || 0) + delta.atencionMs
      a.atencionMsN = (a.atencionMsN || 0) + 1
    }
    next.porAgente[delta.agenteUid] = a
  }

  if (delta.reencoladoA) {
    next.reencoladosA[delta.reencoladoA] = (next.reencoladosA[delta.reencoladoA] || 0) + 1
  }

  return next
}

export function serializarMetricsDaily(m: MetricsDaily): Record<string, unknown> {
  return {
    sedeId: m.sedeId,
    fecha: m.fecha,
    porCola: m.porCola,
    porAgente: m.porAgente,
    reencoladosA: m.reencoladosA,
    version: m.version,
    actualizadoEn: m.actualizadoEn,
  }
}

export function appendTurnoEvento(
  turno: Turno,
  tipo: TurnoEventoTipo,
  extras: Omit<TurnoEvento, 'tipo' | 'ts'> & { ts?: string } = {}
): TurnoEvento[] {
  // Firestore rechaza `undefined` anidado: solo persistimos campos con valor.
  const crudo: Record<string, unknown> = {
    tipo,
    ts: extras.ts || new Date().toISOString(),
    uid: extras.uid,
    email: extras.email,
    puestoEtiqueta: extras.puestoEtiqueta,
    colaId: extras.colaId || turno.colaId,
    colaDestinoId: extras.colaDestinoId,
  }
  const evento = Object.fromEntries(
    Object.entries(crudo).filter(([, v]) => v !== undefined)
  ) as unknown as TurnoEvento
  const prev = Array.isArray(turno.eventos) ? turno.eventos : []
  return [...prev, evento].slice(-MAX_EVENTOS)
}
