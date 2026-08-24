/** Catálogo de conocimiento — fichas DG (F8). */
export { ConocimientoPage } from './pages/ConocimientoPage'
export {
  fetchKbFichas,
  upsertKbFichaIdentidad,
  emptyKbFicha,
  crearAreaDesdeFicha,
} from './api/kbFichas'
export { ejecutarAccionKb, fetchKbVersiones, fetchKbAprobaciones } from './api/kbWorkflow'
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
