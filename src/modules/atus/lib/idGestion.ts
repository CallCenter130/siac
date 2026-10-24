/**
 * Id determinista de una gestión ATUS.
 * Mismo contenido, mismo turno y mismo minuto (El Salvador) → mismo id.
 * Formato: G_{hash(keyAtus)}_{turno|sinTurno}_{yyyyMMddHHmm}_{hash(contenido)}.
 * El segundo `setDoc` no crea otra fila.
 */

const ZONA = 'America/El_Salvador'

export function minutoOperativoSv(ahora: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: ZONA,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(ahora)
  const tomar = (tipo: Intl.DateTimeFormatPartTypes) =>
    parts.find((p) => p.type === tipo)?.value || ''
  const hora = tomar('hour') === '24' ? '00' : tomar('hour')
  return `${tomar('year')}${tomar('month')}${tomar('day')}${hora}${tomar('minute')}`
}

/** FNV-1a 32 bits, 8 hex. Estable entre navegador y pruebas. */
export function hashCorto(texto: string): string {
  let h = 0x811c9dc5
  for (let i = 0; i < texto.length; i++) {
    h ^= texto.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return (h >>> 0).toString(16).padStart(8, '0')
}

export function contenidoGestionCanonico(campos: Record<string, string>): string {
  return Object.keys(campos)
    .sort()
    .map((k) => `${k}=${campos[k]}`)
    .join('|')
}

export function gestionIdDeterminista(input: {
  keyAtus: string
  turnoId?: string
  contenido: string
  ahora?: Date
}): string {
  // El id no lleva el documento de identidad: solo un hash de la llave.
  const key = hashCorto(input.keyAtus.trim().toUpperCase())
  const turno = (input.turnoId?.trim() || 'sinTurno').replace(/[^A-Za-z0-9_-]/g, '_')
  const minuto = minutoOperativoSv(input.ahora ?? new Date())
  return `G_${key}_${turno}_${minuto}_${hashCorto(input.contenido)}`
}

export const MENSAJE_GESTION_YA_REGISTRADA = 'Gestión ya registrada'
