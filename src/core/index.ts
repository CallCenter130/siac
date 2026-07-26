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
  canAccessModule,
  hasAnyRole,
  isWriteAdmin,
  loadUserProfile,
  useAuth,
  type SiacModuleId,
  type SiacRole,
} from './auth'
export {
  DEVICE_GATE_ENABLED,
  deviceAbsoluteLink,
  deviceLinkPath,
} from './deviceGate'
