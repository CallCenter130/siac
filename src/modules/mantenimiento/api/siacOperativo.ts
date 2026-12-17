import { exigirTicketMotivo } from '@/core/ticketMotivo'
/**
 * Config operativa SIAC (nativa) — Firestore DB `siac`.
 * No secretos aquí: NUM_LOOKUP_API_KEY vive solo en Script Properties del GAS SIAC.
 *
 * Incluye administración de «Estado al cerrar captura» (no va en Listas).
 */
import { GEM_CALIDAD_URL_DEFAULT, normalizarGemCalidadUrl } from '@/modules/callcenter/lib/gemCalidadCc'
import { doc, getDoc } from 'firebase/firestore'
import { upsertAuditado } from '@/core/audit'
import { fechaIso } from '@/core/fechaLegible'
import { getSiacFirestore } from '@/core/firebase'
import { pbxAgentesUrl, pbxAgenteUrl, pbxDesempenoUrl, pbxOrigen } from '@/core/pbxEnv'
import {
  COLABORADORES_EVALUADOS_DEFAULT,
  PISO_GESTIONES_DIA_DEFAULT,
  type ModoMetaDiariaCc,
} from '@/modules/callcenter/lib/kpiSemanalCc'
import {
  METAS_SUPERVISION_DEFAULTS,
  normalizeMetasSupervisionCc,
  type MetasSupervisionCc,
} from '@/modules/supervision/lib/gestionSupervisionCc'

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

/** Umbrales configurables para Supervisión → KPI semanal. */
export type SiacKpiUmbralesCc = {
  /** TMO máximo (segundos) — alerta si snapshot supera. */
  tmoSegMax: number
  /** Nivel de servicio mínimo (%). */
  nivelServicioPctMin: number
  /** Accesibilidad mínima (%). */
  accesibilidadPctMin: number
  /** Ocupación máxima (%). */
  ocupacionPctMax: number
  /** Gestiones mínimas por agente/día (respaldo o modo manual). */
  gestionesDiaMin: number
  /** Modo de cálculo de la meta diaria: automático desde llamadas recibidas o manual. */
  gestionesDiaModo?: ModoMetaDiariaCc
  /**
   * Piso mínimo de gestiones/día por colaborador. KPI = max(demanda ÷ días ÷ colaboradores, piso).
   * Default 35.
   */
  pisoGestionesDia?: number
  /**
   * «Colaboradores evaluados»: divisor fijo de la meta diaria (en vez del conteo de agentes
   * detectados en los datos). Default 6. Editable si crece el equipo de línea.
   */
  colaboradoresEvaluados?: number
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
   * URL del panel agente DMS (CMS planta). Editable por ROOT/DTIC.
   * Acepta http:// o https://. Si falta, pbxAgenteUrl() (VITE_PBX_AGENTE_URL o LAN).
   */
  dmsAgenteUrl: string
  /**
   * URL pública de planta para embed futuro.
   * Hoy: HTTP LAN (sin certificado). Mañana: https://callcenter.mtps.gob.sv (proxy TLS).
   * Mientras sea HTTP, el Tablero en SIAC HTTPS abre planta en pestaña (manual).
   */
  plantaUrlCertificada: string
  /**
   * Tablero híbrido supervisión (pestaña Tablero CC).
   * Looker: no refrescar en tiempo real — default 15 min para no quemar cuota.
   * Planta (cmstat / agentes): sin auto-reload forzado desde SIAC.
   */
  tableroDesempenoUrl: string
  /** Enlace del Gem compartido de Gemini (asistente de calidad). Vacío = enlace por defecto. */
  gemCalidadUrl: string
  /** URL /exec de SICAP para el enlace «Asistencia». Vacío hasta que mantenimiento la guarde. */
  sicapAsistenciaUrl: string
  tableroLookerUrl: string
  tableroAgentesUrl: string
  /**
   * ID del Google Sheet PBX con hoja `tbl_transacciones` (cuadro Eficiencia del informe DA).
   * Lo lee el GAS SIAC desde Firestore; ya no hace falta Script Property ID_FILE_TRANSACCIONES_CC.
   */
  idFileTransaccionesCc: string
  /**
   * ID Sheet de continuidad Solicitudes de Inspección (hoja SolicitudInspeccion).
   * Lo lee el GAS al sincronizar desde Supervisión.
   */
  idFileSolicitudInspeccion: string
  /** Minutos entre recargas del iframe Looker (10–60). Default 15. */
  lookerRefreshMinutos: number
  /** Solo marca operativa: ROOT confirma que la key está en GAS SIAC Properties. */
  numLookupEnGasConfirmado: boolean
  /** Etiquetas / visibilidad del selector «Estado al cerrar captura». */
  estadosCierreCaptura: SiacEstadoCierreItem[]
  /** Código por defecto al abrir el formulario. */
  estadoCierreDefault: CcEstadoSistema
  /** Umbrales KPI Call Center (CC-PCD-KPI-001 / panel semanal). */
  kpiUmbralesCc: SiacKpiUmbralesCc
  /** Metas de Supervisión → Gestión de supervisión (índice del supervisor). */
  metasSupervisionCc: MetasSupervisionCc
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
  dmsAgenteUrl: pbxAgenteUrl(),
  /** Hoy sin TLS; sustituir por https://pbx.<dominio interno> cuando IT publique el nombre. */
  plantaUrlCertificada: pbxOrigen(),
  tableroDesempenoUrl: pbxDesempenoUrl(),
  gemCalidadUrl: GEM_CALIDAD_URL_DEFAULT,
  sicapAsistenciaUrl: '',
  tableroLookerUrl: '',
  tableroAgentesUrl: pbxAgentesUrl(),
  idFileTransaccionesCc: '1fruORkkMxJFjMR1-_K9WvaPwb67P80WaBVH80PQ7UTU',
  idFileSolicitudInspeccion: '121Q5LYyvGs7fUlynTNclwjnHBTfSSsV1sNv8rNgr4sA',
  lookerRefreshMinutos: 15,
  numLookupEnGasConfirmado: false,
  estadosCierreCaptura: ESTADOS_CIERRE_DEFAULTS.map((e) => ({ ...e })),
  estadoCierreDefault: 'CERRADA',
  kpiUmbralesCc: {
    tmoSegMax: 300,
    nivelServicioPctMin: 80,
    accesibilidadPctMin: 90,
    ocupacionPctMax: 85,
    gestionesDiaMin: 8,
    gestionesDiaModo: 'AUTO_HIBRIDO_MES',
    pisoGestionesDia: PISO_GESTIONES_DIA_DEFAULT,
    colaboradoresEvaluados: COLABORADORES_EVALUADOS_DEFAULT,
  },
  metasSupervisionCc: { ...METAS_SUPERVISION_DEFAULTS },
}

