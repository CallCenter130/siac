/**
 * Módulo listas — espejo Firestore (F0.4+)
 * Publicación: GAS publicarListasMaestras (doc 26)
 */

export type { ListaMaestraDoc, ListasMeta } from '@/types/siac'

export const LISTAS_META_PATH = 'listasMeta/config' as const
export const LISTAS_COLLECTION = 'listasMaestras' as const
