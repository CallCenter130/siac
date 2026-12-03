/**
 * Documento diario `ccBuzonDia/{yyyy-mm-dd}` — movimiento del buzón institucional.
 * 1 lectura al abrir + 1 escritura de apertura (si no existe) + 1 txn al gestionar.
 */
import { doc, getDoc, runTransaction } from 'firebase/firestore'
import { getSiacFirestore } from '@/core'
import { fechaSvHoy } from './llamadasDiaCc'
import {
  calcularAperturaBuzonDia,
  conteoCeroBuzon,
  fechaSvAyer,
  incrementoGestionBuzon,
  normalizarConteoBuzon,
  pendientesBuzonDia,
  sumarConteoBuzon,
  type ConteoBuzonCc,
} from '../lib/buzonDiaCc'

const COL = 'ccBuzonDia'

export type BuzonDiaCc = {
  fecha: string
  acarreo: ConteoBuzonCc
  nuevos: ConteoBuzonCc
  carga: ConteoBuzonCc
  gestionados: ConteoBuzonCc
  pendientes: ConteoBuzonCc
  abiertoEn: string
  abiertoPor: string
  actualizadoEn?: string
}

function db() {
  return getSiacFirestore()
}

function mapDoc(fecha: string, data: Record<string, unknown>): BuzonDiaCc {
  const acarreo = normalizarConteoBuzon(data.acarreo as ConteoBuzonCc)
  const nuevos = normalizarConteoBuzon(data.nuevos as ConteoBuzonCc)
  const carga = normalizarConteoBuzon(data.carga as ConteoBuzonCc)
  const gestionados = normalizarConteoBuzon(data.gestionados as ConteoBuzonCc)
  return {
    fecha,
    acarreo,
    nuevos,
    carga,
    gestionados,
    pendientes: pendientesBuzonDia(carga, gestionados),
    abiertoEn: String(data.abiertoEn || ''),
    abiertoPor: String(data.abiertoPor || ''),
    actualizadoEn: data.actualizadoEn ? String(data.actualizadoEn) : undefined,
  }
}

export async function fetchBuzonDiaCc(fecha = fechaSvHoy()): Promise<BuzonDiaCc | null> {
  const snap = await getDoc(doc(db(), COL, fecha))
  if (!snap.exists()) return null
  return mapDoc(fecha, snap.data() as Record<string, unknown>)
}

async function pendientesAyer(hoy: string): Promise<ConteoBuzonCc> {
  const ayer = fechaSvAyer(hoy)
  const snap = await getDoc(doc(db(), COL, ayer))
  if (!snap.exists()) return conteoCeroBuzon()
  const d = mapDoc(ayer, snap.data() as Record<string, unknown>)
  return d.pendientes
}

/** Primera apertura del día: congela carga. No pisa si el doc ya existe. */
export async function asegurarAperturaBuzonDia(opts: {
  inbox: ConteoBuzonCc
  actorEmail: string
  fecha?: string
}): Promise<BuzonDiaCc> {
  const fecha = opts.fecha || fechaSvHoy()
  const ref = doc(db(), COL, fecha)
  const actor = opts.actorEmail.trim().toLowerCase()
  const acarreo = await pendientesAyer(fecha)
  const { nuevos, carga } = calcularAperturaBuzonDia(opts.inbox, acarreo)
  const ahora = new Date().toISOString()

  return runTransaction(db(), async (tx) => {
    const cur = await tx.get(ref)
    if (cur.exists()) {
      return mapDoc(fecha, cur.data() as Record<string, unknown>)
    }
    const payload: BuzonDiaCc = {
      fecha,
      acarreo,
      nuevos,
      carga,
      gestionados: conteoCeroBuzon(),
      pendientes: carga,
      abiertoEn: ahora,
      abiertoPor: actor,
      actualizadoEn: ahora,
    }
    tx.set(ref, payload)
    return payload
  })
}

export async function registrarGestionBuzonDia(opts: {
  tipoServicio: string
  subcanal?: string
  fecha?: string
}): Promise<BuzonDiaCc | null> {
  const fecha = opts.fecha || fechaSvHoy()
  const ref = doc(db(), COL, fecha)
  const delta = incrementoGestionBuzon(opts.tipoServicio, opts.subcanal)
  const ahora = new Date().toISOString()

  return runTransaction(db(), async (tx) => {
    const cur = await tx.get(ref)
    if (!cur.exists()) return null
    const prev = mapDoc(fecha, cur.data() as Record<string, unknown>)
    const gestionados = sumarConteoBuzon(prev.gestionados, delta)
    const pendientes = pendientesBuzonDia(prev.carga, gestionados)
    tx.update(ref, {
      gestionados,
      pendientes,
      actualizadoEn: ahora,
    })
    return { ...prev, gestionados, pendientes, actualizadoEn: ahora }
  })
}

/** Documentos de buzón existentes en un rango (una lectura por fecha). */
export async function fetchBuzonRangoCc(fechas: string[]): Promise<BuzonDiaCc[]> {
  const unique = [...new Set(fechas.filter((f) => /^\d{4}-\d{2}-\d{2}$/.test(f)))]
  const snaps = await Promise.all(unique.map((fecha) => getDoc(doc(db(), COL, fecha)).catch(() => null)))
  const out: BuzonDiaCc[] = []
  unique.forEach((fecha, i) => {
    const snap = snaps[i]
    if (snap && snap.exists()) {
      out.push(mapDoc(fecha, snap.data() as Record<string, unknown>))
    }
  })
  return out
}

