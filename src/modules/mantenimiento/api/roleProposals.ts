import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  orderBy,
  query,
  updateDoc,
} from 'firebase/firestore'
import { getSiacFirestore, logAdminAction, type SiacModuleId } from '@/core'

export type RoleProposalEstado = 'PROPUESTA' | 'DESCARTADA'

export type RoleProposal = {
  id: string
  codigo: string
  etiqueta: string
  descripcion: string
  alcance: 'NACIONAL' | 'SEDE' | 'DIRECCION'
  modulos: SiacModuleId[]
  justificacion: string
  estado: RoleProposalEstado
  creadoEn: string
  creadoPor?: string
}

function db() {
  return getSiacFirestore()
}

function mapProposal(id: string, data: Record<string, unknown>): RoleProposal {
  const alcance = String(data.alcance || 'NACIONAL')
  return {
    id,
    codigo: String(data.codigo || '').toUpperCase(),
    etiqueta: String(data.etiqueta || ''),
    descripcion: String(data.descripcion || ''),
    alcance: alcance === 'SEDE' || alcance === 'DIRECCION' ? alcance : 'NACIONAL',
    modulos: Array.isArray(data.modulos) ? (data.modulos as SiacModuleId[]) : [],
    justificacion: String(data.justificacion || ''),
    estado: data.estado === 'DESCARTADA' ? 'DESCARTADA' : 'PROPUESTA',
    creadoEn: String(data.creadoEn || ''),
    creadoPor: data.creadoPor ? String(data.creadoPor) : undefined,
  }
}

export async function fetchRoleProposals(): Promise<RoleProposal[]> {
  const snap = await getDocs(query(collection(db(), 'roleProposals'), orderBy('creadoEn', 'desc')))
  return snap.docs.map((d) => mapProposal(d.id, d.data() as Record<string, unknown>))
}

export async function crearRoleProposal(
  input: Omit<RoleProposal, 'id' | 'estado' | 'creadoEn'>,
  actorEmail?: string
): Promise<string> {
  const ahora = new Date().toISOString()
  const ref = await addDoc(collection(db(), 'roleProposals'), {
    codigo: input.codigo.trim().toUpperCase(),
    etiqueta: input.etiqueta.trim(),
    descripcion: input.descripcion.trim(),
    alcance: input.alcance,
    modulos: input.modulos,
    justificacion: input.justificacion.trim(),
    estado: 'PROPUESTA',
    creadoEn: ahora,
    creadoPor: actorEmail || null,
  })
  if (actorEmail) {
    void logAdminAction({
      actorEmail,
      modulo: 'usuarios',
      accion: 'crear',
      entidad: 'roleProposals',
      entidadId: ref.id,
      detalle: input.codigo,
    })
  }
  return ref.id
}

export async function descartarRoleProposal(id: string, actorEmail?: string): Promise<void> {
  await updateDoc(doc(db(), 'roleProposals', id), { estado: 'DESCARTADA' })
  if (actorEmail) {
    void logAdminAction({
      actorEmail,
      modulo: 'usuarios',
      accion: 'actualizar',
      entidad: 'roleProposals',
      entidadId: id,
      detalle: 'DESCARTADA',
    })
  }
}

export async function borrarRoleProposal(id: string, actorEmail?: string): Promise<void> {
  await deleteDoc(doc(db(), 'roleProposals', id))
  if (actorEmail) {
    void logAdminAction({
      actorEmail,
      modulo: 'usuarios',
      accion: 'eliminar',
      entidad: 'roleProposals',
      entidadId: id,
      detalle: id,
    })
  }
}
