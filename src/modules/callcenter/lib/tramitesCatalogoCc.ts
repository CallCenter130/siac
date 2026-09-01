/**
 * Trámites del catálogo de Conocimiento (VIGENTE vía kbPublicado + BORRADOR vía kbFichas)
 * mapeados a ListaMaestraDoc para el selector del Call Center.
 */
import type { ListaMaestraDoc } from '@/types/siac'
import type { KbPublicado } from '@/modules/conocimiento/api/kbPublicado'
import type { KbFicha } from '@/types/conocimiento'

export const CC_CAT_KB_VIGENTE = 'KB_VIGENTE'
export const CC_CAT_KB_BORRADOR = 'KB_BORRADOR'

function fold(s: string): string {
  return String(s || '')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
}

/**
 * Fichas del catálogo de Conocimiento ya cubiertas por un LIST_TRAM puente
 * (REN_VOL, RNCAM, ORG_SOCIALES). No se muestran como trámite separado para
 * evitar fragmentar el trámite único; el agente las ve como motivos bajo el
 * LIST_TRAM correspondiente y el modal "Trámite" resuelve la ficha rica.
 */
const PATRONES_CUBIERTOS_LIST_TRAM: RegExp[] = [
  /renuncia voluntaria|preaviso.*renuncia|pagos diferidos.*renuncia|notificacion de renuncia/,
  /rncam/,
  /personalidad juridica|constituir organizaciones|juntas? directivas?|contratos? colectivos?|renuncia sindical|descuento sindical|estatutos|libros sindicales|certificaciones de diligencias/,
]

export function esTramiteCubiertoPorListTram(nombre: string): boolean {
  const f = fold(nombre)
  if (!f) return false
  // Renuncia sindical se excluye del cubierto por REN_VOL (es ORG_SOCIALES).
  if (/sindical/.test(f) && !/renuncia sindical|descuento sindical/.test(f)) return false
  return PATRONES_CUBIERTOS_LIST_TRAM.some((re) => re.test(f))
}

/** Trámites VIGENTES del catálogo de Conocimiento (kbPublicado). */
export function tramitesDesdeKbPublicado(publicados: KbPublicado[]): ListaMaestraDoc[] {
  return publicados
    .filter((p) => !esTramiteCubiertoPorListTram(p.nombre))
    .map((p) => ({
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
    .filter((f) => !esTramiteCubiertoPorListTram(f.nombre))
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
