/**
 * Revisión de quejas (control de calidad). Colección `ccQuejasRevision/{gestionId}` (estado vigente) con
 * `historial/{version}` inmutable: quién, cuándo, qué decidió y con qué comentario.
 * Escriben ROOT, ADMIN, JEFE_CC y SUPERVISOR_CC (según la acción); leen los mismos roles.
 */
import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  where,
  writeBatch,
} from 'firebase/firestore'
import { getSiacFirestore } from '@/core'
import {
  armarDecisionRevisionQueja,
  esEstadoRevisionQueja,
  esResultadoMonitoreoQueja,
  validarDecisionQueja,
  type AccionRevisionQueja,
  type ContextoQuejaRevisada,
  type EntradaDecisionQueja,
  type HistorialRevisionQueja,
  type RevisionQueja,
} from '../lib/quejasRevisionCc'

export const COL_QUEJAS_REVISION = 'ccQuejasRevision'

function db() {
  return getSiacFirestore()
}

function texto(v: unknown): string {
  return typeof v === 'string' ? v : ''
}

export function mapRevisionQueja(id: string, d: Record<string, unknown>): RevisionQueja | null {
  if (!esEstadoRevisionQueja(d.estado)) return null
  return {
    gestionId: texto(d.gestionId) || id,
    fechaSv: texto(d.fechaSv),
    ticket: texto(d.ticket),
    agenteEmail: texto(d.agenteEmail),
    estado: d.estado,
    comentario: texto(d.comentario),
    resultado: esResultadoMonitoreoQueja(d.resultado) ? d.resultado : '',
    observacionMonitoreo: texto(d.observacionMonitoreo),
    revisadoPorEmail: texto(d.revisadoPorEmail),
    revisadoPorNombre: texto(d.revisadoPorNombre),
    revisadoEn: texto(d.revisadoEn),
    version: typeof d.version === 'number' ? d.version : 1,
    enviadoMonitoreoPorEmail: texto(d.enviadoMonitoreoPorEmail),
    enviadoMonitoreoPorNombre: texto(d.enviadoMonitoreoPorNombre),
    correccionDireccion: typeof d.correccionDireccion === 'string' ? d.correccionDireccion : null,
    correccionSede: typeof d.correccionSede === 'string' ? d.correccionSede : null,
    correccionMotivos: Array.isArray(d.correccionMotivos) ? d.correccionMotivos.map((m) => String(m || '')) : null,
    monitoreoId: texto(d.monitoreoId),
    monitoreoFolio: texto(d.monitoreoFolio),
    monitoreoScore: typeof d.monitoreoScore === 'number' ? d.monitoreoScore : null,
    monitoreoClasificacion: texto(d.monitoreoClasificacion),
  }
}

/** Revisiones de las quejas de un rango de fechas (por `fechaSv` de la gestión). Clave: gestionId. */
export async function listarRevisionesQuejasRango(
  desde: string,
  hasta: string
): Promise<Record<string, RevisionQueja>> {
  const q = query(
    collection(db(), COL_QUEJAS_REVISION),
    where('fechaSv', '>=', desde),
    where('fechaSv', '<=', hasta)
  )
  const snap = await getDocs(q)
  const out: Record<string, RevisionQueja> = {}
  for (const d of snap.docs) {
    const r = mapRevisionQueja(d.id, d.data() as Record<string, unknown>)
    if (r) out[r.gestionId] = r
  }
  return out
}

/** Historial completo de una queja (más reciente primero). */
export async function listarHistorialRevisionQueja(
  gestionId: string
): Promise<HistorialRevisionQueja[]> {
  const snap = await getDocs(collection(db(), COL_QUEJAS_REVISION, gestionId, 'historial'))
  const out: HistorialRevisionQueja[] = []
  for (const d of snap.docs) {
    const data = d.data() as Record<string, unknown>
    const base = mapRevisionQueja(gestionId, data)
    const accion = texto(data.accion) as AccionRevisionQueja
    const ant = data.estadoAnterior
    const cambios = Array.isArray(data.cambiosDatos)
      ? (data.cambiosDatos as Array<Record<string, unknown>>)
          .filter((c) => c && ['direccion', 'sede', 'motivos'].includes(String(c.campo)))
          .map((c) => ({
            campo: String(c.campo) as 'direccion' | 'sede' | 'motivos',
            antes: texto(c.antes),
            despues: texto(c.despues),
          }))
      : []
    if (!base || !accion || !esEstadoRevisionQueja(ant)) continue
    out.push({ ...base, accion, estadoAnterior: ant, cambiosDatos: cambios })
  }
  return out.sort((a, b) => b.version - a.version)
}

/**
 * Registra una decisión: actualiza el estado vigente y agrega la entrada inmutable al historial en el
 * mismo lote (las reglas exigen que existan las dos). Relee el estado vigente para no pisar una
 * decisión que otra persona tomó mientras tanto.
 */
export async function registrarDecisionQuejaCc(args: {
  queja: ContextoQuejaRevisada
  entrada: EntradaDecisionQueja
  actorEmail: string
  actorNombre: string
}): Promise<RevisionQueja> {
  const err = validarDecisionQueja(args.entrada)
  if (err) throw new Error(err)
  const ref = doc(db(), COL_QUEJAS_REVISION, args.queja.gestionId)
  const snap = await getDoc(ref)
  const previa = snap.exists() ? mapRevisionQueja(snap.id, snap.data() as Record<string, unknown>) : null
  const { actual, historial } = armarDecisionRevisionQueja({
    queja: args.queja,
    previa,
    entrada: args.entrada,
    actorEmail: args.actorEmail,
    actorNombre: args.actorNombre,
    ahoraIso: new Date().toISOString(),
  })
  const batch = writeBatch(db())
  batch.set(ref, actual)
  batch.set(doc(db(), COL_QUEJAS_REVISION, args.queja.gestionId, 'historial', String(actual.version)), historial)
  try {
    await batch.commit()
  } catch (e) {
    const m = e instanceof Error ? e.message : String(e)
    if (/permission|insufficient/i.test(m)) {
      throw new Error(
        'No se pudo guardar: la queja cambió de estado, no tiene permiso para esta acción o las reglas de Firestore aún no incluyen la revisión de quejas.'
      )
    }
    throw e
  }
  return actual
}
