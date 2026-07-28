export { KioscoPage } from './pages/KioscoPage'
export { TvPage } from './pages/TvPage'
export { VentanillaPage } from './pages/VentanillaPage'
export {
  MAX_ATENDIDOS_RECIENTES,
  cancelarTurno,
  colaStateDocId,
  crearTurno,
  fechaOperativa,
  fetchColaState,
  fetchTurno,
  fetchTurnosDelDia,
  finalizarAtencion,
  formatCodigoTurno,
  iniciarAtencion,
  llamarSiguiente,
  llamarSiguienteEnColas,
  marcarNoPresentado,
  reencolarTurno,
  rellamarTurno,
  subscribeColaState,
  turnoDocId,
} from './api/turnos'
export { TecladoNumerico } from './components/TecladoNumerico'
export { consultarAtus, registrarEnAtus, duiValido, normalizarDui } from './api/atusLookup'
export { parsearDuiLector } from './api/duiPdf417'
export { resolverColaRegistro } from './lib/colaRegistro'
export {
  TIPOS_DOCUMENTO_ATUS,
  construirKeyAtus,
  etiquetaTipoDocumento,
  normalizarNumeroDocumento,
  numeroDocumentoValido,
  pareceDui,
  type TipoDocumentoAtus,
} from './lib/documentoIdentidad'
export { useColaState, useColasState, useTurnosDelDia } from './hooks/useColaState'
export { codigoParaVoz, hablar, listarVoces, sonarDing, useLocucion } from './hooks/useLocucion'
export {
  useColasActivas,
  useDireccionesSede,
  useOfertaSede,
  usePuestosCola,
  useSedesActivas,
  useZonasSede,
} from './hooks/useCatalogoPresencial'
