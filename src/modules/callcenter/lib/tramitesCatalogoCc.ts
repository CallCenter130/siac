/**
 * Trámites del catálogo de Conocimiento (VIGENTE vía kbPublicado + BORRADOR vía kbFichas)
 * mapeados a ListaMaestraDoc para el selector del Call Center.
 */
import type { ListaMaestraDoc } from '@/types/siac'
import type { KbPublicado } from '@/modules/conocimiento/api/kbPublicado'
import type { KbFicha } from '@/types/conocimiento'

export const CC_CAT_KB_VIGENTE = 'KB_VIGENTE'
export const CC_CAT_KB_BORRADOR = 'KB_BORRADOR'

/** Trámites VIGENTES del catálogo de Conocimiento (kbPublicado). */
export function tramitesDesdeKbPublicado(publicados: KbPublicado[]): ListaMaestraDoc[] {
  return publicados.map((p) => ({
    codCategoria: CC_CAT_KB_VIGENTE,
    categoria: 'Catálogo (vigente)',
    codLista: p.servicioId,
    lista: p.nombre,
    descripcion: 'vigente',
    direccionVinculada: p.direccionId,
    orden: 0,
    activo: true,
  }))
}

/** Trámites BORRADOR del catálogo de Conocimiento (kbFichas). */
export function tramitesDesdeKbFichasBorrador(fichas: KbFicha[]): ListaMaestraDoc[] {
  return fichas
    .filter((f) => f.estado === 'BORRADOR')
    .map((f) => ({
      codCategoria: CC_CAT_KB_BORRADOR,
      categoria: 'Catálogo (borrador)',
      codLista: f.servicioId,
      lista: f.nombre,
      descripcion: 'borrador',
      direccionVinculada: f.direccionId,
      orden: 0,
      activo: true,
    }))
}

/** Dedupe por nombre (case-insensitive) preservando el primer visto. */
export function dedupPorNombre(opciones: ListaMaestraDoc[]): ListaMaestraDoc[] {
  const seen = new Set<string>()
  const out: ListaMaestraDoc[] = []
  for (const o of opciones) {
    const k = o.lista.trim().toUpperCase()
    if (!k || seen.has(k)) continue
    seen.add(k)
    out.push(o)
  }
  return out
}
