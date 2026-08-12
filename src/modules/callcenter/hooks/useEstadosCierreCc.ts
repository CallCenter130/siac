/**
 * Carga opciones de «Estado al cerrar captura» desde configOperativo.
 */
import { useEffect, useState } from 'react'
import {
  ESTADOS_CIERRE_DEFAULTS,
  estadosCierreActivos,
  loadSiacOperativo,
  type SiacEstadoCierreItem,
} from '@/modules/mantenimiento/api/siacOperativo'

const FALLBACK = estadosCierreActivos(ESTADOS_CIERRE_DEFAULTS.map((e) => ({ ...e })))

export function useEstadosCierreCc() {
  const [opciones, setOpciones] = useState<SiacEstadoCierreItem[]>(FALLBACK)
  const [defaultCodigo, setDefaultCodigo] = useState('CERRADA')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let cancelled = false
    void (async () => {
      try {
        const cfg = await loadSiacOperativo()
        if (cancelled) return
        const act = estadosCierreActivos(cfg.estadosCierreCaptura)
        setOpciones(act.length ? act : FALLBACK)
        setDefaultCodigo(cfg.estadoCierreDefault || 'CERRADA')
      } catch {
        if (!cancelled) {
          setOpciones(FALLBACK)
          setDefaultCodigo('CERRADA')
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [])

  return { opciones, defaultCodigo, loading }
}
