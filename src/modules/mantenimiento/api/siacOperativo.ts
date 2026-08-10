/**
 * Config operativa SIAC (nativa) — Firestore DB `siac`.
 * No secretos aquí: NUM_LOOKUP_API_KEY vive solo en Script Properties del GAS SIAC.
 */
import { doc, getDoc, setDoc } from 'firebase/firestore'
import { getSiacFirestore } from '@/core/firebase'
import { logAdminAction } from '@/core/audit'

export const SIAC_OPERATIVO_DOC = 'current'

export type SiacOperativoConfig = {
  alertaPresencialHoras: string
  alertaQuejaHoras: string
  alertaCorreoHoras: string
  alertaInspeccionHoras: string
  correoCr: string
  correoAlcaldia: string
  gmailCuentaBuzones: string
  allowedDomain: string
  logoUrl: string
  dmsExtensionDefault: string
  /** Solo marca operativa: ROOT confirma que la key está en GAS SIAC Properties. */
  numLookupEnGasConfirmado: boolean
  updatedAt?: string
  updatedBy?: string
}

export const SIAC_OPERATIVO_DEFAULTS: SiacOperativoConfig = {
  alertaPresencialHoras: '48',
  alertaQuejaHoras: '72',
  alertaCorreoHoras: '24',
  alertaInspeccionHoras: '72',
  correoCr: 'centrorecreacion@mtps.gob.sv',
  correoAlcaldia: 'alcaldia@mtps.gob.sv',
  gmailCuentaBuzones: 'asesorialaboral@mtps.gob.sv',
  allowedDomain: 'mtps.gob.sv',
  logoUrl: '',
  dmsExtensionDefault: '3801',
  numLookupEnGasConfirmado: false,
}

export async function loadSiacOperativo(): Promise<SiacOperativoConfig> {
  const snap = await getDoc(doc(getSiacFirestore(), 'configOperativo', SIAC_OPERATIVO_DOC))
  if (!snap.exists()) return { ...SIAC_OPERATIVO_DEFAULTS }
  const d = snap.data() || {}
  return {
    ...SIAC_OPERATIVO_DEFAULTS,
    alertaPresencialHoras: String(d.alertaPresencialHoras ?? SIAC_OPERATIVO_DEFAULTS.alertaPresencialHoras),
    alertaQuejaHoras: String(d.alertaQuejaHoras ?? SIAC_OPERATIVO_DEFAULTS.alertaQuejaHoras),
    alertaCorreoHoras: String(d.alertaCorreoHoras ?? SIAC_OPERATIVO_DEFAULTS.alertaCorreoHoras),
    alertaInspeccionHoras: String(d.alertaInspeccionHoras ?? SIAC_OPERATIVO_DEFAULTS.alertaInspeccionHoras),
    correoCr: String(d.correoCr ?? SIAC_OPERATIVO_DEFAULTS.correoCr),
    correoAlcaldia: String(d.correoAlcaldia ?? SIAC_OPERATIVO_DEFAULTS.correoAlcaldia),
    gmailCuentaBuzones: String(d.gmailCuentaBuzones ?? SIAC_OPERATIVO_DEFAULTS.gmailCuentaBuzones),
    allowedDomain: String(d.allowedDomain ?? SIAC_OPERATIVO_DEFAULTS.allowedDomain),
    logoUrl: String(d.logoUrl ?? ''),
    dmsExtensionDefault: String(d.dmsExtensionDefault ?? SIAC_OPERATIVO_DEFAULTS.dmsExtensionDefault),
    numLookupEnGasConfirmado: d.numLookupEnGasConfirmado === true,
    updatedAt: d.updatedAt ? String(d.updatedAt) : undefined,
    updatedBy: d.updatedBy ? String(d.updatedBy) : undefined,
  }
}

export async function saveSiacOperativo(
  cfg: SiacOperativoConfig,
  actorEmail: string,
  actorUid?: string
): Promise<void> {
  const payload = {
    alertaPresencialHoras: cfg.alertaPresencialHoras.trim(),
    alertaQuejaHoras: cfg.alertaQuejaHoras.trim(),
    alertaCorreoHoras: cfg.alertaCorreoHoras.trim(),
    alertaInspeccionHoras: cfg.alertaInspeccionHoras.trim(),
    correoCr: cfg.correoCr.trim().toLowerCase(),
    correoAlcaldia: cfg.correoAlcaldia.trim().toLowerCase(),
    gmailCuentaBuzones: cfg.gmailCuentaBuzones.trim().toLowerCase(),
    allowedDomain: cfg.allowedDomain.trim().toLowerCase(),
    logoUrl: cfg.logoUrl.trim(),
    dmsExtensionDefault: cfg.dmsExtensionDefault.trim(),
    numLookupEnGasConfirmado: cfg.numLookupEnGasConfirmado === true,
    updatedAt: new Date().toISOString(),
    updatedBy: actorEmail.trim().toLowerCase(),
  }
  await setDoc(doc(getSiacFirestore(), 'configOperativo', SIAC_OPERATIVO_DOC), payload, { merge: true })
  await logAdminAction({
    actorEmail,
    actorUid,
    modulo: 'MANTENIMIENTO',
    accion: 'actualizar',
    entidad: 'configOperativo',
    entidadId: SIAC_OPERATIVO_DOC,
    detalle: 'Config operativa SIAC (SLAs/correos/extensión)',
  })
}
