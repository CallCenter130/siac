import { useContext } from 'react'
import { FichaPersonalConfigContext, type FichaPersonalConfigContextValue } from './fichaPersonalConfigContext'

/** Switch global de ficha personal (sin polling). */
export function useFichaPersonalConfig(): FichaPersonalConfigContextValue {
  return useContext(FichaPersonalConfigContext)
}
