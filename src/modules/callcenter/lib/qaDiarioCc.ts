/**
 * QA diario: un monitoreo por colaborador por día (cualquier supervisor).
 * Funciones puras compartidas por el guardado (api/monitoreoCalidadCc) y las pruebas.
 */

function emailKey(email: string): string {
  return email.trim().toLowerCase().replace(/[.@]/g, '_')
}

/** Id determinístico del QA del día y de su candado `ccQaDiaColaborador/{id}`. */
export function idQaDiaColaboradorCc(fecha: string, agenteEmail: string): string {
  return `${fecha}_${emailKey(agenteEmail)}`
}

function horaSvDeIso(iso: string | undefined): string {
  const ms = Date.parse(String(iso || ''))
  if (!Number.isFinite(ms)) return '—'
  const d = new Date(ms - 6 * 3600_000)
  return `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`
}

/** Mensaje del bloqueo anti-duplicado (mismo texto en el formulario y al guardar). */
export function mensajeDuplicadoQa(prev: {
  folio?: string
  evaluadorEmail?: string
  creadoEn?: string
}): string {
  return `Este colaborador ya fue monitoreado hoy (folio ${prev.folio || '—'}, por ${
    prev.evaluadorEmail || '—'
  } a las ${horaSvDeIso(prev.creadoEn)}). Elija otro colaborador para completar la cobertura del día.`
}
