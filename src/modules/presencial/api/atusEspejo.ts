/**
 * Espejo KEY_ATUS en Firestore (`atusEspejo/{keyAtus}`).
 * Doc 29 §16 — identificación kiosco sin ATUS Web App ni BigQuery.
 */
import { doc, getDoc } from 'firebase/firestore'
import { getSiacFirestore } from '@/core/firebase'

export const ESPEJO_ATUS_COLLECTION = 'atusEspejo' as const

export const ESPEJO_ATUS_ENABLED =
  String(import.meta.env.VITE_ATUS_ESPEJO_ENABLED || 'N').toUpperCase() === 'S'

export interface AtusEspejoHit {
  encontrado: true
  keyAtus: string
  tipoDoc?: string
  docNorm?: string
  nombre?: string
}

export interface AtusEspejoMiss {
  encontrado: false
  keyAtus: string
  /** Espejo apagado o error de lectura — kiosco trata como no identificado. */
  motivo?: 'disabled' | 'not_found' | 'error'
}

export type AtusEspejoResultado = AtusEspejoHit | AtusEspejoMiss

/**
 * Consulta el espejo por llave canónica ATUS (`DUI-000000009`).
 * Si `VITE_ATUS_ESPEJO_ENABLED≠S`, retorna miss sin leer Firestore.
 */
export async function consultarEspejoAtus(keyAtus: string): Promise<AtusEspejoResultado> {
  const key = String(keyAtus || '')
    .trim()
    .toUpperCase()
  if (!key) {
    return { encontrado: false, keyAtus: key, motivo: 'not_found' }
  }
  if (!ESPEJO_ATUS_ENABLED) {
    return { encontrado: false, keyAtus: key, motivo: 'disabled' }
  }

  try {
    const ref = doc(getSiacFirestore(), ESPEJO_ATUS_COLLECTION, key)
    const snap = await getDoc(ref)
    if (!snap.exists()) {
      return { encontrado: false, keyAtus: key, motivo: 'not_found' }
    }
    const data = snap.data()
    if (data.registrado === false) {
      return { encontrado: false, keyAtus: key, motivo: 'not_found' }
    }
    const nombre = data.nombreCorto
      ? String(data.nombreCorto).trim()
      : data.nombre
        ? String(data.nombre).trim()
        : undefined
    return {
      encontrado: true,
      keyAtus: key,
      tipoDoc: data.tipoDoc ? String(data.tipoDoc) : undefined,
      docNorm: data.docNorm ? String(data.docNorm) : undefined,
      nombre: nombre || undefined,
    }
  } catch {
    return { encontrado: false, keyAtus: key, motivo: 'error' }
  }
}
