import { exigirTicketMotivo } from '@/core/ticketMotivo'
import { doc, getDocs, orderBy, query, collection } from 'firebase/firestore'
import { getSiacFirestore, upsertAuditado, escrituraAuditada, type SiacModuleId } from '@/core'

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
  const ref = doc(collection(db(), 'roleProposals'))
  await upsertAuditado({
    ref,
    data: {
      codigo: input.codigo.trim().toUpperCase(),
      etiqueta: input.etiqueta.trim(),
      descripcion: input.descripcion.trim(),
      alcance: input.alcance,
      modulos: input.modulos,
      justificacion: input.justificacion.trim(),
      estado: 'PROPUESTA',
      creadoEn: ahora,
      creadoPor: actorEmail || null,
    },
    motivo: input.codigo,
    ticket: exigirTicketMotivo().ticket,
  })
  return ref.id
}

export async function descartarRoleProposal(id: string, actorEmail?: string): Promise<void> {
  void actorEmail
  await upsertAuditado({
    ref: doc(db(), 'roleProposals', id),
    data: { estado: 'DESCARTADA' },
    motivo: 'DESCARTADA',
    ticket: exigirTicketMotivo().ticket,
  })
}

export async function borrarRoleProposal(id: string, actorEmail?: string): Promise<void> {
  void actorEmail
  await escrituraAuditada({
    ref: doc(db(), 'roleProposals', id),
    data: null,
    accion: 'eliminar',
    motivo: id,
    ticket: exigirTicketMotivo().ticket,
  })
}
