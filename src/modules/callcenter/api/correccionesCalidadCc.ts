/**
 * Correcciones de calidad sobre gestiones que no son quejas. Colección `ccCorreccionesCalidad/G_{gestionId}`
 * (estado vigente) con `historial/{version}` inmutable: quién, cuándo y qué se corrigió.
 * Escriben ROOT, ADMIN, JEFE_CC y SUPERVISOR_CC (pedir, registrar, cancelar, reabrir) y el colaborador evaluado
 * (solo marcar como corregida la que se le pidió). Leen los mismos roles y el colaborador lo suyo.
 */
import { collection, doc, getDoc, getDocs, limit, query, where, writeBatch } from 'firebase/firestore'
import { getSiacFirestore } from '@/core'
import { fechaSvHoy } from './llamadasDiaCc'
import {
  armarAccionCorreccion,
  esAccionCorreccion,
  esCampoCorreccion,
  esEstadoCorreccion,
  idCorreccionCalidadCc,
  type CorreccionCalidad,
  type ContextoCorreccion,
  type EntradaCorreccion,
  type HistorialCorreccionCalidad,
} from '../lib/correccionesCalidadCc'

export const COL_CORRECCIONES_CALIDAD = 'ccCorreccionesCalidad'

function db() {
  return getSiacFirestore()
}

const texto = (v: unknown): string => (typeof v === 'string' ? v : '')

export function mapCorreccionCalidad(id: string, d: Record<string, unknown>): CorreccionCalidad | null {
  if (!esEstadoCorreccion(d.estado)) return null
  return {
    id,
    gestionId: texto(d.gestionId),
    monitoreoId: texto(d.monitoreoId),
    ticket: texto(d.ticket),
    fechaSv: texto(d.fechaSv),
    agenteEmail: texto(d.agenteEmail).toLowerCase(),
    estado: d.estado,
    campos: Array.isArray(d.campos) ? d.campos.filter(esCampoCorreccion) : [],
    detalle: texto(d.detalle),
    resolucion: texto(d.resolucion),
    comentario: texto(d.comentario),
    solicitadoFechaSv: texto(d.solicitadoFechaSv),
    fechaLimite: texto(d.fechaLimite),
    solicitadoPorEmail: texto(d.solicitadoPorEmail),
    solicitadoPorNombre: texto(d.solicitadoPorNombre),
    solicitadoEn: texto(d.solicitadoEn),
    corregidoPorEmail: texto(d.corregidoPorEmail),
    corregidoPorNombre: texto(d.corregidoPorNombre),
    corregidoEn: texto(d.corregidoEn),
    corregidoPorRol: d.corregidoPorRol === 'COLABORADOR' || d.corregidoPorRol === 'SUPERVISION' ? d.corregidoPorRol : '',
    actorEmail: texto(d.actorEmail),
    actorNombre: texto(d.actorNombre),
    actualizadoEn: texto(d.actualizadoEn),
    version: typeof d.version === 'number' ? d.version : 1,
  }
}

/** La corrección de una gestión (null si nunca se pidió). */
export async function leerCorreccionDeGestionCc(gestionId: string): Promise<CorreccionCalidad | null> {
  const id = idCorreccionCalidadCc(gestionId)
  const snap = await getDoc(doc(db(), COL_CORRECCIONES_CALIDAD, id))
  return snap.exists() ? mapCorreccionCalidad(snap.id, snap.data() as Record<string, unknown>) : null
}

/** Correcciones pedidas que siguen pendientes del colaborador (supervisión: todas). */
export async function listarCorreccionesAbiertasCc(max = 200): Promise<CorreccionCalidad[]> {
  const snap = await getDocs(
    query(collection(db(), COL_CORRECCIONES_CALIDAD), where('estado', '==', 'SOLICITADA'), limit(max))
  )
  return snap.docs.map((d) => mapCorreccionCalidad(d.id, d.data() as Record<string, unknown>)).filter((x): x is CorreccionCalidad => !!x)
}

