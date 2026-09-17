/**
 * Padrón ciudadano SIAC — colección `ciudadanos/{keyAtus}`
 * Proyección pública kiosco: `atusEspejo` (6 campos).
 */

import { doc, getDoc, setDoc, collection, addDoc } from 'firebase/firestore'
import { getSiacFirestore } from '@/core'
import { logAdminAction } from '@/core'
import type {
  CaracteristicaCiudadano,
  CiudadanoDoc,
  SexoCiudadano,
} from '@/types/siac'
import {
  construirKeyAtus,
  normalizarNumeroDocumento,
  numeroDocumentoValido,
  type TipoDocumentoAtus,
} from '@/modules/presencial/lib/documentoIdentidad'
import { getEspejoByKey, upsertEspejoAtus } from './atusEspejoAdmin'

const COL = 'ciudadanos'

function db() {
  return getSiacFirestore()
}

/** Firestore rechaza `undefined`: los opcionales se omiten en vez de enviarse vacíos. */
function sinUndefined<T extends Record<string, unknown>>(obj: T): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) out[k] = v
  }
  return out
}

/** Parte el nombre completo del espejo ATUS en nombres / apellidos (heurística SV). */
export function partirNombreCompleto(nombre: string): { nombres: string; apellidos: string } {
  const parts = nombre
    .trim()
    .toUpperCase()
    .split(/\s+/)
    .filter(Boolean)
  if (parts.length === 0) return { nombres: '', apellidos: '' }
  if (parts.length === 1) return { nombres: parts[0], apellidos: '' }
  if (parts.length === 2) return { nombres: parts[0], apellidos: parts[1] }
  if (parts.length === 3) {
    return { nombres: parts[0], apellidos: parts.slice(1).join(' ') }
  }
  // 4+: primeros 2 = nombres, resto = apellidos
  return {
    nombres: parts.slice(0, 2).join(' '),
    apellidos: parts.slice(2).join(' '),
  }
}

function ciudadanoDesdeEspejo(espejo: {
  keyAtus: string
  tipoDoc: string
  docNorm: string
  nombre: string
}): CiudadanoDoc {
  const { nombres, apellidos } = partirNombreCompleto(espejo.nombre)
  const ahora = new Date().toISOString()
  return {
    keyAtus: espejo.keyAtus,
    tipoDoc: espejo.tipoDoc,
    docNorm: espejo.docNorm,
    nombres,
    apellidos,
    nombreCompleto: espejo.nombre.trim().toUpperCase(),
    origen: 'ATUS_LEGACY',
    activo: true,
    creadoEn: ahora,
    actualizadoEn: ahora,
  }
}

export function mapSexoLegacy(raw: string | undefined | null): SexoCiudadano | undefined {
  const v = String(raw || '')
    .trim()
    .toUpperCase()
  if (v === 'MASCULINO' || v === 'H' || v === 'HOMBRE') return 'H'
  if (v === 'FEMENINO' || v === 'MUJER') return 'M'
  // Nunca mapear primera letra: MASCULINO[0]=M colisionaría con MUJER
  return undefined
}

export function assertSexo(sexo: string | undefined): SexoCiudadano {
  if (!sexo) throw new Error('Sexo es obligatorio (Hombre o Mujer)')
  const mapped = mapSexoLegacy(sexo)
  if (mapped) return mapped
  const v = String(sexo).trim().toUpperCase()
  if (v === 'H' || v === 'M') return v
  throw new Error('Sexo inválido: use H (Hombre) o M (Mujer)')
}

function mapCiudadano(id: string, data: Record<string, unknown>): CiudadanoDoc {
  return {
    keyAtus: String(data.keyAtus || id),
    tipoDoc: String(data.tipoDoc || ''),
    docNorm: String(data.docNorm || ''),
    nombres: String(data.nombres || ''),
    apellidos: String(data.apellidos || ''),
    nombreCompleto: String(data.nombreCompleto || ''),
    sexo: data.sexo === 'H' || data.sexo === 'M' ? data.sexo : undefined,
    telefono: data.telefono ? String(data.telefono) : undefined,
    correo: data.correo ? String(data.correo) : undefined,
    caracteristica: data.caracteristica
      ? (String(data.caracteristica) as CaracteristicaCiudadano)
      : undefined,
    paisId: data.paisId ? String(data.paisId) : undefined,
    origen: data.origen === 'ATUS_LEGACY' ? 'ATUS_LEGACY' : 'SIAC',
    activo: data.activo !== false,
    creadoEn: String(data.creadoEn || ''),
    actualizadoEn: String(data.actualizadoEn || ''),
    creadoPor: data.creadoPor ? String(data.creadoPor) : undefined,
    actualizadoPor: data.actualizadoPor ? String(data.actualizadoPor) : undefined,
  }
}

