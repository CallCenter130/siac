/**
 * API de casos (F1.1). Sin UI propia aún: lo consumen emisión de turnos y gestiones ATUS.
 */
import {
  collection,
  doc,
  getDoc,
  type Transaction,
} from 'firebase/firestore'
import { actualizarConHistorial } from '@/core/historialNegocio'
import { getSiacFirestore } from '@/core'
import type { AbrirCasoInput, Caso, CasoCanal, CasoEstado } from '@/types/casos'

const COL = 'casos'

function db() {
  return getSiacFirestore()
}

export function casoRef(casoId: string) {
  return doc(db(), COL, casoId)
}

/** Id estable ligado al turno: un turno abre un caso STT. */
export function casoIdDesdeTurno(turnoId: string): string {
  return `STT_${turnoId}`
}

export function nuevoCasoId(prefijo: 'ATUS' | 'CC' | 'C' = 'C'): string {
  return `${prefijo}_${doc(collection(db(), COL)).id}`
}

export function mapCaso(id: string, data: Record<string, unknown>): Caso {
  const turnoIds = Array.isArray(data.turnoIds) ? data.turnoIds.map(String).filter(Boolean) : []
  const gestionIds = Array.isArray(data.gestionIds)
    ? data.gestionIds.map(String).filter(Boolean)
    : []
  return {
    casoId: String(data.casoId || id),
    keyAtus: data.keyAtus ? String(data.keyAtus) : undefined,
    ciudadanoTipoDoc: data.ciudadanoTipoDoc ? String(data.ciudadanoTipoDoc) : undefined,
    ciudadanoDocNorm: data.ciudadanoDocNorm ? String(data.ciudadanoDocNorm) : undefined,
    ciudadanoNombre: data.ciudadanoNombre ? String(data.ciudadanoNombre) : undefined,
    canalApertura: (String(data.canalApertura || 'OTRO') as CasoCanal) || 'OTRO',
    sedeId: data.sedeId ? String(data.sedeId) : undefined,
    servicioId: data.servicioId ? String(data.servicioId) : undefined,
    estado: (String(data.estado || 'ABIERTO') as CasoEstado) || 'ABIERTO',
    abiertoAt: String(data.abiertoAt || ''),
    cerradoAt: data.cerradoAt ? String(data.cerradoAt) : undefined,
    turnoIds,
    gestionIds,
    flagNc: data.flagNc === true,
    updatedAt: String(data.updatedAt || data.abiertoAt || ''),
  }
}

function sinUndefined(obj: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) out[k] = v
  }
  return out
}

/** Payload listo para `tx.set` / `setDoc` (kiosco o agente). */
export function payloadCasoNuevo(input: AbrirCasoInput): Caso {
  const ahora = input.abiertoAt || new Date().toISOString()
  const casoId =
    input.casoId?.trim() ||
    (input.turnoId ? casoIdDesdeTurno(input.turnoId) : nuevoCasoId('ATUS'))
  const turnoIds = input.turnoId?.trim() ? [input.turnoId.trim()] : []
  const gestionIds = input.gestionId?.trim() ? [input.gestionId.trim()] : []
  return {
    casoId,
    keyAtus: input.keyAtus?.trim().toUpperCase() || undefined,
    ciudadanoTipoDoc: input.ciudadanoTipoDoc?.trim() || undefined,
    ciudadanoDocNorm: input.ciudadanoDocNorm?.trim() || undefined,
    ciudadanoNombre: input.ciudadanoNombre?.trim() || undefined,
    canalApertura: input.canalApertura,
    sedeId: input.sedeId?.trim() || undefined,
    servicioId: input.servicioId?.trim() || undefined,
    estado: 'ABIERTO',
    abiertoAt: ahora,
    turnoIds,
    gestionIds,
    updatedAt: ahora,
  }
}

export function serializarCaso(caso: Caso): Record<string, unknown> {
  return sinUndefined({
    casoId: caso.casoId,
    keyAtus: caso.keyAtus,
    ciudadanoTipoDoc: caso.ciudadanoTipoDoc,
    ciudadanoDocNorm: caso.ciudadanoDocNorm,
    ciudadanoNombre: caso.ciudadanoNombre,
    canalApertura: caso.canalApertura,
    sedeId: caso.sedeId,
    servicioId: caso.servicioId,
    estado: caso.estado,
    abiertoAt: caso.abiertoAt,
    cerradoAt: caso.cerradoAt,
    turnoIds: caso.turnoIds,
    gestionIds: caso.gestionIds,
    flagNc: caso.flagNc === true ? true : undefined,
    updatedAt: caso.updatedAt,
  })
}

/** Escribe un caso nuevo dentro de una transacción (p. ej. junto a `crearTurno`). */
export function txAbrirCaso(tx: Transaction, input: AbrirCasoInput): Caso {
  const caso = payloadCasoNuevo(input)
  tx.set(casoRef(caso.casoId), serializarCaso(caso))
  return caso
}

export async function fetchCaso(casoId: string): Promise<Caso | null> {
  const id = casoId.trim()
  if (!id) return null
  const snap = await getDoc(casoRef(id))
  if (!snap.exists()) return null
  return mapCaso(snap.id, snap.data() as Record<string, unknown>)
}

/** Vincula una gestión a un caso ya abierto (o no-op si el id no existe). */
export async function vincularGestionACaso(casoId: string, gestionId: string): Promise<void> {
  const id = casoId.trim()
  const gid = gestionId.trim()
  if (!id || !gid) return
  const prev = await fetchCaso(id)
  if (!prev) return
  if (prev.gestionIds.includes(gid)) return
  const ahora = new Date().toISOString()
  await actualizarConHistorial(casoRef(id), 'casos', {
    gestionIds: [...prev.gestionIds, gid],
    updatedAt: ahora,
  })
}

export async function cerrarCaso(casoId: string): Promise<void> {
  const id = casoId.trim()
  if (!id) throw new Error('casoId requerido')
  const ahora = new Date().toISOString()
  await actualizarConHistorial(casoRef(id), 'casos', {
    estado: 'CERRADO',
    cerradoAt: ahora,
    updatedAt: ahora,
  })
}
