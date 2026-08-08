/**
 * Bitácora de visitas / gestiones ATUS-SIAC
 */

import { addDoc, collection, doc, getDocs, limit, orderBy, query, setDoc, where } from 'firebase/firestore'
import { getSiacFirestore } from '@/core'
import {
  fetchCaso,
  casoIdDesdeTurno,
  nuevoCasoId,
  payloadCasoNuevo,
  serializarCaso,
  vincularGestionACaso,
} from '@/modules/casos'

const COL = 'gestiones'

function db() {
  return getSiacFirestore()
}

/** Trámites de bitácora pura: comentario obligatorio. */
export const TRAMITES_COMENTARIO_OBLIGATORIO = new Set([
  'CORRESPONDENCIA',
  'V_PERS',
  'V_COLAB',
  'PROVEEDORES',
  'CFL',
])

export function comentarioObligatorio(tramiteCod: string): boolean {
  return TRAMITES_COMENTARIO_OBLIGATORIO.has(String(tramiteCod || '').toUpperCase())
}

export type GestionAtusInput = {
  keyAtus: string
  tramiteCod: string
  tramiteNombre: string
  valorExtra?: string
  oficinaCod?: string
  oficinaNombre?: string
  unidadId?: string
  proviene?: string
  telefonoContacto?: string
  emailContacto?: string
  comentario?: string
  tipoAudienciaCod?: string
  tipoAudienciaNombre?: string
  fechaDocumento?: string
  referenciaDocumento?: string
  remitente?: string
  destinatario?: string
  asunto?: string
  tipoCorrespondenciaCod?: string
  tipoCorrespondenciaNombre?: string
  turnoId?: string
  /** Si viene de un turno con caso; si no, se abre caso ATUS. */
  casoId?: string
  sedeId?: string
  agenteEmail: string
}

export type GestionAtusDoc = GestionAtusInput & {
  gestionId: string
  registradoEn: string
  /** Presente en gestiones CallCenter (F2.2); ausente o ATUS en bitácora presencial. */
  origen?: 'ATUS' | 'CALLCENTER'
  canal?: string
  estado?: string
  comentarioUsuario?: string
}

export async function registrarGestion(input: GestionAtusInput): Promise<GestionAtusDoc> {
  const tramiteCod = input.tramiteCod.trim().toUpperCase()
  if (!input.keyAtus?.trim()) throw new Error('Falta KEY_ATUS')
  if (!tramiteCod) throw new Error('Falta trámite')
  if (!input.agenteEmail?.trim()) throw new Error('Falta agente')

  const comentario = (input.comentario || '').trim()
  if (comentarioObligatorio(tramiteCod) && !comentario) {
    throw new Error('El comentario es obligatorio para este trámite')
  }

  const valorExtra = (input.valorExtra || '').toUpperCase()
  if (valorExtra === 'AUDIENCIA' && !input.tipoAudienciaCod?.trim()) {
    throw new Error('Seleccione tipo de audiencia')
  }
  if (valorExtra === 'CORRESPONDENCIA') {
    if (!input.remitente?.trim() || !input.destinatario?.trim() || !input.asunto?.trim()) {
      throw new Error('Complete remitente, destinatario y asunto de correspondencia')
    }
    if (!input.tipoCorrespondenciaCod?.trim()) {
      throw new Error('Seleccione tipo de correspondencia')
    }
  }
  if (!input.oficinaCod?.trim() && !input.oficinaNombre?.trim()) {
    throw new Error('Seleccione oficina / dirección')
  }

  const ahora = new Date().toISOString()
  const turnoId = input.turnoId?.trim() || undefined
  let casoId = input.casoId?.trim() || undefined
  if (!casoId && turnoId) casoId = casoIdDesdeTurno(turnoId)
  if (!casoId) casoId = nuevoCasoId('ATUS')

  const payload = {
    keyAtus: input.keyAtus.trim().toUpperCase(),
    tramiteCod,
    tramiteNombre: input.tramiteNombre.trim(),
    valorExtra: valorExtra || null,
    oficinaCod: input.oficinaCod?.trim().toUpperCase() || null,
    oficinaNombre: input.oficinaNombre?.trim() || null,
    unidadId: input.unidadId?.trim() || null,
    proviene: input.proviene?.trim().toUpperCase() || null,
    telefonoContacto: input.telefonoContacto?.trim() || null,
    emailContacto: input.emailContacto?.trim().toLowerCase() || null,
    comentario: comentario || null,
    tipoAudienciaCod: input.tipoAudienciaCod?.trim().toUpperCase() || null,
    tipoAudienciaNombre: input.tipoAudienciaNombre?.trim() || null,
    fechaDocumento: input.fechaDocumento?.trim() || null,
    referenciaDocumento: input.referenciaDocumento?.trim() || null,
    remitente: input.remitente?.trim().toUpperCase() || null,
    destinatario: input.destinatario?.trim().toUpperCase() || null,
    asunto: input.asunto?.trim().toUpperCase() || null,
    tipoCorrespondenciaCod: input.tipoCorrespondenciaCod?.trim().toUpperCase() || null,
    tipoCorrespondenciaNombre: input.tipoCorrespondenciaNombre?.trim() || null,
    turnoId: turnoId || null,
    casoId,
    sedeId: input.sedeId || null,
    agenteEmail: input.agenteEmail.trim().toLowerCase(),
    registradoEn: ahora,
  }

  const ref = await addDoc(collection(db(), COL), payload)

  try {
    const existente = await fetchCaso(casoId)
    if (existente) {
      await vincularGestionACaso(casoId, ref.id)
    } else {
      const caso = payloadCasoNuevo({
        casoId,
        canalApertura: 'ATUS',
        keyAtus: input.keyAtus,
        sedeId: input.sedeId,
        turnoId,
        gestionId: ref.id,
        abiertoAt: ahora,
      })
      await setDoc(doc(db(), 'casos', caso.casoId), serializarCaso(caso))
    }
  } catch {
    // La gestión ya quedó; el vínculo al caso se puede reparar después.
  }

  return { ...input, casoId, gestionId: ref.id, registradoEn: ahora }
}

