/**
 * Alta / resolución de ciudadano desde CallCenter.
 * Lookup teléfono ATUS: índice `atusTelIndex` (TEL_USUARIO / TELEFONO_USUARIO) + padrón SIAC.
 * KEY `TEL-` solo para alta sin documento (anónimo / contacto nuevo).
 */

import { collection, doc, getDoc, getDocs, limit, query, where } from 'firebase/firestore'
import { getSiacFirestore } from '@/core'
import {
  buscarCiudadano,
  getCiudadanoByKey,
  guardarFichaAuditada,
  leerFichaRaw,
  sesionActorFicha,
  upsertCiudadano,
  type UpsertCiudadanoInput,
} from '@/modules/atus/api/ciudadanos'
import { upsertEspejoAtus } from '@/modules/atus/api/atusEspejoAdmin'
import { armarEntradaFichaAuditada } from '@/modules/atus/lib/fichaAuditoria'
import { partirNombreParaFormulario } from '@/modules/atus/lib/fichaVisitante'
import type { CiudadanoDoc, SexoCiudadano } from '@/types/siac'
import type { TipoDocumentoAtus } from '@/modules/presencial/lib/documentoIdentidad'
import { construirKeyTel, esKeyTel, normalizarTelefonoCc } from '../lib/identidadCc'
import { construirKeyMail, esKeyMail, normalizarCorreoCc } from '../lib/identidadCorreoCc'

const TEL_INDEX_COL = 'atusTelIndex'

function db() {
  return getSiacFirestore()
}

/**
 * Escribe la ficha de la captura CC con su auditLog en el mismo lote (igual que Ventanilla),
 * para que una sola regla de `ciudadanos` valga para todos los roles.
 */
async function escribirFichaCc(
  keyAtus: string,
  cambios: Record<string, unknown>,
  motivo: string,
  agenteEmail: string
): Promise<Record<string, unknown>> {
  const sesion = sesionActorFicha(agenteEmail)
  if (!sesion.uid || !sesion.email) {
    throw new Error('No hay sesión de agente. Vuelva a entrar antes de guardar la ficha.')
  }
  const prevRaw = await leerFichaRaw(keyAtus)
  const entrada = armarEntradaFichaAuditada({
    keyAtus,
    prevRaw,
    cambios,
    actor: { uid: sesion.uid, email: sesion.email },
    motivo,
  })
  await guardarFichaAuditada(entrada, { versionAt: String(cambios.actualizadoEn) })
  return entrada.cuerpo
}

