import { useContext } from 'react'
import { SystemStatusContext, type SystemStatusContextValue } from './systemStatusContext'

/** Estado de mantenimiento compartido (sin polling). */
export function useSystemStatus(): SystemStatusContextValue {
  return useContext(SystemStatusContext)
}