/** Clamp intervalo Looker (minutos). Evita 50 s del HTML legado. */
export function normalizeLookerRefreshMinutos(raw: unknown): number {
  const n = typeof raw === 'number' ? raw : Number(raw)
  if (!Number.isFinite(n)) return SIAC_OPERATIVO_DEFAULTS.lookerRefreshMinutos
  return Math.min(60, Math.max(10, Math.round(n)))
}

function numPositivo(raw: unknown, fallback: number, min = 0, max = 1_000_000): number {
  const n = typeof raw === 'number' ? raw : Number(raw)
  if (!Number.isFinite(n)) return fallback
  return Math.min(max, Math.max(min, Math.round(n)))
}

function normalizeModoMetaDiaria(raw: unknown): ModoMetaDiariaCc {
  const v = String(raw || '').trim().toUpperCase()
  if (
    v === 'AUTO_HIBRIDO_MES' ||
    v === 'AUTO_RANGO' ||
    v === 'AUTO_MES_ACTUAL' ||
    v === 'AUTO_MES_ANTERIOR' ||
    v === 'MANUAL'
  ) {
    return v
  }
  return 'AUTO_HIBRIDO_MES'
}

export function normalizeKpiUmbralesCc(raw: unknown): SiacKpiUmbralesCc {
  const d = SIAC_OPERATIVO_DEFAULTS.kpiUmbralesCc
  const o = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {}
  return {
    tmoSegMax: numPositivo(o.tmoSegMax, d.tmoSegMax, 30, 3600),
    nivelServicioPctMin: numPositivo(o.nivelServicioPctMin, d.nivelServicioPctMin, 0, 100),
    accesibilidadPctMin: numPositivo(o.accesibilidadPctMin, d.accesibilidadPctMin, 0, 100),
    ocupacionPctMax: numPositivo(o.ocupacionPctMax, d.ocupacionPctMax, 0, 100),
    gestionesDiaMin: numPositivo(o.gestionesDiaMin, d.gestionesDiaMin, 0, 500),
    gestionesDiaModo: normalizeModoMetaDiaria(o.gestionesDiaModo ?? d.gestionesDiaModo),
    pisoGestionesDia: numPositivo(o.pisoGestionesDia, d.pisoGestionesDia ?? 35, 0, 500),
    colaboradoresEvaluados: numPositivo(
      o.colaboradoresEvaluados,
      d.colaboradoresEvaluados ?? 6,
      1,
      500
    ),
  }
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
    plantaUrlCertificada:
      String(d.plantaUrlCertificada ?? SIAC_OPERATIVO_DEFAULTS.plantaUrlCertificada).trim() ||
      SIAC_OPERATIVO_DEFAULTS.plantaUrlCertificada,
    tableroDesempenoUrl:
      String(d.tableroDesempenoUrl ?? SIAC_OPERATIVO_DEFAULTS.tableroDesempenoUrl).trim() ||
      SIAC_OPERATIVO_DEFAULTS.tableroDesempenoUrl,
    gemCalidadUrl: normalizarGemCalidadUrl(d.gemCalidadUrl),
    sicapAsistenciaUrl: String(d.sicapAsistenciaUrl ?? '').trim(),
    tableroLookerUrl: String(d.tableroLookerUrl ?? '').trim(),
    tableroAgentesUrl:
      String(d.tableroAgentesUrl ?? SIAC_OPERATIVO_DEFAULTS.tableroAgentesUrl).trim() ||
      SIAC_OPERATIVO_DEFAULTS.tableroAgentesUrl,
    idFileTransaccionesCc:
      String(d.idFileTransaccionesCc ?? SIAC_OPERATIVO_DEFAULTS.idFileTransaccionesCc).trim() ||
      SIAC_OPERATIVO_DEFAULTS.idFileTransaccionesCc,
    idFileSolicitudInspeccion:
      String(
        d.idFileSolicitudInspeccion ?? SIAC_OPERATIVO_DEFAULTS.idFileSolicitudInspeccion
      ).trim() || SIAC_OPERATIVO_DEFAULTS.idFileSolicitudInspeccion,
    lookerRefreshMinutos: normalizeLookerRefreshMinutos(
      d.lookerRefreshMinutos ?? SIAC_OPERATIVO_DEFAULTS.lookerRefreshMinutos
    ),
    numLookupEnGasConfirmado: d.numLookupEnGasConfirmado === true,
    estadosCierreCaptura: est.items,
    estadoCierreDefault: est.defaultCodigo,
    kpiUmbralesCc: normalizeKpiUmbralesCc(d.kpiUmbralesCc),
    metasSupervisionCc: normalizeMetasSupervisionCc(d.metasSupervisionCc),
    updatedAt: fechaIso(d.updatedAt) || undefined,
    updatedBy: d.updatedBy ? String(d.updatedBy) : undefined,
  }
}

