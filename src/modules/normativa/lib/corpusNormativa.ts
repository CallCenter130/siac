import { loadCodigoTrabajo } from './codigoTrabajo'
import { loadCrecerJuntos } from './crecerJuntos'
import { loadLgprlt } from './lgprlt'
import { loadLpa } from './lpa'
import { loadConstitucion } from './constitucion'
import { loadLcam } from './lcam'
import { loadIsss2019 } from './isss2019'
import { loadDl499 } from './dl499'
import { loadInstructivo012026 } from './instructivo012026'
import { loadInsA032 } from './insA032'
import { loadLisp } from './lisp'
import { loadLof682 } from './lof682'
import {
  loadDe11,
  loadDl209,
  loadDl669,
  loadDl592,
  loadDl593,
  loadDl594,
  loadDl761,
  loadLem286,
  loadLsc,
  loadRenuncias,
} from './normasLabor'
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
  if (filtro === 'lpa') {
    const nodos = tagFuente(await loadLpa(), 'lpa')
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
  if (filtro === 'dl592' || filtro === 'dl593' || filtro === 'dl594') {
    const loader = filtro === 'dl592' ? loadDl592 : filtro === 'dl593' ? loadDl593 : loadDl594
    const nodos = await loader()
    cache.set(clave, nodos)
    return nodos
  }
  if (filtro === 'lsc') {
    const nodos = await loadLsc()
    cache.set(clave, nodos)
    return nodos
  }
  if (filtro === 'lem286') {
    const nodos = await loadLem286()
    cache.set(clave, nodos)
    return nodos
  }
  if (filtro === 'lcam') {
    const nodos = await loadLcam()
    cache.set(clave, nodos)
    return nodos
  }
  if (filtro === 'dl209') {
    const nodos = await loadDl209()
    cache.set(clave, nodos)
    return nodos
  }
  if (filtro === 'constitucion') {
    const nodos = await loadConstitucion()
    cache.set(clave, nodos)
    return nodos
  }
  if (filtro === 'lof682') {
    const nodos = await loadLof682()
    cache.set(clave, nodos)
    return nodos
  }
  if (filtro === 'dl499') {
    const nodos = await loadDl499()
    cache.set(clave, nodos)
    return nodos
  }
  if (filtro === 'inst012026') {
    const nodos = await loadInstructivo012026()
    cache.set(clave, nodos)
    return nodos
  }
  if (filtro === 'insA032') {
    const nodos = await loadInsA032()
    cache.set(clave, nodos)
    return nodos
  }
  if (filtro === 'lisp') {
    const nodos = await loadLisp()
    cache.set(clave, nodos)
    return nodos
  }
  if (filtro === 'dl761') {
    const nodos = await loadDl761()
    cache.set(clave, nodos)
    return nodos
  }
  if (filtro === 'de11') {
    const nodos = await loadDe11()
    cache.set(clave, nodos)
    return nodos
  }
  if (filtro === 'dl669') {
    const nodos = await loadDl669()
    cache.set(clave, nodos)
    return nodos
  }
  if (filtro === 'isss2019' || String(filtro).startsWith('isss')) {
    const nodos = await loadIsss2019(filtro)
    cache.set(clave, nodos)
    return nodos
  }

  const nodos = [
    ...tagFuente(await loadCodigoTrabajo(), 'codigo'),
    ...tagFuente(await loadLpa(), 'lpa'),
    ...(await loadLgprlt('todos')),
    ...(await loadCrecerJuntos('todos')),
    ...(await loadRenuncias('todos')),
    ...(await loadLsc()),
    ...(await loadLem286()),
    ...(await loadLcam()),
    ...(await loadDl209()),
    ...(await loadConstitucion()),
    ...(await loadLof682()),
    ...(await loadDl499()),
    ...(await loadInstructivo012026()),
    ...(await loadInsA032()),
    ...(await loadLisp()),
    ...(await loadDl761()),
    ...(await loadDe11()),
    ...(await loadDl669()),
    ...(await loadIsss2019('isss2019')),
  ]
  cache.set('todos', nodos)
  return nodos
}
