/**
 * Conteos del día — pendientes Gmail (bandeja) + gestiones canal correo (Firestore).
 */
import type { GestionCcDoc } from '../api/gestionesCc'
import { esCanalCorreos } from './catalogosCc'
import type { FiltroBuzonCc } from './buzonesCcApi'

export type ConteoPendientesBuzonCc = {
  total: number
  asesoria: number
  buzon: number
}

export type ResumenCorreosDiaCc = {
  total: number
  asesoria: number
  buzon: number
  respondidos: number
  respondidosAsesoria: number
  respondidosBuzon: number
}

export function fusionarConteoPendientesBuzon(
  prev: ConteoPendientesBuzonCc,
  next: { filtro: FiltroBuzonCc; total: number; asesoria: number; sugerencias: number }
): ConteoPendientesBuzonCc {
  if (next.filtro === 'general') {
    return { total: next.total, asesoria: next.asesoria, buzon: next.sugerencias }
  }
  if (next.filtro === 'asesoria') {
    const asesoria = next.asesoria
    return { asesoria, buzon: prev.buzon, total: asesoria + prev.buzon }
  }
  const buzon = next.sugerencias
  return { asesoria: prev.asesoria, buzon, total: prev.asesoria + buzon }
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
