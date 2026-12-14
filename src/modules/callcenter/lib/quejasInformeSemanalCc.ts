/**
 * Informe Semanal CC → sección final «5. Quejas».
 * Se arma con las mismas filas de captura que ya lee el informe (una consulta por día a `gestiones`),
 * sin lecturas adicionales.
 *
 * - Queja = gestión cuyo tipo de servicio contiene «QUEJA» (p. ej. «BUZON DE QUEJAS»), igual que el
 *   KPI «Quejas» de la sección 2.
 * - Dirección = «Dirección denunciada» del buzón de quejas (`seccionServicio.quejas.direccion`).
 * - Motivos = motivos de la gestión; una queja con varios motivos cuenta en cada uno.
 */
import type { ConteoEtiquetaPct, FilaCapturaSemanalCc } from './informeSemanalCc'

export const MAX_RESUMEN_QUEJA = 220

export type DetalleQuejaSemanalCc = {
  gestionId: string
  fechaSv: string
  /** HH:MM hora SV ('' si no hay). */
  hora: string
  ticket: string
  direccion: string
  sede: string
  motivos: string[]
  canal: string
  tipoServicio: string
  colaborador: string
  /** Correo del colaborador (para resolver su nombre según registro). */
  colaboradorEmail?: string
  resumen: string
}

export type ResumenQuejasSemanalCc = {
  total: number
  porDireccion: ConteoEtiquetaPct[]
  porMotivo: ConteoEtiquetaPct[]
  detalle: DetalleQuejaSemanalCc[]
}

const fold = (s: string) =>
  String(s || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .trim()

export function esQuejaSemanalCc(tipoServicio: string): boolean {
  return fold(tipoServicio).includes('QUEJA')
}

/** Oculta correos, teléfonos y documentos (DUI/NIT) que el usuario haya escrito en su comentario. */
export function ocultarDatosPersonalesQueja(texto: string): string {
  return String(texto || '')
    .replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, '[correo]')
    .replace(/\b\d{4}-\d{6}-\d{3}-\d\b/g, '[documento]')
    .replace(/\b\d{8}-\d\b/g, '[documento]')
    .replace(/(?<!\d)(?:\+?503[\s-]?)?\d{4}[\s-]?\d{4}(?!\d)/g, '[teléfono]')
    .replace(/\s+/g, ' ')
    .trim()
}

export function recortarTextoQueja(texto: string, max = MAX_RESUMEN_QUEJA): string {
  const t = String(texto || '').trim()
  return t.length > max ? `${t.slice(0, max - 1).trimEnd()}…` : t
}

function horaSvDeIso(iso?: string): string {
  const ms = Date.parse(String(iso || ''))
  if (!Number.isFinite(ms)) return ''
  const d = new Date(ms - 6 * 3600_000)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${p(d.getUTCHours())}:${p(d.getUTCMinutes())}`
}

function contar(mapa: Map<string, { label: string; count: number }>, label: string) {
  const key = fold(label) || 'SIN DATO'
  const prev = mapa.get(key)
  if (prev) prev.count++
  else mapa.set(key, { label: label.trim() || 'Sin dato', count: 1 })
}

function aLista(mapa: Map<string, { label: string; count: number }>, base: number): ConteoEtiquetaPct[] {
  return Array.from(mapa.entries())
    .map(([key, v]) => ({ key, label: v.label, count: v.count, pct: base ? Math.round((v.count / base) * 1000) / 10 : 0 }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, 'es'))
}

export function resumirQuejasInformeSemanalCc(filas: FilaCapturaSemanalCc[]): ResumenQuejasSemanalCc {
  const quejas = filas.filter((f) => esQuejaSemanalCc(f.tipoServicio))
  const dir = new Map<string, { label: string; count: number }>()
  const mot = new Map<string, { label: string; count: number }>()
  const detalle: DetalleQuejaSemanalCc[] = []

  for (const f of quejas) {
    const direccion = (f.quejaDireccion || '').trim()
    contar(dir, direccion || 'Sin dirección')
    const motivos = Array.from(new Set((f.motivos || []).map((m) => m.trim()).filter(Boolean)))
    if (motivos.length === 0) contar(mot, 'Sin motivo')
    else for (const m of motivos) contar(mot, m)
    detalle.push({
      gestionId: f.gestionId || '',
      fechaSv: f.fechaSv,
      hora: horaSvDeIso(f.registradoEn),
      ticket: (f.casoId || '').trim() || f.gestionId || '',
      direccion: direccion || 'Sin dirección',
      sede: (f.quejaSede || '').trim(),
      motivos,
      canal: (f.canal || '').trim(),
      tipoServicio: (f.tipoServicio || '').trim(),
      colaborador: (f.agenteNombre || '').trim() || (f.agenteEmail || '').split('@')[0] || '',
      colaboradorEmail: (f.agenteEmail || '').trim().toLowerCase(),
      resumen: recortarTextoQueja(ocultarDatosPersonalesQueja(f.comentarioUsuario || '')),
    })
  }
  detalle.sort((a, b) => a.fechaSv.localeCompare(b.fechaSv) || a.hora.localeCompare(b.hora))
  return {
    total: quejas.length,
    porDireccion: aLista(dir, quejas.length),
    porMotivo: aLista(mot, quejas.length),
    detalle,
  }
}
