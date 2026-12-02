/** Núcleo compartido — no poner lógica de un módulo de negocio aquí. */
export {
  FIRESTORE_DATABASE_ID,
  getFirebaseApp,
  getFirebaseAuth,
  getSiacFirestore,
  hasFirebaseConfig,
} from './firebase'
export {
  AuthProvider,
  AccessDeniedProvider,
  useAccessDenied,
  RequireAuth,
  SIAC_ROLES,
  SIAC_ROLE_LABELS,
  SIAC_ROLE_CATALOG,
  SIAC_MODULE_LABELS,
  SIAC_MODULE_IDS,
  ROLES_ALCANCE_SEDE,
  ROLES_ALCANCE_DIRECCION_DG,
  ROLES_AUDIENCE_MENSAJE_CC,
  assignableRoles,
  esAdminSedePuro,
  rolesAsignablesPor,
  ROLES_NO_ASIGNABLES_POR_ADMIN_SEDE,
  canAccessModule,
  canAccessBuzonesCc,
  canAccessTableroCc,
  canAccessCalculoLiquidacion,
  ROLES_CALCULO_LIQUIDACION,
  puedeCapturarPantallaCc,
  ROLES_CAPTURA_PANTALLA_CC,
  canGestionarAlertas,
  canPublicarAlertas,
  canProponerMensajeCc,
  canManageUserProfile,
  canModificarFichaAtus,
  canWriteAtusEspejo,
  canWriteFichaConocimiento,
  colasOperacionDesdeDirecciones,
  etiquetaAlcanceAgente,
  etiquetaModoAtencionCola,
  filtrarColasDireccionPorAlcance,
  filtrarDireccionesPorAlcance,
  filtrarSedesPorAlcance,
  hasAnyRole,
  isReservedRole,
  isWriteAdmin,
  loadUserProfile,
  mensajeSinSedesAlcance,
  modulesForRole,
  modoAlcanceAgente,
  colaPermiteIntegralSede,
  normalizarModoAtencionCola,
  profileHasRoot,
  roleLabel,
  rolesRequierenSede,
  rolesRequierenDireccionDg,
  rolesSinOwner,
  rolesVisiblesParaActor,
  esRolOwner,
  useAuth,
  veTodasLasSedes,
  type AlcanceAgenteModo,
  type SiacModuleId,
  type SiacRole,
  type SiacRoleCatalogo,
} from './auth'
export {
  DEVICE_GATE_ENABLED,
  DEVICE_GEO_ENABLED,
  DEVICE_GEO_STRICT,
  deviceAbsoluteLink,
  deviceLinkPath,
} from './deviceGate'
export {
  DEFAULT_IDENTITY,
  DEFAULT_UI_COPY,
  DEFAULT_TICKET_TEMPLATE,
  DEFAULT_DOCUMENTO_CMS,
  DEFAULT_DOCUMENTO_PLANTILLA_MTPS,
  DEFAULT_DOCUMENTO_ESPECIFICACIONES,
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
export {
  fetchDocumentoCms,
  invalidateDocumentoCache,
  mergeDocumentoWithDefaults,
  resolverPlantillaInforme,
} from './cms/documento'
export { applyIdentityTheme, hexToRgbTriplet } from './cms/theme'
export { useIdentity } from './cms/useIdentity'
export { useUiCopy, type TFunction } from './cms/useUiCopy'
export { useTicketTemplate } from './cms/useTicketTemplate'
export { escrituraAuditada, upsertAuditado, type AccionAuditada, type EscrituraAuditadaInput } from './audit'
export { TICKET_REF_REGEX, TICKET_SIAC_REGEX, ticketRefValido, ticketSiacValido } from './tickets'
export {
  DEFAULT_SYSTEM_STATUS,
  fetchSystemStatus,
  invalidateSystemStatusCache,
} from './systemStatus'
export { SystemStatusProvider } from './SystemStatusProvider'
export { useSystemStatus } from './useSystemStatus'
export {
  DEFAULT_FICHA_PERSONAL_CONFIG,
  fetchFichaPersonalConfig,
  invalidateFichaPersonalConfigCache,
} from './fichaPersonalConfig'
export { FichaPersonalConfigProvider } from './FichaPersonalConfigProvider'
export { useFichaPersonalConfig } from './useFichaPersonalConfig'
export {
  applySiacGasAuth,
  attachSiacGasToken,
  siacGasConfigured,
  siacGasJsonp,
  siacGasMissingConfigMessage,
  siacGasToken,
  siacGasUrl,
} from './siacGasClient'
export { useAsyncCatalog, type AsyncCatalogState } from './useAsyncCatalog'
