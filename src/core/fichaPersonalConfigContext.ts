import { createContext } from 'react'
import type { FichaPersonalConfigDoc } from '@/types/ops'
import { DEFAULT_FICHA_PERSONAL_CONFIG } from './fichaPersonalConfig'

export type FichaPersonalConfigContextValue = {
  config: FichaPersonalConfigDoc
  loading: boolean
}

export const FichaPersonalConfigContext = createContext<FichaPersonalConfigContextValue>({
  config: DEFAULT_FICHA_PERSONAL_CONFIG,
  loading: true,
})
