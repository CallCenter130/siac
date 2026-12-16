/**
 * Metas KPI diarias registradas al cierre de cada día, para un rango.
 * Respaldo: si hay días pasados sin cerrar (el disparador nocturno no corrió), los cierra una sola vez
 * al consultar (solo crea; nunca modifica un día ya cerrado) y vuelve a leer.
 */
import { useCallback, useEffect, useState } from 'react'
import {
  cerrarDiasPendientesMetaCc,
  leerMetasCerradasRangoCc,
  type MetasCerradasRangoCc,
} from '../api/kpiMetaDiariaCc'
import { fechaSvHoy } from '../api/llamadasDiaCc'

const vacio = (): MetasCerradasRangoCc => ({ dias: new Map(), agentes: new Map() })

export function useMetasCerradasKpiCc(
  desde: string,
  hasta: string,
  opts: { puedeCerrar: boolean; actorEmail: string }
) {
  const [datos, setDatos] = useState<MetasCerradasRangoCc>(vacio)
  const [cargado, setCargado] = useState(false)
  const [cerradosAhora, setCerradosAhora] = useState<string[]>([])
  const [tick, setTick] = useState(0)
  const { puedeCerrar, actorEmail } = opts

  const recargar = useCallback(() => setTick((t) => t + 1), [])

  useEffect(() => {
    let cancel = false
    const hoy = fechaSvHoy()
    void (async () => {
      try {
        let res = await leerMetasCerradasRangoCc(desde, hasta)
        if (puedeCerrar && actorEmail && desde < hoy) {
          const r = await cerrarDiasPendientesMetaCc({ desde, hasta, cerradoPor: actorEmail, hoy })
          if (r.cerrados.length) {
            res = await leerMetasCerradasRangoCc(desde, hasta)
            if (!cancel) setCerradosAhora(r.cerrados)
          }
        }
        if (!cancel) setDatos(res)
      } catch {
        if (!cancel) setDatos(vacio())
      } finally {
        if (!cancel) setCargado(true)
      }
    })()
    return () => {
      cancel = true
    }
  }, [desde, hasta, puedeCerrar, actorEmail, tick])

  return { ...datos, cargado, cerradosAhora, recargar }
}
