import { useAsyncCatalog } from '@/core'
import type { ListaMaestraDoc, ListasMeta, Sede } from '@/types/siac'
import { fetchListasMaestras, fetchListasMeta, fetchSedes } from '../api/catalog'

const loadSedes = () => fetchSedes()
const loadMeta = () => fetchListasMeta()
const loadListas = () => fetchListasMaestras()

export function useSedes(enabled = true) {
  return useAsyncCatalog<Sede[]>(loadSedes, [], enabled)
}

export function useListasMeta(enabled = true) {
  return useAsyncCatalog<ListasMeta | null>(loadMeta, null, enabled)
}

export function useListasMaestras(enabled = true) {
  return useAsyncCatalog<ListaMaestraDoc[]>(loadListas, [], enabled)
}
