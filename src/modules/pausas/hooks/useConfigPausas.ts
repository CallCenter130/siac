/**
 * Config del Administrador de pausas en vivo.
 * - `useConfigPausas(area)`: un listener por área compartido entre componentes (refcount).
 * - `useCatalogoPausasCc()`: además aplica el catálogo al módulo Call Center
 *   (getDefinicionPausaCc, iniciarPausaCc, reportes) y re-renderiza al cambiar.
 */
import { useEffect, useSyncExternalStore } from 'react'
import {
  aplicarCatalogoPausasCc,
  suscribirCatalogoPausasCc,
  versionCatalogoPausasCc,
} from '../../callcenter/lib/pausasCc'
import { subscribeConfigPausas } from '../api/configPausas'
import {
  defaultsConfigPausas,
  definicionesDesdeConfig,
  type AreaPausa,
  type ConfigPausasArea,
} from '../lib/configPausas'

type Entrada = {
  cfg: ConfigPausasArea
  existe: boolean
  cargado: boolean
  refs: number
  unsub: (() => void) | null
  oyentes: Set<() => void>
}

const entradas = new Map<AreaPausa, Entrada>()

function entrada(area: AreaPausa): Entrada {
  let e = entradas.get(area)
  if (!e) {
    e = {
      cfg: defaultsConfigPausas(area),
      existe: false,
      cargado: false,
      refs: 0,
      unsub: null,
      oyentes: new Set(),
    }
    entradas.set(area, e)
  }
  return e
}

function suscribir(area: AreaPausa, fn: () => void): () => void {
  const e = entrada(area)
  e.oyentes.add(fn)
  e.refs += 1
  if (!e.unsub) {
    e.unsub = subscribeConfigPausas(area, (cfg, existe) => {
      e.cfg = cfg
      e.existe = existe
      e.cargado = true
      if (area === 'CC') {
        // Sin documento: catálogo de fábrica exacto (comportamiento de siempre).
        aplicarCatalogoPausasCc(existe ? definicionesDesdeConfig(cfg) : null, existe ? cfg.autorizanRoles : null)
      }
      for (const o of e.oyentes) o()
    })
  }
  return () => {
    e.oyentes.delete(fn)
    e.refs -= 1
    if (e.refs <= 0 && e.unsub) {
      e.unsub()
      e.unsub = null
      e.refs = 0
    }
  }
}

export type EstadoConfigPausas = {
  cfg: ConfigPausasArea
  /** false = no hay documento: rigen los valores de fábrica. */
  existe: boolean
  cargado: boolean
}

const snapshots = new Map<AreaPausa, EstadoConfigPausas>()

function leer(area: AreaPausa): EstadoConfigPausas {
  const e = entrada(area)
  const prev = snapshots.get(area)
  if (prev && prev.cfg === e.cfg && prev.existe === e.existe && prev.cargado === e.cargado) return prev
  const next = { cfg: e.cfg, existe: e.existe, cargado: e.cargado }
  snapshots.set(area, next)
  return next
}

export function useConfigPausas(area: AreaPausa): EstadoConfigPausas {
  return useSyncExternalStore(
    (fn) => suscribir(area, fn),
    () => leer(area),
    () => leer(area)
  )
}

/** Monta el listener de `configPausas/CC` y devuelve la versión del catálogo vigente. */
export function useCatalogoPausasCc(): number {
  useEffect(() => suscribir('CC', () => undefined), [])
  return useSyncExternalStore(suscribirCatalogoPausasCc, versionCatalogoPausasCc, versionCatalogoPausasCc)
}
