/** Catálogo de conocimiento — fichas DG (F8). */
export { ConocimientoPage } from './pages/ConocimientoPage'
export {
  fetchKbFichas,
  upsertKbFichaIdentidad,
  emptyKbFicha,
  crearAreaDesdeFicha,
} from './api/kbFichas'
export { ejecutarAccionKb, fetchKbVersiones, fetchKbAprobaciones, publicarTodasKbFichas } from './api/kbWorkflow'
export { fetchKbPublicado, type KbPublicado } from './api/kbPublicado'
export type { KbCatalogoMatriz } from '../mantenimiento/lib/matrizCc130'
export {
  kbCatalogoDesdePublicados,
  kbCatalogoVacio,
} from '../mantenimiento/lib/matrizCc130'
export { fetchKbCatalogoMatriz, sincronizarKbCatalogoConCc } from './api/kbCatalogoMatriz'
export {
  direccionesVisiblesKb,
  direccionesUnicas,
  direccionesParaSelectKb,
  unidadesBajoDireccion,
  serviciosAgrupadosPorDireccion,
  buildFilasMatriz,
} from './lib/orgKb'
export {
  fetchOfertasSede,
  fetchOfertasByServicio,
  fetchOfertasBySede,
  syncOfertasServicio,
  upsertOfertaSede,
  servicioAsignadoASede,
  sedeIdsActivosDeServicio,
} from './api/ofertaSede'
export {
  fetchEnlacesBySede,
  upsertEnlaceSedeDir,
  emptyEnlaceSedeDir,
} from './api/enlaceSedeDir'
