/**
 * Marcas manuales del supervisor (`ccPendientesSupMarcas/{fecha}_{correo}`): lo que SIAC no
 * puede deducir (revisión de gestiones largas, informe semanal, KPI semanal). Guardan quién
 * (supervisorEmail) y cuándo (`en`) para la vista de eficiencia de la jefatura.
 */
import { collection, doc, getDoc, getDocs, query, setDoc, where } from 'firebase/firestore'
import { getSiacFirestore } from '@/core'
import type { MarcaSupDoc } from '../lib/eficienciaSupervisorCc'

const COL = 'ccPendientesSupMarcas'

export type MarcasSupDia = MarcaSupDoc['marcas']

export function idMarcasSupDia(fecha: string, email: string): string {
  return `${fecha}_${email.trim().toLowerCase().replace(/[.@]/g, '_')}`
}

function normalizar(raw: unknown): MarcasSupDia {
  const out: MarcasSupDia = {}
  if (!raw || typeof raw !== 'object') return out
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    const o = v as { en?: unknown; revisadas?: unknown } | null
    if (o && typeof o.en === 'string') {
      out[k] = { en: o.en, ...(typeof o.revisadas === 'number' ? { revisadas: o.revisadas } : {}) }
    }
  }
  return out
}

/** Una lectura (get por id) de las marcas propias del día. */
export async function leerMarcasSupDia(fecha: string, email: string): Promise<MarcasSupDia> {
  const snap = await getDoc(doc(getSiacFirestore(), COL, idMarcasSupDia(fecha, email)))
  return snap.exists() ? normalizar(snap.data().marcas) : {}
}

export async function guardarMarcasSupDia(fecha: string, email: string, marcas: MarcasSupDia): Promise<void> {
  const correo = email.trim().toLowerCase()
  await setDoc(doc(getSiacFirestore(), COL, idMarcasSupDia(fecha, correo)), {
    fecha,
    supervisorEmail: correo,
    marcas,
    actualizadoEn: new Date().toISOString(),
  })
}

/** Marcas de todos los supervisores en el rango (solo jefatura; ≤ 14 días × supervisores). */
export async function listarMarcasSupRango(desde: string, hasta: string): Promise<MarcaSupDoc[]> {
  const snap = await getDocs(
    query(collection(getSiacFirestore(), COL), where('fecha', '>=', desde), where('fecha', '<=', hasta))
  )
  return snap.docs.map((d) => {
    const x = d.data() as { fecha?: string; supervisorEmail?: string; marcas?: unknown }
    return { fecha: String(x.fecha || ''), supervisorEmail: String(x.supervisorEmail || ''), marcas: normalizar(x.marcas) }
  })
}
