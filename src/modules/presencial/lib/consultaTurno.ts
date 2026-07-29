/** URL pública de seguimiento del turno (fila virtual en el móvil del ciudadano). */
export function urlConsultaTurno(turnoId: string): string {
  return `${window.location.origin}/consulta?t=${encodeURIComponent(turnoId)}`
}
