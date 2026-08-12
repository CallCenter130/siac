/** Núcleo compartido — no poner lógica de un módulo de negocio aquí. */
export {
  FIRESTORE_DATABASE_ID,
  getFirebaseApp,
  getFirebaseAuth,
  getSiacFirestore,
} from './firebase'
export {
  AuthProvider,
  RequireAuth,
  SIAC_ROLES,
  SIAC_ROLE_LABELS,
  ROLES_ALCANCE_SEDE,
  assignableRoles,
  canAccessModule,
  canGestionarAlertas,
  canManageUserProfile,
  canWriteAtusEspejo,
  colasOperacionDesdeDirecciones,
  etiquetaAlcanceAgente,
  filtrarColasDireccionPorAlcance,
  filtrarDireccionesPorAlcance,
  filtrarSedesPorAlcance,
  hasAnyRole,
  isReservedRole,
  isWriteAdmin,
  loadUserProfile,
  mensajeSinSedesAlcance,
  modoAlcanceAgente,
  profileHasRoot,
  roleLabel,
  rolesRequierenSede,
  useAuth,
  veTodasLasSedes,
  type AlcanceAgenteModo,
  type SiacModuleId,
  type SiacRole,
} from './auth'
export {
  DEVICE_GATE_ENABLED,
  deviceAbsoluteLink,
  deviceLinkPath,
} from './deviceGate'
export {
  DEFAULT_IDENTITY,
  DEFAULT_UI_COPY,
  DEFAULT_TICKET_TEMPLATE,
  buildDefaultUiCopyDocs,
} from './cms/defaults'
export {
  downloadIdentityJson,
  fetchIdentity,
  invalidateIdentityCache,
  mergeIdentityWithDefaults,
  subscribeIdentity,
} from './cms/identity'
export { fetchUiCopyMap, invalidateUiCopyCache } from './cms/uiCopy'
export { fetchTicketTemplate, invalidateTicketCache, mergeTicketWithDefaults } from './cms/ticket'
export { applyIdentityTheme, hexToRgbTriplet } from './cms/theme'
export { useIdentity } from './cms/useIdentity'
export { useUiCopy, type TFunction } from './cms/useUiCopy'
export { useTicketTemplate } from './cms/useTicketTemplate'
export { logAdminAction, type LogAdminActionInput } from './audit'
export {
  DEFAULT_SYSTEM_STATUS,
  fetchSystemStatus,
  invalidateSystemStatusCache,
  SystemStatusProvider,
  useSystemStatus,
} from './systemStatus'
export { useAsyncCatalog, type AsyncCatalogState } from './useAsyncCatalog'
