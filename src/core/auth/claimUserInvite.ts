import { exigirTicketMotivo } from '@/core/ticketMotivo'
/**
 * Vincula invitación ROOT/ADMIN → users/{uid} en el primer login.
 * El UID lo genera Firebase Auth (Google); el front solo copia roles/sedes del invite.
 */
import { doc, getDoc, setDoc } from 'firebase/firestore'
import type { User } from 'firebase/auth'
import type { SiacUserProfile } from '@/types/siac'
import { getSiacFirestore } from '../firebase'
import { loadUserProfile } from './userProfile'
import { gestionarAccesoUsuario } from '../siacGasClient'

function inviteIdFromEmail(email: string): string {
  return email.trim().toLowerCase()
}

/**
 * Opción 2, desactivada: reclamarInvitacion en GAS si auditoría exige
 * que toda escritura de users sea de servidor. 
 */
export const RECLAMAR_INVITACION_EN_GAS = false

export async function claimUserInvite(user: User): Promise<SiacUserProfile | null> {
  const email = (user.email || '').trim().toLowerCase()
  if (!email.endsWith('@mtps.gob.sv')) return null

  const db = getSiacFirestore()
  const inviteRef = doc(db, 'userInvites', inviteIdFromEmail(email))
  const snap = await getDoc(inviteRef)
  if (!snap.exists()) return null

  const data = snap.data()
  if (data.activo === false) return null
  if (String(data.status || 'pending') === 'linked') return null

  const roles = Array.isArray(data.roles) ? data.roles.map(String) : []
  const sedeIds = Array.isArray(data.sedeIds) ? data.sedeIds.map(String) : []
  const unidadIds = Array.isArray(data.unidadIds) ? data.unidadIds.map(String) : []
  const colaIds = Array.isArray(data.colaIds) ? data.colaIds.map(String) : []
  const rolesVersion = Number(data.rolesVersion || 0)
  const now = new Date().toISOString()

  if (RECLAMAR_INVITACION_EN_GAS) {
    await gestionarAccesoUsuario({
      operacion: 'reclamarInvitacion',
      email,
      ticket: exigirTicketMotivo().ticket,
      motivo: 'alta',
    })
    return loadUserProfile(user.uid)
  }

  const profile: SiacUserProfile = {
    uid: user.uid,
    email,
    roles,
    sedeIds,
    unidadIds,
    colaIds,
    activo: data.activo !== false,
  }

  await setDoc(doc(db, 'users', user.uid), {
    ...profile,
    rolesVersion,
    updatedAt: now,
    linkedFromInvite: true,
  })

  await setDoc(
    inviteRef,
    {
      status: 'linked',
      linkedUid: user.uid,
      linkedAt: now,
      updatedAt: now,
    },
    { merge: true }
  )

  return profile
}

/** Perfil users/{uid} o claim de invitación pendiente. */
export async function resolveStaffProfile(user: User): Promise<SiacUserProfile | null> {
  const existing = await loadUserProfile(user.uid)
  if (existing) return existing
  return claimUserInvite(user)
}
