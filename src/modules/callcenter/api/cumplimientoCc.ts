/**
 * Cumplimiento institucional (formulario §13) — criterios QA + vínculo coaching/QA.
 * Colección `ccCumplimiento`.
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
import { ITEMS_MONITOREO_CC } from './monitoreoCalidadCc'
import type { TipoIncumplimientoCc } from './calidadCcConfig'

const COL = 'ccCumplimiento'

/** Mismos criterios que QA (CC-PCD-MON-001), evaluación cumple / no / N/A. */
export const ITEMS_CUMPLIMIENTO_CC = ITEMS_MONITOREO_CC.map((i) => ({
  id: i.id,
  label: i.label,
  peso: i.peso,
}))

export type ItemCumplimientoId = (typeof ITEMS_MONITOREO_CC)[number]['id']
export type ValorCumplimiento = 'cumple' | 'no_cumple' | 'na' | ''

export type CumplimientoCc = {
  id: string
  fecha: string
  agenteEmail: string
  /** Quien levanta el cumplimiento (auth). */
  supervisorEmail: string
  responsable: string
  servicio: string
  direccion: string
  area: string
  /** @deprecated usar coachingIds */
  casoRef: string
  coachingIds: string[]
  qaIds: string[]
  items: Record<string, ValorCumplimiento>
  pctCumplimiento: number
  tipoIncumplimiento: TipoIncumplimientoCc | ''
  gravedad: string
  evidencia: string
  accionRequerida: string
  fechaLimite: string
  creadoEn: string
}

function db() {
  return getSiacFirestore()
}

function emailKey(email: string): string {
  return email.trim().toLowerCase().replace(/[.@]/g, '_')
}

/** Default sin sesgo: vacío (debe elegir). */
export function itemsVaciosCumplimiento(): Record<ItemCumplimientoId, ValorCumplimiento> {
  return Object.fromEntries(
    ITEMS_CUMPLIMIENTO_CC.map((i) => [i.id, '' as ValorCumplimiento])
  ) as Record<ItemCumplimientoId, ValorCumplimiento>
}

export function criteriosCumplimientoCompletos(
  items: Record<string, ValorCumplimiento>
): boolean {
  return ITEMS_CUMPLIMIENTO_CC.every((i) => {
    const v = items[i.id]
    return v === 'cumple' || v === 'no_cumple' || v === 'na'
  })
}

export function pctDesdeItems(items: Record<string, ValorCumplimiento>): number {
  let ok = 0
  let total = 0
  for (const i of ITEMS_CUMPLIMIENTO_CC) {
    const v = items[i.id]
    if (v === 'na' || v === '' || v == null) continue
    total += 1
    if (v === 'cumple') ok += 1
  }
  if (!total) return 0
  return Math.round((ok / total) * 100)
}

export async function guardarCumplimientoCc(input: {
  fecha?: string
  agenteEmail: string
  supervisorEmail: string
  servicio?: string
  direccion?: string
  area?: string
  coachingIds?: string[]
  qaIds?: string[]
  items: Record<string, ValorCumplimiento>
  tipoIncumplimiento?: TipoIncumplimientoCc | ''
  gravedad?: string
  evidencia?: string
  accionRequerida?: string
  fechaLimite?: string
}): Promise<CumplimientoCc> {
  const agenteEmail = input.agenteEmail.trim().toLowerCase()
  const supervisorEmail = input.supervisorEmail.trim().toLowerCase()
  if (!agenteEmail || !supervisorEmail) throw new Error('Agente y responsable obligatorios')
  if (!criteriosCumplimientoCompletos(input.items)) {
    throw new Error('Complete todos los criterios QA (Cumple / No cumple / N/A)')
  }
  const coachingIds = (input.coachingIds || [])
    .map((x) => String(x).trim())
    .filter(Boolean)
    .slice(0, 20)
  if (!coachingIds.length) {
    throw new Error('Seleccione al menos un coaching de referencia')
  }
  const fecha = (input.fecha || fechaSvHoy()).trim()
  const items = { ...itemsVaciosCumplimiento() } as Record<string, ValorCumplimiento>
  for (const i of ITEMS_CUMPLIMIENTO_CC) {
    const v = input.items[i.id]
    items[i.id] = v === 'cumple' || v === 'no_cumple' || v === 'na' ? v : ''
  }
  const creadoEn = new Date().toISOString()
  const id = `${fecha}_${emailKey(agenteEmail)}_${Date.now()}`
  const docRow: CumplimientoCc = {
    id,
    fecha,
    agenteEmail,
    supervisorEmail,
    responsable: supervisorEmail,
    servicio: String(input.servicio || '').trim().slice(0, 120),
    direccion: String(input.direccion || '').trim().slice(0, 200),
    area: String(input.area || '').trim().slice(0, 120),
    casoRef: coachingIds.join(', '),
    coachingIds,
    qaIds: (input.qaIds || [])
      .map((x) => String(x).trim())
      .filter(Boolean)
      .slice(0, 20),
    items,
    pctCumplimiento: pctDesdeItems(items),
    tipoIncumplimiento: (input.tipoIncumplimiento || '') as TipoIncumplimientoCc | '',
    gravedad: String(input.gravedad || '').trim().slice(0, 40),
    evidencia: String(input.evidencia || '').trim().slice(0, 1000),
    accionRequerida: String(input.accionRequerida || '').trim().slice(0, 1000),
    fechaLimite: String(input.fechaLimite || '').trim().slice(0, 12),
    creadoEn,
  }
  await setDoc(doc(db(), COL, id), docRow)
  return docRow
}

export async function listarCumplimientoCc(opts: {
  desde: string
  hasta: string
  max?: number
}): Promise<CumplimientoCc[]> {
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
    const data = d.data() as CumplimientoCc
    return {
      ...data,
      id: d.id,
      coachingIds: data.coachingIds || [],
      qaIds: data.qaIds || [],
      area: data.area || '',
      responsable: data.responsable || data.supervisorEmail || '',
    }
  })
}
