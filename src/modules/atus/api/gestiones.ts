/**
 * Bitácora de visitas / gestiones ATUS-SIAC
 */

import { collection, doc, getDoc, getDocs, limit, orderBy, query, runTransaction, setDoc, where } from 'firebase/firestore'
import { getSiacFirestore } from '@/core'
import {
  fetchCaso,
  casoIdDesdeTurno,
  nuevoCasoId,
  payloadCasoNuevo,
  serializarCaso,
  vincularGestionACaso,
} from '@/modules/casos'

import { comentarioObligatorio } from '../lib/validacionGestion'
import { invalidarHistorialSiac } from '../lib/cacheHistorialSiac'
import { esFalloReglasPadron } from '../lib/busquedaPadron'
import {
  MENSAJE_GESTION_YA_REGISTRADA,
  contenidoGestionCanonico,
  gestionIdDeterminista,
} from '../lib/idGestion'

export { TRAMITES_COMENTARIO_OBLIGATORIO, comentarioObligatorio } from '../lib/validacionGestion'

const COL = 'gestiones'

function db() {
  return getSiacFirestore()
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
  /** ROWID del ATUS legado si la gestión fue importada desde la hoja `Gestion`. */
  legacyRowId?: string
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

  const instante = new Date()
  const ahora = instante.toISOString()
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

  const gestionId = gestionIdDeterminista({
    keyAtus: payload.keyAtus,
    turnoId,
    ahora: instante,
    contenido: contenidoGestionCanonico({
      keyAtus: payload.keyAtus,
      tramiteCod,
      tramiteNombre: payload.tramiteNombre,
      valorExtra,
      oficinaCod: payload.oficinaCod || '',
      oficinaNombre: payload.oficinaNombre || '',
      proviene: payload.proviene || '',
      comentario,
      tipoAudienciaCod: payload.tipoAudienciaCod || '',
      fechaDocumento: payload.fechaDocumento || '',
      referenciaDocumento: payload.referenciaDocumento || '',
      remitente: payload.remitente || '',
      destinatario: payload.destinatario || '',
      asunto: payload.asunto || '',
      tipoCorrespondenciaCod: payload.tipoCorrespondenciaCod || '',
      turnoId: turnoId || '',
      sedeId: payload.sedeId || '',
      agenteEmail: payload.agenteEmail,
    }),
  })

  const ref = doc(db(), COL, gestionId)
  try {
    await runTransaction(db(), async (tx) => {
      const previo = await tx.get(ref)
      if (previo.exists()) throw new Error(MENSAJE_GESTION_YA_REGISTRADA)
      tx.set(ref, { ...payload, gestionId })
    })
  } catch (err: unknown) {
    if (err instanceof Error && err.message === MENSAJE_GESTION_YA_REGISTRADA) throw err
    if (esFalloReglasPadron(err)) {
      const snap = await getDoc(ref).catch(() => null)
      if (snap?.exists()) throw new Error(MENSAJE_GESTION_YA_REGISTRADA)
    }
    throw err
  }

  try {
    const existente = await fetchCaso(casoId)
    if (existente) {
      await vincularGestionACaso(casoId, gestionId)
    } else {
      const caso = payloadCasoNuevo({
        casoId,
        canalApertura: 'ATUS',
        keyAtus: input.keyAtus,
        sedeId: input.sedeId,
        turnoId,
        gestionId,
        abiertoAt: ahora,
      })
      await setDoc(doc(db(), 'casos', caso.casoId), serializarCaso(caso))
    }
  } catch {
    // La gestión ya quedó; el vínculo al caso se puede reparar después.
  }

  invalidarHistorialSiac(payload.keyAtus)
  return { ...input, casoId, gestionId, registradoEn: ahora }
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
      legacyRowId: data.legacyRowId ? String(data.legacyRowId) : undefined,
    }
  })
}
