import { useMemo } from 'react'
import { useAsyncCatalog } from '@/core'
import type { SiacDevice, SiacDirectoryUser } from '@/types/siac'
import { fetchDevices, fetchDirectoryUsers } from '../api/usersDevices'

export function useUsers(enabled = true, sedeClave = '') {
  const ids = useMemo(() => (sedeClave ? sedeClave.split(',').filter(Boolean) : []), [sedeClave])
  const loader = useMemo(() => () => fetchDirectoryUsers(ids), [ids])
  return useAsyncCatalog<SiacDirectoryUser[]>(loader, [], enabled, sedeClave)
}

export function useDevices(enabled = true, sedeClave = '') {
  const ids = useMemo(() => (sedeClave ? sedeClave.split(',').filter(Boolean) : []), [sedeClave])
  const loader = useMemo(() => () => fetchDevices(ids), [ids])
  return useAsyncCatalog<SiacDevice[]>(loader, [], enabled, sedeClave)
}
