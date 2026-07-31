/**
 * Alcance operativo del agente (F05.14 · doc 23 §6).
 * No es un rol nuevo: mismo VENTANILLA/SUPERVISOR con sedeIds + unidadIds/colaIds.
 *
 * Resolución (estrecho → amplio):
 * 1. `colaIds` no vacío → solo esas colas
 * 2. si no, `unidadIds` no vacío → colas/direcciones bajo esas unidades
 * 3. ambos vacíos → integral en las `sedeIds` asignadas
 */
import { veTodasLasSedes } from './roles'

export type AlcanceAgenteModo = 'INTEGRAL' | 'UNIDAD' | 'COLA'

export function modoAlcanceAgente(
  unidadIds: string[] | undefined,
  colaIds: string[] | undefined
): AlcanceAgenteModo {
  if (colaIds?.length) return 'COLA'
  if (unidadIds?.length) return 'UNIDAD'
  return 'INTEGRAL'
}

export function etiquetaAlcanceAgente(modo: AlcanceAgenteModo): string {
  if (modo === 'COLA') return 'Por cola'
  if (modo === 'UNIDAD') return 'Por dirección / unidad'
  return 'Integral de sede'
}

type DirLike = { unidadId: string; colaIds: string[]; colas: { colaId: string }[] }

/**
 * Filtra direcciones de una sede según el perfil.
 * ROOT/ADMIN: sin filtro. Con colaIds: dirs que contienen alguna cola permitida.
 * Con unidadIds: dirs cuyo id está en la lista.
 */
export function filtrarDireccionesPorAlcance<T extends DirLike>(
  direcciones: T[],
  roles: string[] | undefined,
  unidadIds: string[] | undefined,
  colaIds: string[] | undefined
): T[] {
  if (veTodasLasSedes(roles)) return direcciones
  const modo = modoAlcanceAgente(unidadIds, colaIds)
  if (modo === 'INTEGRAL') return direcciones
  if (modo === 'COLA') {
    const permitidas = new Set(colaIds || [])
    return direcciones.filter((d) => d.colaIds.some((id) => permitidas.has(id)))
  }
  const unidades = new Set(unidadIds || [])
  return direcciones.filter((d) => unidades.has(d.unidadId))
}

/** Colas visibles dentro de una dirección ya filtrada. */
export function filtrarColasDireccionPorAlcance<T extends { colaId: string }>(
  colas: T[],
  roles: string[] | undefined,
  colaIds: string[] | undefined
): T[] {
  if (veTodasLasSedes(roles)) return colas
  if (!colaIds?.length) return colas
  const permitidas = new Set(colaIds)
  return colas.filter((c) => permitidas.has(c.colaId))
}

/** Todas las colas operables de las direcciones visibles (mixto sede / integral). */
export function colasOperacionDesdeDirecciones(
  direcciones: DirLike[],
  roles: string[] | undefined,
  colaIds: string[] | undefined
): string[] {
  const ids: string[] = []
  const seen = new Set<string>()
  for (const d of direcciones) {
    const colas = filtrarColasDireccionPorAlcance(d.colas, roles, colaIds)
    for (const c of colas) {
      if (seen.has(c.colaId)) continue
      seen.add(c.colaId)
      ids.push(c.colaId)
    }
  }
  return ids
}
