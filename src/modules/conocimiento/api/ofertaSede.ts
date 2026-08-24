/**
 * Oferta de un servicio en sedes. No crea colas ni sedeServicios (kiosco).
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
  KB_SEDE_CASA_DEFAULT,
  ofertaSedeDocId,
  type KbOfertaSede,
} from '@/types/conocimiento'

function db(): Firestore {
  return getSiacFirestore()
}

function mapOferta(id: string, data: Record<string, unknown>): KbOfertaSede {
  return {
    sedeId: String(data.sedeId || ''),
    servicioId: String(data.servicioId || id),
    direccionId: String(data.direccionId || ''),
    activo: data.activo !== false,
    kiosco: Boolean(data.kiosco),
    unidadLocalId: String(data.unidadLocalId || ''),
    notas: String(data.notas || ''),
    updatedAt: String(data.updatedAt || ''),
    updatedBy: String(data.updatedBy || ''),
  }
}

export async function fetchOfertasSede(): Promise<KbOfertaSede[]> {
  const snap = await getDocs(collection(db(), 'ofertaSede'))
  return snap.docs.map((d) => mapOferta(d.id, d.data() as Record<string, unknown>))
}

export async function fetchOfertasByServicio(servicioId: string): Promise<KbOfertaSede[]> {
  if (!servicioId.trim()) return []
  const q = query(collection(db(), 'ofertaSede'), where('servicioId', '==', servicioId))
  const snap = await getDocs(q)
  return snap.docs.map((d) => mapOferta(d.id, d.data() as Record<string, unknown>))
}

export async function fetchOfertasBySede(sedeId: string): Promise<KbOfertaSede[]> {
  const id = sedeId.trim()
  if (!id) return []
  const q = query(collection(db(), 'ofertaSede'), where('sedeId', '==', id))
  const snap = await getDocs(q)
  return snap.docs.map((d) => mapOferta(d.id, d.data() as Record<string, unknown>))
}

/**
 * Activa o desactiva «se brinda aquí». Nunca escribe sedeServicios ni enciende kiosco.
 */
export async function upsertOfertaSede(input: {
  sedeId: string
  servicioId: string
  direccionId: string
  activo: boolean
  actorEmail?: string
}): Promise<void> {
  const sedeId = input.sedeId.trim()
  const servicioId = input.servicioId.trim()
  if (!sedeId || !servicioId) throw new Error('sedeId y servicioId requeridos')
  const id = ofertaSedeDocId(sedeId, servicioId)
  const email = (input.actorEmail || '').trim().toLowerCase()
  const now = new Date().toISOString()
  await setDoc(
    doc(db(), 'ofertaSede', id),
    {
      sedeId,
      servicioId,
      direccionId: input.direccionId.trim(),
      activo: input.activo !== false,
      kiosco: false,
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
      entidad: 'ofertaSede',
      entidadId: id,
      detalle: input.activo ? 'activa' : 'inactiva',
    })
  }
}

/** Central siempre; el resto son las tildadas. No toca kiosco (`kiosco` queda false). */
export async function syncOfertasServicio(input: {
  servicioId: string
  direccionId: string
  sedeIds: string[]
  actorEmail?: string
}): Promise<void> {
  const servicioId = input.servicioId.trim()
  if (!servicioId) throw new Error('servicioId requerido')
  const wanted = new Set(
    input.sedeIds.map((id) => id.trim()).filter(Boolean)
  )
  wanted.add(KB_SEDE_CASA_DEFAULT)
  const existing = await fetchOfertasByServicio(servicioId)
  const now = new Date().toISOString()
  const email = (input.actorEmail || '').trim().toLowerCase()

  for (const sedeId of wanted) {
    const id = ofertaSedeDocId(sedeId, servicioId)
    await setDoc(
      doc(db(), 'ofertaSede', id),
      {
        sedeId,
        servicioId,
        direccionId: input.direccionId,
        activo: true,
        kiosco: false,
        unidadLocalId: '',
        notas: '',
        updatedAt: now,
        updatedBy: email,
      },
      { merge: true }
    )
  }
  for (const o of existing) {
    if (wanted.has(o.sedeId) || !o.activo) continue
    const id = ofertaSedeDocId(o.sedeId, o.servicioId)
    await setDoc(
      doc(db(), 'ofertaSede', id),
      {
        activo: false,
        kiosco: false,
        updatedAt: now,
        updatedBy: email,
      },
      { merge: true }
    )
  }
}

/** Sin documentos de oferta: se asume solo Central (servicios anteriores al multi-select). */
export function servicioAsignadoASede(
  servicioId: string,
  sedeId: string,
  ofertas: KbOfertaSede[]
): boolean {
  if (!sedeId.trim()) return true
  const rows = ofertas.filter((o) => o.servicioId === servicioId && o.activo)
  if (!rows.length) return sedeId === KB_SEDE_CASA_DEFAULT
  return rows.some((o) => o.sedeId === sedeId)
}

/** Central siempre; si no hay ofertas activas, solo Central. */
export function sedeIdsActivosDeServicio(
  servicioId: string,
  ofertas: KbOfertaSede[]
): string[] {
  const rows = ofertas.filter((o) => o.servicioId === servicioId && o.activo)
  if (!rows.length) return [KB_SEDE_CASA_DEFAULT]
  const ids = [...new Set(rows.map((o) => o.sedeId))]
  if (!ids.includes(KB_SEDE_CASA_DEFAULT)) ids.unshift(KB_SEDE_CASA_DEFAULT)
  return ids
}

export function toggleSedeOferta(current: string[], sedeId: string): string[] {
  const next = new Set(current.filter(Boolean))
  next.add(KB_SEDE_CASA_DEFAULT)
  if (sedeId === KB_SEDE_CASA_DEFAULT) return [...next]
  if (next.has(sedeId)) next.delete(sedeId)
  else next.add(sedeId)
  return [...next]
}
