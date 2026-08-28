import { loadCodigoTrabajo } from './codigoTrabajo'
import { loadCrecerJuntos } from './crecerJuntos'
import { loadLgprlt } from './lgprlt'
import { tagFuente, type CodigoNodo, type FuenteFiltro } from './parseCodigoTrabajo'

const cache = new Map<string, CodigoNodo[]>()

/** Carga bajo demanda. `todos` baja Código + LGPRLT + Crecer (solo al buscar o abrir un ítem). */
export async function loadCorpusNormativa(filtro: FuenteFiltro = 'todos'): Promise<CodigoNodo[]> {
  const clave = filtro
  const hit = cache.get(clave)
  if (hit) return hit

  if (filtro === 'codigo') {
    const nodos = tagFuente(await loadCodigoTrabajo(), 'codigo')
    cache.set(clave, nodos)
    return nodos
  }
  if (filtro === 'lgprlt' || filtro === 'dec86' || filtro === 'dec89') {
    const nodos = await loadLgprlt(filtro)
    cache.set(clave, nodos)
    return nodos
  }
  if (filtro.startsWith('cj')) {
    const nodos = await loadCrecerJuntos(filtro)
    cache.set(clave, nodos)
    return nodos
  }

  const nodos = [
    ...tagFuente(await loadCodigoTrabajo(), 'codigo'),
    ...(await loadLgprlt('todos')),
    ...(await loadCrecerJuntos('todos')),
  ]
  cache.set('todos', nodos)
  return nodos
}
