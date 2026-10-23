import { exigirTicketMotivo } from '@/core/ticketMotivo'
/**
 * CMS admin — Identidad (borrador/publicar/historial) + UI Copy CRUD.
 * @see docs/08-modulo-identidad-institucional.md
 */
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  setDoc,
  type Firestore,
} from 'firebase/firestore'
import type { IdentityDoc, IdentityVersionDoc, UiCopyDoc } from '@/types/cms'
import {
  getSiacFirestore,
  upsertAuditado,
  escrituraAuditada,
  DEFAULT_IDENTITY,
  buildDefaultUiCopyDocs,
  invalidateIdentityCache,
  invalidateUiCopyCache,
  mergeIdentityWithDefaults,
  downloadIdentityJson,
} from '@/core'

function db(): Firestore {
  return getSiacFirestore()
}

function audit(..._detalle: unknown[]): void {
  void _detalle
}

function identityVersionsCol() {
  return collection(db(), 'identity', 'current', 'versions')
}

/**
 * Borrador si existe (edición en curso), si no el publicado, si no el default.
 * Se completa con `DEFAULT_IDENTITY` por si el doc en Firestore es parcial/legado
 * (ej. sembrado antes de F0.6 con el esquema mínimo `{systemName, logoUrl, ...}`).
 */
export async function fetchIdentityDraftOrCurrent(): Promise<IdentityDoc> {
  const draftSnap = await getDoc(doc(db(), 'identity', 'draft'))
  if (draftSnap.exists()) return mergeIdentityWithDefaults(draftSnap.data() as Partial<IdentityDoc>)

  const currentSnap = await getDoc(doc(db(), 'identity', 'current'))
  if (currentSnap.exists()) return mergeIdentityWithDefaults(currentSnap.data() as Partial<IdentityDoc>)

  return DEFAULT_IDENTITY
}

export async function saveIdentityDraft(input: IdentityDoc, actorEmail?: string): Promise<void> {
  await upsertAuditado({
    ref: doc(db(), 'identity', 'draft'),
    data: { ...input, draft: true, updatedAt: new Date().toISOString() },
    motivo: 'borrador de identidad',
    ticket: exigirTicketMotivo().ticket,
  })
  audit(actorEmail, 'actualizar', 'identity', 'draft')
}

export async function discardIdentityDraft(actorEmail?: string): Promise<void> {
  await escrituraAuditada({
    ref: doc(db(), 'identity', 'draft'),
    data: null,
    accion: 'eliminar',
    motivo: 'descartar borrador',
    ticket: exigirTicketMotivo().ticket,
  })
  audit(actorEmail, 'descartar', 'identity', 'draft')
}

/** Publica el contenido dado: nueva versión en `identity/current` + snapshot en `identity/current/versions/{n}`. */
export async function publishIdentity(input: Partial<IdentityDoc>, publishedBy: string): Promise<IdentityDoc> {
  const currentSnap = await getDoc(doc(db(), 'identity', 'current'))
  const prevVersion = currentSnap.exists() ? Number((currentSnap.data() as Partial<IdentityDoc>).version || 0) : 0
  const nextVersion = prevVersion + 1
  const now = new Date().toISOString()

  const payload: IdentityDoc = {
    ...mergeIdentityWithDefaults(input),
    version: nextVersion,
    draft: false,
    publishedAt: now,
    publishedBy,
  }

  await upsertAuditado({
    ref: doc(db(), 'identity', 'current'),
    data: { ...payload },
    motivo: `publicar identidad v${nextVersion}`,
    ticket: exigirTicketMotivo().ticket,
  })
  await setDoc(doc(identityVersionsCol(), String(nextVersion)), {
    ...payload,
    versionId: String(nextVersion),
    createdAt: now,
  } satisfies IdentityVersionDoc)

  try {
    await discardIdentityDraft()
  } catch {
    // el borrador puede no existir; no es un error
  }

  invalidateIdentityCache()
  audit(publishedBy, 'publicar', 'identity', `v${nextVersion}`)
  // F0.12: entrega el espejo para Hosting (Actions sync o commit en public/identity.json).
  try {
    downloadIdentityJson(payload)
  } catch {
    // descarga opcional — no bloquea la publicación en Firestore
  }
  return payload
}

