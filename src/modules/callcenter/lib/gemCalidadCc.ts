/**
 * Asistente de calidad con Gem compartido de Gemini (Opción A).
 * Funciones puras: arma el texto para el Gem SOLO con los campos de la narrativa
 * (nunca DUI, teléfono, correo ni nombres), calcula la trazabilidad de uso y la etiqueta
 * que ven Supervisión / Calidad y la revisión de Quejas.
 * Se prueba en tests/gemCalidadCc.test.mjs.
 */

export const GEM_CALIDAD_URL_DEFAULT =
  'https://gemini.google.com/share/d/1WgJRcMbdDu3PQfs0EXYMU_SM76iDLcgv?usp=sharing'

/** Solo enlaces https de gemini.google.com; cualquier otro valor vuelve al enlace por defecto. */
export function normalizarGemCalidadUrl(raw: unknown): string {
  const s = String(raw ?? '').trim()
  if (!s) return GEM_CALIDAD_URL_DEFAULT
  try {
    const u = new URL(s)
    if (u.protocol === 'https:' && u.hostname === 'gemini.google.com') return u.toString()
  } catch {
    /* valor inválido */
  }
  return GEM_CALIDAD_URL_DEFAULT
}

function sinAcentos(s: string): string {
  return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().trim()
}

/**
 * «Tipo de servicio» del formulario → TIPO DE TRAMITE del Gem.
 * SOLICITUD = Solicitud de Inspección (según el prompt del Gem); BUZON DE QUEJAS = QUEJA.
 * Los demás tipos se envían con su propio nombre.
 */
export function tipoTramiteGemCc(tipoServicio: string): string {
  const t = sinAcentos(String(tipoServicio || ''))
  if (t === 'SOLICITUD DE INSPECCION') return 'SOLICITUD'
  if (t === 'BUZON DE QUEJAS' || t === 'QUEJA') return 'QUEJA'
  return t
}

export type TextoGemCalidadInput = {
  comentarioUsuario: string
  comentarioAgente: string
  tipoServicio: string
  tramites?: readonly string[] | null
  motivos?: readonly string[] | null
}

function limpiarLista(xs: readonly string[] | null | undefined): string[] {
  return (xs || []).map((x) => String(x ?? '').trim()).filter(Boolean)
}

function entreComillas(s: string): string {
  return String(s ?? '').trim().replace(/"/g, "'")
}

/** Texto con el formato exacto del Gem. Solo narrativa, tipo, trámites y motivos. */
export function construirTextoGemCalidadCc(input: TextoGemCalidadInput): string {
  const lineas = [
    `COMENTARIO DE USUARIO: "${entreComillas(input.comentarioUsuario)}"`,
    `COMENTARIO DE AGENTE: "${entreComillas(input.comentarioAgente)}"`,
    `TIPO DE TRAMITE : "${tipoTramiteGemCc(input.tipoServicio)}"`,
  ]
  const tramites = limpiarLista(input.tramites)
  const motivos = limpiarLista(input.motivos)
  if (tramites.length) lineas.push(`TRAMITES: ${tramites.join('; ')}`)
  if (motivos.length) lineas.push(`MOTIVOS DE CONSULTA: ${motivos.join('; ')}`)
  return lineas.join('\n')
}

/** Copia al portapapeles con respaldo (textarea + execCommand) si la API no está disponible. */
export async function copiarTextoPortapapelesCc(texto: string): Promise<boolean> {
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(texto)
      return true
    }
  } catch {
    /* probar respaldo */
  }
  try {
    if (typeof document === 'undefined') return false
    const ta = document.createElement('textarea')
    ta.value = texto
    ta.setAttribute('readonly', '')
    ta.style.position = 'fixed'
    ta.style.opacity = '0'
    document.body.appendChild(ta)
    ta.select()
    const ok = document.execCommand('copy')
    document.body.removeChild(ta)
    return ok
  } catch {
    return false
  }
}

// ── Trazabilidad (se guarda en el mismo documento de la gestión) ─────────────

export type EstadoUsoGemCc = {
  veces: number
  /** ISO de la última vez que abrió el Gem. */
  ultimaAt: string
  /** Comentarios tal como estaban al presionar el botón por última vez. */
  comentarioUsuarioAlAbrir: string
  comentarioAgenteAlAbrir: string
}

