/**
 * Administrador de pausas — configuración por área (Call Center, Ventanilla, Toma Turno).
 *
 * Firestore: `configPausas/{CC|VENTANILLA|TOMA_TURNO}` (escritura auditada).
 * Sin documento, cada área usa los valores de fábrica: Call Center = CATALOGO_PAUSAS_CC (igual que antes).
 * Funciones puras: se prueban en tests/configPausas.test.mjs.
 */
import {
  CATALOGO_PAUSAS_CC,
  ROLES_AUTORIZA_PAUSA_CC,
  type CategoriaPausaCc,
  type DefinicionPausaCc,
  type ModoFormularioPausaCc,
  type TonePausaCc,
} from '../../callcenter/lib/pausasCc'

export type AreaPausa = 'CC' | 'VENTANILLA' | 'TOMA_TURNO'

export const AREAS_PAUSA: readonly AreaPausa[] = ['CC', 'VENTANILLA', 'TOMA_TURNO'] as const

export const AREA_PAUSA_LABEL: Record<AreaPausa, string> = {
  CC: 'Call Center',
  VENTANILLA: 'Ventanilla (Atención al Usuario)',
  TOMA_TURNO: 'Toma Turno (colas)',
}

/**
 * Roles que pueden autorizar en cada área. Mantener sincronizado con firestore.rules
 * (`supervisorPausaCc` y `configPausasValida`); lo vigila tests/configPausas.test.mjs.
 */
export const ROLES_AUTORIZA_ELEGIBLES: Record<AreaPausa, readonly string[]> = {
  CC: ROLES_AUTORIZA_PAUSA_CC,
  VENTANILLA: ['ROOT', 'ADMIN', 'ADMIN_SEDE', 'SUPERVISOR'],
  TOMA_TURNO: ['ROOT', 'ADMIN', 'ADMIN_SEDE', 'SUPERVISOR'],
}

/** Quién edita el catálogo y las reglas de cada área (mismo criterio que firestore.rules `editorPausas`). */
export const ROLES_EDITAN_PAUSAS: Record<AreaPausa, readonly string[]> = {
  CC: ['ROOT', 'ADMIN', 'JEFE_CC'],
  VENTANILLA: ['ROOT', 'ADMIN'],
  TOMA_TURNO: ['ROOT', 'ADMIN'],
}

/** Quién ve «En vivo», fuerza cierres y lee la auditoría de un área. */
export const ROLES_SUPERVISAN_PAUSAS: Record<AreaPausa, readonly string[]> = {
  CC: ROLES_AUTORIZA_PAUSA_CC,
  VENTANILLA: ['ROOT', 'ADMIN', 'ADMIN_SEDE', 'SUPERVISOR'],
  TOMA_TURNO: ['ROOT', 'ADMIN', 'ADMIN_SEDE', 'SUPERVISOR'],
}

function tieneRol(roles: readonly string[] | null | undefined, lista: readonly string[]): boolean {
  return !!roles && roles.some((r) => lista.includes(r))
}

export function puedeEditarPausas(roles: readonly string[] | null | undefined, area: AreaPausa): boolean {
  return tieneRol(roles, ROLES_EDITAN_PAUSAS[area])
}

export function puedeSupervisarPausas(roles: readonly string[] | null | undefined, area: AreaPausa): boolean {
  return tieneRol(roles, ROLES_SUPERVISAN_PAUSAS[area])
}

export function areasVisiblesPausas(roles: readonly string[] | null | undefined): AreaPausa[] {
  return AREAS_PAUSA.filter((a) => puedeSupervisarPausas(roles, a) || puedeEditarPausas(roles, a))
}

export type AlSuperarCantidadPausa = 'BLOQUEAR' | 'EXCESO'

export type ModoLimitePausa = 'POR_PAUSA' | 'BOLSA_DIARIA'

/** Modo de límite de un tipo: «bolsa diaria» si tiene bolsa; si no, «por pausa». */
export function modoLimitePausa(t: Pick<TipoPausaConfig, 'bolsaDiariaMin'>): ModoLimitePausa {
  return t.bolsaDiariaMin != null ? 'BOLSA_DIARIA' : 'POR_PAUSA'
}

