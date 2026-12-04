/**
 * Bitácora del Administrador de pausas (`pausasAuditoria`): solo alta, nunca se edita ni borra.
 * Cambios de catálogo, cierres forzados y pausas impuestas por Supervisión.
 */
import {
  collection,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore'
import { getFirebaseAuth, getSiacFirestore, hasFirebaseConfig } from '@/core'
import type { AreaPausa } from '../lib/configPausas'

export const COL_AUDITORIA_PAUSAS = 'pausasAuditoria'

export type AccionAuditoriaPausa =
  | 'CONFIG'
  | 'CIERRE_FORZADO'
  | 'IMPUESTA_INICIO'
  | 'IMPUESTA_FIN'
  | 'AUTORIZADA'
  | 'RECHAZADA'

export const ACCION_AUDITORIA_LABEL: Record<AccionAuditoriaPausa, string> = {
  CONFIG: 'Cambio de catálogo / reglas',
  CIERRE_FORZADO: 'Cierre forzado',
  IMPUESTA_INICIO: 'Pausa impuesta',
  IMPUESTA_FIN: 'Reactivación',
  AUTORIZADA: 'Autorizada',
  RECHAZADA: 'Rechazada',
}

export type EventoPausa = {
  id: string
  area: AreaPausa
  accion: AccionAuditoriaPausa
  actorEmail: string
  tsIso: string
  motivo?: string
  detalle?: string
  agenteEmail?: string
  pausaId?: string
  tipo?: string
  sedeId?: string
}

export async function registrarEventoPausa(input: {
  area: AreaPausa
  accion: AccionAuditoriaPausa
  motivo?: string
  detalle?: string
  agenteEmail?: string
  pausaId?: string
  tipo?: string
  sedeId?: string
}): Promise<void> {
  if (!hasFirebaseConfig()) return
  const user = getFirebaseAuth().currentUser
  const actorEmail = (user?.email || '').trim().toLowerCase()
  if (!user?.uid || !actorEmail) return
  const ms = Date.now()
  const id = `${input.area}_${ms}_${Math.random().toString(36).slice(2, 8)}`
  const data: Record<string, unknown> = {
    area: input.area,
    accion: input.accion,
    actorUid: user.uid,
    actorEmail,
    ts: serverTimestamp(),
    tsIso: new Date(ms).toISOString(),
  }
  if (input.motivo?.trim()) data.motivo = input.motivo.trim().slice(0, 300)
  if (input.detalle?.trim()) data.detalle = input.detalle.trim().slice(0, 1000)
  if (input.agenteEmail?.trim()) data.agenteEmail = input.agenteEmail.trim().toLowerCase()
  if (input.pausaId?.trim()) data.pausaId = input.pausaId.trim().slice(0, 200)
  if (input.tipo?.trim()) data.tipo = input.tipo.trim().slice(0, 40)
  if (input.sedeId?.trim()) data.sedeId = input.sedeId.trim().slice(0, 60)
  await setDoc(doc(getSiacFirestore(), COL_AUDITORIA_PAUSAS, id), data)
}

export async function fetchEventosPausa(area: AreaPausa, max = 150): Promise<EventoPausa[]> {
  if (!hasFirebaseConfig()) return []
  const q = query(
    collection(getSiacFirestore(), COL_AUDITORIA_PAUSAS),
    where('area', '==', area),
    orderBy('ts', 'desc'),
    limit(max)
  )
  const snap = await getDocs(q)
  return snap.docs.map((d) => {
    const x = d.data() as Record<string, unknown>
    return {
      id: d.id,
      area,
      accion: String(x.accion || 'CONFIG') as AccionAuditoriaPausa,
      actorEmail: String(x.actorEmail || ''),
      tsIso: String(x.tsIso || ''),
      motivo: x.motivo ? String(x.motivo) : undefined,
      detalle: x.detalle ? String(x.detalle) : undefined,
      agenteEmail: x.agenteEmail ? String(x.agenteEmail) : undefined,
      pausaId: x.pausaId ? String(x.pausaId) : undefined,
      tipo: x.tipo ? String(x.tipo) : undefined,
      sedeId: x.sedeId ? String(x.sedeId) : undefined,
    }
  })
}
