/**
 * Un enlace de escalamiento por Dirección en cada sede. No es un contacto por trámite.
 */
import {
  collection,
  doc,
  getDocs,
  query,
  setDoc,
  where,
  type Firestore,
} from 'firebase/firestore'
import { getSiacFirestore, logAdminAction } from '@/core'
import {
  enlaceSedeDirDocId,
  type KbEnlaceSedeDir,
} from '@/types/conocimiento'

function db(): Firestore {
  return getSiacFirestore()
}

function mapEnlace(id: string, data: Record<string, unknown>): KbEnlaceSedeDir {
  const parts = id.split('_')
  return {
    sedeId: String(data.sedeId || parts[0] || ''),
    direccionId: String(data.direccionId || parts.slice(1).join('_') || ''),
    enlaceNombre: String(data.enlaceNombre || ''),
    telefono: String(data.telefono || ''),
    celular: String(data.celular || ''),
    correo: String(data.correo || ''),
    extension: String(data.extension || ''),
    activo: data.activo !== false,
    updatedAt: String(data.updatedAt || ''),
    updatedBy: String(data.updatedBy || ''),
  }
}

export function emptyEnlaceSedeDir(sedeId: string, direccionId: string): KbEnlaceSedeDir {
  return {
    sedeId,
    direccionId,
    enlaceNombre: '',
    telefono: '',
    celular: '',
    correo: '',
    extension: '',
    activo: true,
    updatedAt: '',
    updatedBy: '',
  }
}

export async function fetchEnlacesBySede(sedeId: string): Promise<KbEnlaceSedeDir[]> {
  const id = sedeId.trim()
  if (!id) return []
  const q = query(collection(db(), 'enlaceSedeDir'), where('sedeId', '==', id))
  const snap = await getDocs(q)
  return snap.docs.map((d) => mapEnlace(d.id, d.data() as Record<string, unknown>))
}

export async function upsertEnlaceSedeDir(
  row: KbEnlaceSedeDir,
  actorEmail?: string
): Promise<void> {
  const sedeId = row.sedeId.trim()
  const direccionId = row.direccionId.trim()
  if (!sedeId || !direccionId) throw new Error('sedeId y direccionId requeridos')
  const nombre = row.enlaceNombre.trim()
  if (row.activo !== false && !nombre) {
    throw new Error('Indica el nombre del enlace de esa Dirección')
  }
  const id = enlaceSedeDirDocId(sedeId, direccionId)
  const email = (actorEmail || '').trim().toLowerCase()
  const now = new Date().toISOString()
  await setDoc(
    doc(db(), 'enlaceSedeDir', id),
    {
      sedeId,
      direccionId,
      enlaceNombre: nombre,
      telefono: row.telefono.trim(),
      celular: row.celular.trim(),
      correo: row.correo.trim().toLowerCase(),
      extension: row.extension.trim(),
      activo: row.activo !== false,
      updatedAt: now,
      updatedBy: email,
    },
    { merge: true }
  )
  if (email) {
    void logAdminAction({
      actorEmail: email,
      modulo: 'catalogo',
      accion: 'actualizar',
      entidad: 'enlaceSedeDir',
      entidadId: id,
      detalle: nombre,
    })
  }
}
