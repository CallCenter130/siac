/**
 * Padrón ciudadano SIAC — colección `ciudadanos/{keyAtus}`
 * Proyección pública del kiosco: `atusEspejo` (registrado + nombre corto).
 */

import { doc, getDoc, writeBatch, collection, serverTimestamp } from 'firebase/firestore'
import { getFirebaseAuth, getSiacFirestore } from '@/core'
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
import { getEspejoByKey } from './atusEspejoAdmin'
import { ticketSiacValido } from '@/core/tickets'
import {
  assertSexo,
  esApellidoIncompleto,
  partirNombreParaFormulario,
  planificarEscrituraFicha,
} from '../lib/fichaVisitante'
import { AVISO_PADRON_NO_DISPONIBLE, esFalloReglasPadron } from '../lib/busquedaPadron'
import { mapCaracteristicaLegacy } from '../lib/homologacionAtus'
import { nombreCortoAtus } from '../lib/nombreCortoAtus'
import { armarEntradaFichaAuditada } from '../lib/fichaAuditoria'
import { CacheSesion } from '../lib/cacheSesion'

export { assertSexo, mapSexoLegacy, partirNombreCompleto } from '../lib/fichaVisitante'

const COL = 'ciudadanos'

function db() {
  return getSiacFirestore()
}

/** El espejo lo escribe el sync del ATUS legado o el propio SIAC al guardar una ficha. */
export function espejoVieneDeAtus(fuente: string | undefined): boolean {
  const f = String(fuente || '').trim().toUpperCase()
  return f === 'SIAC_ATUS' || !f.startsWith('SIAC')
}

function ciudadanoDesdeEspejo(espejo: {
  keyAtus: string
  tipoDoc: string
  docNorm: string
  nombre: string
  fuente?: string
}): CiudadanoDoc {
  // El espejo nuevo trae solo un nombre corto («JUAN P.»): no se inventa un apellido de una inicial.
  const { nombres, apellidos } = partirNombreParaFormulario(espejo.nombre || '')
  const i = espejo.keyAtus.indexOf('-')
  const tipoDoc = espejo.tipoDoc || (i > 0 ? `${espejo.keyAtus.slice(0, i)}-` : '')
  const docNorm = espejo.docNorm || (i > 0 ? espejo.keyAtus.slice(i + 1) : '')
  const ahora = new Date().toISOString()
  return {
    keyAtus: espejo.keyAtus,
    tipoDoc,
    docNorm,
    nombres,
    apellidos,
    nombreCompleto: espejo.nombre.trim().toUpperCase(),
    origen: espejoVieneDeAtus(espejo.fuente) ? 'ATUS_LEGACY' : 'SIAC',
    activo: true,
    creadoEn: ahora,
    actualizadoEn: ahora,
  }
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
    fechaNacimiento: data.fechaNacimiento ? String(data.fechaNacimiento) : undefined,
    estadoCivil: data.estadoCivil ? String(data.estadoCivil) : undefined,
    departamento: data.departamento ? String(data.departamento) : undefined,
    municipio: data.municipio ? String(data.municipio) : undefined,
    distrito: data.distrito ? String(data.distrito) : undefined,
    geoId: data.geoId ? String(data.geoId) : undefined,
    direccion: data.direccion ? String(data.direccion) : undefined,
    areaServicio: data.areaServicio ? String(data.areaServicio) : undefined,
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
  /** Presente si las reglas de `ciudadanos` rechazaron la lectura. */
  avisoPadron?: string
}

/**
 * Búsquedas repetidas del mismo documento (cambio de pestaña, recarga del turno, volver a
 * la pantalla) no vuelven a leer Firestore durante 5 min. Solo se cachea un hit sin aviso
 * de reglas; guardar la ficha desde esta pestaña la invalida.
 */
const busquedaCache = new CacheSesion<ResultadoBusquedaCiudadano>({
  prefijo: 'siac.busquedaCiudadano.',
  ttlMs: 5 * 60 * 1000,
})

export function invalidarBusquedaCiudadano(keyAtus: string) {
  busquedaCache.delete(keyAtus.trim().toUpperCase())
}