export async function saveSiacOperativo(
  cfg: SiacOperativoConfig,
  actorEmail: string,
  actorUid?: string
): Promise<void> {
  void actorUid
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
    plantaUrlCertificada:
      cfg.plantaUrlCertificada.trim() || SIAC_OPERATIVO_DEFAULTS.plantaUrlCertificada,
    tableroDesempenoUrl:
      cfg.tableroDesempenoUrl.trim() || SIAC_OPERATIVO_DEFAULTS.tableroDesempenoUrl,
    gemCalidadUrl: normalizarGemCalidadUrl(cfg.gemCalidadUrl),
    sicapAsistenciaUrl: cfg.sicapAsistenciaUrl.trim(),
    tableroLookerUrl: cfg.tableroLookerUrl.trim(),
    tableroAgentesUrl:
      cfg.tableroAgentesUrl.trim() || SIAC_OPERATIVO_DEFAULTS.tableroAgentesUrl,
    idFileTransaccionesCc: cfg.idFileTransaccionesCc.trim(),
    idFileSolicitudInspeccion: cfg.idFileSolicitudInspeccion.trim(),
    lookerRefreshMinutos: normalizeLookerRefreshMinutos(cfg.lookerRefreshMinutos),
    numLookupEnGasConfirmado: cfg.numLookupEnGasConfirmado === true,
    estadosCierreCaptura: est.items,
    estadoCierreDefault: est.defaultCodigo,
    kpiUmbralesCc: normalizeKpiUmbralesCc(cfg.kpiUmbralesCc),
    metasSupervisionCc: normalizeMetasSupervisionCc(cfg.metasSupervisionCc),
    updatedAt: new Date().toISOString(),
    updatedBy: actorEmail.trim().toLowerCase(),
  }
  await upsertAuditado({
    ref: doc(getSiacFirestore(), 'configOperativo', SIAC_OPERATIVO_DOC),
    data: payload,
    motivo: 'Config operativa SIAC (SLAs/correos/estados cierre)',
    ticket: exigirTicketMotivo().ticket,
  })
}
