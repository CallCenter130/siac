/**
 * Bitácora huddle diario CC (SUP-HUD-005 tropicalizado).
 * Colección `ccHuddle`.
 */
import {
  collection,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  setDoc,
  where,
} from 'firebase/firestore'
import { getSiacFirestore } from '@/core'
import { fechaSvHoy } from './llamadasDiaCc'
import type { TurnoCc } from './checklistTurnoCc'

const COL = 'ccHuddle'

export type HuddleCc = {
  id: string
  fecha: string
  turno: TurnoCc
  supervisorEmail: string
  resultadoAyer: string
  focoDia: string
  reconocimiento: string
  comunicados: string
  asistenciaNota: string
  creadoEn: string
}

function db() {
  return getSiacFirestore()
}

function emailKey(email: string): string {
  return email.trim().toLowerCase().replace(/[.@]/g, '_')
}

export async function guardarHuddleCc(input: {
  fecha?: string
  turno: TurnoCc
  supervisorEmail: string
  resultadoAyer?: string
  focoDia: string
  reconocimiento?: string
  comunicados?: string
  asistenciaNota?: string
}): Promise<HuddleCc> {
  const fecha = (input.fecha || fechaSvHoy()).trim()
  const supervisorEmail = input.supervisorEmail.trim().toLowerCase()
  const focoDia = String(input.focoDia || '').trim()
  if (!supervisorEmail) throw new Error('Supervisor obligatorio')
  if (!focoDia) throw new Error('Foco del día obligatorio (una conducta observable)')
  const creadoEn = new Date().toISOString()
  const id = `${fecha}_${input.turno}_${emailKey(supervisorEmail)}_${Date.now()}`
  const docRow: HuddleCc = {
    id,
    fecha,
    turno: input.turno,
    supervisorEmail,
    resultadoAyer: String(input.resultadoAyer || '').trim().slice(0, 1000),
    focoDia: focoDia.slice(0, 500),
    reconocimiento: String(input.reconocimiento || '').trim().slice(0, 500),
    comunicados: String(input.comunicados || '').trim().slice(0, 1000),
    asistenciaNota: String(input.asistenciaNota || '').trim().slice(0, 500),
    creadoEn,
  }
  await setDoc(doc(db(), COL, id), docRow)
  return docRow
}

export async function listarHuddleCc(opts: {
  desde: string
  hasta: string
  max?: number
}): Promise<HuddleCc[]> {
  const q = query(
    collection(db(), COL),
    where('fecha', '>=', opts.desde.trim()),
    where('fecha', '<=', opts.hasta.trim()),
    orderBy('fecha', 'desc'),
    orderBy('creadoEn', 'desc'),
    limit(Math.min(80, opts.max || 30))
  )
  const snap = await getDocs(q)
  return snap.docs.map((d) => ({ ...(d.data() as Omit<HuddleCc, 'id'>), id: d.id }))
}
