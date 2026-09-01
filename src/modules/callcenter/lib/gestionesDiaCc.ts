/**
 * Ranking diario de gestiones CC por colaborador.
 * Claves de mapa sin `.` ni `@` (Firestore interpreta puntos como ruta anidada).
 */

export type ColaboradorGestionesDia = {
  email: string
  nombre: string
  count: number
}

export type GestionesDiaCc = {
  fecha: string
  total: number
  porAgente: Record<string, ColaboradorGestionesDia>
  actualizadoEn: string
}

export function emailDocKey(email: string): string {
  return email.trim().toLowerCase().replace(/[.@]/g, '_')
}

/** APELLIDOS, NOMBRES — mismo orden que el tablero operativo del 130. */
export function nombreRankingColaborador(opts: {
  nombres?: string
  apellidos?: string
  email: string
}): string {
  const apellidos = (opts.apellidos || '').trim().toUpperCase()
  const nombres = (opts.nombres || '').trim().toUpperCase()
  if (apellidos && nombres) return `${apellidos}, ${nombres}`
  if (apellidos || nombres) return apellidos || nombres
  const local = (opts.email.split('@')[0] || opts.email).trim()
  return local.replace(/[._]+/g, ' ').toUpperCase() || opts.email.toUpperCase()
}

export function gestionesDiaVacio(fecha: string, actualizadoEn = ''): GestionesDiaCc {
  return {
    fecha,
    total: 0,
    porAgente: {},
    actualizadoEn,
  }
}

export function aplicarGestionRanking(
  prev: GestionesDiaCc,
  opts: { email: string; nombre?: string; actualizadoEn: string }
): GestionesDiaCc {
  const email = opts.email.trim().toLowerCase()
  const key = emailDocKey(email)
  const actual = prev.porAgente[key]
  const nombre = (
    (opts.nombre || '').trim() ||
    actual?.nombre ||
    nombreRankingColaborador({ email })
  ).toUpperCase()
  return {
    fecha: prev.fecha,
    total: prev.total + 1,
    porAgente: {
      ...prev.porAgente,
      [key]: {
        email,
        nombre,
        count: (actual?.count || 0) + 1,
      },
    },
    actualizadoEn: opts.actualizadoEn,
  }
}

export function rankingGestionesDia(
  porAgente: Record<string, ColaboradorGestionesDia>
): ColaboradorGestionesDia[] {
  return Object.values(porAgente)
    .filter((a) => a.count > 0 && a.email)
    .sort(
      (a, b) => b.count - a.count || a.nombre.localeCompare(b.nombre, 'es', { sensitivity: 'base' })
    )
}

export function etiquetaFechaRanking(fechaIso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(fechaIso)
  if (!m) return fechaIso
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 18, 0, 0))
  try {
    return new Intl.DateTimeFormat('es-SV', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      timeZone: 'America/El_Salvador',
    }).format(d)
  } catch {
    return fechaIso
  }
}
