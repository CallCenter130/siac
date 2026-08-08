/**
 * Alta / resolución de ciudadano desde CallCenter (documento, TEL- o anónimo).
 * No escribe `atusEspejo` para claves TEL- (evitar get público por teléfono).
 */

import { addDoc, collection, doc, setDoc } from 'firebase/firestore'
import { getSiacFirestore } from '@/core'
import {
  buscarCiudadano,
  getCiudadanoByKey,
  upsertCiudadano,
  type UpsertCiudadanoInput,
} from '@/modules/atus/api/ciudadanos'
import { upsertEspejoAtus } from '@/modules/atus/api/atusEspejoAdmin'
import type { CiudadanoDoc, SexoCiudadano } from '@/types/siac'
import type { TipoDocumentoAtus } from '@/modules/presencial/lib/documentoIdentidad'
import { construirKeyTel, esKeyTel, normalizarTelefonoCc } from '../lib/identidadCc'

function db() {
  return getSiacFirestore()
}

function sinUndefined<T extends Record<string, unknown>>(obj: T): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) out[k] = v
  }
  return out
}

export type ResolverCiudadanoCcInput = {
  modo: 'documento' | 'telefono' | 'anonimo'
  tipoDoc?: TipoDocumentoAtus
  numero?: string
  telefono?: string
  nombres?: string
  apellidos?: string
  sexo?: SexoCiudadano | string
  correo?: string
  altaSiFalta?: boolean
  agenteEmail: string
}

export type ResolverCiudadanoCcResult = {
  ciudadano: CiudadanoDoc
  fuente: 'padron' | 'espejo' | 'alta'
  creado: boolean
}

async function upsertTelOAnonimo(input: {
  keyAtus: string
  tipoDoc: 'TEL-'
  docNorm: string
  nombres: string
  apellidos: string
  sexo?: SexoCiudadano
  telefono?: string
  correo?: string
  anonimo: boolean
  agenteEmail: string
}): Promise<CiudadanoDoc> {
  const ahora = new Date().toISOString()
  const prev = await getCiudadanoByKey(input.keyAtus)
  const nombres = input.nombres.trim().toUpperCase() || (input.anonimo ? 'ANÓNIMO' : '')
  const apellidos = input.apellidos.trim().toUpperCase() || (input.anonimo ? 'CC' : '')
  if (!nombres || !apellidos) throw new Error('Nombres y apellidos son requeridos')
  const nombreCompleto = `${nombres} ${apellidos}`.trim()

  const payload: CiudadanoDoc = {
    keyAtus: input.keyAtus,
    tipoDoc: input.tipoDoc,
    docNorm: input.docNorm,
    nombres,
    apellidos,
    nombreCompleto,
    sexo: input.sexo,
    telefono: input.telefono,
    correo: input.correo?.trim().toLowerCase() || undefined,
    caracteristica: input.anonimo ? 'ANONIMO' : undefined,
    origen: prev?.origen || 'SIAC',
    activo: true,
    creadoEn: prev?.creadoEn || ahora,
    actualizadoEn: ahora,
    creadoPor: prev?.creadoPor || input.agenteEmail,
    actualizadoPor: input.agenteEmail,
  }

  await setDoc(doc(db(), 'ciudadanos', input.keyAtus), sinUndefined({ ...payload }), {
    merge: true,
  })
  await addDoc(
    collection(db(), 'ciudadanos', input.keyAtus, 'versiones'),
    sinUndefined({ ...payload, versionAt: ahora, actorEmail: input.agenteEmail })
  )
  return payload
}

/**
 * Busca ficha; si falta y `altaSiFalta`, crea en padrón (documento o TEL-).
 */
export async function resolverCiudadanoCc(
  input: ResolverCiudadanoCcInput
): Promise<ResolverCiudadanoCcResult> {
  const email = input.agenteEmail.trim().toLowerCase()
  if (!email) throw new Error('Falta agente')

  if (input.modo === 'documento') {
    if (!input.tipoDoc || !input.numero?.trim()) {
      throw new Error('Indique tipo y número de documento')
    }
    const found = await buscarCiudadano({ tipoDoc: input.tipoDoc, numero: input.numero })
    if (found.ciudadano && found.fuente !== 'ninguno') {
      return { ciudadano: found.ciudadano, fuente: found.fuente, creado: false }
    }
    if (!input.altaSiFalta) {
      throw new Error('No hay ficha. Complete nombres/apellidos/sexo y registre.')
    }
    const upsertInput: UpsertCiudadanoInput = {
      tipoDoc: input.tipoDoc,
      numero: input.numero,
      nombres: input.nombres || '',
      apellidos: input.apellidos || '',
      sexo: input.sexo,
      telefono: input.telefono,
      correo: input.correo,
    }
    const ciudadano = await upsertCiudadano(upsertInput, email)
    // upsertCiudadano ya escribe espejo para documentos oficiales
    return { ciudadano, fuente: 'alta', creado: true }
  }

  const tel = normalizarTelefonoCc(input.telefono || '')
  const key = construirKeyTel(tel)
  if (!key) throw new Error('Teléfono inválido (mínimo 7 dígitos)')

  const existente = await getCiudadanoByKey(key)
  if (existente) {
    return { ciudadano: existente, fuente: 'padron', creado: false }
  }

  if (!input.altaSiFalta && input.modo !== 'anonimo') {
    throw new Error('No hay ficha TEL-. Complete datos y registre, o marque anónimo.')
  }

  const anonimo = input.modo === 'anonimo'
  const ciudadano = await upsertTelOAnonimo({
    keyAtus: key,
    tipoDoc: 'TEL-',
    docNorm: tel,
    nombres: anonimo ? 'ANÓNIMO' : input.nombres || '',
    apellidos: anonimo ? 'CC' : input.apellidos || '',
    sexo: input.sexo === 'H' || input.sexo === 'M' ? input.sexo : undefined,
    telefono: tel,
    correo: input.correo,
    anonimo,
    agenteEmail: email,
  })
  return { ciudadano, fuente: 'alta', creado: true }
}

/** Asegura espejo solo para claves documentales (no TEL-). */
export async function asegurarEspejoDocumental(
  ciudadano: CiudadanoDoc,
  agenteEmail: string
): Promise<void> {
  if (esKeyTel(ciudadano.keyAtus) || ciudadano.tipoDoc === 'TEL-') return
  await upsertEspejoAtus(
    {
      tipoDoc: ciudadano.tipoDoc as TipoDocumentoAtus,
      numero: ciudadano.docNorm,
      nombre: ciudadano.nombreCompleto,
    },
    agenteEmail
  )
}
