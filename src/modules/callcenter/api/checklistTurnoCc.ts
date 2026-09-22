/**
 * Checklist apertura/cierre de turno CC (SUP-CHK-001 tropicalizado MTPS).
 * Colección `ccChecklistTurno`.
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

const COL = 'ccChecklistTurno'

export const TURNOS_CC = ['matutino', 'vespertino', 'nocturno'] as const
export type TurnoCc = (typeof TURNOS_CC)[number]

export const ITEMS_APERTURA_CC = [
  { id: 'cierre_anterior', label: 'Cierre / pendientes del turno anterior' },
  { id: 'asistencia', label: 'Asistencia vs programación' },
  { id: 'telefonia', label: 'Telefonía / planta DMS' },
  { id: 'siac_crm', label: 'SIAC escritorio + Bridge ANI' },
  { id: 'grabacion', label: 'Announcement / grabación planta' },
  { id: 'logueo', label: 'Agentes logueados (Tablero / Agente activo)' },
] as const

export const ITEMS_CIERRE_CC = [
  { id: 'casos_pendientes', label: 'Casos / gestiones pendientes' },
  { id: 'deslogueo', label: 'Sin llamadas abiertas en SIAC' },
  { id: 'reporte', label: 'Métricas del turno (SLA / volumen)' },
  { id: 'coaching_reg', label: 'Coachings e incidentes del día' },
  { id: 'handover', label: 'Handover al siguiente turno' },
  { id: 'clean_desk', label: 'Clean desk / sin papeles con PII' },
] as const

/** Estado de cada ítem del checklist: vacío | funcional | no funciona. */
export type ItemCheckEstado = '' | 'ok' | 'falla'

export type ChecklistTurnoCc = {
  id: string
  fecha: string
  turno: TurnoCc
  supervisorEmail: string
  fase: 'apertura' | 'cierre' | 'completo'
  itemsApertura: Record<string, ItemCheckEstado | boolean>
  itemsCierre: Record<string, ItemCheckEstado | boolean>
  programados: number
  presentes: number
  ausentes: number
  retardos: number
  escuchasRealizadas: number
  focoHuddle: string
  incidentesResumen: string
  pendientesHandover: string
  creadoEn: string
  actualizadoEn: string
}

function db() {
  return getSiacFirestore()
}

function emailKey(email: string): string {
  return email.trim().toLowerCase().replace(/[.@]/g, '_')
}

export function itemsAperturaVacios(): Record<string, ItemCheckEstado> {
  return Object.fromEntries(ITEMS_APERTURA_CC.map((i) => [i.id, '' as ItemCheckEstado]))
}

export function itemsCierreVacios(): Record<string, ItemCheckEstado> {
  return Object.fromEntries(ITEMS_CIERRE_CC.map((i) => [i.id, '' as ItemCheckEstado]))
}

export function normalizarItemCheck(v: unknown): ItemCheckEstado {
  if (v === 'ok' || v === true) return 'ok'
  if (v === 'falla' || v === false) return 'falla'
  return ''
}

export async function guardarChecklistTurnoCc(input: {
  fecha?: string
  turno: TurnoCc
  supervisorEmail: string
  fase?: ChecklistTurnoCc['fase']
  itemsApertura?: Record<string, ItemCheckEstado | boolean>
  itemsCierre?: Record<string, ItemCheckEstado | boolean>
  programados?: number
  presentes?: number
  ausentes?: number
  retardos?: number
  escuchasRealizadas?: number
  focoHuddle?: string
  incidentesResumen?: string
  pendientesHandover?: string
  idExistente?: string
}): Promise<ChecklistTurnoCc> {
  const fecha = (input.fecha || fechaSvHoy()).trim()
  const supervisorEmail = input.supervisorEmail.trim().toLowerCase()
  if (!supervisorEmail) throw new Error('Supervisor obligatorio')
  const ahora = new Date().toISOString()
  const id =
    input.idExistente ||
    `${fecha}_${input.turno}_${emailKey(supervisorEmail)}_${Date.now()}`
  const docRow: ChecklistTurnoCc = {
    id,
    fecha,
    turno: input.turno,
    supervisorEmail,
    fase: input.fase || 'apertura',
    itemsApertura: { ...itemsAperturaVacios(), ...(input.itemsApertura || {}) },
    itemsCierre: { ...itemsCierreVacios(), ...(input.itemsCierre || {}) },
    programados: Math.max(0, Number(input.programados) || 0),
    presentes: Math.max(0, Number(input.presentes) || 0),
    ausentes: Math.max(0, Number(input.ausentes) || 0),
    retardos: Math.max(0, Number(input.retardos) || 0),
    escuchasRealizadas: Math.max(0, Number(input.escuchasRealizadas) || 0),
    focoHuddle: String(input.focoHuddle || '').trim().slice(0, 500),
    incidentesResumen: String(input.incidentesResumen || '').trim().slice(0, 2000),
    pendientesHandover: String(input.pendientesHandover || '').trim().slice(0, 2000),
    creadoEn: ahora,
    actualizadoEn: ahora,
  }
  await setDoc(doc(db(), COL, id), docRow, { merge: true })
  return docRow
}

export async function listarChecklistTurnoCc(opts: {
  desde: string
  hasta: string
  max?: number
}): Promise<ChecklistTurnoCc[]> {
  const q = query(
    collection(db(), COL),
    where('fecha', '>=', opts.desde.trim()),
    where('fecha', '<=', opts.hasta.trim()),
    orderBy('fecha', 'desc'),
    orderBy('actualizadoEn', 'desc'),
    limit(Math.min(100, opts.max || 40))
  )
  const snap = await getDocs(q)
  return snap.docs.map((d) => ({ ...(d.data() as Omit<ChecklistTurnoCc, 'id'>), id: d.id }))
}
