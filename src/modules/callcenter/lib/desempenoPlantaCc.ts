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
