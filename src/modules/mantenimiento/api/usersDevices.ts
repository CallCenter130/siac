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
import type { SiacDevice, SiacDirectoryUser, SiacUserInvite, SiacUserProfile } from '@/types/siac'
import { getSiacFirestore, logAdminAction } from '@/core'
import { normalizarMacInventario } from '@/modules/mantenimiento/lib/macInventario'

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
  void logAdminAction({
    actorEmail,
    modulo: entidad === 'usuario' || entidad === 'userInvite' ? 'usuarios' : 'dispositivos',
    accion,
    entidad,
    entidadId,
    detalle,
  })
}

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase()
}

function assertMtpsEmail(email: string): void {
  if (!email.endsWith('@mtps.gob.sv')) {
    throw new Error('El correo debe ser @mtps.gob.sv')
  }
}

export async function fetchUsers(): Promise<SiacUserProfile[]> {
  const snap = await getDocs(collection(db(), 'users'))
  return snap.docs.map((d) => {
    const data = d.data()
    const str = (v: unknown) => {
      const s = String(v ?? '').trim()
      return s || undefined
    }
    return {
      uid: String(data.uid || d.id),
      email: String(data.email || ''),
      roles: Array.isArray(data.roles) ? data.roles.map(String) : [],
      sedeIds: Array.isArray(data.sedeIds) ? data.sedeIds.map(String) : [],
      unidadIds: Array.isArray(data.unidadIds) ? data.unidadIds.map(String) : [],
      colaIds: Array.isArray(data.colaIds) ? data.colaIds.map(String) : [],
      activo: data.activo !== false,
      nombres: str(data.nombres),
      apellidos: str(data.apellidos),
      nr: str(data.nr),
      dui: str(data.dui),
      sedeFichaId: str(data.sedeFichaId),
      direccionId: str(data.direccionId),
      jefaturaId: str(data.jefaturaId),
      nivelPuesto: str(data.nivelPuesto),
      extensionAsignada: str(data.extensionAsignada),
      celularAsignado: str(data.celularAsignado),
      fichaCompletadaAt: str(data.fichaCompletadaAt),
    } satisfies SiacUserProfile
  })
}

export async function fetchPendingInvites(): Promise<SiacUserInvite[]> {
  const snap = await getDocs(collection(db(), 'userInvites'))
  return snap.docs
    .map((d) => {
      const data = d.data()
      return {
        email: String(data.email || d.id).toLowerCase(),
        roles: Array.isArray(data.roles) ? data.roles.map(String) : [],
        sedeIds: Array.isArray(data.sedeIds) ? data.sedeIds.map(String) : [],
        unidadIds: Array.isArray(data.unidadIds) ? data.unidadIds.map(String) : [],
        colaIds: Array.isArray(data.colaIds) ? data.colaIds.map(String) : [],
        activo: data.activo !== false,
        status: data.status === 'linked' ? 'linked' : 'pending',
        linkedUid: data.linkedUid ? String(data.linkedUid) : undefined,
        createdAt: data.createdAt ? String(data.createdAt) : undefined,
        updatedAt: data.updatedAt ? String(data.updatedAt) : undefined,
        createdBy: data.createdBy ? String(data.createdBy) : undefined,
        linkedAt: data.linkedAt ? String(data.linkedAt) : undefined,
      } satisfies SiacUserInvite
    })
    .filter((i) => i.status === 'pending')
}

/** Perfiles vinculados + invitaciones pendientes (sin UID aún). */
export async function fetchDirectoryUsers(): Promise<SiacDirectoryUser[]> {
  const [linked, invites] = await Promise.all([fetchUsers(), fetchPendingInvites()])
  const emailsLinked = new Set(linked.map((u) => u.email.toLowerCase()))
  const rows: SiacDirectoryUser[] = linked.map((u) => ({ ...u, kind: 'linked' as const }))
  for (const inv of invites) {
    if (emailsLinked.has(inv.email)) continue
    rows.push({
      kind: 'pending',
      uid: '',
      inviteEmail: inv.email,
      email: inv.email,
      roles: inv.roles,
      sedeIds: inv.sedeIds,
      unidadIds: inv.unidadIds,
      colaIds: inv.colaIds,
      activo: inv.activo,
    })
  }
  return rows
}