export type TipoPausaConfig = {
  codigo: string
  label: string
  shortLabel: string
  categoria: CategoriaPausaCc
  /** null = sin límite. */
  duracionMaxMin: number | null
  maxPorDia: number | null
  /**
   * Bolsa diaria de minutos (fracciones libres). null = sin bolsa. DESCANSO: 30.
   * Define el modo del tipo: con bolsa = «bolsa diaria»; sin bolsa = «por pausa» (`duracionMaxMin`).
   */
  bolsaDiariaMin: number | null
  /**
   * Qué pasa cuando la pausa del día supera `maxPorDia` («cantidad»):
   * BLOQUEAR (de fábrica, como siempre: no deja iniciarla) o EXCESO (la deja iniciar y queda marcada como excedida).
   * Sin cantidad no tiene efecto.
   */
  alSuperarCantidad: AlSuperarCantidadPausa
  requiereAutorizacion: boolean
  requiereDetalle: boolean
  permiteDetalleOpcional: boolean
  detalleLabel?: string
  cuentaComoProductiva: boolean
  activo: boolean
  orden: number
  estadoAgenteActivo: string
  descripcion: string
  /** Tipo de fábrica: no se borra ni cambia de código (sí se desactiva). */
  sistema: boolean
}

export type ConfigPausasArea = {
  area: AreaPausa
  tipos: TipoPausaConfig[]
  autorizanRoles: string[]
  /** Minutos de tolerancia sobre el límite antes de la alerta roja en «En vivo» (0 = al pasarse). */
  alertaExcesoMin: number
  /** Revisión del documento (0 = valores de fábrica, sin documento). */
  rev: number
  updatedBy?: string
  updatedAt?: string
}

export const MAX_TIPOS_PAUSA = 30
const CODIGO_RE = /^[A-Z][A-Z0-9_]{1,39}$/

function tipoDesdeDefCc(d: DefinicionPausaCc, orden: number): TipoPausaConfig {
  return {
    codigo: d.codigo,
    label: d.label,
    shortLabel: d.shortLabel,
    categoria: d.categoria,
    duracionMaxMin: d.duracionMaxMin,
    maxPorDia: d.maxPorDia,
    bolsaDiariaMin: d.bolsaDiariaMin ?? null,
    alSuperarCantidad: d.alSuperarCantidad === 'EXCESO' ? 'EXCESO' : 'BLOQUEAR',
    requiereAutorizacion: d.requiereAutorizacion === true,
    requiereDetalle: d.requiereDetalle,
    permiteDetalleOpcional: d.permiteDetalleOpcional,
    detalleLabel: d.detalleLabel,
    cuentaComoProductiva: d.categoria === 'CALIFICACION' || d.codigo === 'CAPACITACION' || d.codigo === 'MISION_OFICIAL',
    activo: true,
    orden,
    estadoAgenteActivo: d.estadoAgenteActivo,
    descripcion: d.descripcion,
    sistema: true,
  }
}

/** Ventanilla y Toma Turno parten de las mismas pausas operativas de Call Center (sin calificaciones). */
function tiposPresencialFabrica(): TipoPausaConfig[] {
  return CATALOGO_PAUSAS_CC.filter((d) => d.categoria === 'PAUSA').map((d, i) => tipoDesdeDefCc(d, i + 1))
}

export function defaultsConfigPausas(area: AreaPausa): ConfigPausasArea {
  return {
    area,
    tipos:
      area === 'CC'
        ? CATALOGO_PAUSAS_CC.map((d, i) => tipoDesdeDefCc(d, i + 1))
        : tiposPresencialFabrica(),
    autorizanRoles: [...ROLES_AUTORIZA_ELEGIBLES[area]],
    alertaExcesoMin: 0,
    rev: 0,
  }
}

function numONull(v: unknown, max: number): number | null {
  if (v === null || v === undefined || v === '') return null
  const n = Number(v)
  if (!Number.isFinite(n) || n <= 0) return null
  return Math.min(max, Math.round(n))
}

function texto(v: unknown, max: number): string {
  return String(v ?? '').trim().slice(0, max)
}

/**
 * Bolsa diaria guardada. Si el documento no trae el campo (guardado antes de la bolsa) y el tipo
 * conserva los límites de fábrica anteriores de Descanso (2 al día × 15 min) o ninguno, se aplica
 * la bolsa de fábrica (30 min). Si el administrador había puesto otros límites, se respetan.
 */
function bolsaDesdeGuardado(
  x: Record<string, unknown>,
  codigo: string,
  fab: TipoPausaConfig | undefined
): number | null {
  if ('bolsaDiariaMin' in x) return numONull(x.bolsaDiariaMin, 600)
  if (!fab || fab.bolsaDiariaMin == null) return null
  const max = numONull(x.maxPorDia, 50)
  const dur = numONull(x.duracionMaxMin, 600)
  const anteriorFabrica = codigo === 'DESCANSO' && max === 2 && dur === 15
  const sinLimites = max == null && dur == null
  return anteriorFabrica || sinLimites ? fab.bolsaDiariaMin : null
}

