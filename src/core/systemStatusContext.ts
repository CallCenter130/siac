import { createContext } from 'react'
import type { SystemStatusDoc } from '@/types/ops'
import { DEFAULT_SYSTEM_STATUS } from './systemStatus'

export type SystemStatusContextValue = {
  status: SystemStatusDoc
  loading: boolean
}

export const SystemStatusContext = createContext<SystemStatusContextValue>({
  status: DEFAULT_SYSTEM_STATUS,
  loading: true,
})
