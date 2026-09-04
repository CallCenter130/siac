/**
 * Correos institucionales sugeridos para traslado EN_PROCESO / ABIERTA.
 */
import type { OrgUnidad } from '@/types/siac'
import { correoValidoCc, normalizarCorreoCc } from './identidadCorreoCc'

export type CorreoInstitucionalOpcion = {
  email: string
  label: string
}

function pushUnique(
  out: CorreoInstitucionalOpcion[],
  seen: Set<string>,
  email: string,
  label: string
) {
  const e = normalizarCorreoCc(email)
  if (!e || !correoValidoCc(e) || seen.has(e)) return
  seen.add(e)
  out.push({ email: e, label: label || e })
}

export function recopilarCorreosInstitucionalesCc(opts: {
  unidades?: OrgUnidad[]
  correoCr?: string
  correoAlcaldia?: string
  correoOficinaResuelta?: string
  oficinaNombre?: string
  dominioPreferido?: string
}): CorreoInstitucionalOpcion[] {
  const out: CorreoInstitucionalOpcion[] = []
  const seen = new Set<string>()
  const dom = String(opts.dominioPreferido || 'mtps.gob.sv').toLowerCase()

  if (opts.correoOficinaResuelta) {
    pushUnique(
      out,
      seen,
      opts.correoOficinaResuelta,
      opts.oficinaNombre ? `Oficina · ${opts.oficinaNombre}` : 'Oficina del trámite'
    )
  }
  if (opts.correoCr) pushUnique(out, seen, opts.correoCr, 'Centros de recreación')
  if (opts.correoAlcaldia) pushUnique(out, seen, opts.correoAlcaldia, 'Alcaldía')

  for (const u of opts.unidades || []) {
    if (u.activo === false) continue
    const nombre = u.nombre || u.unidadId
    pushUnique(out, seen, String(u.correoOficina || ''), `${nombre} (oficina)`)
    pushUnique(out, seen, String(u.encargadoCorreo || ''), `${nombre} (encargado)`)
    pushUnique(out, seen, String(u.enlaceCorreo || ''), `${nombre} (enlace)`)
  }

  // Preferir dominio institucional al ordenar
  return out.sort((a, b) => {
    const ad = a.email.endsWith('@' + dom) ? 0 : 1
    const bd = b.email.endsWith('@' + dom) ? 0 : 1
    return ad - bd || a.label.localeCompare(b.label, 'es')
  })
}

export function esCorreoInstitucionalCc(email: string, dominio = 'mtps.gob.sv'): boolean {
  const e = normalizarCorreoCc(email)
  if (!correoValidoCc(e)) return false
  return e.endsWith('@' + String(dominio || 'mtps.gob.sv').toLowerCase())
}

export function normalizarListaCorreosCc(raw: string[]): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const r of raw) {
    const e = normalizarCorreoCc(r)
    if (!correoValidoCc(e) || seen.has(e)) continue
    seen.add(e)
    out.push(e)
  }
  return out
}
