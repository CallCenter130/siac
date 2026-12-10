/**
 * Ranking diario de gestiones CC por colaborador.
 * Lee `gestiones` del día (`fechaSv`) — misma colección que ya puede leer el agente.
 * 1 consulta en vivo; sube al registrar cada captura del equipo.
 */
import { collection, getDocs, onSnapshot, query, where } from 'firebase/firestore'
import { getSiacFirestore } from '@/core'
import { fechaSvHoy } from './llamadasDiaCc'
import {
  aplicarGestionRanking,
  emailDocKey,
  gestionesDiaVacio,
  nombreRankingColaborador,
  type GestionesDiaCc,
} from '../lib/gestionesDiaCc'
import {
  gestionEmparejableDesdeDocCc,
  type GestionEmparejableCc,
} from '../lib/llamadasSinFormularioCc'

function db() {
  return getSiacFirestore()
}

function acumularGestionesSnap(
  fechaLabel: string,
  docs: Array<{ data: () => Record<string, unknown> }>
): GestionesDiaCc {
  let next = gestionesDiaVacio(fechaLabel)
  for (const d of docs) {
    const data = d.data()
    const origen = String(data.origen || '')
    if (origen && origen !== 'CALLCENTER') continue
    const email = String(data.agenteEmail || '').trim().toLowerCase()
    if (!email) continue
    next = aplicarGestionRanking(next, {
      email,
      nombre:
        String(data.agenteNombre || '').trim() ||
        nombreRankingColaborador({ email }),
      actualizadoEn: String(data.registradoEn || data.actualizadoEn || ''),
      canal: String(data.canal || ''),
    })
  }
  return next
}

/**
 * Escucha las gestiones CC del día y arma el ranking (mayor → menor).
 * Con `propias`, entrega además las gestiones de ese colaborador (mismos documentos de la
 * misma consulta: no suma lecturas) para emparejarlas con sus llamadas.
 */
export function subscribeGestionesDiaCc(
  onData: (doc: GestionesDiaCc) => void,
  onError?: (err: Error) => void,
  fecha = fechaSvHoy(),
  propias?: { agenteEmail: string; onData: (rows: GestionEmparejableCc[]) => void }
): () => void {
  const q = query(collection(db(), 'gestiones'), where('fechaSv', '==', fecha))
  const yo = propias?.agenteEmail.trim().toLowerCase() || ''
  return onSnapshot(
    q,
    (snap) => {
      onData(acumularGestionesSnap(fecha, snap.docs))
      if (propias && yo) {
        const rows: GestionEmparejableCc[] = []
        for (const d of snap.docs) {
          const g = gestionEmparejableDesdeDocCc(d.id, d.data() as Record<string, unknown>, yo)
          if (g) rows.push(g)
        }
        propias.onData(rows)
      }
    },
    (err) => onError?.(err)
  )
}

/** Ranking agregado en rango de fechas + detalle por día (una query por día). */
export async function fetchGestionesRangoConDiasCc(
  desde: string,
  hasta: string,
  fechas: string[]
): Promise<{
  resumen: GestionesDiaCc
  porFecha: Record<string, GestionesDiaCc>
}> {
  let next = gestionesDiaVacio(`${desde}_${hasta}`)
  const porFecha: Record<string, GestionesDiaCc> = {}
  for (const fecha of fechas) {
    const q = query(collection(db(), 'gestiones'), where('fechaSv', '==', fecha))
    const snap = await getDocs(q)
    const dia = acumularGestionesSnap(fecha, snap.docs)
    porFecha[fecha] = dia
    for (const row of Object.values(dia.porAgente)) {
      const key = emailDocKey(row.email)
      const prev = next.porAgente[key]
      next = {
        ...next,
        total: next.total + row.count,
        llamadas: (next.llamadas || 0) + (row.llamadas || 0),
        correos: (next.correos || 0) + (row.correos || 0),
        actualizadoEn: dia.actualizadoEn || next.actualizadoEn,
        porAgente: {
          ...next.porAgente,
          [key]: {
            email: row.email,
            nombre: row.nombre || prev?.nombre || row.email,
            count: (prev?.count || 0) + row.count,
            llamadas: (prev?.llamadas || 0) + (row.llamadas || 0),
            correos: (prev?.correos || 0) + (row.correos || 0),
          },
        },
      }
    }
  }
  return { resumen: next, porFecha }
}

/** Ranking agregado en rango de fechas (una query por día). */
export async function fetchGestionesRangoCc(
  desde: string,
  hasta: string,
  fechas: string[]
): Promise<GestionesDiaCc> {
  const { resumen } = await fetchGestionesRangoConDiasCc(desde, hasta, fechas)
  return resumen
}
