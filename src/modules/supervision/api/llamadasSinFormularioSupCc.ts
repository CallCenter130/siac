/**
 * Carga (solo lectura) para Supervisión → Llamadas sin formulario.
 * Por cada día del rango: 1 consulta a `ccLlamadasDia` (fecha == día) y 1 a `gestiones`
 * (fechaSv == día). No escribe nada y no requiere reglas ni índices nuevos.
 */
import { collection, getDocs, limit, query, where } from 'firebase/firestore'
import { getSiacFirestore, hasFirebaseConfig } from '@/core'
import type {
  GestionDiaColaboradorSup,
  LlamadaDiaColaboradorSup,
} from '../lib/llamadasSinFormularioSupCc'

/** Tope por día y colección; si se alcanza se avisa que el día puede estar incompleto. */
export const TOPE_DOCS_DIA_LLAMADAS_SIN_FORM_SUP = 5000

type EstadoLlamada = LlamadaDiaColaboradorSup['estadoLlamada']

export type CargaLlamadasSinFormSup = {
  llamadas: LlamadaDiaColaboradorSup[]
  gestiones: GestionDiaColaboradorSup[]
  avisos: string[]
}

async function cargarDia(fecha: string, out: CargaLlamadasSinFormSup): Promise<void> {
  const db = getSiacFirestore()
  const [snapL, snapG] = await Promise.all([
    getDocs(query(collection(db, 'ccLlamadasDia'), where('fecha', '==', fecha), limit(TOPE_DOCS_DIA_LLAMADAS_SIN_FORM_SUP))),
    getDocs(query(collection(db, 'gestiones'), where('fechaSv', '==', fecha), limit(TOPE_DOCS_DIA_LLAMADAS_SIN_FORM_SUP))),
  ])
  if (snapL.size >= TOPE_DOCS_DIA_LLAMADAS_SIN_FORM_SUP || snapG.size >= TOPE_DOCS_DIA_LLAMADAS_SIN_FORM_SUP) {
    out.avisos.push(`${fecha}: se alcanzó el tope de lectura; el día puede estar incompleto.`)
  }
  for (const d of snapL.docs) {
    const x = d.data() as Record<string, unknown>
    if (x.registroTipo === 'PAUSA_CC') continue
    out.llamadas.push({
      id: d.id,
      fecha: String(x.fecha || fecha),
      agenteEmail: String(x.agenteEmail || ''),
      callId: x.callId ? String(x.callId) : undefined,
      telefono: x.telefono ? String(x.telefono) : undefined,
      startedAt: String(x.startedAt || ''),
      endedAt: x.endedAt ? String(x.endedAt) : undefined,
      duracionSeg: typeof x.duracionSeg === 'number' ? x.duracionSeg : undefined,
      estadoLlamada: String(x.estadoLlamada || 'NO_CONTESTADA') as EstadoLlamada,
      gestionId: x.gestionId ? String(x.gestionId) : undefined,
      extension: x.extension ? String(x.extension) : undefined,
      origen: x.origen ? String(x.origen) : undefined,
    })
  }
  for (const d of snapG.docs) {
    const x = d.data() as Record<string, unknown>
    const origen = String(x.origen || '')
    if (origen && origen !== 'CALLCENTER') continue
    const agenteEmail = String(x.agenteEmail || '').trim().toLowerCase()
    if (!agenteEmail) continue
    out.gestiones.push({
      id: d.id,
      fechaSv: String(x.fechaSv || fecha),
      agenteEmail,
      canal: String(x.canal || ''),
      callId: x.callId ? String(x.callId) : undefined,
      telefono: x.telefonoLlamada ? String(x.telefonoLlamada) : undefined,
      llamadaDiaId: x.llamadaDiaId ? String(x.llamadaDiaId) : undefined,
      registradoEn: x.registradoEn ? String(x.registradoEn) : undefined,
    })
  }
}

export async function cargarLlamadasSinFormularioSupCc(
  fechas: string[]
): Promise<CargaLlamadasSinFormSup> {
  const out: CargaLlamadasSinFormSup = { llamadas: [], gestiones: [], avisos: [] }
  if (!hasFirebaseConfig() || !fechas.length) return out
  // Días en paralelo de a 4 para no saturar.
  for (let i = 0; i < fechas.length; i += 4) {
    await Promise.all(fechas.slice(i, i + 4).map((f) => cargarDia(f, out)))
  }
  return out
}
