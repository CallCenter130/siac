function comoFecha(valor: unknown): Date | null {
  if (valor == null || valor === '') return null
  if (valor instanceof Date) return Number.isNaN(valor.getTime()) ? null : valor
  if (typeof valor === 'string' || typeof valor === 'number') {
    const fecha = new Date(valor)
    return Number.isNaN(fecha.getTime()) ? null : fecha
  }
  if (typeof valor === 'object') {
    const marca = valor as { toDate?: () => Date; seconds?: number }
    if (typeof marca.toDate === 'function') {
      try {
        const fecha = marca.toDate()
        if (fecha instanceof Date && !Number.isNaN(fecha.getTime())) return fecha
      } catch {
        return null
      }
    }
    if (typeof marca.seconds === 'number') {
      const fecha = new Date(marca.seconds * 1000)
      return Number.isNaN(fecha.getTime()) ? null : fecha
    }
  }
  return null
}

/** ISO 8601, para ordenar y para `new Date`. Vacío si el valor no es una fecha. */
export function fechaIso(valor: unknown): string {
  const fecha = comoFecha(valor)
  return fecha ? fecha.toISOString() : ''
}

/** Fecha y hora en español, para mostrar en pantalla. */
export function fechaLegible(valor: unknown): string {
  const fecha = comoFecha(valor)
  if (!fecha) return ''
  return fecha.toLocaleString('es-SV', { dateStyle: 'medium', timeStyle: 'short' })
}