export async function fetchIdentityVersions(): Promise<IdentityVersionDoc[]> {
  const q = query(identityVersionsCol(), orderBy('version', 'desc'), limit(20))
  const snap = await getDocs(q)
  return snap.docs.map((d) => {
    const data = d.data() as Partial<IdentityVersionDoc>
    return {
      ...mergeIdentityWithDefaults(data),
      versionId: String(data.versionId || d.id),
      createdAt: String(data.createdAt || ''),
    } satisfies IdentityVersionDoc
  })
}

/** Vuelve a publicar el contenido de una versión anterior como la más reciente (historial intacto). */
export async function restoreIdentityVersion(versionId: string, publishedBy: string): Promise<IdentityDoc> {
  const snap = await getDoc(doc(identityVersionsCol(), versionId))
  if (!snap.exists()) throw new Error(`Versión ${versionId} no encontrada`)
  // eslint-disable-next-line @typescript-eslint/no-unused-vars -- se excluyen del payload a republicar
  const { versionId: _v, createdAt: _c, ...content } = snap.data() as Partial<IdentityVersionDoc>
  const result = await publishIdentity(content, publishedBy)
  audit(publishedBy, 'restaurar', 'identity', `desde v${versionId}`)
  return result
}

// ── UI Copy ──────────────────────────────────────────────────

export async function fetchUiCopyAll(): Promise<UiCopyDoc[]> {
  const snap = await getDocs(collection(db(), 'uiCopy'))
  return snap.docs.map((d) => {
    const data = d.data()
    return {
      clave: String(data.clave || d.id),
      modulo: String(data.modulo || ''),
      valor: String(data.valor || ''),
      descripcion: data.descripcion ? String(data.descripcion) : undefined,
      activo: data.activo !== false,
      updatedAt: data.updatedAt ? String(data.updatedAt) : undefined,
      updatedBy: data.updatedBy ? String(data.updatedBy) : undefined,
    } satisfies UiCopyDoc
  })
}

export async function upsertUiCopy(row: UiCopyDoc, updatedBy?: string): Promise<void> {
  await upsertAuditado({
    ref: doc(db(), 'uiCopy', row.clave),
    data: { ...row, updatedAt: new Date().toISOString(), updatedBy },
    motivo: row.valor,
    ticket: exigirTicketMotivo().ticket,
  })
  invalidateUiCopyCache()
  audit(updatedBy, 'actualizar', 'uiCopy', row.clave, row.valor)
}

export async function deleteUiCopy(clave: string, actorEmail?: string): Promise<void> {
  await escrituraAuditada({
    ref: doc(db(), 'uiCopy', clave),
    data: null,
    accion: 'eliminar',
    motivo: 'baja de texto',
    ticket: exigirTicketMotivo().ticket,
  })
  invalidateUiCopyCache()
  audit(actorEmail, 'eliminar', 'uiCopy', clave)
}

/** Crea en `uiCopy` las claves de `DEFAULT_UI_COPY` que aún no existan. Devuelve cuántas se crearon. */
export async function seedMissingUiCopy(existing: UiCopyDoc[], updatedBy?: string): Promise<number> {
  const existingKeys = new Set(existing.map((e) => e.clave))
  const missing = buildDefaultUiCopyDocs().filter((row) => !existingKeys.has(row.clave))
  if (!missing.length) return 0

  const now = new Date().toISOString()
  for (const row of missing) {
    await upsertAuditado({
      ref: doc(db(), 'uiCopy', row.clave),
      data: { ...row, updatedAt: now, updatedBy },
      motivo: 'semilla de textos',
      ticket: exigirTicketMotivo().ticket,
    })
  }
  invalidateUiCopyCache()
  audit(updatedBy, 'crear', 'uiCopy', 'seed', `${missing.length} claves`)
  return missing.length
}
