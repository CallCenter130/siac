/**
 * Alcance operativo del agente (F05.14 · doc 23 §6) × modo de cola (F05.15).
 * No es un rol nuevo: mismo VENTANILLA/SUPERVISOR con sedeIds + unidadIds/colaIds.
 *
 * Resolución del alcance de la persona (estrecho → amplio):
 * 1. `colaIds` no vacío → solo esas colas (personal directo asignado)
 * 2. si no, `unidadIds` no vacío → colas/direcciones bajo esas unidades
 * 3. ambos vacíos → integral en las `sedeIds` asignadas
 *
 * El modo de la cola (`VENTANILLA` | `COLAB_INTEGRAL` | `MIXTO`) limita qué puede
 * llamar un integral de sede: no toma filas de personal directo.
 */
import type { Cola } from '@/types/siac'
import { veTodasLasSedes } from './roles'

export type AlcanceAgenteModo = 'INTEGRAL' | 'UNIDAD' | 'COLA'

export type ModoAtencionCola = Cola['modoAtencion']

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

export function normalizarModoAtencionCola(
  modo: string | undefined | null
): ModoAtencionCola {
  const m = String(modo || 'VENTANILLA').trim().toUpperCase()
  if (m === 'COLAB_INTEGRAL' || m === 'MIXTO') return m
  return 'VENTANILLA'
}

export function etiquetaModoAtencionCola(modo: string | undefined | null): string {
  switch (normalizarModoAtencionCola(modo)) {
    case 'COLAB_INTEGRAL':
      return 'Solo integral'
    case 'MIXTO':
      return 'Mixto (directo + integral)'
    default:
      return 'Personal directo'
  }
}

/** Un agente integral de sede puede llamar esta cola (no las de ventanilla dedicada). */
export function colaPermiteIntegralSede(modo: string | undefined | null): boolean {
  const m = normalizarModoAtencionCola(modo)
  return m === 'COLAB_INTEGRAL' || m === 'MIXTO'
}

type DirLike = {
  unidadId: string
  colaIds: string[]
  colas: { colaId: string; modoAtencion?: string }[]
  aliasUnidadIds?: string[]
}

/**
 * Filtra direcciones de una sede según el perfil.
 * ROOT/ADMIN: sin filtro. Con colaIds: dirs que contienen alguna cola permitida.
 * Con unidadIds: dirs cuyo id está en la lista.
 * Integral: oculta direcciones que solo tienen colas de personal directo.
 */
export function filtrarDireccionesPorAlcance<T extends DirLike>(
  direcciones: T[],
  roles: string[] | undefined,
  unidadIds: string[] | undefined,
  colaIds: string[] | undefined
): T[] {
  if (veTodasLasSedes(roles)) return direcciones
  const modo = modoAlcanceAgente(unidadIds, colaIds)
  let list = direcciones
  if (modo === 'COLA') {
    const permitidas = new Set(colaIds || [])
    list = direcciones.filter((d) => d.colaIds.some((id) => permitidas.has(id)))
  } else if (modo === 'UNIDAD') {
    const unidades = new Set(unidadIds || [])
    list = direcciones.filter(
      (d) =>
        unidades.has(d.unidadId) ||
        d.aliasUnidadIds?.some((id) => unidades.has(id))
    )
  }
  if (modo === 'INTEGRAL') {
    return list.filter((d) => d.colas.some((c) => colaPermiteIntegralSede(c.modoAtencion)))
  }
  return list
}

/**
 * Colas visibles dentro de una dirección ya filtrada.
 * Integral de sede: excluye `VENTANILLA` (personal directo).
 * Asignación por colaIds: se honra aunque el modo sea directo.
 */
export function filtrarColasDireccionPorAlcance<T extends { colaId: string; modoAtencion?: string }>(
  colas: T[],
  roles: string[] | undefined,
  colaIds: string[] | undefined,
  alcanceModo?: AlcanceAgenteModo
): T[] {
  if (veTodasLasSedes(roles)) return colas
  if (colaIds?.length) {
    const permitidas = new Set(colaIds)
    return colas.filter((c) => permitidas.has(c.colaId))
  }
  if (alcanceModo === 'INTEGRAL') {
    return colas.filter((c) => colaPermiteIntegralSede(c.modoAtencion))
  }
  return colas
}

/** Todas las colas operables de las direcciones visibles (mixto sede / integral). */
export function colasOperacionDesdeDirecciones(
  direcciones: DirLike[],
  roles: string[] | undefined,
  colaIds: string[] | undefined,
  alcanceModo?: AlcanceAgenteModo
): string[] {
  const ids: string[] = []
  const seen = new Set<string>()
  const modo = alcanceModo ?? (colaIds?.length ? 'COLA' : undefined)
  for (const d of direcciones) {
    const colas = filtrarColasDireccionPorAlcance(d.colas, roles, colaIds, modo)
    for (const c of colas) {
      if (seen.has(c.colaId)) continue
      seen.add(c.colaId)
      ids.push(c.colaId)
    }
  }
  return ids
}
