/**
 * Catálogo unificado STT ↔ ATUS (F1.2).
 * `servicios.tramiteCod` = `LIST_TRAM.codLista` cuando el mismo trámite existe en ambos canales.
 */
import type { ListaMaestraDoc, Servicio } from '@/types/siac'

export function normalizarTramiteCod(cod: string | undefined | null): string {
  return String(cod || '')
    .trim()
    .toUpperCase()
}

/** Índice servicioId → trámite ATUS (solo los que tienen puente). */
export function mapaServicioATramite(servicios: Servicio[]): Map<string, string> {
  const m = new Map<string, string>()
  for (const s of servicios) {
    const t = normalizarTramiteCod(s.tramiteCod)
    if (t) m.set(s.servicioId, t)
  }
  return m
}

/** Índice trámite ATUS → servicios vinculados. */
export function mapaTramiteAServicios(servicios: Servicio[]): Map<string, Servicio[]> {
  const m = new Map<string, Servicio[]>()
  for (const s of servicios) {
    const t = normalizarTramiteCod(s.tramiteCod)
    if (!t) continue
    const list = m.get(t) || []
    list.push(s)
    m.set(t, list)
  }
  return m
}

export function tramiteDeServicio(
  servicios: Servicio[],
  servicioId: string | undefined
): string | undefined {
  if (!servicioId) return undefined
  const s = servicios.find((x) => x.servicioId === servicioId)
  const t = normalizarTramiteCod(s?.tramiteCod)
  return t || undefined
}

/** Filas LIST_TRAM activas (para selects de bitácora). */
export function tramitesAtus(listas: ListaMaestraDoc[]): ListaMaestraDoc[] {
  return listas
    .filter((r) => r.codCategoria === 'LIST_TRAM' && r.activo !== false)
    .sort((a, b) => a.orden - b.orden || a.lista.localeCompare(b.lista, 'es'))
}

/**
 * Resuelve el código de bitácora al emitir desde la botonera STT:
 * 1) `servicio.tramiteCod` si existe
 * 2) coincidencia exacta de nombre con LIST_TRAM.lista (fallback suave)
 */
export function resolverTramiteParaServicio(
  servicio: Pick<Servicio, 'servicioId' | 'nombre' | 'tramiteCod'>,
  listas: ListaMaestraDoc[]
): { tramiteCod: string; tramiteNombre: string } | null {
  const tramites = tramitesAtus(listas)
  const cod = normalizarTramiteCod(servicio.tramiteCod)
  if (cod) {
    const hit = tramites.find((t) => normalizarTramiteCod(t.codLista) === cod)
    return {
      tramiteCod: cod,
      tramiteNombre: hit?.lista || servicio.nombre,
    }
  }
  const nombre = servicio.nombre.trim().toLowerCase()
  if (!nombre) return null
  const porNombre = tramites.find((t) => t.lista.trim().toLowerCase() === nombre)
  if (!porNombre) return null
  return {
    tramiteCod: normalizarTramiteCod(porNombre.codLista),
    tramiteNombre: porNombre.lista,
  }
}
