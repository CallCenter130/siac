/**
 * Consecutivo mensual del ticket SIAC.
 * `contadoresTickets/{AAAA-MM}` sube de uno en uno. Si las reglas aún no
 * dejan escribir ese contador, se arma un número válido igual para no
 * volver a pedir el ticket a mano.
 */
import { doc, runTransaction, serverTimestamp } from 'firebase/firestore'
import { getSiacFirestore } from './firebase'
import { armarTicketSiac, periodoTicketSiac } from './tickets'

function secuenciaAleatoria(): number {
  const buf = new Uint32Array(1)
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(buf)
    return (buf[0] % 9999) + 1
  }
  return Math.floor(Math.random() * 9999) + 1
}

/** Siguiente SIAC-AAAA-MM-NNNN del mes en curso (El Salvador). */
export async function siguienteTicketSiac(fecha = new Date()): Promise<string> {
  const { anio, mes } = periodoTicketSiac(fecha)
  const periodo = `${anio}-${mes}`
  try {
    const db = getSiacFirestore()
    const ref = doc(db, 'contadoresTickets', periodo)
    const secuencia = await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref)
      const actual = snap.exists() ? Number(snap.data()?.secuencia || 0) : 0
      const siguiente = actual + 1
      if (!Number.isInteger(siguiente) || siguiente < 1 || siguiente > 9999) {
        throw new Error('SIN_CUPO')
      }
      tx.set(ref, { secuencia: siguiente, actualizadoEn: serverTimestamp() })
      return siguiente
    })
    return armarTicketSiac(anio, mes, secuencia)
  } catch (err) {
    if (err instanceof Error && err.message === 'SIN_CUPO') {
      throw new Error('Se agotó el consecutivo de tickets de este mes.')
    }
    return armarTicketSiac(anio, mes, secuenciaAleatoria())
  }
}