export async function upsertUser(profile: SiacUserProfile, actorEmail?: string): Promise<void> {
  const email = normalizeEmail(profile.email)
  assertMtpsEmail(email)
  if (!profile.uid.trim()) {
    throw new Error('uid de Firebase Auth requerido para editar un perfil vinculado')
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

/**
 * Alta sin UID: guarda invitación. Al primer login Google se crea users/{uid} automáticamente.
 */
export async function upsertUserInvite(
  input: {
    email: string
    roles: string[]
    sedeIds: string[]
    unidadIds?: string[]
    colaIds?: string[]
    activo?: boolean
  },
  actorEmail?: string
): Promise<void> {
  const email = normalizeEmail(input.email)
  assertMtpsEmail(email)
  if (!input.roles.length) {
    throw new Error('Asigná al menos un rol')
  }
  const now = new Date().toISOString()
  await setDoc(doc(db(), 'userInvites', email), {
    email,
    roles: input.roles,
    sedeIds: input.sedeIds || [],
    unidadIds: input.unidadIds || [],
    colaIds: input.colaIds || [],
    activo: input.activo !== false,
    status: 'pending',
    linkedUid: null,
    linkedAt: null,
    updatedAt: now,
    createdAt: now,
    createdBy: actorEmail || '',
  })
  audit(actorEmail, 'crear', 'userInvite', email, `${email} · ${input.roles.join(',')}`)
}

/** Solo ROOT (rules). Borra el perfil FS; no elimina la cuenta de Firebase Auth. */
export async function deleteUserProfile(uid: string, actorEmail?: string): Promise<void> {
  const id = uid.trim()
  if (!id) throw new Error('uid requerido')
  await deleteDoc(doc(db(), 'users', id))
  audit(actorEmail, 'eliminar', 'usuario', id)
}

export async function deleteUserInvite(email: string, actorEmail?: string): Promise<void> {
  const id = normalizeEmail(email)
  if (!id) throw new Error('correo requerido')
  await deleteDoc(doc(db(), 'userInvites', id))
  audit(actorEmail, 'eliminar', 'userInvite', id)
}

export async function fetchDevices(): Promise<SiacDevice[]> {
  const snap = await getDocs(collection(db(), 'devices'))
  return snap.docs.map((d) => mapDevice(d.id, d.data()))
}

export async function fetchDeviceByCode(deviceCode: string): Promise<SiacDevice | null> {
  const code = deviceCode.trim()
  if (!code) return null
  try {
    const q = query(
      collection(db(), 'devices'),
      where('deviceCode', '==', code),
      where('activo', '==', true)
    )
    const snap = await getDocs(q)
    if (snap.empty) return null
    return mapDevice(snap.docs[0].id, snap.docs[0].data())
  } catch {
    return null
  }
}

export async function upsertDevice(device: SiacDevice, actorEmail?: string): Promise<void> {
  const code = device.deviceCode.trim().toUpperCase()
  if (!code) throw new Error('deviceCode requerido')
  let macInventario = ''
  if (device.tipo === 'TV') {
    macInventario = normalizarMacInventario(device.macInventario || '')
    if (!macInventario) {
      throw new Error('TV: MAC de inventario obligatoria (PC que abre /tv)')
    }
  } else if (device.macInventario?.trim()) {
    macInventario = normalizarMacInventario(device.macInventario)
    if (!macInventario) throw new Error('MAC inválida')
  }
  const id = device.deviceId.trim() || code
  const colaIds =
    device.tipo === 'KIOSCO' && device.alcanceKiosco === 'COLA'
      ? device.colaIds?.length
        ? device.colaIds.map((c) => c.trim()).filter(Boolean)
        : device.colaId?.trim()
          ? [device.colaId.trim()]
          : []
      : []
  const colaId = colaIds[0] || ''
  await setDoc(
    doc(db(), 'devices', id),
    {
      deviceId: id,
      deviceCode: code,
      tipo: device.tipo,
      macInventario,
      sedeId: device.sedeId,
      colaId,
      colaIds,
      etiqueta: device.etiqueta.trim(),
      activo: device.activo !== false,
      edificio: device.edificio?.trim() || '',
      nivel: device.nivel?.trim() || '',
      zonaLabel: device.zonaLabel?.trim() || '',
      alcanceKiosco: device.tipo === 'KIOSCO' ? device.alcanceKiosco || 'SEDE' : '',
      alcanceTv: device.tipo === 'TV' ? device.alcanceTv || 'ZONA' : '',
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
  const alcanceTvRaw = String(data.alcanceTv || '')
  const alcanceTv =
    alcanceTvRaw === 'RECEPCION' || alcanceTvRaw === 'ZONA' ? alcanceTvRaw : undefined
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
    alcanceTv,
  }
}
