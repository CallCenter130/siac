/** Lectura y escritura de `ccAlertasQuitadasSup` (alertas quitadas por la jefatura). */
import { collection, doc, getDocs, query, setDoc, where } from 'firebase/firestore'
import { getSiacFirestore } from '@/core'
import {
  COL_ALERTAS_QUITADAS_SUP,
  idAlertaQuitadaSup,
  type AlertaQuitadaSup,
  type MotivoQuitarAlertaSup,
  type TipoAlertaQuitadaSup,
} from '../lib/alertasQuitadasSupCc'

function mapear(x: Record<string, unknown>): AlertaQuitadaSup {
  return {
    fecha: String(x.fecha || ''),
    tareaId: String(x.tareaId || ''),
    supervisorEmail: String(x.supervisorEmail || '').toLowerCase(),
    tipo: (x.tipo === 'periodo' ? 'periodo' : 'tarea') as TipoAlertaQuitadaSup,
    motivo: String(x.motivo || 'otro') as MotivoQuitarAlertaSup,
    comentario: String(x.comentario || ''),
    quitadaPorEmail: String(x.quitadaPorEmail || '').toLowerCase(),
    quitadaEn: String(x.quitadaEn || ''),
    activa: x.activa === true,
  }
}

/** Alertas quitadas en un rango de fechas (jefatura: todas; supervisor: solo las suyas por reglas). */
export async function listarAlertasQuitadasSup(desde: string, hasta: string): Promise<AlertaQuitadaSup[]> {
  const snap = await getDocs(
    query(collection(getSiacFirestore(), COL_ALERTAS_QUITADAS_SUP), where('fecha', '>=', desde), where('fecha', '<=', hasta))
  )
  return snap.docs.map((d) => mapear(d.data() as Record<string, unknown>))
}

/** Solo las alertas quitadas que corresponden a un supervisor (las reglas solo le dejan leer las suyas). Sin índice compuesto: se filtra la fecha en memoria. */
export async function listarAlertasQuitadasDeSupervisorSup(
  desde: string,
  hasta: string,
  supervisorEmail: string
): Promise<AlertaQuitadaSup[]> {
  const snap = await getDocs(
    query(
      collection(getSiacFirestore(), COL_ALERTAS_QUITADAS_SUP),
      where('supervisorEmail', '==', supervisorEmail.trim().toLowerCase())
    )
  )
  return snap.docs
    .map((d) => mapear(d.data() as Record<string, unknown>))
    .filter((a) => a.fecha >= desde && a.fecha <= hasta)
}

export async function guardarAlertaQuitadaSup(input: {
  fecha: string
  tareaId: string
  supervisorEmail: string
  tipo: TipoAlertaQuitadaSup
  motivo: MotivoQuitarAlertaSup
  comentario: string
  quitadaPorEmail: string
  activa: boolean
}): Promise<AlertaQuitadaSup> {
  const row: AlertaQuitadaSup = {
    fecha: input.fecha,
    tareaId: input.tareaId,
    supervisorEmail: input.supervisorEmail.trim().toLowerCase(),
    tipo: input.tipo,
    motivo: input.motivo,
    comentario: input.comentario.trim().slice(0, 500),
    quitadaPorEmail: input.quitadaPorEmail.trim().toLowerCase(),
    quitadaEn: new Date().toISOString(),
    activa: input.activa,
  }
  const ref = doc(getSiacFirestore(), COL_ALERTAS_QUITADAS_SUP, idAlertaQuitadaSup(row.fecha, row.tareaId, row.supervisorEmail))
  await setDoc(ref, row)
  return row
}