/**
 * Límites guardados de un tipo. Con bolsa, el tiempo por pausa no aplica. La cantidad solo se respeta en
 * documentos guardados con el campo `alSuperarCantidad` (versión que ya permite cantidad con bolsa): antes,
 * con bolsa la cantidad se ignoraba y podía quedar un valor viejo (p. ej. 2) que no debe empezar a limitar.
 */
function limitesDesdeGuardado(
  x: Record<string, unknown>,
  codigo: string,
  fab: TipoPausaConfig | undefined
): Pick<TipoPausaConfig, 'duracionMaxMin' | 'maxPorDia' | 'bolsaDiariaMin'> {
  const bolsaDiariaMin = bolsaDesdeGuardado(x, codigo, fab)
  if (bolsaDiariaMin == null) {
    return {
      duracionMaxMin: numONull(x.duracionMaxMin, 600),
      maxPorDia: numONull(x.maxPorDia, 50),
      bolsaDiariaMin,
    }
  }
  return {
    duracionMaxMin: null,
    maxPorDia: 'alSuperarCantidad' in x ? numONull(x.maxPorDia, 50) : null,
    bolsaDiariaMin,
  }
}

/** Une lo guardado con los valores de fábrica. Lo inválido se descarta y queda el de fábrica. */
export function normalizarConfigPausas(area: AreaPausa, raw: unknown): ConfigPausasArea {
  const base = defaultsConfigPausas(area)
  if (!raw || typeof raw !== 'object') return base
  const r = raw as Record<string, unknown>
  const porCodigo = new Map(base.tipos.map((t) => [t.codigo, t]))
  const tipos: TipoPausaConfig[] = []
  const vistos = new Set<string>()
  const lista = Array.isArray(r.tipos) ? r.tipos.slice(0, MAX_TIPOS_PAUSA) : []
  for (const item of lista) {
    if (!item || typeof item !== 'object') continue
    const x = item as Record<string, unknown>
    const codigo = texto(x.codigo, 40).toUpperCase()
    if (!CODIGO_RE.test(codigo) || vistos.has(codigo)) continue
    const fab = porCodigo.get(codigo)
    const label = texto(x.label, 60) || fab?.label || codigo
    // La categoría de fábrica manda: un tipo nuevo siempre es pausa operativa.
    const categoria: CategoriaPausaCc = fab ? fab.categoria : 'PAUSA'
    tipos.push({
      codigo,
      label,
      shortLabel: texto(x.shortLabel, 30) || fab?.shortLabel || label,
      categoria,
      ...limitesDesdeGuardado(x, codigo, fab),
      alSuperarCantidad: x.alSuperarCantidad === 'EXCESO' ? 'EXCESO' : 'BLOQUEAR',
      requiereAutorizacion: categoria === 'PAUSA' && x.requiereAutorizacion === true,
      requiereDetalle: x.requiereDetalle === true,
      permiteDetalleOpcional: x.permiteDetalleOpcional === true || x.requiereDetalle === true,
      detalleLabel: texto(x.detalleLabel, 80) || fab?.detalleLabel || undefined,
      cuentaComoProductiva: x.cuentaComoProductiva === true,
      activo: x.activo !== false,
      orden: Number.isFinite(Number(x.orden)) ? Number(x.orden) : tipos.length + 1,
      estadoAgenteActivo: texto(x.estadoAgenteActivo, 40) || fab?.estadoAgenteActivo || `En ${label.toLowerCase()}`,
      descripcion: texto(x.descripcion, 200) || fab?.descripcion || '',
      sistema: !!fab,
    })
    vistos.add(codigo)
  }
  // Un tipo de fábrica que falte en el documento sigue existiendo (no se pierde historial ni el modo Correo/Buzón).
  for (const fab of base.tipos) {
    if (!vistos.has(fab.codigo)) tipos.push({ ...fab, orden: tipos.length + 1 })
  }
  tipos.sort((a, b) => a.orden - b.orden || a.label.localeCompare(b.label, 'es'))

  const elegibles = ROLES_AUTORIZA_ELEGIBLES[area]
  const rolesRaw = Array.isArray(r.autorizanRoles) ? r.autorizanRoles.map((x) => String(x)) : base.autorizanRoles
  const autorizanRoles = elegibles.filter((rol) => rol === 'ROOT' || rolesRaw.includes(rol))

  const alerta = Number(r.alertaExcesoMin)
  return {
    area,
    tipos,
    autorizanRoles,
    alertaExcesoMin: Number.isFinite(alerta) && alerta >= 0 ? Math.min(120, Math.round(alerta)) : 0,
    rev: Number.isFinite(Number(r._rev)) ? Number(r._rev) : 0,
    updatedBy: r.updatedBy ? String(r.updatedBy) : undefined,
    updatedAt: fechaIso(r.updatedAt),
  }
}