export async function fetchGestionesByKey(
  keyAtus: string,
  max = 20
): Promise<GestionAtusDoc[]> {
  const id = keyAtus.trim().toUpperCase()
  if (!id) return []
  const q = query(
    collection(db(), COL),
    where('keyAtus', '==', id),
    orderBy('registradoEn', 'desc'),
    limit(max)
  )
  const snap = await getDocs(q)
  return snap.docs.map((d) => {
    const data = d.data()
    return {
      gestionId: d.id,
      keyAtus: String(data.keyAtus || ''),
      tramiteCod: String(data.tramiteCod || ''),
      tramiteNombre: String(data.tramiteNombre || ''),
      valorExtra: data.valorExtra ? String(data.valorExtra) : undefined,
      oficinaCod: data.oficinaCod ? String(data.oficinaCod) : undefined,
      oficinaNombre: data.oficinaNombre ? String(data.oficinaNombre) : undefined,
      unidadId: data.unidadId ? String(data.unidadId) : undefined,
      proviene: data.proviene ? String(data.proviene) : undefined,
      telefonoContacto: data.telefonoContacto ? String(data.telefonoContacto) : undefined,
      emailContacto: data.emailContacto ? String(data.emailContacto) : undefined,
      comentario: data.comentario ? String(data.comentario) : undefined,
      tipoAudienciaCod: data.tipoAudienciaCod ? String(data.tipoAudienciaCod) : undefined,
      tipoAudienciaNombre: data.tipoAudienciaNombre ? String(data.tipoAudienciaNombre) : undefined,
      fechaDocumento: data.fechaDocumento ? String(data.fechaDocumento) : undefined,
      referenciaDocumento: data.referenciaDocumento
        ? String(data.referenciaDocumento)
        : undefined,
      remitente: data.remitente ? String(data.remitente) : undefined,
      destinatario: data.destinatario ? String(data.destinatario) : undefined,
      asunto: data.asunto ? String(data.asunto) : undefined,
      tipoCorrespondenciaCod: data.tipoCorrespondenciaCod
        ? String(data.tipoCorrespondenciaCod)
        : undefined,
      tipoCorrespondenciaNombre: data.tipoCorrespondenciaNombre
        ? String(data.tipoCorrespondenciaNombre)
        : undefined,
      turnoId: data.turnoId ? String(data.turnoId) : undefined,
      casoId: data.casoId ? String(data.casoId) : undefined,
      sedeId: data.sedeId ? String(data.sedeId) : undefined,
      agenteEmail: String(data.agenteEmail || ''),
      registradoEn: String(data.registradoEn || ''),
      origen:
        data.origen === 'CALLCENTER' || data.origen === 'ATUS'
          ? data.origen
          : undefined,
      canal: data.canal ? String(data.canal) : undefined,
      estado: data.estado ? String(data.estado) : undefined,
      comentarioUsuario: data.comentarioUsuario
        ? String(data.comentarioUsuario)
        : undefined,
    }
  })
}