export async function buscarCiudadano(input: {
  keyAtus?: string
  tipoDoc?: TipoDocumentoAtus
  numero?: string
  /** true = ignora la caché local (botón Buscar explícito). */
  forzar?: boolean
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

  if (!input.forzar) {
    const hit = busquedaCache.get(key)
    if (hit) return hit
  }

  let avisoPadron: string | undefined
  try {
    const enPadron = await getCiudadanoByKey(key)
    if (enPadron) {
      const r: ResultadoBusquedaCiudadano = { ciudadano: enPadron, fuente: 'padron' }
      busquedaCache.set(key, r)
      return r
    }
  } catch (err: unknown) {
    if (esFalloReglasPadron(err)) avisoPadron = AVISO_PADRON_NO_DISPONIBLE
  }

  const espejo = await getEspejoByKey(key)
  if (!espejo) return { ciudadano: null, fuente: 'ninguno', avisoPadron }
  const r: ResultadoBusquedaCiudadano = {
    ciudadano: ciudadanoDesdeEspejo(espejo),
    fuente: 'espejo',
    avisoPadron,
  }
  if (!avisoPadron) busquedaCache.set(key, r)
  return r
}

export type ActorFichaAtus = {
  email?: string
  uid?: string
  ticket?: string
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
  fechaNacimiento?: string
  estadoCivil?: string
  departamento?: string
  municipio?: string
  distrito?: string
  geoId?: string
  direccion?: string
  areaServicio?: string
  /**
   * Vínculo con el ATUS legado: true si el visitante se identificó en el espejo ATUS.
   * Una ficha nueva queda con `origen: 'ATUS_LEGACY'` y no se pierde el vínculo al guardar.
   * Una ficha existente conserva su origen.
   */
  vinculadoAtus?: boolean
}

/**
 * Alta/edición de padrón + proyección espejo (misma acción de UI).
 * Escribe versión append-only en ciudadanos/{key}/versiones.
 */
export async function upsertCiudadano(
  input: UpsertCiudadanoInput,
  actor?: string | ActorFichaAtus
): Promise<CiudadanoDoc> {
  const tipoDoc = input.tipoDoc
  const docNorm = normalizarNumeroDocumento(tipoDoc, input.numero)
  if (!numeroDocumentoValido(tipoDoc, docNorm)) {
    throw new Error('Número de documento inválido')
  }
  const nombres = input.nombres.trim().toUpperCase()
  const apellidos = input.apellidos.trim().toUpperCase()
  if (!nombres || !apellidos) throw new Error('Nombres y apellidos son requeridos')
  if (esApellidoIncompleto(apellidos)) {
    throw new Error('Escriba el apellido completo, no solo la inicial.')
  }

  const sexo = assertSexo(input.sexo ? String(input.sexo).trim().toUpperCase() : undefined)
  const caracteristicaIn = input.caracteristica
    ? mapCaracteristicaLegacy(String(input.caracteristica))
    : undefined
  if (input.caracteristica && !caracteristicaIn) {
    throw new Error('Característica no reconocida')
  }
  const keyAtus = construirKeyAtus(tipoDoc, docNorm)
  const ahora = new Date().toISOString()
  const snapPrev = await getDoc(doc(db(), COL, keyAtus))
  const prevRaw = snapPrev.exists() ? (snapPrev.data() as Record<string, unknown>) : null
  const prev = prevRaw ? mapCiudadano(snapPrev.id, prevRaw) : null
  const nombreCompleto = `${nombres} ${apellidos}`.trim()
  const sesion = sesionActor(actor)
  if (!sesion.uid || !sesion.email) {
    throw new Error('No hay sesión de agente. Vuelva a entrar antes de guardar la ficha.')
  }

  // Un campo vacío en el formulario no borra lo guardado.
  const telefono = input.telefono?.trim() || prev?.telefono
  const correo = input.correo?.trim().toLowerCase() || prev?.correo
  const caracteristica = caracteristicaIn || prev?.caracteristica
  const paisId = input.paisId?.trim().toUpperCase() || prev?.paisId
  const fechaNacimiento = input.fechaNacimiento?.trim() || prev?.fechaNacimiento
  const estadoCivil = input.estadoCivil?.trim() || prev?.estadoCivil
  const departamento = input.departamento?.trim() || prev?.departamento
  const municipio = input.municipio?.trim() || prev?.municipio
  const distrito = input.distrito?.trim() || prev?.distrito
  const geoId = input.geoId?.trim() || prev?.geoId
  const direccion = input.direccion?.trim() || prev?.direccion
  const areaServicio = input.areaServicio?.trim() || prev?.areaServicio

  const plan = planificarEscrituraFicha(
    prev,
    {
      nombres,
      apellidos,
      tipoDoc,
      docNorm,
      sexo,
      telefono,
      correo,
      caracteristica,
      paisId,
      fechaNacimiento,
      estadoCivil,
      departamento,
      municipio,
      distrito,
      geoId,
      direccion,
      areaServicio,
    },
    ticketSiacValido(sesion.ticket || '')
  )
  if (plan.accion === 'ninguna' && prev) return prev
  const identidadCambia = plan.accion === 'actualizar' && plan.identidadCambia

  const payload: CiudadanoDoc = {
    keyAtus,
    tipoDoc,
    docNorm,
    nombres,
    apellidos,
    nombreCompleto,
    sexo,
    telefono,
    correo,
    caracteristica,
    paisId,
    fechaNacimiento,
    estadoCivil,
    departamento,
    municipio,
    distrito,
    geoId,
    direccion,
    areaServicio,
    origen: prev?.origen || (input.vinculadoAtus ? 'ATUS_LEGACY' : 'SIAC'),
    activo: true,
    creadoEn: prev?.creadoEn || ahora,
    actualizadoEn: ahora,
    creadoPor: prev?.creadoPor || sesion.email,
    actualizadoPor: sesion.email,
  }

  const entrada = armarEntradaFichaAuditada({
    keyAtus,
    prevRaw,
    cambios: { ...payload },
    actor: { uid: sesion.uid, email: sesion.email },
    motivo: plan.accion === 'ninguna' ? '' : plan.motivo,
    ticketIdentidad: identidadCambia ? sesion.ticket : undefined,
  })

  await guardarFichaAuditada(entrada, {
    versionAt: ahora,
    espejo: {
      keyAtus,
      registrado: true,
      nombreCorto: nombreCortoAtus(nombres, apellidos),
      actualizadoEn: ahora,
      fuente: payload.origen === 'ATUS_LEGACY' ? 'SIAC_ATUS' : 'SIAC',
    },
  })

  invalidarBusquedaCiudadano(keyAtus)
  return payload
}

/** Ficha + versión + auditLog (+ espejo si se pide) en un solo lote. */
export async function guardarFichaAuditada(
  entrada: ReturnType<typeof armarEntradaFichaAuditada>,
  opciones: {
    versionAt: string
    espejo?: Record<string, unknown>
  }
): Promise<void> {
  const firestore = db()
  const keyAtus = String(entrada.audit.docId)
  const lote = writeBatch(firestore)
  lote.set(doc(firestore, COL, keyAtus), entrada.cuerpo)
  lote.set(doc(collection(firestore, COL, keyAtus, 'versiones')), {
    ...entrada.cuerpo,
    versionAt: opciones.versionAt,
    actorEmail: entrada.audit.actorEmail,
  })
  if (opciones.espejo) lote.set(doc(firestore, 'atusEspejo', keyAtus), opciones.espejo)
  lote.set(doc(firestore, 'auditLog', entrada.auditId), { ...entrada.audit, ts: serverTimestamp() })
  await lote.commit()
}

/** Lee la ficha tal como está guardada (para armar `antes` y conservar lo heredado). */
export async function leerFichaRaw(keyAtus: string): Promise<Record<string, unknown> | null> {
  const snap = await getDoc(doc(db(), COL, keyAtus))
  return snap.exists() ? (snap.data() as Record<string, unknown>) : null
}

export function sesionActorFicha(actor?: string | ActorFichaAtus) {
  return sesionActor(actor)
}

function sesionActor(actor?: string | ActorFichaAtus): { email: string; uid: string; ticket?: string } {
  const authUser = getFirebaseAuth().currentUser
  const emailExplicito = typeof actor === 'string' ? actor : actor?.email
  const uidExplicito = typeof actor === 'string' ? undefined : actor?.uid
  const ticket = typeof actor === 'string' ? undefined : actor?.ticket
  return {
    email: String(emailExplicito || authUser?.email || '')
      .trim()
      .toLowerCase(),
    uid: String(uidExplicito || authUser?.uid || '').trim(),
    ticket: ticket?.trim() || undefined,
  }
}
