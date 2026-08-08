/**
 * Alta / resolución de ciudadano desde CallCenter (documento, TEL- o anónimo).
 * Lookup teléfono: padrón SIAC (KEY TEL- + campo telefono) y espejo ATUS (KEY TEL-).
 * No escribe `atusEspejo` para claves TEL- (evitar get público por teléfono).
 */

import {
  addDoc,
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  setDoc,
  where,
} from 'firebase/firestore'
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

export type FuenteCiudadanoCc = 'padron' | 'espejo' | 'legacy' | 'alta' | 'ninguno'

export type ResolverCiudadanoCcResult = {
  ciudadano: CiudadanoDoc
  fuente: Exclude<FuenteCiudadanoCc, 'ninguno'>
  creado: boolean
}

export type BusquedaTelefonoCcResult =
  | ResolverCiudadanoCcResult
  | { ciudadano: null; fuente: 'ninguno'; creado: false }

function mapCiudadanoSnap(id: string, data: Record<string, unknown>): CiudadanoDoc {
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
      ? (String(data.caracteristica) as CiudadanoDoc['caracteristica'])
      : undefined,
    origen: data.origen === 'ATUS_LEGACY' ? 'ATUS_LEGACY' : 'SIAC',
    activo: data.activo !== false,
    creadoEn: String(data.creadoEn || ''),
    actualizadoEn: String(data.actualizadoEn || ''),
  }
}

/**
 * Localiza por teléfono en ATUS nuevo (padrón) y antiguo (espejo / legacy).
 * Orden: KEY `TEL-` padrón → KEY `TEL-` espejo → KEY `TEL-` legacy → query `ciudadanos.telefono`.
 */
export async function buscarPorTelefonoCc(
  telefono: string
): Promise<BusquedaTelefonoCcResult> {
  const tel = normalizarTelefonoCc(telefono)
  const key = construirKeyTel(tel)
  if (!key) throw new Error('Teléfono inválido (mínimo 7 dígitos)')

  // 1–2. Padrón SIAC + espejo ATUS por KEY TEL- (buscarCiudadano ya hace ambos)
  try {
    const byKey = await buscarCiudadano({ keyAtus: key })
    if (byKey.ciudadano && byKey.fuente !== 'ninguno') {
      return {
        ciudadano: byKey.ciudadano,
        fuente: byKey.fuente,
        creado: false,
      }
    }
  } catch {
    // seguir con otras fuentes
  }

  // 3. Snapshot migración Sheet (ATUS antiguo materializado)
  try {
    const legacySnap = await getDoc(doc(db(), 'ciudadanosLegacy', key))
    if (legacySnap.exists()) {
      return {
        ciudadano: mapCiudadanoSnap(
          legacySnap.id,
          legacySnap.data() as Record<string, unknown>
        ),
        fuente: 'legacy',
        creado: false,
      }
    }
  } catch {
    // sin permisos o vacío
  }

  // 4. Ciudadanos documentales que guardaron este teléfono (padrón nuevo)
  const variantes = Array.from(
    new Set([tel, telefono.replace(/\D/g, ''), `503${tel}`].filter((v) => v.length >= 7))
  )
  for (const v of variantes) {
    try {
      const q = query(
        collection(db(), 'ciudadanos'),
        where('telefono', '==', v),
        limit(1)
      )
      const snap = await getDocs(q)
      if (!snap.empty) {
        const d = snap.docs[0]
        return {
          ciudadano: mapCiudadanoSnap(d.id, d.data() as Record<string, unknown>),
          fuente: 'padron',
          creado: false,
        }
      }
    } catch {
      // índice/rules — no bloquear captura
    }
  }

  return { ciudadano: null, fuente: 'ninguno', creado: false }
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

  const encontrado = await buscarPorTelefonoCc(tel)
  if (encontrado.ciudadano) {
    return {
      ciudadano: encontrado.ciudadano,
      fuente: encontrado.fuente,
      creado: false,
    }
  }

  if (!input.altaSiFalta && input.modo !== 'anonimo') {
    throw new Error(
      'No hay ficha en padrón ni espejo ATUS. Complete nombres/apellidos y registre, o marque Anónimo = Sí.'
    )
  }

  const anonimo = input.modo === 'anonimo'
  if (!anonimo && (!input.nombres?.trim() || !input.apellidos?.trim())) {
    throw new Error('Indique nombres y apellidos, o marque Anónimo = Sí')
  }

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
