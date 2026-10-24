/**
 * Código de turno y corte del día operativo. Sin Firestore.
 * `api/turnos.ts` los reexporta; la pantalla sigue importándolos de ahí.
 */

/** El Salvador no tiene horario de verano, pero se resuelve por zona igual para no depender del reloj del equipo. */
const ZONA_HORARIA = 'America/El_Salvador'

/** Fecha operativa `YYYY-MM-DD` — marca el corte diario del correlativo. */
export function fechaOperativa(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: ZONA_HORARIA,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now)
}

export function colaStateDocId(sedeId: string, colaId: string): string {
  return `${sedeId}_${colaId}`
}

export function turnoDocId(sedeId: string, colaId: string, fecha: string, secuencia: number): string {
  return `${sedeId}_${colaId}_${fecha.replace(/-/g, '')}_${String(secuencia).padStart(3, '0')}`
}

export function formatCodigoTurno(prefijo: string, secuencia: number): string {
  return `${prefijo}-${String(secuencia).padStart(3, '0')}`
}
