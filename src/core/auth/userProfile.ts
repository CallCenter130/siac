import { doc, getDoc } from 'firebase/firestore'
import type { SiacUserProfile } from '@/types/siac'
import { getSiacFirestore } from '../firebase'

function str(v: unknown): string | undefined {
  const s = String(v ?? '').trim()
  return s || undefined
}

export async function loadUserProfile(uid: string): Promise<SiacUserProfile | null> {
  const snap = await getDoc(doc(getSiacFirestore(), 'users', uid))
  if (!snap.exists()) return null
  const data = snap.data()
  return {
    uid: String(data.uid || uid),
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
    oficina: str(data.oficina),
    puestoFuncional: str(data.puestoFuncional),
    extensionAsignada: str(data.extensionAsignada),
    celularAsignado: str(data.celularAsignado),
    fichaCompletadaAt: str(data.fichaCompletadaAt),
  }
}
