import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  query,
  setDoc,
  where,
  type Firestore,
} from 'firebase/firestore'
import type { SiacDevice, SiacUserProfile } from '@/types/siac'
import { getSiacFirestore, logAdminAction } from '@/core'

function db(): Firestore {
  return getSiacFirestore()
}

function audit(
  actorEmail: string | undefined,
  accion: 'crear' | 'actualizar' | 'eliminar',
  entidad: string,
  entidadId: string,
  detalle?: string
): void {
  if (!actorEmail) return
  void logAdminAction({ actorEmail, modulo: entidad === 'usuario' ? 'usuarios' : 'dispositivos', accion, entidad, entidadId, detalle })
}

export async function fetchUsers(): Promise<SiacUserProfile[]> {
  const snap = await getDocs(collection(db(), 'users'))
  return snap.docs.map((d) => {
    const data = d.data()
    return {
      uid: String(data.uid || d.id),
      email: String(data.email || ''),
      roles: Array.isArray(data.roles) ? data.roles.map(String) : [],
      sedeIds: Array.isArray(data.sedeIds) ? data.sedeIds.map(String) : [],
      unidadIds: Array.isArray(data.unidadIds) ? data.unidadIds.map(String) : [],
      colaIds: Array.isArray(data.colaIds) ? data.colaIds.map(String) : [],
      activo: data.activo !== false,
    } satisfies SiacUserProfile
  })
}

export async function upsertUser(profile: SiacUserProfile, actorEmail?: string): Promise<void> {
  const email = profile.email.trim().toLowerCase()
  if (!email.endsWith('@mtps.gob.sv')) {
    throw new Error('El correo debe ser @mtps.gob.sv')
  }
  if (!profile.uid.trim()) {
    throw new Error('uid de Firebase Auth requerido')
  }
  await setDoc(
    doc(db(), 'users', profile.uid),
    {
      uid: profile.uid,
      email,
      roles: profile.roles,
      sedeIds: profile.sedeIds || [],
      unidadIds: profile.unidadIds || [],
      colaIds: profile.colaIds || [],
      activo: profile.activo !== false,
      updatedAt: new Date().toISOString(),
    },
    { merge: true }
  )
  audit(actorEmail, 'actualizar', 'usuario', profile.uid, `${email} · ${profile.roles.join(',')}`)
}

/** Solo ROOT (rules). Borra el perfil FS; no elimina la cuenta de Firebase Auth. */
export async function deleteUserProfile(uid: string, actorEmail?: string): Promise<void> {
  const id = uid.trim()
  if (!id) throw new Error('uid requerido')
  await deleteDoc(doc(db(), 'users', id))
  audit(actorEmail, 'eliminar', 'usuario', id)
}

export async function fetchDevices(): Promise<SiacDevice[]> {
  const snap = await getDocs(collection(db(), 'devices'))
  return snap.docs.map((d) => mapDevice(d.id, d.data()))
}

export async function fetchDeviceByCode(deviceCode: string): Promise<SiacDevice | null> {
  const code = deviceCode.trim()
  if (!code) return null
  const q = query(collection(db(), 'devices'), where('deviceCode', '==', code))
  const snap = await getDocs(q)
  if (snap.empty) return null
  const d = snap.docs[0]
  return mapDevice(d.id, d.data())
}

export async function upsertDevice(device: SiacDevice, actorEmail?: string): Promise<void> {
  const code = device.deviceCode.trim().toUpperCase()
  if (!code) throw new Error('deviceCode requerido')
  const id = device.deviceId.trim() || code
  const colaIds =
    device.tipo === 'KIOSCO' && device.alcanceKiosco === 'COLA'
      ? (device.colaIds?.length
          ? device.colaIds.map((c) => c.trim()).filter(Boolean)
          : device.colaId?.trim()
            ? [device.colaId.trim()]
            : [])
      : []
  const colaId = colaIds[0] || ''
  await setDoc(
    doc(db(), 'devices', id),
    {
      deviceId: id,
      deviceCode: code,
      tipo: device.tipo,
      macInventario: device.macInventario?.trim() || '',
      sedeId: device.sedeId,
      colaId,
      colaIds,
      etiqueta: device.etiqueta.trim(),
      activo: device.activo !== false,
      edificio: device.edificio?.trim() || '',
      nivel: device.nivel?.trim() || '',
      zonaLabel: device.zonaLabel?.trim() || '',
      alcanceKiosco: device.tipo === 'KIOSCO' ? device.alcanceKiosco || 'SEDE' : '',
      updatedAt: new Date().toISOString(),
    },
    { merge: true }
  )
  audit(actorEmail, 'actualizar', 'dispositivo', id, device.etiqueta)
}

export async function deleteDevice(deviceId: string, actorEmail?: string): Promise<void> {
  const id = deviceId.trim()
  if (!id) throw new Error('deviceId requerido')
  await deleteDoc(doc(db(), 'devices', id))
  audit(actorEmail, 'eliminar', 'dispositivo', id)
}

/** Colas efectivas de un kiosco (colaIds o legacy colaId). */
export function deviceColaIds(device: SiacDevice): string[] {
  if (device.colaIds?.length) return device.colaIds.filter(Boolean)
  if (device.colaId?.trim()) return [device.colaId.trim()]
  return []
}

function mapDevice(id: string, data: Record<string, unknown>): SiacDevice {
  const alcanceRaw = String(data.alcanceKiosco || '')
  const alcanceKiosco =
    alcanceRaw === 'ZONA' || alcanceRaw === 'COLA' || alcanceRaw === 'SEDE'
      ? alcanceRaw
      : undefined
  const colaId = data.colaId ? String(data.colaId) : ''
  const colaIdsRaw = Array.isArray(data.colaIds) ? data.colaIds.map(String).filter(Boolean) : []
  const colaIds = colaIdsRaw.length ? colaIdsRaw : colaId ? [colaId] : []
  return {
    deviceId: String(data.deviceId || id),
    deviceCode: String(data.deviceCode || id),
    tipo: data.tipo === 'KIOSCO' ? 'KIOSCO' : 'TV',
    macInventario: data.macInventario ? String(data.macInventario) : undefined,
    sedeId: String(data.sedeId || ''),
    colaId: colaId || undefined,
    colaIds: colaIds.length ? colaIds : undefined,
    etiqueta: String(data.etiqueta || ''),
    activo: data.activo !== false,
    edificio: data.edificio ? String(data.edificio) : undefined,
    nivel: data.nivel ? String(data.nivel) : undefined,
    zonaLabel: data.zonaLabel ? String(data.zonaLabel) : undefined,
    alcanceKiosco,
  }
}