function fechaIso(v: unknown): string | undefined {
  if (!v) return undefined
  if (typeof v === 'string') return v
  if (typeof v === 'object' && v && 'toDate' in v && typeof (v as { toDate: unknown }).toDate === 'function') {
    try {
      return ((v as { toDate: () => Date }).toDate()).toISOString()
    } catch {
      return undefined
    }
  }
  return undefined
}

/** Errores de captura en el editor (vacío = se puede guardar). */
export function validarConfigPausas(cfg: ConfigPausasArea): string[] {
  const errores: string[] = []
  if (cfg.tipos.length > MAX_TIPOS_PAUSA) errores.push(`Máximo ${MAX_TIPOS_PAUSA} tipos de pausa.`)
  const codigos = new Set<string>()
  for (const t of cfg.tipos) {
    if (!CODIGO_RE.test(t.codigo)) {
      errores.push(`Código inválido «${t.codigo}»: use MAYÚSCULAS, números o _ (2 a 40).`)
    }
    if (codigos.has(t.codigo)) errores.push(`Código repetido «${t.codigo}».`)
    codigos.add(t.codigo)
    if (!t.label.trim()) errores.push(`El tipo ${t.codigo} necesita nombre.`)
    if (t.duracionMaxMin != null && (t.duracionMaxMin <= 0 || t.duracionMaxMin > 600)) {
      errores.push(`${t.label}: la duración máxima va de 1 a 600 minutos.`)
    }
    if (t.maxPorDia != null && (t.maxPorDia <= 0 || t.maxPorDia > 50)) {
      errores.push(`${t.label}: el máximo diario va de 1 a 50.`)
    }
    if (t.bolsaDiariaMin != null && (t.bolsaDiariaMin <= 0 || t.bolsaDiariaMin > 600)) {
      errores.push(`${t.label}: la bolsa diaria va de 1 a 600 minutos.`)
    }
  }
  if (!cfg.tipos.some((t) => t.activo && t.categoria === 'PAUSA')) {
    errores.push('Debe quedar al menos una pausa activa.')
  }
  if (!cfg.autorizanRoles.includes('ROOT')) errores.push('ROOT siempre autoriza.')
  return errores
}

export function tiposConAutorizacion(cfg: Pick<ConfigPausasArea, 'tipos'>): string[] {
  return cfg.tipos.filter((t) => t.requiereAutorizacion && t.categoria === 'PAUSA').map((t) => t.codigo)
}

/**
 * Documento a guardar. `tiposAutorizacion` lo leen las reglas de Firestore para exigir la
 * solicitud PENDIENTE; `autorizanRoles`, para saber quién puede autorizar.
 */
export function configPausasParaGuardar(cfg: ConfigPausasArea): Record<string, unknown> {
  return {
    area: cfg.area,
    tipos: cfg.tipos.map((t, i) => ({
      codigo: t.codigo,
      label: t.label.trim(),
      shortLabel: (t.shortLabel || t.label).trim(),
      categoria: t.categoria,
      duracionMaxMin: t.duracionMaxMin,
      maxPorDia: t.maxPorDia,
      bolsaDiariaMin: t.bolsaDiariaMin,
      alSuperarCantidad: t.alSuperarCantidad,
      requiereAutorizacion: t.requiereAutorizacion,
      requiereDetalle: t.requiereDetalle,
      permiteDetalleOpcional: t.permiteDetalleOpcional,
      detalleLabel: t.detalleLabel || null,
      cuentaComoProductiva: t.cuentaComoProductiva,
      activo: t.activo,
      orden: i + 1,
      estadoAgenteActivo: t.estadoAgenteActivo,
      descripcion: t.descripcion,
    })),
    tiposAutorizacion: tiposConAutorizacion(cfg),
    autorizanRoles: [...cfg.autorizanRoles],
    alertaExcesoMin: cfg.alertaExcesoMin,
  }
}

