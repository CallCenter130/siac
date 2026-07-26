import {
  collection,
  doc,
  getDocs,
  query,
  setDoc,
  where,
  type Firestore,
} from 'firebase/firestore'
import type { SiacDevice, SiacUserProfile } from '@/types/siac'
import { getSiacFirestore } from '@/core'

function db(): Firestore {
  return getSiacFirestore()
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

export async function upsertUser(profile: SiacUserProfile): Promise<void> {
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

export async function upsertDevice(device: SiacDevice): Promise<void> {
  const code = device.deviceCode.trim().toUpperCase()
  if (!code) throw new Error('deviceCode requerido')
  const id = device.deviceId.trim() || code
  await setDoc(
    doc(db(), 'devices', id),
    {
      deviceId: id,
      deviceCode: code,
      tipo: device.tipo,
      macInventario: device.macInventario?.trim() || '',
      sedeId: device.sedeId,
      colaId: device.colaId,
      etiqueta: device.etiqueta.trim(),
      activo: device.activo !== false,
      updatedAt: new Date().toISOString(),
    },
    { merge: true }
  )
}

function mapDevice(id: string, data: Record<string, unknown>): SiacDevice {
  return {
    deviceId: String(data.deviceId || id),
    deviceCode: String(data.deviceCode || id),
    tipo: data.tipo === 'KIOSCO' ? 'KIOSCO' : 'TV',
    macInventario: data.macInventario ? String(data.macInventario) : undefined,
    sedeId: String(data.sedeId || ''),
    colaId: String(data.colaId || ''),
    etiqueta: String(data.etiqueta || ''),
    activo: data.activo !== false,
  }
}
