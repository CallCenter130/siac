/**
 * Gestiones CallCenter en Firestore (F2.2).
 * Misma colección `gestiones` que ATUS; discriminador `origen: 'CALLCENTER'`.
 */

import {
  addDoc,
  collection,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore'
import { getSiacFirestore } from '@/core'
import {
  fetchCaso,
  nuevoCasoId,
  payloadCasoNuevo,
  serializarCaso,
  vincularGestionACaso,
} from '@/modules/casos'
import type { CcEstado, CcPrioridad } from '../lib/catalogosCc'

const COL = 'gestiones'

function db() {
  return getSiacFirestore()
}

/** Sección por tipo de servicio (CRM `seccionServicio` / `datosExtra`). */
export type SeccionServicioCc = {
  tipo: string
  tramites?: string[]
  tipoLlamada?: string
  centroRecreacion?: string
  solicitaInfo?: boolean
  alcaldia?: string
  puesto?: string
  anios?: string
  meses?: string
  regimen?: string
  quejas?: {
    sede?: string
    direccion?: string
    area?: string
    funcionario?: string
  }
  detalle?: string
  [key: string]: unknown
}

export type DatosEmpresaCc = {
  nombre?: string
  direccion?: string
  personeria?: string
  comercial?: string
  sector?: string
  clasificacion?: string
  lugarDenuncia?: string
  quejaOficina?: string
  quejaArea?: string
  [key: string]: unknown
}

export type DatosExtraCc = {
  seccionServicio?: SeccionServicioCc
  anonimo?: boolean
  tipoContacto?: string
  lugarContacto?: string
  /** Distrito de donde llama (F2.2c). */
  distrito?: string
  origenCaptura?: string
  [key: string]: unknown
}

export type GestionCcInput = {
  keyAtus: string
  canal: string
  subcanal?: string
  tipoServicio: string
  servicios?: string
  institucion?: string
  direccion?: string
  comentarioUsuario: string
  respuestaColaborador: string
  telefonoLlamada?: string
  callId?: string
  emailThreadId?: string
  estado?: CcEstado | string
  prioridad?: CcPrioridad | string
  sedeId?: string
  casoId?: string
  agenteEmail: string
  datosEmpresa?: DatosEmpresaCc | null
  datosExtra?: DatosExtraCc | null
}

export type GestionCcDoc = GestionCcInput & {
  gestionId: string
  origen: 'CALLCENTER'
  registradoEn: string
  actualizadoEn?: string
}

export async function registrarGestionCc(input: GestionCcInput): Promise<GestionCcDoc> {
  const keyAtus = input.keyAtus.trim().toUpperCase()
  const canal = input.canal.trim().toUpperCase()
  const tipoServicio = input.tipoServicio.trim().toUpperCase()
  const comentarioUsuario = input.comentarioUsuario.trim()
  const respuestaColaborador = input.respuestaColaborador.trim()
  const agenteEmail = input.agenteEmail.trim().toLowerCase()

  if (!keyAtus) throw new Error('Falta KEY_ATUS')
  if (!canal) throw new Error('Falta canal')
  if (!tipoServicio) throw new Error('Falta tipo de servicio')
  if (!comentarioUsuario) throw new Error('Falta comentario del usuario')
  if (!respuestaColaborador) throw new Error('Falta respuesta del colaborador')
  if (!agenteEmail) throw new Error('Falta agente')

  let estado = String(input.estado || 'ABIERTA').toUpperCase()
  let prioridad = String(input.prioridad || 'NORMAL').toUpperCase()
  if (estado === 'DERIVADA_PRESENCIAL') prioridad = 'URGENTE'

  const ahora = new Date().toISOString()
  let casoId = input.casoId?.trim() || nuevoCasoId('CC')

  const payload = {
    origen: 'CALLCENTER',
    keyAtus,
    // Compat timeline / HIST ATUS: tipoServicio ≈ trámite
    tramiteCod: tipoServicio,
    tramiteNombre: tipoServicio,
    canal,
    subcanal: input.subcanal?.trim() || null,
    tipoServicio,
    servicios: input.servicios?.trim() || null,
    institucion: (input.institucion || 'MTPS').trim().toUpperCase(),
    direccion: input.direccion?.trim() || null,
    comentarioUsuario,
    respuestaColaborador,
    telefonoLlamada: input.telefonoLlamada?.trim() || null,
    callId: input.callId?.trim() || null,
    emailThreadId: input.emailThreadId?.trim() || null,
    estado,
    prioridad,
    casoId,
    sedeId: input.sedeId || null,
    agenteEmail,
    datosEmpresa: input.datosEmpresa && Object.keys(input.datosEmpresa).length
      ? input.datosEmpresa
      : null,
    datosExtra: input.datosExtra && Object.keys(input.datosExtra).length
      ? input.datosExtra
      : null,
    registradoEn: ahora,
    actualizadoEn: ahora,
  }

  const ref = await addDoc(collection(db(), COL), payload)

  try {
    const existente = await fetchCaso(casoId)
    if (existente) {
      await vincularGestionACaso(casoId, ref.id)
    } else {
      const caso = payloadCasoNuevo({
        casoId,
        canalApertura: 'CALLCENTER',
        keyAtus,
        sedeId: input.sedeId,
        gestionId: ref.id,
        abiertoAt: ahora,
      })
      await setDoc(doc(db(), 'casos', caso.casoId), serializarCaso(caso))
    }
  } catch {
    // Gestión ya quedó; vínculo caso reparable después.
  }

  return {
    ...input,
    keyAtus,
    canal,
    tipoServicio,
    comentarioUsuario,
    respuestaColaborador,
    estado,
    prioridad,
    casoId,
    agenteEmail,
    gestionId: ref.id,
    origen: 'CALLCENTER',
    registradoEn: ahora,
    actualizadoEn: ahora,
  }
}

export async function actualizarEstadoGestionCc(
  gestionId: string,
  estado: string,
  agenteEmail: string
): Promise<void> {
  const est = estado.trim().toUpperCase()
  if (!gestionId || !est) throw new Error('Falta gestión o estado')
  await updateDoc(doc(db(), COL, gestionId), {
    estado: est,
    ...(est === 'DERIVADA_PRESENCIAL' ? { prioridad: 'URGENTE' } : {}),
    actualizadoEn: new Date().toISOString(),
    actualizadoPor: agenteEmail.trim().toLowerCase(),
  })
}

/** Gestiones CC del agente (más recientes primero). */
export async function fetchGestionesCcAgente(
  agenteEmail: string,
  max = 40
): Promise<GestionCcDoc[]> {
  const email = agenteEmail.trim().toLowerCase()
  if (!email) return []
  const q = query(
    collection(db(), COL),
    where('origen', '==', 'CALLCENTER'),
    where('agenteEmail', '==', email),
    orderBy('registradoEn', 'desc'),
    limit(max)
  )
  const snap = await getDocs(q)
  return snap.docs.map((d) => mapGestionCc(d.id, d.data() as Record<string, unknown>))
}

/** Historial CC de un ciudadano (columna derecha del escritorio). */
export async function fetchGestionesCcPorKey(
  keyAtus: string,
  max = 25
): Promise<GestionCcDoc[]> {
  const key = keyAtus.trim().toUpperCase()
  if (!key) return []
  const q = query(
    collection(db(), COL),
    where('origen', '==', 'CALLCENTER'),
    where('keyAtus', '==', key),
    orderBy('registradoEn', 'desc'),
    limit(max)
  )
  const snap = await getDocs(q)
  return snap.docs.map((d) => mapGestionCc(d.id, d.data() as Record<string, unknown>))
}

function mapGestionCc(id: string, data: Record<string, unknown>): GestionCcDoc {
  return {
    gestionId: id,
    origen: 'CALLCENTER',
    keyAtus: String(data.keyAtus || ''),
    canal: String(data.canal || ''),
    subcanal: data.subcanal ? String(data.subcanal) : undefined,
    tipoServicio: String(data.tipoServicio || data.tramiteCod || ''),
    servicios: data.servicios ? String(data.servicios) : undefined,
    institucion: data.institucion ? String(data.institucion) : undefined,
    direccion: data.direccion ? String(data.direccion) : undefined,
    comentarioUsuario: String(data.comentarioUsuario || ''),
    respuestaColaborador: String(data.respuestaColaborador || ''),
    telefonoLlamada: data.telefonoLlamada ? String(data.telefonoLlamada) : undefined,
    callId: data.callId ? String(data.callId) : undefined,
    emailThreadId: data.emailThreadId ? String(data.emailThreadId) : undefined,
    estado: String(data.estado || ''),
    prioridad: data.prioridad ? String(data.prioridad) : undefined,
    casoId: data.casoId ? String(data.casoId) : undefined,
    sedeId: data.sedeId ? String(data.sedeId) : undefined,
    agenteEmail: String(data.agenteEmail || ''),
    datosEmpresa: (data.datosEmpresa as DatosEmpresaCc) || undefined,
    datosExtra: (data.datosExtra as DatosExtraCc) || undefined,
    registradoEn: String(data.registradoEn || ''),
    actualizadoEn: data.actualizadoEn ? String(data.actualizadoEn) : undefined,
  }
}