/** Nuevo tipo en blanco para el editor. */
export function nuevoTipoPausa(codigo: string, orden: number): TipoPausaConfig {
  const c = codigo.trim().toUpperCase().replace(/[^A-Z0-9_]+/g, '_').slice(0, 40)
  return {
    codigo: c,
    label: '',
    shortLabel: '',
    categoria: 'PAUSA',
    duracionMaxMin: 15,
    maxPorDia: 1,
    bolsaDiariaMin: null,
    alSuperarCantidad: 'BLOQUEAR',
    requiereAutorizacion: false,
    requiereDetalle: false,
    permiteDetalleOpcional: true,
    cuentaComoProductiva: false,
    activo: true,
    orden,
    estadoAgenteActivo: '',
    descripcion: '',
    sistema: false,
  }
}

function descripcionAuto(t: TipoPausaConfig): string {
  const partes: string[] = []
  if (t.bolsaDiariaMin != null) {
    partes.push(`Bolsa de ${t.bolsaDiariaMin} minutos diarios, en las fracciones que necesites`)
    if (t.maxPorDia != null) partes.push(`hasta ${t.maxPorDia} al día`)
    if (t.requiereAutorizacion) partes.push('Requiere autorización del supervisor')
    return partes.join('. ') + '.'
  }
  if (t.maxPorDia != null) partes.push(`${t.maxPorDia} al día`)
  else partes.push('Sin límite diario')
  if (t.duracionMaxMin != null) partes.push(`${t.duracionMaxMin} min cada una`)
  if (t.requiereAutorizacion) partes.push('requiere autorización del supervisor')
  return partes.join(' · ') + '.'
}

const TONE_FABRICA = new Map<string, TonePausaCc>(CATALOGO_PAUSAS_CC.map((d) => [d.codigo, d.tone]))
const MODO_FABRICA = new Map<string, ModoFormularioPausaCc>(
  CATALOGO_PAUSAS_CC.map((d) => [d.codigo, d.modoFormulario])
)

/** Convierte la config de un área al formato de catálogo que ya usan los componentes de pausas. */
export function definicionesDesdeConfig(cfg: ConfigPausasArea): DefinicionPausaCc[] {
  return cfg.tipos.map((t) => {
    const fab = CATALOGO_PAUSAS_CC.find((d) => d.codigo === t.codigo)
    const modo = MODO_FABRICA.get(t.codigo) || 'BLOQUEA'
    const limitesDeFabrica =
      !!fab &&
      fab.maxPorDia === t.maxPorDia &&
      fab.duracionMaxMin === t.duracionMaxMin &&
      (fab.bolsaDiariaMin ?? null) === (t.bolsaDiariaMin ?? null) &&
      (t.alSuperarCantidad === 'BLOQUEAR') &&
      (fab.requiereAutorizacion === true) === t.requiereAutorizacion
    // Tipo nuevo con descripción propia: se respeta. De fábrica con límites cambiados: se rehace.
    const cambiado = fab ? !limitesDeFabrica : !t.descripcion
    return {
      codigo: t.codigo,
      label: t.label,
      shortLabel: t.shortLabel || t.label,
      categoria: t.categoria,
      modoFormulario: modo,
      bloqueaFormulario: modo === 'BLOQUEA',
      maxPorDia: t.maxPorDia,
      duracionMaxMin: t.bolsaDiariaMin != null ? null : t.duracionMaxMin,
      bolsaDiariaMin: t.bolsaDiariaMin,
      alSuperarCantidad: t.alSuperarCantidad,
      requiereDetalle: t.requiereDetalle,
      permiteDetalleOpcional: t.permiteDetalleOpcional,
      detalleLabel: t.detalleLabel || (t.requiereDetalle ? `${t.label} — detalle *` : undefined),
      detallePlaceholder: fab?.detallePlaceholder,
      estadoAgenteActivo: t.estadoAgenteActivo || `En ${t.label.toLowerCase()}`,
      // Si el administrador cambió límites, la descripción de fábrica ya no aplica.
      descripcion: !cambiado && t.descripcion ? t.descripcion : descripcionAuto(t),
      tone: TONE_FABRICA.get(t.codigo) || 'slate',
      requiereAutorizacion: t.requiereAutorizacion || undefined,
      activo: t.activo,
      cuentaComoProductiva: t.cuentaComoProductiva,
    }
  })
}

/** Exceso que dispara la alerta roja en «En vivo». */
export function enAlertaExceso(excedidoSeg: number, alertaExcesoMin: number): boolean {
  return excedidoSeg > Math.max(0, alertaExcesoMin) * 60
}
