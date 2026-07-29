import { onSnapshot, type Unsubscribe } from 'firebase/firestore'
import {
  mapMetricsDaily,
  metricsDailyDocId,
  metricsDailyRef,
  metricsDailyVacio,
} from '@/modules/presencial/api/metricsDaily'
import { fechaOperativa } from '@/modules/presencial/api/turnos'
import type { MetricsDaily } from '@/types/turnos'

export { metricsDailyDocId, metricsDailyVacio }

export function subscribeMetricsDaily(
  sedeId: string,
  onChange: (metrics: MetricsDaily) => void,
  onError?: (err: Error) => void,
  fecha: string = fechaOperativa()
): Unsubscribe {
  if (!sedeId) {
    onChange(metricsDailyVacio('', fecha))
    return () => undefined
  }
  return onSnapshot(
    metricsDailyRef(sedeId, fecha),
    (snap) => {
      if (!snap.exists()) {
        onChange(metricsDailyVacio(sedeId, fecha))
        return
      }
      const mapped = mapMetricsDaily(snap.data() as Record<string, unknown>)
      onChange(mapped.fecha === fecha ? mapped : metricsDailyVacio(sedeId, fecha))
    },
    (err) => onError?.(err)
  )
}
