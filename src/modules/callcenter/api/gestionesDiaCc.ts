/**
 * Ranking diario de gestiones CC por colaborador.
 * Lee `gestiones` del día (`fechaSv`) — misma colección que ya puede leer el agente.
 * 1 consulta en vivo; sube al registrar cada captura del equipo.
 */
import { collection, onSnapshot, query, where } from 'firebase/firestore'
import { getSiacFirestore } from '@/core'
import { fechaSvHoy } from './llamadasDiaCc'
import {
  aplicarGestionRanking,
  gestionesDiaVacio,
  nombreRankingColaborador,
  type GestionesDiaCc,
} from '../lib/gestionesDiaCc'

function db() {
  return getSiacFirestore()
}

/** Escucha las gestiones CC del día y arma el ranking (mayor → menor). */
export function subscribeGestionesDiaCc(
  onData: (doc: GestionesDiaCc) => void,
  onError?: (err: Error) => void,
  fecha = fechaSvHoy()
): () => void {
  const q = query(collection(db(), 'gestiones'), where('fechaSv', '==', fecha))
  return onSnapshot(
    q,
    (snap) => {
      let next = gestionesDiaVacio(fecha)
      for (const d of snap.docs) {
        const data = d.data() as Record<string, unknown>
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
        })
      }
      onData(next)
    },
    (err) => onError?.(err),
  )
}
