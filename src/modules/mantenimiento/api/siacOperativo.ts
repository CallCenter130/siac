/**
 * Config operativa SIAC (nativa) — Firestore DB `siac`.
 * No secretos aquí: NUM_LOOKUP_API_KEY vive solo en Script Properties del GAS SIAC.
 *
 * Incluye administración de «Estado al cerrar captura» (no va en Listas).
 */
import { doc, getDoc, setDoc } from 'firebase/firestore'
import { getSiacFirestore } from '@/core/firebase'
import { logAdminAction } from '@/core/audit'

export const SIAC_OPERATIVO_DOC = 'current'

/** Códigos de sistema con lógica en captura (no inventar códigos nuevos aquí). */
export const CC_ESTADOS_SISTEMA = [
  'CERRADA',
  'ABIERTA',
  'EN_PROCESO',
  'DERIVADA_PRESENCIAL',
] as const

export type CcEstadoSistema = (typeof CC_ESTADOS_SISTEMA)[number]

export type SiacEstadoCierreItem = {
  codigo: CcEstadoSistema
  label: string
  descripcion: string
  activo: boolean
  orden: number
}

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
  /**
   * URL del panel agente DMS (CMS planta). Editable por ROOT/DTIC si cambia la IP o path.
   * Fallback código: http://172.16.0.1/CallCenterV2/agente.php
   */
  dmsAgenteUrl: string
  /** Solo marca operativa: ROOT confirma que la key está en GAS SIAC Properties. */
  numLookupEnGasConfirmado: boolean
  /** Etiquetas / visibilidad del selector «Estado al cerrar captura». */
  estadosCierreCaptura: SiacEstadoCierreItem[]
  /** Código por defecto al abrir el formulario. */
  estadoCierreDefault: CcEstadoSistema
  updatedAt?: string
  updatedBy?: string
}

export const ESTADOS_CIERRE_DEFAULTS: SiacEstadoCierreItem[] = [
  {
    codigo: 'CERRADA',
    label: 'Cerrada (atendida)',
    descripcion:
      'Atendida. Buzones: responde al remitente con el comentario del agente. Sin aviso a oficina.',
    activo: true,
    orden: 1,
  },
  {
    codigo: 'ABIERTA',
    label: 'Abierta (seguir en oficina)',
    descripcion:
      'Oficina (opcional) + aviso al remitente de que su caso quedó en el área correspondiente.',
    activo: true,
    orden: 2,
  },
  {
    codigo: 'DERIVADA_PRESENCIAL',
    label: 'Derivada presencial (cita)',
    descripcion: 'Cita presencial: correo de seguimiento al ciudadano con enlace.',
    activo: true,
    orden: 3,
  },
  {
    codigo: 'EN_PROCESO',
    label: 'En proceso',
    descripcion:
      'Traslado a correos institucionales + aviso al remitente. Queda abierta hasta respuesta del área.',
    activo: true,
    orden: 4,
  },
]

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
  dmsAgenteUrl: 'http://172.16.0.1/CallCenterV2/agente.php',
  numLookupEnGasConfirmado: false,
  estadosCierreCaptura: ESTADOS_CIERRE_DEFAULTS.map((e) => ({ ...e })),
  estadoCierreDefault: 'CERRADA',
}

function esCodigoSistema(c: string): c is CcEstadoSistema {
  return (CC_ESTADOS_SISTEMA as readonly string[]).includes(c)
}

/** Fusiona doc FS con defaults; asegura los 4 códigos de sistema. */
export function normalizeEstadosCierre(
  raw: unknown,
  defaultCodigo?: string
): { items: SiacEstadoCierreItem[]; defaultCodigo: CcEstadoSistema } {
  const byCode = new Map<string, Partial<SiacEstadoCierreItem>>()
  if (Array.isArray(raw)) {
    for (const row of raw) {
      if (!row || typeof row !== 'object') continue
      const r = row as Record<string, unknown>
      const codigo = String(r.codigo || '')
        .trim()
        .toUpperCase()
      if (!esCodigoSistema(codigo)) continue
      byCode.set(codigo, {
        codigo,
        label: String(r.label || '').trim(),
        descripcion: String(r.descripcion || '').trim(),
        activo: r.activo !== false,
        orden: typeof r.orden === 'number' ? r.orden : Number(r.orden) || 99,
      })
    }
  }

  const items: SiacEstadoCierreItem[] = ESTADOS_CIERRE_DEFAULTS.map((base) => {
    const ov = byCode.get(base.codigo)
    const activo =
      base.codigo === 'CERRADA' ? true : ov?.activo !== undefined ? ov.activo !== false : base.activo
    return {
      codigo: base.codigo,
      label: ov?.label || base.label,
      descripcion: ov?.descripcion || base.descripcion,
      activo,
      orden: typeof ov?.orden === 'number' ? ov.orden : base.orden,
    }
  }).sort((a, b) => a.orden - b.orden || a.codigo.localeCompare(b.codigo))

  let def = String(defaultCodigo || 'CERRADA')
    .trim()
    .toUpperCase()
  if (!esCodigoSistema(def) || !items.some((i) => i.codigo === def && i.activo)) {
    def = items.find((i) => i.activo)?.codigo || 'CERRADA'
  }
  return { items, defaultCodigo: def as CcEstadoSistema }
}

export function estadosCierreActivos(items: SiacEstadoCierreItem[]): SiacEstadoCierreItem[] {
  return items.filter((i) => i.activo).sort((a, b) => a.orden - b.orden)
}

export async function loadSiacOperativo(): Promise<SiacOperativoConfig> {
  const snap = await getDoc(doc(getSiacFirestore(), 'configOperativo', SIAC_OPERATIVO_DOC))
  if (!snap.exists()) return { ...SIAC_OPERATIVO_DEFAULTS, estadosCierreCaptura: ESTADOS_CIERRE_DEFAULTS.map((e) => ({ ...e })) }
  const d = snap.data() || {}
  const est = normalizeEstadosCierre(d.estadosCierreCaptura, String(d.estadoCierreDefault || ''))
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
    dmsAgenteUrl: String(d.dmsAgenteUrl ?? SIAC_OPERATIVO_DEFAULTS.dmsAgenteUrl).trim() ||
      SIAC_OPERATIVO_DEFAULTS.dmsAgenteUrl,
    numLookupEnGasConfirmado: d.numLookupEnGasConfirmado === true,
    estadosCierreCaptura: est.items,
    estadoCierreDefault: est.defaultCodigo,
    updatedAt: d.updatedAt ? String(d.updatedAt) : undefined,
    updatedBy: d.updatedBy ? String(d.updatedBy) : undefined,
  }
}

export async function saveSiacOperativo(
  cfg: SiacOperativoConfig,
  actorEmail: string,
  actorUid?: string
): Promise<void> {
  const est = normalizeEstadosCierre(cfg.estadosCierreCaptura, cfg.estadoCierreDefault)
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
    dmsAgenteUrl:
      cfg.dmsAgenteUrl.trim() || SIAC_OPERATIVO_DEFAULTS.dmsAgenteUrl,
    numLookupEnGasConfirmado: cfg.numLookupEnGasConfirmado === true,
    estadosCierreCaptura: est.items,
    estadoCierreDefault: est.defaultCodigo,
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
    detalle: 'Config operativa SIAC (SLAs/correos/estados cierre)',
  })
}
