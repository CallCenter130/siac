/**
 * Parser del HTML cmstat (vistadashdesempeno_optimize.php).
 * Tabla fija: totales → agentes/TMO/espera → % accesibilidad/ocupación/NS.
 */

export type MetricasDesempenoCc = {
  totalLlamadas: number
  contestadas: number
  noContestadas: number
  agentesConectados: number
  tmoSeg: number
  llamadasEspera: number
  accesibilidadPct: number
  ocupacionPct: number
  nivelServicioPct: number
}

export type DesempenoParseResult = {
  metricas: MetricasDesempenoCc
  rangoDatos?: string
  fechaTablero?: string
}

function num(raw: string): number {
  const n = Number(String(raw).replace(/[^\d.-]/g, ''))
  return Number.isFinite(n) ? n : 0
}

function pct(raw: string): number {
  return num(raw)
}

/** Extrae celdas &lt;th&gt;…&lt;/th&gt; en orden. */
export function parseDesempenoHtmlCc(html: string): DesempenoParseResult | null {
  if (!html || typeof html !== 'string') return null
  const ths = [...html.matchAll(/<th[^>]*>([\s\S]*?)<\/th>/gi)].map((m) =>
    m[1].replace(/<[^>]+>/g, '').trim()
  )
  if (ths.length < 9) return null

  const metricas: MetricasDesempenoCc = {
    totalLlamadas: num(ths[0]),
    contestadas: num(ths[1]),
    noContestadas: num(ths[2]),
    agentesConectados: num(ths[3]),
    tmoSeg: num(ths[4]),
    llamadasEspera: num(ths[5]),
    accesibilidadPct: pct(ths[6]),
    ocupacionPct: pct(ths[7]),
    nivelServicioPct: pct(ths[8]),
  }

  const rango =
    html.match(/Datos desde las\s+([^<]+)/i)?.[1]?.replace(/\s+/g, ' ').trim() ||
    undefined
  const fechaTablero =
    html.match(/<p>([^<]*\d{4})<\/p>/i)?.[1]?.trim() || undefined

  return { metricas, rangoDatos: rango, fechaTablero }
}

/** Slots oficiales (hora America/El_Salvador). */
export const SLOTS_DESEMPENO_CC = [
  { id: '06', hour: 6, label: '06:00' },
  { id: '09', hour: 9, label: '09:00' },
  { id: '13', hour: 13, label: '13:00' },
  { id: '15', hour: 15, label: '15:00' },
  { id: '18', hour: 18, label: '18:00' },
] as const

export type SlotDesempenoId = (typeof SLOTS_DESEMPENO_CC)[number]['id']

/** Hora actual en El Salvador (0–23). */
export function horaSvAhora(d = new Date()): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/El_Salvador',
    hour: 'numeric',
    hour12: false,
  }).formatToParts(d)
  const raw = Number(parts.find((p) => p.type === 'hour')?.value ?? '0')
  return raw === 24 ? 0 : raw
}

export function minutoSvAhora(d = new Date()): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/El_Salvador',
    minute: 'numeric',
  }).formatToParts(d)
  return Number(parts.find((p) => p.type === 'minute')?.value ?? '0')
}

/**
 * Slot activo si estamos en esa hora y dentro de los primeros `ventanaMin` minutos
 * (evita reintentos inútiles todo el día).
 */
export function slotActivoAhora(
  ventanaMin = 12,
  d = new Date()
): (typeof SLOTS_DESEMPENO_CC)[number] | null {
  const h = horaSvAhora(d)
  const m = minutoSvAhora(d)
  if (m >= ventanaMin) return null
  return SLOTS_DESEMPENO_CC.find((s) => s.hour === h) ?? null
}

/** Slot más reciente cuya hora ya inició (para captura manual o recuperación). */
export function slotParaCapturaManual(
  d = new Date()
): (typeof SLOTS_DESEMPENO_CC)[number] {
  const h = horaSvAhora(d)
  let best: (typeof SLOTS_DESEMPENO_CC)[number] = SLOTS_DESEMPENO_CC[0]
  for (const s of SLOTS_DESEMPENO_CC) {
    if (s.hour <= h) best = s
  }
  return best
}

/**
 * Devuelve el slot automático pendiente para capturar ahora:
 * 1) Si estamos en la ventana inicial de un slot y aún no existe hoy, lo devuelve.
 * 2) Si ya pasó la hora de un slot y el último slot alcanzado aún no existe hoy,
 *    lo devuelve para capturar sin exigir estar conectado justo en los primeros 12 min.
 */
export function slotPendienteParaCapturarAhora(
  hoySnaps: ReadonlyArray<{ slot: SlotDesempenoId }>,
  ventanaMin = 12,
  d = new Date()
): (typeof SLOTS_DESEMPENO_CC)[number] | null {
  const guardados = new Set(hoySnaps.map((s) => s.slot))
  const enVentana = slotActivoAhora(ventanaMin, d)
  if (enVentana && !guardados.has(enVentana.id)) return enVentana

  const h = horaSvAhora(d)
  let ultimoAlcanzado: (typeof SLOTS_DESEMPENO_CC)[number] | null = null
  for (const s of SLOTS_DESEMPENO_CC) {
    if (s.hour <= h) ultimoAlcanzado = s
  }
  if (!ultimoAlcanzado || guardados.has(ultimoAlcanzado.id)) return null
  return ultimoAlcanzado
}
