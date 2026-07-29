import { useAsyncCatalog } from '@/core'
import type { SiacDevice, SiacDirectoryUser } from '@/types/siac'
import { fetchDevices, fetchDirectoryUsers } from '../api/usersDevices'

const loadUsers = () => fetchDirectoryUsers()
const loadDevices = () => fetchDevices()

export function useUsers(enabled = true) {
  return useAsyncCatalog<SiacDirectoryUser[]>(loadUsers, [], enabled)
}

export function useDevices(enabled = true) {
  return useAsyncCatalog<SiacDevice[]>(loadDevices, [], enabled)
}
