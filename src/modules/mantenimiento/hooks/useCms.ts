import { DEFAULT_IDENTITY, DEFAULT_TICKET_TEMPLATE, useAsyncCatalog } from '@/core'
import type { IdentityDoc, IdentityVersionDoc, UiCopyDoc } from '@/types/cms'
import type { TicketTemplateDoc } from '@/types/ticket'
import { fetchIdentityDraftOrCurrent, fetchIdentityVersions, fetchUiCopyAll } from '../api/cms'
import { fetchTicketTemplateAdmin } from '../api/ticket'

/** Identidad en edición: borrador si existe, si no la publicada. */
export function useIdentityAdmin(enabled = true) {
  return useAsyncCatalog<IdentityDoc>(fetchIdentityDraftOrCurrent, DEFAULT_IDENTITY, enabled)
}

export function useIdentityVersions(enabled = true) {
  return useAsyncCatalog<IdentityVersionDoc[]>(fetchIdentityVersions, [], enabled)
}

export function useUiCopyAdmin(enabled = true) {
  return useAsyncCatalog<UiCopyDoc[]>(fetchUiCopyAll, [], enabled)
}

export function useTicketTemplateAdmin(enabled = true) {
  return useAsyncCatalog<TicketTemplateDoc>(
    fetchTicketTemplateAdmin,
    DEFAULT_TICKET_TEMPLATE,
    enabled
  )
}
