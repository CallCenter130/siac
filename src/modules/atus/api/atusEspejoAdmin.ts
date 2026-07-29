/**
 * Espejo ATUS admin/agentes (menú SIAC → ATUS).
 * Colección `atusEspejo/{KEY_ATUS}` — misma fuente que el kiosco.
 */
import { deleteDoc, doc, getDoc, setDoc } from 'firebase/firestore'
import { getSiacFirestore, logAdminAction } from '@/core'
import { ESPEJO_ATUS_COLLECTION } from '@/modules/presencial/api/atusEspejo'
import {
  construirKeyAtus,
  normalizarNumeroDocumento,
  numeroDocumentoValido,
  type TipoDocumentoAtus,
} from '@/modules/presencial/lib/documentoIdentidad'

export type EspejoAtusFicha = {
  keyAtus: string
  tipoDoc: string
  docNorm: string
  nombre: string
  actualizadoEn?: string
  fuente?: string
}

function audit(
  actorEmail: string | undefined,
  accion: 'crear' | 'actualizar' | 'eliminar',
  entidadId: string,
  detalle?: string
): void {
  if (!actorEmail) return
  void logAdminAction({
    actorEmail,
    modulo: 'atus',
    accion,
    entidad: 'atusEspejo',
    entidadId,
    detalle,
  })
}

export async function getEspejoByKey(keyAtus: string): Promise<EspejoAtusFicha | null> {
  const key = keyAtus.trim().toUpperCase()
  if (!key) return null
  const snap = await getDoc(doc(getSiacFirestore(), ESPEJO_ATUS_COLLECTION, key))
  if (!snap.exists()) return null
  const data = snap.data()
  return {
    keyAtus: String(data.keyAtus || snap.id),
    tipoDoc: String(data.tipoDoc || ''),
    docNorm: String(data.docNorm || ''),
    nombre: String(data.nombre || ''),
    actualizadoEn: data.actualizadoEn ? String(data.actualizadoEn) : undefined,
    fuente: data.fuente ? String(data.fuente) : undefined,
  }
}

/** Busca por KEY completa o por tipo + número de documento. */
export async function buscarEspejoAtus(input: {
  keyAtus?: string
  tipoDoc?: TipoDocumentoAtus
  numero?: string
}): Promise<EspejoAtusFicha | null> {
  let key = (input.keyAtus || '').trim().toUpperCase()
  if (!key && input.tipoDoc && input.numero) {
    const docNorm = normalizarNumeroDocumento(input.tipoDoc, input.numero)
    if (!numeroDocumentoValido(input.tipoDoc, docNorm)) {
      throw new Error('Número de documento inválido para el tipo seleccionado')
    }
    key = construirKeyAtus(input.tipoDoc, docNorm)
  }
  if (!key) throw new Error('Indicá KEY_ATUS o tipo + número de documento')
  return getEspejoByKey(key)
}

export async function upsertEspejoAtus(
  input: {
    tipoDoc: TipoDocumentoAtus
    numero: string
    nombre: string
  },
  actorEmail?: string
): Promise<EspejoAtusFicha> {
  const docNorm = normalizarNumeroDocumento(input.tipoDoc, input.numero)
  if (!numeroDocumentoValido(input.tipoDoc, docNorm)) {
    throw new Error('Número de documento inválido')
  }
  const nombre = input.nombre.trim().toUpperCase()
  if (!nombre) throw new Error('Nombre requerido')

  const keyAtus = construirKeyAtus(input.tipoDoc, docNorm)
  const existing = await getEspejoByKey(keyAtus)
  const ahora = new Date().toISOString()
  const ficha: EspejoAtusFicha = {
    keyAtus,
    tipoDoc: input.tipoDoc,
    docNorm,
    nombre,
    actualizadoEn: ahora,
    fuente: 'SIAC_ADMIN',
  }

  await setDoc(doc(getSiacFirestore(), ESPEJO_ATUS_COLLECTION, keyAtus), {
    keyAtus: ficha.keyAtus,
    tipoDoc: ficha.tipoDoc,
    docNorm: ficha.docNorm,
    nombre: ficha.nombre,
    actualizadoEn: ficha.actualizadoEn,
    fuente: ficha.fuente,
  })

  audit(
    actorEmail,
    existing ? 'actualizar' : 'crear',
    keyAtus,
    `${ficha.nombre} · ${ficha.tipoDoc}${ficha.docNorm}`
  )
  return ficha
}

/** Solo ROOT (rules). */
export async function deleteEspejoAtus(keyAtus: string, actorEmail?: string): Promise<void> {
  const key = keyAtus.trim().toUpperCase()
  if (!key) throw new Error('KEY_ATUS requerida')
  await deleteDoc(doc(getSiacFirestore(), ESPEJO_ATUS_COLLECTION, key))
  audit(actorEmail, 'eliminar', key)
}

export function atusRuntimeFlags(): {
  espejoEnabled: boolean
  lookupEnabled: boolean
  colaRegistro: string
} {
  return {
    espejoEnabled: String(import.meta.env.VITE_ATUS_ESPEJO_ENABLED || 'N').toUpperCase() === 'S',
    lookupEnabled: String(import.meta.env.VITE_ATUS_LOOKUP_ENABLED || 'N').toUpperCase() === 'S',
    colaRegistro: String(import.meta.env.VITE_ATUS_COLA_REGISTRO || '').trim() || '(no definido)',
  }
}
