/**
 * Cita presencial soft (DERIVADA_PRESENCIAL) — token, URL, espejo público.
 */
import { doc, setDoc } from 'firebase/firestore'
import { getSiacFirestore } from '@/core/firebase'

export type CitaEstadoCc = 'PROGRAMADA' | 'PRESENTADO' | 'NO_PRESENTADO'

export type CitaPresencialInput = {
  fecha: string // YYYY-MM-DD
  hora: string // HH:mm
  sedeId: string
  sedeNombre: string
  emailSeguimiento: string
  notas?: string
  servicioId?: string
}

export function generarCitaToken(): string {
  const bytes = new Uint8Array(16)
  crypto.getRandomValues(bytes)
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
}

/** Combina fecha+hora America/El_Salvador → ISO UTC aproximado (offset fijo -06). */
export function citaProgramadaAtIso(fecha: string, hora: string): string {
  const f = fecha.trim()
  const h = hora.trim().slice(0, 5)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(f) || !/^\d{2}:\d{2}$/.test(h)) {
    throw new Error('Fecha u hora de cita inválida')
  }
  // SV no cambia DST: UTC-6
  return new Date(`${f}T${h}:00-06:00`).toISOString()
}

export function urlSeguimientoCita(gestionId: string, token: string): string {
  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://siac-mtps.web.app'
  const u = new URL('/seguimiento', origin)
  u.searchParams.set('g', gestionId)
  u.searchParams.set('k', token)
  return u.toString()
}

export function emailValido(raw: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(raw || '').trim())
}

/** Espejo público sin PII (lectura anónima get-only). */
export async function escribirCitaSeguimientoPublico(opts: {
  token: string
  gestionId: string
  citaProgramadaAt: string
  sedeId: string
  sedeNombre: string
  tipoServicio: string
  estadoCita: CitaEstadoCc
}): Promise<void> {
  await setDoc(doc(getSiacFirestore(), 'citaSeguimiento', opts.token), {
    gestionId: opts.gestionId,
    citaProgramadaAt: opts.citaProgramadaAt,
    sedeId: opts.sedeId,
    sedeNombre: opts.sedeNombre,
    tipoServicio: opts.tipoServicio,
    estadoCita: opts.estadoCita,
    actualizadoEn: new Date().toISOString(),
  })
}

export async function actualizarCitaSeguimientoPublico(
  token: string,
  patch: { estadoCita: CitaEstadoCc }
): Promise<void> {
  await setDoc(
    doc(getSiacFirestore(), 'citaSeguimiento', token),
    { ...patch, actualizadoEn: new Date().toISOString() },
    { merge: true }
  )
}
