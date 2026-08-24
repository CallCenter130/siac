/**
 * Conteos del día — gestiones canal correo (Firestore, no Gmail).
 * Mis registros: Total / Asesoría / Buzón / Cerrados.
 */
import type { GestionCcDoc } from '../api/gestionesCc'
import { esCanalCorreos } from './catalogosCc'

export type ResumenCorreosDiaCc = {
  total: number
  asesoria: number
  buzon: number
  respondidos: number
  respondidosAsesoria: number
  respondidosBuzon: number
}

function cerrado(g: GestionCcDoc): boolean {
  return String(g.estado || '').trim().toUpperCase() === 'CERRADA'
}

function esAsesoria(g: GestionCcDoc): boolean {
  const tipo = String(g.tipoServicio || '').toUpperCase()
  const sub = String(g.subcanal || '').toUpperCase()
  if (tipo.includes('ASESOR')) return true
  if (sub.includes('ASESORIALABORAL')) return true
  return false
}

function esBuzon(g: GestionCcDoc): boolean {
  const tipo = String(g.tipoServicio || '').toUpperCase()
  const sub = String(g.subcanal || '').toUpperCase()
  if (tipo.includes('QUEJA') || tipo.includes('BUZON')) return true
  if (sub.includes('SUGERENCIA')) return true
  return false
}

export function resumirCorreosDia(gestiones: GestionCcDoc[]): ResumenCorreosDiaCc {
  const out: ResumenCorreosDiaCc = {
    total: 0,
    asesoria: 0,
    buzon: 0,
    respondidos: 0,
    respondidosAsesoria: 0,
    respondidosBuzon: 0,
  }
  for (const g of gestiones) {
    if (!esCanalCorreos(g.canal || '')) continue
    out.total++
    const a = esAsesoria(g)
    const b = esBuzon(g)
    if (a) out.asesoria++
    else if (b) out.buzon++
    if (cerrado(g)) {
      out.respondidos++
      if (a) out.respondidosAsesoria++
      else if (b) out.respondidosBuzon++
    }
  }
  return out
}
