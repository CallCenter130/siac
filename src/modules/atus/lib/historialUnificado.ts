/**
 * Historial unificado ATUS + SIAC (lógica pura, sin Firestore ni red).
 * Lo usa la pestaña Historial de Ventanilla; queda listo para Call Center.
 *
 * Origen de cada evento:
 *  - `ATUS`: gestión registrada en el sistema ATUS legado (hoja `Gestion`), o una
 *    gestión importada a Firestore con `legacyRowId`.
 *  - `SIAC`: todo lo registrado en SIAC (gestiones Ventanilla/Call Center, turnos, casos).
 */

export type OrigenHistorial = 'ATUS' | 'SIAC'

/** Fila tal como la devuelve `historialAtus` (gas/atus/HistorialGestionesAtus.js). */
export type GestionAtusLegado = {
  rowId: string
  /** ISO UTC; vacío si la fecha del legado no se pudo interpretar. */
  fechaReg: string
  fechaRegTexto?: string
  agenteReg?: string
  tipoTramite?: string
  institucion?: string
  direccion?: string
  tipoAudiencia?: string
  fechaDoc?: string
  refDoc?: string
  remitente?: string
  destinatario?: string
  asunto?: string
  tipoDoc?: string
  comentario?: string
}

export type EventoHistorial = {
  id: string
  tipo: 'TURNO' | 'GESTION' | 'CASO'
  origen: OrigenHistorial
  ts: string
  titulo: string
  detalle?: string
  casoId?: string
  turnoId?: string
  gestionId?: string
  canal?: string
  estado?: string
  /** ROWID del legado, para no duplicar si la gestión ya fue importada a SIAC. */
  legacyRowId?: string
  /** Texto de fecha original cuando `ts` está vacío (legado con fecha no estándar). */
  fechaTexto?: string
}

export type EstadoFuenteAtus = 'ok' | 'no_configurado' | 'error' | 'omitido'

export type HistorialUnificado = {
  eventos: EventoHistorial[]
  atus: { estado: EstadoFuenteAtus; aviso?: string; total: number; truncado: boolean }
}

export const AVISO_ATUS_NO_RESPONDE =
  'ATUS no respondió: se muestran solo las gestiones registradas en SIAC. Intente actualizar en unos minutos.'
export const AVISO_ATUS_NO_CONFIGURADO =
  'El historial de ATUS no está habilitado todavía: se muestran solo las gestiones registradas en SIAC.'

function limpio(v: unknown): string {
  return typeof v === 'string' ? v.trim() : v === null || v === undefined ? '' : String(v).trim()
}

/** Normaliza una respuesta cruda del Web App (tolerante a campos ausentes). */
export function normalizarGestionesAtus(raw: unknown): GestionAtusLegado[] {
  if (!Array.isArray(raw)) return []
  const out: GestionAtusLegado[] = []
  for (const r of raw) {
    if (!r || typeof r !== 'object') continue
    const o = r as Record<string, unknown>
    const fecha = limpio(o.fechaReg)
    const ok = fecha && !Number.isNaN(new Date(fecha).getTime())
    out.push({
      rowId: limpio(o.rowId),
      fechaReg: ok ? new Date(fecha).toISOString() : '',
      fechaRegTexto: limpio(o.fechaRegTexto) || undefined,
      agenteReg: limpio(o.agenteReg) || undefined,
      tipoTramite: limpio(o.tipoTramite) || undefined,
      institucion: limpio(o.institucion) || undefined,
      direccion: limpio(o.direccion) || undefined,
      tipoAudiencia: limpio(o.tipoAudiencia) || undefined,
      fechaDoc: limpio(o.fechaDoc) || undefined,
      refDoc: limpio(o.refDoc) || undefined,
      remitente: limpio(o.remitente) || undefined,
      destinatario: limpio(o.destinatario) || undefined,
      asunto: limpio(o.asunto) || undefined,
      tipoDoc: limpio(o.tipoDoc) || undefined,
      comentario: limpio(o.comentario) || undefined,
    })
  }
  return out
}

export function eventoDesdeGestionAtus(g: GestionAtusLegado, i: number): EventoHistorial {
  const detalle = [
    g.direccion,
    g.institucion,
    g.tipoAudiencia,
    g.asunto ? `Asunto: ${g.asunto}` : '',
    g.comentario,
  ]
    .filter(Boolean)
    .join(' · ')
  return {
    id: `A-${g.rowId || `${g.fechaReg || g.fechaRegTexto || 'sf'}-${i}`}`,
    tipo: 'GESTION',
    origen: 'ATUS',
    ts: g.fechaReg,
    fechaTexto: g.fechaReg ? undefined : g.fechaRegTexto,
    titulo: g.tipoTramite || 'Gestión ATUS',
    detalle: detalle || undefined,
    canal: 'ATUS',
    legacyRowId: g.rowId || undefined,
  }
}

/**
 * Une eventos SIAC y gestiones del legado: sin duplicados (por id y por ROWID importado),
 * más recientes primero; los eventos del legado sin fecha válida quedan al final.
 */
export function unirHistorial(
  siac: EventoHistorial[],
  atus: GestionAtusLegado[],
  max = 60
): EventoHistorial[] {
  const vistos = new Set<string>()
  const rowIdsEnSiac = new Set<string>()
  const out: EventoHistorial[] = []
  for (const e of siac) {
    if (vistos.has(e.id)) continue
    vistos.add(e.id)
    if (e.legacyRowId) rowIdsEnSiac.add(e.legacyRowId)
    out.push(e)
  }
  atus.forEach((g, i) => {
    if (g.rowId && rowIdsEnSiac.has(g.rowId)) return
    const ev = eventoDesdeGestionAtus(g, i)
    if (vistos.has(ev.id)) return
    vistos.add(ev.id)
    out.push(ev)
  })
  return out
    .filter((e) => e.ts || e.fechaTexto)
    .sort((a, b) => {
      if (a.ts && b.ts) return b.ts.localeCompare(a.ts)
      if (a.ts) return -1
      if (b.ts) return 1
      return 0
    })
    .slice(0, max)
}

/** La KEY sirve para consultar el legado (no TEL-/MAIL- de Call Center). */
export function keyConsultableEnAtus(keyAtus: string | undefined | null): boolean {
  const k = limpio(keyAtus).toUpperCase()
  if (!/^[A-Z]{2,5}-[A-Z0-9]{5,20}$/.test(k)) return false
  return !k.startsWith('TEL-') && !k.startsWith('MAIL-')
}