export type ResolverCiudadanoCcInput = {
  modo: 'documento' | 'telefono' | 'anonimo' | 'correo'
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

export type FuenteCiudadanoCc = 'padron' | 'espejo' | 'legacy' | 'atus_tel' | 'alta' | 'ninguno'

export type ResolverCiudadanoCcResult = {
  ciudadano: CiudadanoDoc
  fuente: Exclude<FuenteCiudadanoCc, 'ninguno'>
  creado: boolean
}

/** Candidato de búsqueda por teléfono (ATUS Sheet o padrón SIAC). */
export type CandidatoTelCc = {
  keyAtus: string
  tipoDoc: string
  docNorm: string
  nombre: string
  fuente: 'ATUS_SHEET' | 'SIAC' | 'padron' | 'espejo' | 'legacy'
  telefono?: string
}

export type BusquedaTelefonoMultiCc = {
  telefono: string
  candidatos: CandidatoTelCc[]
}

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

function mergeCandidatos(list: CandidatoTelCc[]): CandidatoTelCc[] {
  const byKey = new Map<string, CandidatoTelCc>()
  for (const c of list) {
    const k = c.keyAtus.trim().toUpperCase()
    if (!k) continue
    if (!byKey.has(k)) byKey.set(k, { ...c, keyAtus: k })
  }
  return Array.from(byKey.values())
}

/**
 * Busca por teléfono: índice ATUS (`atusTelIndex`) + `ciudadanos.telefono`.
 * Devuelve 0..N candidatos (KEY documental ATUS cuando aplica).
 */
export async function buscarPorTelefonoCc(
  telefono: string
): Promise<BusquedaTelefonoMultiCc> {
  const tel = normalizarTelefonoCc(telefono)
  if (tel.length < 7) throw new Error('Teléfono inválido (mínimo 7 dígitos)')

  const candidatos: CandidatoTelCc[] = []

  // 1. Índice Sheet ATUS (TEL_USUARIO / TELEFONO_USUARIO)
  try {
    const idxSnap = await getDoc(doc(db(), TEL_INDEX_COL, tel))
    if (idxSnap.exists()) {
      const data = idxSnap.data() as Record<string, unknown>
      const raw = Array.isArray(data.candidatos) ? data.candidatos : []
      for (const item of raw) {
        if (!item || typeof item !== 'object') continue
        const row = item as Record<string, unknown>
        const keyAtus = String(row.keyAtus || '').trim().toUpperCase()
        if (!keyAtus) continue
        candidatos.push({
          keyAtus,
          tipoDoc: String(row.tipoDoc || ''),
          docNorm: String(row.docNorm || ''),
          nombre: String(row.nombre || '').trim().toUpperCase(),
          fuente: 'ATUS_SHEET',
          telefono: tel,
        })
      }
    }
  } catch {
    // sin índice aún / rules
  }

  // 2. Padrón SIAC con campo telefono (altas CC / documentales)
  const variantes = Array.from(
    new Set([tel, telefono.replace(/\D/g, ''), `503${tel}`].filter((v) => v.length >= 7))
  )
  for (const v of variantes) {
    try {
      const q = query(collection(db(), 'ciudadanos'), where('telefono', '==', v), limit(10))
      const snap = await getDocs(q)
      for (const d of snap.docs) {
        const c = mapCiudadanoSnap(d.id, d.data() as Record<string, unknown>)
        candidatos.push({
          keyAtus: c.keyAtus,
          tipoDoc: c.tipoDoc,
          docNorm: c.docNorm,
          nombre: c.nombreCompleto || `${c.nombres} ${c.apellidos}`.trim(),
          fuente: 'padron',
          telefono: c.telefono || tel,
        })
      }
    } catch {
      // query puede fallar sin índice
    }
  }

  // 3. Alta previa solo-tel (KEY TEL-) — UAT / anónimos previos
  const keyTel = construirKeyTel(tel)
  if (keyTel) {
    try {
      const porKey = await getCiudadanoByKey(keyTel)
      if (porKey) {
        candidatos.push({
          keyAtus: porKey.keyAtus,
          tipoDoc: porKey.tipoDoc,
          docNorm: porKey.docNorm,
          nombre: porKey.nombreCompleto,
          fuente: 'padron',
          telefono: porKey.telefono || tel,
        })
      }
    } catch {
      // ignore
    }
  }

  return { telefono: tel, candidatos: mergeCandidatos(candidatos) }
}

/**
 * Hidrata ficha SIAC desde un candidato (KEY documental ATUS o TEL-).
 * Si no hay padrón, crea/merge desde el candidato (sin espejo para TEL-).
 */
export async function hidratarCandidatoCc(
  candidato: CandidatoTelCc,
  agenteEmail: string,
  telefono?: string
): Promise<ResolverCiudadanoCcResult> {
  const email = agenteEmail.trim().toLowerCase()
  if (!email) throw new Error('Falta agente')
  const key = candidato.keyAtus.trim().toUpperCase()
  if (!key) throw new Error('Candidato sin KEY_ATUS')

  const found = await buscarCiudadano({ keyAtus: key })
  if (found.ciudadano && found.fuente !== 'ninguno') {
    const tel = telefono ? normalizarTelefonoCc(telefono) : ''
    const faltaTel = tel.length >= 7 && !found.ciudadano.telefono
    if (!faltaTel) {
      return {
        ciudadano: found.ciudadano,
        fuente: found.fuente === 'espejo' ? 'espejo' : 'padron',
        creado: false,
      }
    }
    // Con ficha en el padrón solo se agrega el teléfono. Si la ficha viene del espejo no hay
    // documento en `ciudadanos`: se sigue al alta completa de abajo.
    if (found.fuente === 'padron') {
      const ahoraTel = new Date().toISOString()
      await escribirFichaCc(
        key,
        { telefono: tel, actualizadoEn: ahoraTel, actualizadoPor: email },
        'agregar teléfono (captura Call Center)',
        email
      )
      return {
        ciudadano: { ...found.ciudadano, telefono: tel },
        fuente: 'padron',
        creado: false,
      }
    }
  }

  const partes = partirNombreParaFormulario(candidato.nombre || 'SIN NOMBRE')
  const nombres = partes.nombres.slice(0, 60)
  const apellidos = partes.apellidos.slice(0, 60)
  const ahora = new Date().toISOString()
  const tel = telefono ? normalizarTelefonoCc(telefono) : undefined
  const guion = key.indexOf('-')
  const tipoCand = String(candidato.tipoDoc || '').trim().toUpperCase()
  const tipoDoc = tipoCand
    ? tipoCand.endsWith('-')
      ? tipoCand
      : `${tipoCand}-`
    : guion > 0
      ? key.slice(0, guion + 1)
      : 'DUI-'
  const docNorm = String(candidato.docNorm || '').trim() || (guion > 0 ? key.slice(guion + 1) : '')
  const payload: CiudadanoDoc = {
    keyAtus: key,
    tipoDoc,
    docNorm,
    nombres: nombres || 'SIN',
    apellidos: apellidos || 'NOMBRE',
    nombreCompleto: (candidato.nombre || `${nombres} ${apellidos}`).trim().toUpperCase(),
    telefono: tel && tel.length >= 7 ? tel : undefined,
    origen: candidato.fuente === 'ATUS_SHEET' ? 'ATUS_LEGACY' : 'SIAC',
    activo: true,
    creadoEn: ahora,
    actualizadoEn: ahora,
    creadoPor: email,
    actualizadoPor: email,
  }

  await escribirFichaCc(key, { ...payload }, 'alta desde candidato (captura Call Center)', email)

  if (!esKeyTel(key) && payload.tipoDoc !== 'TEL-' && payload.docNorm) {
    try {
      await upsertEspejoAtus(
        {
          tipoDoc: payload.tipoDoc as TipoDocumentoAtus,
          numero: payload.docNorm,
          nombre: payload.nombreCompleto,
        },
        email
      )
    } catch {
      // espejo opcional
    }
  }

  return {
    ciudadano: payload,
    fuente: candidato.fuente === 'ATUS_SHEET' ? 'atus_tel' : 'alta',
    creado: true,
  }
}

async function upsertTelOAnonimo(input: {
  keyAtus: string
  tipoDoc: 'TEL-' | 'MAIL-'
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
  const prevRaw = await leerFichaRaw(input.keyAtus)
  const prev = prevRaw as { origen?: CiudadanoDoc['origen']; creadoEn?: string; creadoPor?: string } | null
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

  await escribirFichaCc(
    input.keyAtus,
    { ...payload },
    prevRaw ? 'actualizar captura Call Center' : 'alta captura Call Center',
    input.agenteEmail
  )
  return payload
}

/**
 * Busca ficha; si falta y `altaSiFalta`, crea en padrón (documento o TEL-).
 * Para teléfono con multi-hit usar `buscarPorTelefonoCc` + `hidratarCandidatoCc`.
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
    return { ciudadano, fuente: 'alta', creado: true }
  }

  if (input.modo === 'correo') {
    const correo = normalizarCorreoCc(input.correo || '')
    const key = construirKeyMail(correo)
    if (!key) throw new Error('Correo inválido')
    const anonimo = false
    if (!input.nombres?.trim() || !input.apellidos?.trim()) {
      throw new Error('Indique nombres y apellidos, o marque Anónimo = Sí')
    }
    const prev = await getCiudadanoByKey(key)
    if (prev && !input.altaSiFalta) {
      return { ciudadano: prev, fuente: 'padron', creado: false }
    }
    const ciudadano = await upsertTelOAnonimo({
      keyAtus: key,
      tipoDoc: 'MAIL-',
      docNorm: correo,
      nombres: input.nombres || '',
      apellidos: input.apellidos || '',
      sexo: input.sexo === 'H' || input.sexo === 'M' ? input.sexo : undefined,
      telefono: construirKeyTel(input.telefono || '')
        ? normalizarTelefonoCc(input.telefono || '')
        : undefined,
      correo,
      anonimo,
      agenteEmail: email,
    })
    return { ciudadano, fuente: prev ? 'padron' : 'alta', creado: !prev }
  }

  const tel = normalizarTelefonoCc(input.telefono || '')
  const key = construirKeyTel(tel)
  if (!key) throw new Error('Teléfono inválido (mínimo 7 dígitos)')

  if (!input.altaSiFalta && input.modo !== 'anonimo') {
    const multi = await buscarPorTelefonoCc(tel)
    if (multi.candidatos.length === 1) {
      return hidratarCandidatoCc(multi.candidatos[0], email, tel)
    }
    if (multi.candidatos.length > 1) {
      throw new Error('Varias fichas para este teléfono. Elija una en el modal.')
    }
    throw new Error(
      'No hay ficha ATUS/SIAC para este teléfono. Complete datos y registre, o marque Anónimo = Sí.'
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
  if (esKeyTel(ciudadano.keyAtus) || esKeyMail(ciudadano.keyAtus) || ciudadano.tipoDoc === 'TEL-' || ciudadano.tipoDoc === 'MAIL-') return
  await upsertEspejoAtus(
    {
      tipoDoc: ciudadano.tipoDoc as TipoDocumentoAtus,
      numero: ciudadano.docNorm,
      nombre: ciudadano.nombreCompleto,
    },
    agenteEmail
  )
}
