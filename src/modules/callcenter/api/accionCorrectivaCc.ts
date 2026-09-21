/**
 * Seguimiento de acciones correctivas de piso CC (formulario formal §14).
 * Lean: no sustituye NC/AC institucional (F4).
 * Colección `ccAccionCorrectiva`.
 */
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  setDoc,
  where,
} from 'firebase/firestore'
import { getSiacFirestore } from '@/core'
import { fechaSvHoy } from './llamadasDiaCc'

const COL = 'ccAccionCorrectiva'

export const ESTADOS_ACCION_CC = [
  'abierta',
  'en_seguimiento',
  'cumplida',
  'no_cumplida',
  'cerrada',
  'escalada',
] as const

export type EstadoAccionCc = (typeof ESTADOS_ACCION_CC)[number]

export type SeguimientoAccionCc = {
  fecha: string
  resultado: string
  observacion: string
}

export type AccionCorrectivaCc = {
  id: string
  fecha: string
  origen: string
  agenteEmail: string
  supervisorEmail: string
  servicio: string
  problema: string
  causa: string
  accion: string
  responsable: string
  fechaCompromiso: string
  refQa: string
  refCumplimiento: string
  seguimientos: SeguimientoAccionCc[]
  estado: EstadoAccionCc
  creadoEn: string
  actualizadoEn: string
}

function db() {
  return getSiacFirestore()
}

function emailKey(email: string): string {
  return email.trim().toLowerCase().replace(/[.@]/g, '_')
}

export async function guardarAccionCorrectivaCc(input: {
  fecha?: string
  origen?: string
  agenteEmail: string
  supervisorEmail: string
  servicio?: string
  problema: string
  causa?: string
  accion: string
  responsable?: string
  fechaCompromiso?: string
  refQa?: string
  refCumplimiento?: string
}): Promise<AccionCorrectivaCc> {
  const agenteEmail = input.agenteEmail.trim().toLowerCase()
  const supervisorEmail = input.supervisorEmail.trim().toLowerCase()
  if (!agenteEmail || !supervisorEmail) throw new Error('Agente y supervisor obligatorios')
  const problema = String(input.problema || '').trim()
  const accion = String(input.accion || '').trim()
  if (!problema || !accion) throw new Error('Problema y acción correctiva son obligatorios')
  const fecha = (input.fecha || fechaSvHoy()).trim()
  const ahora = new Date().toISOString()
  const id = `${fecha}_${emailKey(agenteEmail)}_${Date.now()}`
  const docRow: AccionCorrectivaCc = {
    id,
    fecha,
    origen: String(input.origen || 'qa').trim().slice(0, 80),
    agenteEmail,
    supervisorEmail,
    servicio: String(input.servicio || '').trim().slice(0, 120),
    problema: problema.slice(0, 2000),
    causa: String(input.causa || '').trim().slice(0, 2000),
    accion: accion.slice(0, 2000),
    responsable: String(input.responsable || supervisorEmail).trim().slice(0, 120),
    fechaCompromiso: String(input.fechaCompromiso || '').trim().slice(0, 12),
    refQa: String(input.refQa || '').trim().slice(0, 120),
    refCumplimiento: String(input.refCumplimiento || '').trim().slice(0, 120),
    seguimientos: [],
    estado: 'abierta',
    creadoEn: ahora,
    actualizadoEn: ahora,
  }
  await setDoc(doc(db(), COL, id), docRow)
  return docRow
}

export async function actualizarAccionCorrectivaCc(input: {
  id: string
  estado?: EstadoAccionCc
  seguimiento?: SeguimientoAccionCc
}): Promise<void> {
  const ref = doc(db(), COL, input.id)
  const snap = await getDoc(ref)
  if (!snap.exists()) throw new Error('Acción no encontrada')
  const prev = snap.data() as AccionCorrectivaCc
  const ahora = new Date().toISOString()
  const seguimientos = [...(prev.seguimientos || [])]
  if (input.seguimiento) {
    seguimientos.push({
      fecha: String(input.seguimiento.fecha || fechaSvHoy()).slice(0, 12),
      resultado: String(input.seguimiento.resultado || '').slice(0, 200),
      observacion: String(input.seguimiento.observacion || '').slice(0, 1000),
    })
    while (seguimientos.length > 3) seguimientos.shift()
  }
  const estado =
    input.estado && (ESTADOS_ACCION_CC as readonly string[]).includes(input.estado)
      ? input.estado
      : prev.estado
  await setDoc(
    ref,
    {
      ...prev,
      id: input.id,
      seguimientos,
      estado,
      actualizadoEn: ahora,
    },
    { merge: true }
  )
}

export async function listarAccionCorrectivaCc(opts: {
  desde: string
  hasta: string
  max?: number
}): Promise<AccionCorrectivaCc[]> {
  const q = query(
    collection(db(), COL),
    where('fecha', '>=', opts.desde.trim()),
    where('fecha', '<=', opts.hasta.trim()),
    orderBy('fecha', 'desc'),
    orderBy('creadoEn', 'desc'),
    limit(Math.min(100, opts.max || 40))
  )
  const snap = await getDocs(q)
  return snap.docs.map((d) => {
    const data = d.data() as AccionCorrectivaCc
    return { ...data, id: d.id, seguimientos: data.seguimientos || [] }
  })
}
