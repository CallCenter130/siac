/**
 * Transiciones F8.7: revisión, publicación (kbPublicado) y versiones.
 */
import {
  deleteDoc,
  doc,
  getDocs,
  query,
  setDoc,
  where,
  collection,
  type Firestore,
} from 'firebase/firestore'
import { getSiacFirestore, logAdminAction } from '@/core'
import {
  kbAprobacionDocId,
  kbVersionDocId,
  type KbAprobacion,
  type KbEstado,
  type KbFicha,
  type KbVersion,
} from '@/types/conocimiento'
import { upsertKbFichaIdentidad } from './kbFichas'
import { evaluarCompletitud } from '../lib/completitudKb'
import type { KbAccionWorkflow } from '../lib/workflowKb'

function db(): Firestore {
  return getSiacFirestore()
}

function nombreNorm(nombre: string): string {
  return nombre
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

function snapshotFicha(ficha: KbFicha): Record<string, unknown> {
  return {
    servicioId: ficha.servicioId,
    nombre: ficha.nombre,
    nombreCorto: ficha.nombreCorto,
    descripcion: ficha.descripcion,
    descripcionCiudadano: ficha.descripcionCiudadano,
    direccionId: ficha.direccionId,
    unidadResponsableId: ficha.unidadResponsableId,
    canales: ficha.canales,
    visibilidadDefault: ficha.visibilidadDefault,
    requisitos: ficha.requisitos,
    legal: ficha.legal,
    tiempoRespuesta: ficha.tiempoRespuesta,
    plazoLegal: ficha.plazoLegal,
    documentos: ficha.documentos,
    procesoTexto: ficha.procesoTexto,
    sistemas: ficha.sistemas,
    faq: ficha.faq,
    escalamiento: ficha.escalamiento,
    pendienteValidacion: ficha.pendienteValidacion,
    version: ficha.version,
  }
}

async function registrarAprobacion(input: {
  ficha: KbFicha
  deEstado: KbEstado
  aEstado: KbEstado
  comentario: string
  actorEmail: string
  ts: string
}): Promise<void> {
  const id = kbAprobacionDocId(input.ficha.servicioId, input.ts)
  await setDoc(doc(db(), 'kbAprobaciones', id), {
    servicioId: input.ficha.servicioId,
    direccionId: input.ficha.direccionId,
    version: input.ficha.version || 1,
    deEstado: input.deEstado,
    aEstado: input.aEstado,
    comentario: input.comentario.trim(),
    actorEmail: input.actorEmail,
    ts: input.ts,
  })
}

async function escribirPublicado(ficha: KbFicha, direccionNombre: string, actorEmail: string, ts: string) {
  const keywords = [
    ...ficha.keywords,
    ...nombreNorm(ficha.nombre).split(' ').filter((w) => w.length > 2),
  ]
  await setDoc(doc(db(), 'kbPublicado', ficha.servicioId), {
    servicioId: ficha.servicioId,
    nombre: ficha.nombre,
    nombreNorm: nombreNorm(ficha.nombre),
    keywords: [...new Set(keywords)],
    direccionId: ficha.direccionId,
    direccionNombre,
    resumen: (ficha.descripcionCiudadano || ficha.descripcion).trim(),
    version: ficha.version || 1,
    publicadoAt: ts,
    ficha: snapshotFicha(ficha),
  })
  await setDoc(doc(db(), 'kbVersiones', kbVersionDocId(ficha.servicioId, ficha.version || 1)), {
    servicioId: ficha.servicioId,
    version: ficha.version || 1,
    nombre: ficha.nombre,
    direccionId: ficha.direccionId,
    publicadoAt: ts,
    publicadoBy: actorEmail,
    snapshot: snapshotFicha(ficha),
  })
}

export async function ejecutarAccionKb(input: {
  ficha: KbFicha
  accion: KbAccionWorkflow
  actorEmail?: string
  comentario?: string
  direccionNombre?: string
}): Promise<KbFicha> {
  const email = (input.actorEmail || '').trim().toLowerCase()
  const ts = new Date().toISOString()
  const de = input.ficha.estado
  const comentario = (input.comentario || '').trim()
  let next: KbFicha = { ...input.ficha }

  if (input.accion === 'ENVIAR_REVISION') {
    const c = evaluarCompletitud(input.ficha)
    if (!c.listaParaRevision) {
      throw new Error(
        `Faltan datos obligatorios para revisión: ${c.items
          .filter((i) => i.nivel === 'obligatorio' && !i.ok)
          .map((i) => i.label)
          .join('; ')}`
      )
    }
    next = { ...next, estado: 'EN_REVISION' }
  } else if (input.accion === 'OBSERVAR') {
    if (!comentario) throw new Error('Indicá qué hay que corregir.')
    next = {
      ...next,
      estado: 'OBSERVADO',
      notasInternas: comentario,
    }
  } else if (input.accion === 'APROBAR') {
    next = { ...next, estado: 'APROBADO' }
  } else if (input.accion === 'PUBLICAR') {
    const c = evaluarCompletitud(input.ficha)
    if (!c.listaParaPublicar) {
      throw new Error('La ficha no está completa para publicar al agente.')
    }
    next = { ...next, estado: 'VIGENTE' }
    await upsertKbFichaIdentidad(next, email, false)
    await escribirPublicado(next, input.direccionNombre || next.direccionId, email, ts)
    await registrarAprobacion({
      ficha: next,
      deEstado: de,
      aEstado: next.estado,
      comentario,
      actorEmail: email,
      ts,
    })
    if (email) {
      void logAdminAction({
        actorEmail: email,
        modulo: 'conocimiento',
        accion: 'publicar',
        entidad: 'kbFicha',
        entidadId: next.servicioId,
        detalle: `${de} → ${next.estado}`,
      })
    }
    return next
  } else if (input.accion === 'OBSOLETAR') {
    next = { ...next, estado: 'OBSOLETO' }
    await deleteDoc(doc(db(), 'kbPublicado', next.servicioId)).catch(() => undefined)
  } else if (input.accion === 'NUEVA_VERSION') {
    next = {
      ...next,
      estado: 'BORRADOR',
      version: (next.version || 1) + 1,
      pendienteValidacion: true,
    }
  } else {
    throw new Error('Acción de workflow no reconocida')
  }

  await upsertKbFichaIdentidad(next, email, false)
  await registrarAprobacion({
    ficha: next,
    deEstado: de,
    aEstado: next.estado,
    comentario,
    actorEmail: email,
    ts,
  })
  if (email) {
    void logAdminAction({
      actorEmail: email,
      modulo: 'conocimiento',
      accion: 'actualizar',
      entidad: 'kbFicha',
      entidadId: next.servicioId,
      detalle: `${de} → ${next.estado}`,
    })
  }
  return next
}

export async function fetchKbVersiones(servicioId: string): Promise<KbVersion[]> {
  const id = servicioId.trim()
  if (!id) return []
  const q = query(collection(db(), 'kbVersiones'), where('servicioId', '==', id))
  const snap = await getDocs(q)
  return snap.docs
    .map((d) => {
      const data = d.data() as Record<string, unknown>
      return {
        servicioId: String(data.servicioId || id),
        version: typeof data.version === 'number' ? data.version : 0,
        nombre: String(data.nombre || ''),
        direccionId: String(data.direccionId || ''),
        publicadoAt: String(data.publicadoAt || ''),
        publicadoBy: String(data.publicadoBy || ''),
        snapshot: (data.snapshot && typeof data.snapshot === 'object'
          ? (data.snapshot as Record<string, unknown>)
          : {}) as Record<string, unknown>,
      } satisfies KbVersion
    })
    .sort((a, b) => b.version - a.version)
}

export async function fetchKbAprobaciones(servicioId: string): Promise<KbAprobacion[]> {
  const id = servicioId.trim()
  if (!id) return []
  const q = query(collection(db(), 'kbAprobaciones'), where('servicioId', '==', id))
  const snap = await getDocs(q)
  return snap.docs
    .map((d) => {
      const data = d.data() as Record<string, unknown>
      return {
        servicioId: String(data.servicioId || id),
        direccionId: String(data.direccionId || ''),
        version: typeof data.version === 'number' ? data.version : 0,
        deEstado: String(data.deEstado || '') as KbAprobacion['deEstado'],
        aEstado: String(data.aEstado || '') as KbAprobacion['aEstado'],
        comentario: String(data.comentario || ''),
        actorEmail: String(data.actorEmail || ''),
        ts: String(data.ts || ''),
      } satisfies KbAprobacion
    })
    .sort((a, b) => b.ts.localeCompare(a.ts))
}
