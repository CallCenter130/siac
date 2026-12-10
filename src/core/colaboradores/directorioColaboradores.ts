import { cachedCatalogFetch } from '../catalogCache'
import { fetchUsers } from '@/modules/mantenimiento/api/usersDevices'
import {
  DIRECTORIO_NOMBRES_VACIO,
  construirDirectorioNombres,
  resolverNombreColaborador,
  type DirectorioNombresColaboradores,
  type ReferenciaColaborador,
} from './nombreColaboradorRegistrado'

export const CLAVE_CACHE_DIRECTORIO_NOMBRES = 'users:directorioNombresColaboradores'

/**
 * Directorio de nombres registrados (una lectura de `users`, en caché 15 min compartida por toda
 * la app). Si el rol no puede listar usuarios (p. ej. AGENTE_CC) devuelve un directorio vacío y
 * los nombres se resuelven con el nombre guardado o el usuario del correo.
 */
export async function cargarDirectorioNombresColaboradores(): Promise<DirectorioNombresColaboradores> {
  try {
    return await cachedCatalogFetch(CLAVE_CACHE_DIRECTORIO_NOMBRES, async () =>
      construirDirectorioNombres(await fetchUsers())
    )
  } catch {
    return DIRECTORIO_NOMBRES_VACIO
  }
}

/** Versión para exportaciones (PDF/Excel): resuelve contra el directorio en caché. */
export async function resolverNombresParaExportacion<T>(
  fn: (resolver: (ref: ReferenciaColaborador) => string) => T | Promise<T>
): Promise<T> {
  const dir = await cargarDirectorioNombresColaboradores()
  return fn((ref) => resolverNombreColaborador(ref, dir))
}
