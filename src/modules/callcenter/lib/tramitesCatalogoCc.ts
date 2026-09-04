/**
 * Trámites del catálogo de Conocimiento (VIGENTE vía kbPublicado + BORRADOR vía kbFichas)
 * mapeados a ListaMaestraDoc para el selector del Call Center.
 */
import type { ListaMaestraDoc } from '@/types/siac'
import { ordenarListasMaestras } from '../../mantenimiento/lib/catalogoUnificado'
import type { KbPublicado } from '@/modules/conocimiento/api/kbPublicado'
import type { KbFicha } from '@/types/conocimiento'
import { esNombreCubiertoPorTramParaguas, tramiteEsParaguasMotivos, tramitesListTram } from './catalogoOperativo130'

export const CC_CAT_KB_VIGENTE = 'KB_VIGENTE'
export const CC_CAT_KB_BORRADOR = 'KB_BORRADOR'
export const CC_CAT_KB_REVISION = 'KB_REVISION'
export const CC_CAT_KB_OBSERVADO = 'KB_OBSERVADO'
export const CC_CAT_KB_APROBADO = 'KB_APROBADO'

/** Etiqueta corta del estado para el badge del selector. */
export function etiquetaEstadoKb(estado: string): string {
  switch (estado) {
    case 'VIGENTE':
      return 'vigente'
    case 'BORRADOR':
      return 'borrador'
    case 'EN_REVISION':
      return 'revisión'
    case 'OBSERVADO':
      return 'observado'
    case 'APROBADO':
      return 'aprobado'
    default:
      return estado.toLowerCase()
  }
}

/** codCategoria del badge según estado de la ficha. */
export function catSegunEstado(estado: string): string {
  switch (estado) {
    case 'VIGENTE':
      return CC_CAT_KB_VIGENTE
    case 'BORRADOR':
      return CC_CAT_KB_BORRADOR
    case 'EN_REVISION':
      return CC_CAT_KB_REVISION
    case 'OBSERVADO':
      return CC_CAT_KB_OBSERVADO
    case 'APROBADO':
      return CC_CAT_KB_APROBADO
    default:
      return CC_CAT_KB_BORRADOR
  }
}

function fold(s: string): string {
  return String(s || '')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
}

/** Legacy — usado si Firestore no tiene patrones #OP130#. */
const PATRONES_CUBIERTOS_LIST_TRAM: RegExp[] = [
  /renuncia voluntaria|preaviso.*renuncia|pagos diferidos.*renuncia|notificacion de renuncia/,
  /rncam/,
  /personalidad juridica|constituir organizaciones|juntas? directivas?|contratos? colectivos?|renuncia sindical|descuento sindical|estatutos|libros sindicales|certificaciones de diligencias/,
  /denuncia anonima|solicitud de inspeccion especial/,
]

/**
 * Fichas del catálogo de Conocimiento ya cubiertas por un LIST_TRAM puente.
 * Patrones desde `#OP130#` en Firestore o legacy en catalogoOperativo130.ts.
 */
export function esTramiteCubiertoPorListTram(
  nombre: string,
  listasTram?: ListaMaestraDoc[]
): boolean {
  if (listasTram?.length) {
    return tramitesListTram(listasTram)
      .filter((t) => tramiteEsParaguasMotivos(listasTram, t.codLista))
      .some((t) => esNombreCubiertoPorTramParaguas(nombre, [t]))
  }
  const f = fold(nombre)
  if (!f) return false
  if (/sindical/.test(f) && !/renuncia sindical|descuento sindical/.test(f)) return false
  return PATRONES_CUBIERTOS_LIST_TRAM.some((re) => re.test(f))
}

/** Trámites VIGENTES del catálogo de Conocimiento (kbPublicado). */
export function tramitesDesdeKbPublicado(
  publicados: KbPublicado[],
  listasTram?: ListaMaestraDoc[]
): ListaMaestraDoc[] {
  return publicados
    .filter((p) => !esTramiteCubiertoPorListTram(p.nombre, listasTram))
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

/** Trámites del catálogo de Conocimiento (kbFichas) en cualquier estado
 *  excepto OBSOLETO. Incluye BORRADOR, EN_REVISION, OBSERVADO, APROBADO, VIGENTE. */
export function tramitesDesdeKbFichas(
  fichas: KbFicha[],
  listasTram?: ListaMaestraDoc[]
): ListaMaestraDoc[] {
  return fichas
    .filter((f) => f.estado !== 'OBSOLETO')
    .filter((f) => !esTramiteCubiertoPorListTram(f.nombre, listasTram))
    .map((f) => ({
      codCategoria: catSegunEstado(f.estado),
      categoria: `Catálogo (${etiquetaEstadoKb(f.estado)})`,
      codLista: f.servicioId,
      lista: f.nombre,
      descripcion: etiquetaEstadoKb(f.estado),
      direccionVinculada: f.direccionId,
      orden: 0,
      activo: true,
    }))
}

/** @deprecated usar tramitesDesdeKbFichas (incluye todos los estados no obsoletos). */
export function tramitesDesdeKbFichasBorrador(fichas: KbFicha[]): ListaMaestraDoc[] {
  return tramitesDesdeKbFichas(fichas)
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
  return ordenarListasMaestras(out)
}
