import { exigirTicketMotivo } from '@/core/ticketMotivo'
/**
 * Operación admin — auditoría (solo lectura) + modo mantenimiento (F0.11) +
 * resembrado de catálogo mínimo (F0.10).
 * @see docs/07-roadmap-fases.md
 */
import { collection, doc, getDoc, getDocs, limit, orderBy, query, type Firestore } from 'firebase/firestore'
import type { AuditLogEntry, FichaPersonalConfigDoc, SystemStatusDoc } from '@/types/ops'
import {
  DEFAULT_FICHA_PERSONAL_CONFIG,
  DEFAULT_IDENTITY,
  DEFAULT_SYSTEM_STATUS,
  getSiacFirestore,
  invalidateFichaPersonalConfigCache,
  invalidateSystemStatusCache,
  upsertAuditado,
} from '@/core'
import { SEED_LISTAS_META, SEED_SEDES } from '@/core/seed/seedMinimo'

function db(): Firestore {
  return getSiacFirestore()
}

/** Últimas N entradas de `auditLog` (más reciente primero). Solo ROOT/AUDITOR (rules). */
export async function fetchAuditLog(max = 200): Promise<AuditLogEntry[]> {
  const q = query(collection(db(), 'auditLog'), orderBy('ts', 'desc'), limit(max))
  const snap = await getDocs(q)
  return snap.docs.map((d) => {
    const data = d.data()
    return {
      id: d.id,
      ts: String(data.ts || ''),
      actorEmail: String(data.actorEmail || ''),
      actorUid: data.actorUid ? String(data.actorUid) : undefined,
      modulo: String(data.coleccion || data.modulo || ''),
      accion: data.accion,
      entidad: String(data.coleccion || data.entidad || ''),
      entidadId: String(data.docId || data.entidadId || ''),
      detalle: data.motivo ? String(data.motivo) : data.detalle ? String(data.detalle) : undefined,
    } satisfies AuditLogEntry
  })
}

export type ResembrarResultado = {
  sedesUpserted: number
  creados: string[]
}

/**
 * "Resembrar" (F0.10) — recupera catálogo base si algo se corrompe/borra por error.
 * No destructivo con lo ya curado en Mantenimiento:
 * - `sedes`: upsert (merge) del catálogo nacional de 14 sedes — datos de referencia,
 *   seguros de reaplicar; no toca sedes adicionales que ya existan.
 * - `listasMeta/config`, `identity/current`, `config/systemStatus`: solo se crean
 *   si **no existen** — nunca sobreescribe identidad/listas ya publicadas
 *   (para eso está el historial de versiones en Identidad).
 * Solo ROOT (rules de cada colección ya lo exigen para `identity`/`sedes`/`listasMeta`).
 */
export async function resembrarSeedMinimo(actorEmail: string): Promise<ResembrarResultado> {
  const now = new Date().toISOString()
  const creados: string[] = []

  for (const sede of SEED_SEDES) {
    await upsertAuditado({
      ref: doc(db(), 'sedes', sede.sedeId),
      data: { ...sede, updatedAt: now },
      motivo: 'resembrar sede',
      ticket: exigirTicketMotivo().ticket,
    })
  }

  const listasMetaRef = doc(db(), 'listasMeta', 'config')
  if (!(await getDoc(listasMetaRef)).exists()) {
    await upsertAuditado({
      ref: listasMetaRef,
      data: { ...SEED_LISTAS_META, publishedAt: null, publishedBy: null },
      motivo: 'resembrar listasMeta',
      ticket: exigirTicketMotivo().ticket,
    })
    creados.push('listasMeta/config')
  }

  const identityRef = doc(db(), 'identity', 'current')
  if (!(await getDoc(identityRef)).exists()) {
    await upsertAuditado({
      ref: identityRef,
      data: { ...DEFAULT_IDENTITY, publishedAt: now, publishedBy: actorEmail },
      motivo: 'resembrar identidad',
      ticket: exigirTicketMotivo().ticket,
    })
    creados.push('identity/current')
  }

  const statusRef = doc(db(), 'config', 'systemStatus')
  if (!(await getDoc(statusRef)).exists()) {
    await upsertAuditado({
      ref: statusRef,
      data: { ...DEFAULT_SYSTEM_STATUS, updatedAt: now, updatedBy: actorEmail },
      motivo: 'resembrar systemStatus',
      ticket: exigirTicketMotivo().ticket,
    })
    creados.push('config/systemStatus')
  }

  return { sedesUpserted: SEED_SEDES.length, creados }
}

/** Activa/desactiva el modo mantenimiento. Solo ROOT (rules). */
export async function setSystemStatus(input: SystemStatusDoc, actorEmail: string): Promise<void> {
  await upsertAuditado({
    ref: doc(db(), 'config', 'systemStatus'),
    data: {
      enabled: input.enabled,
      mensaje: input.mensaje.trim(),
      updatedAt: new Date().toISOString(),
      updatedBy: actorEmail,
    },
    motivo: input.enabled ? `Activado: ${input.mensaje.trim()}` : 'Desactivado',
    ticket: exigirTicketMotivo().ticket,
  })
  invalidateSystemStatusCache()
}

/**
 * Activa/desactiva la exigencia global de llenar la ficha personal.
 * Default desactivado. Al activarse, en el próximo reinicio/sesión el shell bloquea
 * (o muestra cintillo para ROOT/ADMIN) y se emite la alerta automática de ficha pendiente.
 * Solo ROOT (rules de `config/{docId}`).
 */
export async function setFichaPersonalConfig(
  input: FichaPersonalConfigDoc,
  actorEmail: string
): Promise<void> {
  await upsertAuditado({
    ref: doc(db(), 'config', 'fichaPersonal'),
    data: {
      enabled: input.enabled,
      updatedAt: new Date().toISOString(),
      updatedBy: actorEmail,
    },
    motivo: input.enabled
      ? 'Exigencia de ficha personal ACTIVADA'
      : 'Exigencia de ficha personal DESACTIVADA',
    ticket: exigirTicketMotivo().ticket,
  })
  invalidateFichaPersonalConfigCache()
}

/** Lectura puntual del switch de ficha personal (admin). */
export async function fetchFichaPersonalConfigAdmin(): Promise<FichaPersonalConfigDoc> {
  const snap = await getDoc(doc(db(), 'config', 'fichaPersonal'))
  if (!snap.exists()) return DEFAULT_FICHA_PERSONAL_CONFIG
  const data = snap.data() as Record<string, unknown>
  return {
    enabled: data.enabled === true,
    updatedAt: data.updatedAt ? String(data.updatedAt) : undefined,
    updatedBy: data.updatedBy ? String(data.updatedBy) : undefined,
  }
}
