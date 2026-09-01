/**
 * Operación admin — auditoría (solo lectura) + modo mantenimiento (F0.11) +
 * resembrado de catálogo mínimo (F0.10).
 * @see docs/07-roadmap-fases.md
 */
import { collection, doc, getDoc, getDocs, limit, orderBy, query, setDoc, type Firestore } from 'firebase/firestore'
import type { AuditLogEntry, FichaPersonalConfigDoc, SystemStatusDoc } from '@/types/ops'
import {
  DEFAULT_FICHA_PERSONAL_CONFIG,
  DEFAULT_IDENTITY,
  DEFAULT_SYSTEM_STATUS,
  getSiacFirestore,
  invalidateFichaPersonalConfigCache,
  invalidateSystemStatusCache,
  logAdminAction,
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
      modulo: String(data.modulo || ''),
      accion: data.accion,
      entidad: String(data.entidad || ''),
      entidadId: String(data.entidadId || ''),
      detalle: data.detalle ? String(data.detalle) : undefined,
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
    await setDoc(doc(db(), 'sedes', sede.sedeId), { ...sede, updatedAt: now }, { merge: true })
  }

  const listasMetaRef = doc(db(), 'listasMeta', 'config')
  if (!(await getDoc(listasMetaRef)).exists()) {
    await setDoc(listasMetaRef, { ...SEED_LISTAS_META, publishedAt: null, publishedBy: null })
    creados.push('listasMeta/config')
  }

  const identityRef = doc(db(), 'identity', 'current')
  if (!(await getDoc(identityRef)).exists()) {
    await setDoc(identityRef, { ...DEFAULT_IDENTITY, publishedAt: now, publishedBy: actorEmail })
    creados.push('identity/current')
  }

  const statusRef = doc(db(), 'config', 'systemStatus')
  if (!(await getDoc(statusRef)).exists()) {
    await setDoc(statusRef, { ...DEFAULT_SYSTEM_STATUS, updatedAt: now, updatedBy: actorEmail })
    creados.push('config/systemStatus')
  }

  void logAdminAction({
    actorEmail,
    modulo: 'config',
    accion: 'importar',
    entidad: 'seedMinimo',
    entidadId: 'seedMinimo',
    detalle: `${SEED_SEDES.length} sedes reaplicadas · creados: ${creados.join(', ') || 'ninguno'}`,
  })

  return { sedesUpserted: SEED_SEDES.length, creados }
}

/** Activa/desactiva el modo mantenimiento. Solo ROOT (rules). */
export async function setSystemStatus(input: SystemStatusDoc, actorEmail: string): Promise<void> {
  await setDoc(doc(db(), 'config', 'systemStatus'), {
    enabled: input.enabled,
    mensaje: input.mensaje.trim(),
    updatedAt: new Date().toISOString(),
    updatedBy: actorEmail,
  })
  invalidateSystemStatusCache()
  void logAdminAction({
    actorEmail,
    modulo: 'config',
    accion: 'actualizar',
    entidad: 'systemStatus',
    entidadId: 'systemStatus',
    detalle: input.enabled ? `Activado: ${input.mensaje.trim()}` : 'Desactivado',
  })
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
  await setDoc(doc(db(), 'config', 'fichaPersonal'), {
    enabled: input.enabled,
    updatedAt: new Date().toISOString(),
    updatedBy: actorEmail,
  })
  invalidateFichaPersonalConfigCache()
  void logAdminAction({
    actorEmail,
    modulo: 'usuarios',
    accion: 'actualizar',
    entidad: 'fichaPersonalConfig',
    entidadId: 'fichaPersonal',
    detalle: input.enabled
      ? 'Exigencia de ficha personal ACTIVADA'
      : 'Exigencia de ficha personal DESACTIVADA',
  })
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
