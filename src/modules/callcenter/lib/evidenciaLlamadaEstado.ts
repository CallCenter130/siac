/**
 * Llamada entrante mientras el agente no está disponible.
 *
 * Pausa: el bridge 1.4.1 manda `estadoAgente` (y `tipoPausa` / `estadoDesdeMs`
 * si los leyó) en el INICIO y, antes de la llamada, en `MTPS_AGENT_STATE`.
 * Calificando: la llamada anterior ya colgó (evento FIN) y la gestión de
 * esa llamada todavía no se cerró en el escritorio, o la planta dice calificando.
 */

export type EstadoNoDisponibleCc = 'pausa' | 'calificando'

export type DecisionEvidenciaLlamada = {
  estado: EstadoNoDisponibleCc
  tipoPausa: string | null
  desdeMs: number | null
}

const PAUSA_GENERICA = [
  'pausa',
  'en pausa',
  'pausa activa',
  'pausado',
  'pausada',
  'pause',
  'paused',
  'aux',
  'break',
  'no disponible',
]

export function textoPlanoEstado(raw: string): string {
  return String(raw || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
}

/** Etiqueta de planta → pausa (con tipo si se reconoce) o calificando. */
export function clasificarEstadoPlanta(raw: string): {
  estado: EstadoNoDisponibleCc
  tipoPausa: string | null
} | null {
  const t = textoPlanoEstado(raw)
  if (!t) return null
  if (
    t === 'calificando' ||
    t === 'calificacion' ||
    t === 'acw' ||
    t === 'wrap' ||
    t === 'wrap-up' ||
    t === 'wrapup' ||
    t === 'post-llamada' ||
    t === 'post llamada' ||
    t === 'tipificando' ||
    t === 'tipificacion'
  ) {
    return { estado: 'calificando', tipoPausa: null }
  }
  let tipoPausa: string | null = null
  if (t.includes('aliment')) tipoPausa = 'PAUSA_ALIMENTICIA'
  else if (t.includes('capacit')) tipoPausa = 'PAUSA_CAPACITACION'
  else if (t.includes('medic')) tipoPausa = 'PAUSA_MEDICA'
  else if (t.includes('sanit')) tipoPausa = 'PAUSA_SANITARIA'
  else if (t.includes('admin')) tipoPausa = 'PAUSA_ADMINISTRATIVA'
  else if (t.includes('mision') || t.includes('oficial')) tipoPausa = 'PAUSA_MISION_OFICIAL'
  const esPausa =
    tipoPausa != null ||
    PAUSA_GENERICA.some((p) => t === p || t.startsWith(p + ' ') || t.endsWith(' ' + p))
  if (!esPausa) return null
  return { estado: 'pausa', tipoPausa }
}

export function estadoAgenteDesdePayload(d: Record<string, unknown>): string {
  return String(d.estadoAgente || d.estadoPlanta || d.estado_agente || '').trim()
}

export function colaDesdePayload(d: Record<string, unknown>): string {
  return String(d.cola || d.queue || d.queueName || '').trim()
}

function tel(raw: string): string {
  return String(raw || '').replace(/\D/g, '')
}

/**
 * El bridge reenvía INICIO cuando llega el código unos segundos después.
 * Eso no es otra llamada.
 */
export function esReenvioDeLaMismaLlamada(
  prev: { enCurso: boolean; telefono: string; callId: string },
  next: { telefono: string; callId: string }
): boolean {
  if (!prev.enCurso) return false
  const a = tel(prev.telefono)
  const b = tel(next.telefono)
  if (!a || a !== b) return false
  const prevId = String(prev.callId || '').trim()
  const nextId = String(next.callId || '').trim()
  if (!prevId || !nextId) return true
  return prevId === nextId
}

export type EstadoPlantaRecordado = {
  estadoAgente: string
  tipoPausa: string
  desdeMs: number | null
}

/**
 * El texto que venga en la llamada gana.
 * Si viene vacío, se usa la pausa que el bridge avisó antes (MTPS_AGENT_STATE).
 * «Disponible» u otra etiqueta que no es pausa no hereda la pausa anterior.
 */
export function resolverEstadoAlEntrar(
  call: { estadoAgente?: string; tipoPausa?: string; estadoDesdeMs?: number | null },
  remembered: EstadoPlantaRecordado | null
): { estadoAgente: string; tipoPausa: string; pausaDesdeMs: number | null } {
  const delMensaje = String(call.estadoAgente || '').trim()
  const tipoMensaje = String(call.tipoPausa || '').trim()
  const desdeMensaje =
    call.estadoDesdeMs && Number.isFinite(call.estadoDesdeMs) && call.estadoDesdeMs > 0
      ? call.estadoDesdeMs
      : null
  if (delMensaje) {
    const esPausa = clasificarEstadoPlanta(delMensaje)?.estado === 'pausa'
    return {
      estadoAgente: delMensaje,
      tipoPausa: tipoMensaje || (esPausa ? remembered?.tipoPausa || '' : ''),
      pausaDesdeMs: desdeMensaje || (esPausa ? remembered?.desdeMs || null : null),
    }
  }
  return {
    estadoAgente: remembered?.estadoAgente || '',
    tipoPausa: tipoMensaje || remembered?.tipoPausa || '',
    pausaDesdeMs: desdeMensaje || remembered?.desdeMs || null,
  }
}

export function debeRegistrarEvidencia(input: {
  estadoPlanta?: string
  /** Texto de tipo de pausa, si el estado vino vacío o sin el motivo. */
  tipoPausaPlanta?: string
  /** Epoch ms en que el bridge vio la pausa por primera vez. */
  pausaDesdeMs?: number | null
  /** Epoch ms en que empezó la calificación (FIN sin gestión cerrada). */
  wrapDesdeMs: number | null
  mismaLlamada: boolean
}): DecisionEvidenciaLlamada | null {
  if (input.mismaLlamada) return null
  const texto = String(input.estadoPlanta || '').trim()
  const tipoTxt = String(input.tipoPausaPlanta || '').trim()
  const planta = clasificarEstadoPlanta(texto)
  const porTipo = clasificarEstadoPlanta(tipoTxt)
  const desdePausa =
    input.pausaDesdeMs && Number.isFinite(input.pausaDesdeMs) && input.pausaDesdeMs > 0
      ? input.pausaDesdeMs
      : null
  if (planta?.estado === 'pausa' || (!texto && porTipo?.estado === 'pausa')) {
    return {
      estado: 'pausa',
      tipoPausa: planta?.tipoPausa || porTipo?.tipoPausa || tipoTxt || null,
      desdeMs: desdePausa,
    }
  }
  if (planta?.estado === 'calificando' || input.wrapDesdeMs) {
    return {
      estado: 'calificando',
      tipoPausa: null,
      desdeMs: input.wrapDesdeMs,
    }
  }
  return null
}

export function idEvidenciaLlamada(uid: string, callId: string, telefono: string): string {
  const idLlamada = String(callId || '').trim() || `tel-${tel(telefono) || 'sin'}`
  const raw = `${uid}_${idLlamada}`
  const limpio = raw.replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 180)
  return limpio || 'sin-id'
}

