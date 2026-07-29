import { useAsyncCatalog } from '@/core'
import type { AuditLogEntry } from '@/types/ops'
import { fetchAuditLog } from '../api/ops'

const loadAuditLog = () => fetchAuditLog(200)

/** Últimas 200 entradas del historial de auditoría. Solo ROOT/AUDITOR (rules). */
export function useAuditLog(enabled = true) {
  return useAsyncCatalog<AuditLogEntry[]>(loadAuditLog, [], enabled)
}