export const ESTADO_USO_GEM_INICIAL: EstadoUsoGemCc = {
  veces: 0,
  ultimaAt: '',
  comentarioUsuarioAlAbrir: '',
  comentarioAgenteAlAbrir: '',
}

export function registrarAperturaGemCc(
  previo: EstadoUsoGemCc,
  actual: { comentarioUsuario: string; comentarioAgente: string },
  ahora: Date = new Date()
): EstadoUsoGemCc {
  return {
    veces: (previo?.veces || 0) + 1,
    ultimaAt: ahora.toISOString(),
    comentarioUsuarioAlAbrir: String(actual.comentarioUsuario ?? ''),
    comentarioAgenteAlAbrir: String(actual.comentarioAgente ?? ''),
  }
}

export type TrazabilidadGemCc = {
  usoGemCalidad: boolean
  usoGemCalidadAt?: string
  usoGemCalidadVeces: number
  editoTrasGem: boolean
}

const norm = (s: unknown) => String(s ?? '').trim()

export function trazabilidadGemAlGuardarCc(
  estado: EstadoUsoGemCc,
  final: { comentarioUsuario: string; comentarioAgente: string }
): TrazabilidadGemCc {
  const uso = (estado?.veces || 0) > 0
  if (!uso) return { usoGemCalidad: false, usoGemCalidadVeces: 0, editoTrasGem: false }
  const edito =
    norm(final.comentarioUsuario) !== norm(estado.comentarioUsuarioAlAbrir) ||
    norm(final.comentarioAgente) !== norm(estado.comentarioAgenteAlAbrir)
  return {
    usoGemCalidad: true,
    ...(estado.ultimaAt ? { usoGemCalidadAt: estado.ultimaAt } : {}),
    usoGemCalidadVeces: estado.veces,
    editoTrasGem: edito,
  }
}

/** Lee la trazabilidad de un documento de gestión; `uso` undefined = gestión anterior a la mejora. */
export function leerTrazabilidadGemCc(data: Record<string, unknown>): {
  usoGemCalidad?: boolean
  usoGemCalidadAt?: string
  usoGemCalidadVeces?: number
  editoTrasGem?: boolean
} {
  if (typeof data.usoGemCalidad !== 'boolean') return {}
  return {
    usoGemCalidad: data.usoGemCalidad,
    ...(typeof data.usoGemCalidadAt === 'string' && data.usoGemCalidadAt
      ? { usoGemCalidadAt: data.usoGemCalidadAt }
      : {}),
    usoGemCalidadVeces: Number(data.usoGemCalidadVeces) || 0,
    editoTrasGem: data.editoTrasGem === true,
  }
}

export function horaSvGemCc(iso: string | undefined): string {
  const ms = Date.parse(String(iso || ''))
  if (!Number.isFinite(ms)) return ''
  try {
    return new Intl.DateTimeFormat('es-SV', {
      timeZone: 'America/El_Salvador',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(new Date(ms))
  } catch {
    return ''
  }
}

export type EtiquetaGemCc = { texto: string; detalle: string; tono: 'ok' | 'aviso' | 'neutro' }

/** Etiqueta para revisión; null si la gestión es anterior a la mejora (no se acusa a nadie). */
export function etiquetaUsoGemCc(t: {
  usoGemCalidad?: boolean
  usoGemCalidadAt?: string
  usoGemCalidadVeces?: number
  editoTrasGem?: boolean
}): EtiquetaGemCc | null {
  if (typeof t.usoGemCalidad !== 'boolean') return null
  if (!t.usoGemCalidad) return { texto: 'No consultó Gem', detalle: '', tono: 'aviso' }
  const hora = horaSvGemCc(t.usoGemCalidadAt)
  const veces = Number(t.usoGemCalidadVeces) || 0
  const detalle = [hora ? `Abrió el Gem: ${hora}` : '', veces > 1 ? `${veces} veces` : '']
    .filter(Boolean)
    .join(' · ')
  return t.editoTrasGem === true
    ? { texto: 'Consultó Gem · editó después', detalle, tono: 'ok' }
    : { texto: 'Consultó Gem · sin cambios', detalle, tono: 'neutro' }
}
