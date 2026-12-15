/** CallCenter canal 130 — F2 */
export { CallCenterPage } from './pages/CallCenterPage'
export { SeguimientoCitaPage } from './pages/SeguimientoCitaPage'
export { RankingCcPage } from './pages/RankingCcPage'
export { EscritorioAgenteCc } from './components/EscritorioAgenteCc'
export { PanelTableroHibridoCc } from './components/PanelTableroHibridoCc'
export { resolveCrmBridgeConfig } from './lib/crmBridge'
export {
  resolvePlantaUrls,
  PLANTA_CONDICIONES_EMBED,
  PLANTA_FEATURE_GATES,
} from './lib/plantaCc'
export {
  registrarGestionCc,
  fetchGestionesCcAgente,
  fetchGestionesCcPorKey,
} from './api/gestionesCc'
export type {
  GestionCcDoc,
  GestionCcInput,
  DatosEmpresaCc,
  DatosExtraCc,
  DatosDenuncianteCc,
  SeccionServicioCc,
} from './api/gestionesCc'
export { resolverCiudadanoCc } from './api/ciudadanosCc'
export { construirKeyTel, normalizarTelefonoCc } from './lib/identidadCc'
export { construirKeyMail, identificadoCapturaCc } from './lib/identidadCorreoCc'
export { useDmsBridge, parseDmsMessage, bridgeListo, esAniDePrueba, DMS_AGENTE_URL } from './hooks/useDmsBridge'
export type { DmsBridgeStatus, DmsCallPayload } from './hooks/useDmsBridge'