/** Misma llamada aunque el código llegue después del ANI (ventana de 3 min). */
export function idEvidenciaEstable(
  previa: { id: string; telefono: string; at: number } | null,
  ahora: { uid: string; telefono: string; callId: string; at: number }
): string {
  const fresco = idEvidenciaLlamada(ahora.uid, ahora.callId, ahora.telefono)
  if (!previa) return fresco
  if (ahora.at - previa.at > 180_000) return fresco
  if (tel(previa.telefono) && tel(previa.telefono) === tel(ahora.telefono)) return previa.id
  return fresco
}

export function marcaTiempoElSalvador(ms: number): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/El_Salvador',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date(ms))
  const pick = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((p) => p.type === type)?.value || '00'
  return `${pick('year')}-${pick('month')}-${pick('day')}T${pick('hour')}:${pick('minute')}:${pick('second')}-06:00`
}

export function duracionEnEstado(desdeMs: number | null, ahoraMs: number): string {
  if (!desdeMs || !Number.isFinite(desdeMs)) return 'sin marca de inicio'
  const seg = Math.max(0, Math.floor((ahoraMs - desdeMs) / 1000))
  const m = Math.floor(seg / 60)
  const s = seg % 60
  if (m >= 60) {
    const h = Math.floor(m / 60)
    return `${h} h ${m % 60} min`
  }
  return `${m} min ${String(s).padStart(2, '0')} s`
}

export function etiquetaEstadoNoDisponible(estado: EstadoNoDisponibleCc): string {
  return estado === 'pausa' ? 'Pausa activa' : 'Calificando'
}

export function textoAvisoLlamada(input: {
  nombre: string
  email: string
  estado: EstadoNoDisponibleCc
  tipoPausa: string | null
  desde: string | null
  duracion: string
  telefono: string
  callId: string
  extension: string
  cola: string
  ts: string
  ruta: string
}): string {
  const estado = etiquetaEstadoNoDisponible(input.estado)
  const tipo = input.tipoPausa ? ` (${input.tipoPausa})` : ''
  return [
    '⚠️ Llamada entrante en pausa/calificando',
    `Agente: ${input.nombre || 'Sin nombre'} (${input.email})`,
    `Estado: ${estado}${tipo}`,
    `En ese estado desde: ${input.desde || 'sin marca de inicio'}`,
    `Duración en el estado: ${input.duracion}`,
    `Teléfono: ${input.telefono || '—'}`,
    `Id llamada planta: ${input.callId || 'no expuesto'}`,
    `Extensión: ${input.extension || '—'}`,
    `Cola: ${input.cola || 'no expuesta por la planta'}`,
    `Hora: ${input.ts}`,
    `Ruta: ${input.ruta || '/callcenter'}`,
  ].join('\n')
}
