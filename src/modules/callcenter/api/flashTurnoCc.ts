/**
 * Flash de mitad de turno / alerta intradía (OPS-INT-007 §7.6).
 * Colección `ccFlashTurno`.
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

const COL = 'ccFlashTurno'

export const ESTADOS_FLASH_CC = ['verde', 'amarillo', 'naranja', 'rojo', 'cierre'] as const
export type EstadoFlashCc = (typeof ESTADOS_FLASH_CC)[number]

export type FlashTurnoCc = {
  id: string
  fecha: string
  turno: TurnoCc
  supervisorEmail: string
  tipo: 'mitad' | 'alerta' | 'cierre'
  estado: EstadoFlashCc
  causa: string
  slaActual: string
  agentesEnLinea: string
  acciones: string
  proximaActualizacion: string
  creadoEn: string
}

function db() {
  return getSiacFirestore()
}

function emailKey(email: string): string {
  return email.trim().toLowerCase().replace(/[.@]/g, '_')
}

export async function guardarFlashTurnoCc(input: {
  fecha?: string
  turno: TurnoCc
  supervisorEmail: string
  tipo?: FlashTurnoCc['tipo']
  estado: EstadoFlashCc
  causa?: string
  slaActual?: string
  agentesEnLinea?: string
  acciones?: string
  proximaActualizacion?: string
}): Promise<FlashTurnoCc> {
  const fecha = (input.fecha || fechaSvHoy()).trim()
  const supervisorEmail = input.supervisorEmail.trim().toLowerCase()
  if (!supervisorEmail) throw new Error('Supervisor obligatorio')
  const creadoEn = new Date().toISOString()
  const id = `${fecha}_${input.turno}_${input.estado}_${emailKey(supervisorEmail)}_${Date.now()}`
  const docRow: FlashTurnoCc = {
    id,
    fecha,
    turno: input.turno,
    supervisorEmail,
    tipo: input.tipo || (input.estado === 'cierre' ? 'cierre' : input.estado === 'verde' ? 'mitad' : 'alerta'),
    estado: input.estado,
    causa: String(input.causa || '').trim().slice(0, 500),
    slaActual: String(input.slaActual || '').trim().slice(0, 80),
    agentesEnLinea: String(input.agentesEnLinea || '').trim().slice(0, 80),
    acciones: String(input.acciones || '').trim().slice(0, 1000),
    proximaActualizacion: String(input.proximaActualizacion || '').trim().slice(0, 40),
    creadoEn,
  }
  await setDoc(doc(db(), COL, id), docRow)
  return docRow
}

export async function listarFlashTurnoCc(opts: {
  desde: string
  hasta: string
  max?: number
}): Promise<FlashTurnoCc[]> {
  const q = query(
    collection(db(), COL),
    where('fecha', '>=', opts.desde.trim()),
    where('fecha', '<=', opts.hasta.trim()),
    orderBy('fecha', 'desc'),
    orderBy('creadoEn', 'desc'),
    limit(Math.min(100, opts.max || 40))
  )
  const snap = await getDocs(q)
  return snap.docs.map((d) => ({ ...(d.data() as Omit<FlashTurnoCc, 'id'>), id: d.id }))
}