export async function getCiudadanoByKey(keyAtus: string): Promise<CiudadanoDoc | null> {
  const id = keyAtus.trim().toUpperCase()
  if (!id) return null
  const snap = await getDoc(doc(db(), COL, id))
  if (!snap.exists()) return null
  return mapCiudadano(snap.id, snap.data() as Record<string, unknown>)
}

/**
 * Busca en padrón `ciudadanos`. Si no hay ficha (o la colección aún no tiene rules/migración),
 * cae al espejo `atusEspejo` — la fuente operativa actual del kiosco.
 */
export type ResultadoBusquedaCiudadano = {
  ciudadano: CiudadanoDoc | null
  fuente: 'padron' | 'espejo' | 'ninguno'
}

export async function buscarCiudadano(input: {
  keyAtus?: string
  tipoDoc?: TipoDocumentoAtus
  numero?: string
}): Promise<ResultadoBusquedaCiudadano> {
  let key = (input.keyAtus || '').trim().toUpperCase()
  if (!key) {
    if (!input.tipoDoc || !input.numero?.trim()) {
      return { ciudadano: null, fuente: 'ninguno' }
    }
    const docNorm = normalizarNumeroDocumento(input.tipoDoc, input.numero)
    if (!numeroDocumentoValido(input.tipoDoc, docNorm)) {
      throw new Error('Número de documento inválido')
    }
    key = construirKeyAtus(input.tipoDoc, docNorm)
  }

  try {
    const enPadron = await getCiudadanoByKey(key)
    if (enPadron) return { ciudadano: enPadron, fuente: 'padron' }
  } catch {
    // Rules de ciudadanos no desplegadas aún, o error de red → seguir con espejo
  }

  const espejo = await getEspejoByKey(key)
  if (!espejo) return { ciudadano: null, fuente: 'ninguno' }
  return { ciudadano: ciudadanoDesdeEspejo(espejo), fuente: 'espejo' }
}

export type UpsertCiudadanoInput = {
  tipoDoc: TipoDocumentoAtus
  numero: string
  nombres: string
  apellidos: string
  sexo?: SexoCiudadano | string
  telefono?: string
  correo?: string
  caracteristica?: CaracteristicaCiudadano | string
  paisId?: string
}

/**
 * Alta/edición de padrón + proyección espejo (misma acción de UI).
 * Escribe versión append-only en ciudadanos/{key}/versiones.
 */
export async function upsertCiudadano(
  input: UpsertCiudadanoInput,
  actorEmail?: string
): Promise<CiudadanoDoc> {
  const tipoDoc = input.tipoDoc
  const docNorm = normalizarNumeroDocumento(tipoDoc, input.numero)
  if (!numeroDocumentoValido(tipoDoc, docNorm)) {
    throw new Error('Número de documento inválido')
  }
  const nombres = input.nombres.trim().toUpperCase()
  const apellidos = input.apellidos.trim().toUpperCase()
  if (!nombres || !apellidos) throw new Error('Nombres y apellidos son requeridos')

  const sexo = assertSexo(input.sexo ? String(input.sexo).trim().toUpperCase() : undefined)
  const keyAtus = construirKeyAtus(tipoDoc, docNorm)
  const ahora = new Date().toISOString()
  const prev = await getCiudadanoByKey(keyAtus)
  const nombreCompleto = `${nombres} ${apellidos}`.trim()

  const payload: CiudadanoDoc = {
    keyAtus,
    tipoDoc,
    docNorm,
    nombres,
    apellidos,
    nombreCompleto,
    sexo,
    telefono: input.telefono?.trim() || undefined,
    correo: input.correo?.trim().toLowerCase() || undefined,
    caracteristica: input.caracteristica
      ? (String(input.caracteristica).trim().toUpperCase() as CaracteristicaCiudadano)
      : undefined,
    paisId: input.paisId?.trim().toUpperCase() || undefined,
    origen: prev?.origen || 'SIAC',
    activo: true,
    creadoEn: prev?.creadoEn || ahora,
    actualizadoEn: ahora,
    creadoPor: prev?.creadoPor || actorEmail,
    actualizadoPor: actorEmail,
  }

  await setDoc(doc(db(), COL, keyAtus), sinUndefined({ ...payload }), { merge: true })

  await addDoc(
    collection(db(), COL, keyAtus, 'versiones'),
    sinUndefined({
      ...payload,
      versionAt: ahora,
      actorEmail: actorEmail || null,
    })
  )

  // Proyección kiosco (6 campos)
  await upsertEspejoAtus(
    { tipoDoc, numero: docNorm, nombre: nombreCompleto },
    actorEmail
  )

  if (actorEmail) {
    void logAdminAction({
      actorEmail,
      modulo: 'atus',
      accion: prev ? 'actualizar' : 'crear',
      entidad: 'ciudadanos',
      entidadId: keyAtus,
      detalle: nombreCompleto,
    })
  }

  return payload
}