/** Correcciones pedidas o registradas entre dos días SV (por el día de la solicitud). */
export async function listarCorreccionesRangoCc(desde: string, hasta: string, max = 300): Promise<CorreccionCalidad[]> {
  const snap = await getDocs(
    query(
      collection(db(), COL_CORRECCIONES_CALIDAD),
      where('solicitadoFechaSv', '>=', desde),
      where('solicitadoFechaSv', '<=', hasta),
      limit(max)
    )
  )
  return snap.docs.map((d) => mapCorreccionCalidad(d.id, d.data() as Record<string, unknown>)).filter((x): x is CorreccionCalidad => !!x)
}

/** Las correcciones que tiene pendientes un colaborador (sus Pendientes). */
export async function listarCorreccionesPendientesDeColaboradorCc(email: string): Promise<CorreccionCalidad[]> {
  const e = email.trim().toLowerCase()
  if (!e) return []
  const snap = await getDocs(
    query(
      collection(db(), COL_CORRECCIONES_CALIDAD),
      where('agenteEmail', '==', e),
      where('estado', '==', 'SOLICITADA'),
      limit(50)
    )
  )
  return snap.docs
    .map((d) => mapCorreccionCalidad(d.id, d.data() as Record<string, unknown>))
    .filter((x): x is CorreccionCalidad => !!x)
    .sort((a, b) => a.fechaLimite.localeCompare(b.fechaLimite))
}

/**
 * Historial de una corrección, el más reciente primero. El colaborador lo lee con su correo (las reglas
 * solo le dejan ver lo suyo); la supervisión lo lee completo.
 */
export async function listarHistorialCorreccionCc(
  gestionId: string,
  opts?: { comoColaboradorEmail?: string }
): Promise<HistorialCorreccionCalidad[]> {
  const id = idCorreccionCalidadCc(gestionId)
  const col = collection(db(), COL_CORRECCIONES_CALIDAD, id, 'historial')
  const e = opts?.comoColaboradorEmail?.trim().toLowerCase()
  const snap = await getDocs(e ? query(col, where('agenteEmail', '==', e)) : col)
  const out: HistorialCorreccionCalidad[] = []
  for (const d of snap.docs) {
    const data = d.data() as Record<string, unknown>
    const base = mapCorreccionCalidad(id, data)
    const ant = data.estadoAnterior
    if (!base || !esAccionCorreccion(data.accion)) continue
    out.push({ ...base, accion: data.accion, estadoAnterior: esEstadoCorreccion(ant) ? ant : '' })
  }
  return out.sort((a, b) => b.version - a.version)
}

/**
 * Aplica una acción (pedir, registrar, marcar corregida, cancelar o reabrir): actualiza el estado vigente y
 * agrega la entrada inmutable al historial en el mismo lote (las reglas exigen las dos). Relee el estado
 * vigente para no pisar un cambio que otra persona hizo mientras tanto.
 */
export async function registrarAccionCorreccionCc(args: {
  ctx: ContextoCorreccion
  entrada: EntradaCorreccion
  actorEmail: string
  actorNombre: string
}): Promise<CorreccionCalidad> {
  const id = idCorreccionCalidadCc(args.ctx.gestionId)
  const ref = doc(db(), COL_CORRECCIONES_CALIDAD, id)
  const snap = await getDoc(ref)
  const previa = snap.exists() ? mapCorreccionCalidad(snap.id, snap.data() as Record<string, unknown>) : null
  const { actual, historial } = armarAccionCorreccion({
    ctx: args.ctx,
    previa,
    entrada: args.entrada,
    actorEmail: args.actorEmail,
    actorNombre: args.actorNombre,
    ahoraIso: new Date().toISOString(),
    hoy: fechaSvHoy(),
  })
  // El id es el del documento: no se guarda como campo.
  const { id: _id, ...docActual } = actual
  const { id: _idH, ...docHist } = historial
  void _id
  void _idH
  const batch = writeBatch(db())
  batch.set(ref, docActual)
  batch.set(doc(db(), COL_CORRECCIONES_CALIDAD, id, 'historial', String(actual.version)), docHist)
  try {
    await batch.commit()
  } catch (e) {
    const m = e instanceof Error ? e.message : String(e)
    if (/permission|insufficient/i.test(m)) {
      throw new Error(
        'No se pudo guardar: la corrección cambió de estado, no tiene permiso para esta acción, la gestión no tiene evaluación de calidad o las reglas de Firestore aún no incluyen las correcciones de calidad.'
      )
    }
    throw e
  }
  return actual
}
