/**
 * Consulta de productividad / detalle de turnos (Supervisión).
 * Solo lecturas bajo demanda — sin listeners permanentes.
 *
 * ≤ PRODUCTIVIDAD_MAX_DIAS → Firestore
 * > PRODUCTIVIDAD_MAX_DIAS → SIAC_HIST_TURNOS vía GAS Web API (automático)
 */
import {
  collection,
  getDocs,
  limit,
  orderBy,
  query,
  where,
  type Firestore,
} from 'firebase/firestore'
import { getSiacFirestore } from '@/core'
import { adjuntarIdentidadSiac, applySiacGasAuth, siacGasUrl } from '@/core/siacGasClient'
import {
  construirKeyAtus,
  etiquetaTipoDocumento,
  normalizarNumeroDocumento,
  type TipoDocumentoAtus,
} from '@/modules/presencial/lib/documentoIdentidad'
import { mapTurno } from '@/modules/presencial/api/turnos'
import type { Turno, TurnoEvento, TurnoEstado, OrigenLlegada } from '@/types/turnos'

/** Tope FS por consulta (días inclusivos). Más allá → HIST Sheet automático. */
export const PRODUCTIVIDAD_MAX_DIAS = 30

/** Tope absoluto vía HIST (evitar escaneos enormes). */
export const PRODUCTIVIDAD_HIST_MAX_DIAS = 366

/** Aviso de demora en UI (FS). */
export const PRODUCTIVIDAD_AVISO_DIAS = 15

/** Tope de documentos por día/sede. */
const LIMIT_POR_DIA = 800

function db(): Firestore {
  return getSiacFirestore()
}

export type ProductividadFuente = 'firestore' | 'hist'

export type ProductividadFiltros = {
  sedeId: string
  desde: string
  hasta: string
  /** Vacío / 'TODOS' = todas las colas. */
  colaId?: string
  /** Vacío / 'TODOS' = todos los agentes (uid o email). */
  agente?: string
  /** Tipo ATUS: DUI- | RES- | DCA- | PAS- (default DUI- si hay número). */
  tipoDoc?: TipoDocumentoAtus
  /** Número de documento (se normaliza según tipo, igual que formulario ATUS). */
  documento?: string
}

export type ProductividadCriterios = {
  sedeId: string
  sedeNombre: string
  desde: string
  hasta: string
  colaId: string
  colaNombre: string
  agente: string
  agenteLabel: string
  /** Etiqueta legible del documento filtrado, ej. `DUI 001234567` o vacío. */
  documentoLabel: string
  busquedaNombre: string
}

/** Fechas YYYY-MM-DD inclusivas (sin tope; el caller decide FS vs HIST). */
export function fechasEntre(desde: string, hasta: string): string[] {
  const a = desde.trim()
  const b = hasta.trim()
  if (!/^\d{4}-\d{2}-\d{2}$/.test(a) || !/^\d{4}-\d{2}-\d{2}$/.test(b)) {
    throw new Error('Fechas inválidas (use YYYY-MM-DD)')
  }
  if (a > b) throw new Error('La fecha «desde» no puede ser posterior a «hasta»')
  const out: string[] = []
  const cur = new Date(`${a}T12:00:00`)
  const end = new Date(`${b}T12:00:00`)
  while (cur <= end) {
    out.push(cur.toISOString().slice(0, 10))
    cur.setDate(cur.getDate() + 1)
  }
  return out
}

/** true si el rango supera el tope FS → usar Sheet HIST. */
export function debeUsarHistProductividad(desde: string, hasta: string): boolean {
  return fechasEntre(desde, hasta).length > PRODUCTIVIDAD_MAX_DIAS
}

/** Normaliza número según tipo ATUS (misma lógica que kiosco / formulario ATUS). */
export function normalizarDocumentoBusqueda(
  tipo: TipoDocumentoAtus,
  raw: string
): string {
  const t = raw.trim()
  if (!t) return ''
  return normalizarNumeroDocumento(tipo, t)
}

/** @deprecated Preferir `normalizarDocumentoBusqueda(tipo, raw)`. */
export function normalizarDuiBusqueda(raw: string): string {
  return normalizarDocumentoBusqueda('DUI-', raw)
}

export function etiquetaDocumentoBusqueda(
  tipo: TipoDocumentoAtus,
  docNorm: string
): string {
  if (!docNorm) return ''
  return `${etiquetaTipoDocumento(tipo)} ${docNorm}`
}

function matchAgente(t: Turno, agente: string): boolean {
  const a = agente.trim().toLowerCase()
  if (!a || a === 'todos') return true
  if ((t.atendidoPorUid || '').toLowerCase() === a) return true
  if ((t.atendidoPorEmail || '').toLowerCase() === a) return true
  return (t.eventos || []).some(
    (e) => (e.uid || '').toLowerCase() === a || (e.email || '').toLowerCase() === a
  )
}

function matchDocumento(
  t: Turno,
  tipo: TipoDocumentoAtus,
  docNorm: string
): boolean {
  if (!docNorm) return true
  const keyBuscada = construirKeyAtus(tipo, docNorm)
  if (t.ciudadanoKeyAtus && t.ciudadanoKeyAtus === keyBuscada) return true

  const tipoTurno = (t.ciudadanoTipoDoc as TipoDocumentoAtus | undefined) || 'DUI-'
  if (tipoTurno === tipo) {
    const normTurno = t.ciudadanoDocNorm
      ? normalizarNumeroDocumento(tipo, t.ciudadanoDocNorm)
      : ''
    if (normTurno && normTurno === docNorm) return true
  }

  if (tipo === 'DUI-') {
    const legacy = (t.ciudadanoDui || '').replace(/\D/g, '')
    if (legacy && legacy === docNorm) return true
  }

  if (t.ciudadanoKeyAtus?.startsWith(tipo)) {
    const resto = t.ciudadanoKeyAtus.slice(tipo.length)
    if (resto === docNorm) return true
    if (tipo === 'DUI-' && resto.replace(/\D/g, '') === docNorm) return true
  }
  return false
}

function matchCola(t: Turno, colaId: string): boolean {
  const c = colaId.trim()
  if (!c || c.toUpperCase() === 'TODOS') return true
  return t.colaId === c
}

/** Turnos de una sede en un día (todas las colas). Requiere índice sedeId+fecha+secuencia. */
export async function fetchTurnosSedeDelDia(sedeId: string, fecha: string): Promise<Turno[]> {
  const q = query(
    collection(db(), 'turnos'),
    where('sedeId', '==', sedeId),
    where('fecha', '==', fecha),
    orderBy('secuencia', 'asc'),
    limit(LIMIT_POR_DIA)
  )
  const snap = await getDocs(q)
  return snap.docs.map((d) => mapTurno(d.id, d.data() as Record<string, unknown>))
}

/** Cadena legible de estados / eventos del turno. */
export function formatearEstadosTurno(eventos?: TurnoEvento[]): string {
  if (!eventos?.length) return '—'
  return eventos
    .map((e) => {
      const hora = e.ts
        ? new Date(e.ts).toLocaleTimeString('es-SV', { hour: '2-digit', minute: '2-digit' })
        : ''
      return hora ? `${e.tipo}@${hora}` : e.tipo
    })
    .join(' → ')
}

export function formatearEstadosParaHist(eventos?: TurnoEvento[]): string {
  if (!eventos?.length) return ''
  return eventos.map((e) => `${e.tipo}|${e.ts || ''}`).join(';')
}

function mapHistRowToTurno(raw: Record<string, unknown>): Turno {
  const eventosRaw = Array.isArray(raw.eventos) ? raw.eventos : []
  const eventos: TurnoEvento[] = eventosRaw.map((e) => {
    const o = (e || {}) as Record<string, unknown>
    return {
      tipo: String(o.tipo || '') as TurnoEvento['tipo'],
      ts: String(o.ts || ''),
    }
  })
  const awt = raw.esperaTrasLlamadoMs
  const ast = raw.atencionMs
  return {
    turnoId: String(raw.turnoId || ''),
    sedeId: String(raw.sedeId || ''),
    colaId: String(raw.colaId || ''),
    servicioId: String(raw.servicioId || ''),
    codigo: String(raw.codigo || ''),
    prefijo: String(raw.prefijo || ''),
    secuencia: Number(raw.secuencia) || 0,
    fecha: String(raw.fecha || ''),
    estado: String(raw.estado || '') as TurnoEstado,
    prioridad: raw.prioridad === true,
    ciudadanoNombre: raw.ciudadanoNombre ? String(raw.ciudadanoNombre) : undefined,
    ciudadanoDui: raw.ciudadanoDui ? String(raw.ciudadanoDui) : undefined,
    ciudadanoTipoDoc: raw.ciudadanoTipoDoc ? String(raw.ciudadanoTipoDoc) : undefined,
    ciudadanoDocNorm: raw.ciudadanoDocNorm ? String(raw.ciudadanoDocNorm) : undefined,
    ciudadanoKeyAtus: raw.ciudadanoKeyAtus ? String(raw.ciudadanoKeyAtus) : undefined,
    origenLlegada: String(raw.origenLlegada || 'ESPONTANEO') as OrigenLlegada,
    tomadoAt: String(raw.tomadoAt || ''),
    llamadoAt: raw.llamadoAt ? String(raw.llamadoAt) : undefined,
    inicioAtencionAt: raw.inicioAtencionAt ? String(raw.inicioAtencionAt) : undefined,
    finAtencionAt: raw.finAtencionAt ? String(raw.finAtencionAt) : undefined,
    esperaTrasLlamadoMs: awt == null || awt === '' ? undefined : Number(awt),
    atencionMs: ast == null || ast === '' ? undefined : Number(ast),
    atendidoPorUid: raw.atendidoPorUid ? String(raw.atendidoPorUid) : undefined,
    atendidoPorEmail: raw.atendidoPorEmail ? String(raw.atendidoPorEmail) : undefined,
    puestoEtiqueta: raw.puestoEtiqueta ? String(raw.puestoEtiqueta) : undefined,
    eventos,
    vecesLlamado: Number(raw.vecesLlamado) || 0,
    reencolados: Number(raw.reencolados) || 0,
  }
}

async function consultarTurnosProductividadHist(
  filtros: ProductividadFiltros
): Promise<{
  turnos: Turno[]
  diasConsultados: number
  truncado: boolean
  fuente: ProductividadFuente
}> {
  const base = siacGasUrl()
  if (!base) {
    throw new Error(
      'Rango > 30 días requiere SIAC_HIST_TURNOS (GAS). Configure VITE_SIAC_GAS_URL y VITE_SIAC_BUZONES_TOKEN.'
    )
  }
  const tipo: TipoDocumentoAtus = filtros.tipoDoc || 'DUI-'
  const docNorm = normalizarDocumentoBusqueda(tipo, filtros.documento || '')
  const u = new URL(base)
  u.searchParams.set('page', 'api')
  u.searchParams.set('action', 'productividadHist')
  u.searchParams.set('sedeId', filtros.sedeId.trim())
  u.searchParams.set('desde', filtros.desde.trim())
  u.searchParams.set('hasta', filtros.hasta.trim())
  u.searchParams.set('colaId', (filtros.colaId || '').trim())
  u.searchParams.set('agente', (filtros.agente || '').trim())
  u.searchParams.set('tipoDoc', docNorm ? tipo : '')
  u.searchParams.set('documento', docNorm)
  applySiacGasAuth(u)
  await adjuntarIdentidadSiac(u)

  const res = await fetch(u.toString(), { method: 'GET' })
  if (!res.ok) {
    throw new Error(`HIST GAS HTTP ${res.status}`)
  }
  const data = (await res.json()) as {
    success?: boolean
    message?: string
    turnos?: Record<string, unknown>[]
    truncado?: boolean
  }
  if (!data.success) {
    throw new Error(data.message || 'Error al leer SIAC_HIST_TURNOS')
  }
  const dias = fechasEntre(filtros.desde, filtros.hasta)
  const turnos = (data.turnos || []).map(mapHistRowToTurno)
  return {
    turnos,
    diasConsultados: dias.length,
    truncado: data.truncado === true,
    fuente: 'hist',
  }
}

/**
 * Consulta turnos por rango y filtros.
 * ≤ 30 días: Firestore (1 query/día). > 30 días: Sheet HIST vía GAS (automático).
 */
export async function consultarTurnosProductividad(
  filtros: ProductividadFiltros
): Promise<{
  turnos: Turno[]
  diasConsultados: number
  truncado: boolean
  fuente: ProductividadFuente
}> {
  const sedeId = filtros.sedeId.trim()
  if (!sedeId) throw new Error('Seleccione una sede')
  const dias = fechasEntre(filtros.desde, filtros.hasta)
  if (dias.length > PRODUCTIVIDAD_HIST_MAX_DIAS) {
    throw new Error(
      `El rango máximo es ${PRODUCTIVIDAD_HIST_MAX_DIAS} días. Reduzca el periodo.`
    )
  }
  if (dias.length > PRODUCTIVIDAD_MAX_DIAS) {
    return consultarTurnosProductividadHist(filtros)
  }

  const tipo: TipoDocumentoAtus = filtros.tipoDoc || 'DUI-'
  const docNorm = normalizarDocumentoBusqueda(tipo, filtros.documento || '')
  const colaId = (filtros.colaId || '').trim()
  const agente = (filtros.agente || '').trim()

  const chunks = await Promise.all(dias.map((fecha) => fetchTurnosSedeDelDia(sedeId, fecha)))
  let truncado = false
  const flat: Turno[] = []
  for (const list of chunks) {
    if (list.length >= LIMIT_POR_DIA) truncado = true
    for (const t of list) {
      if (!matchCola(t, colaId)) continue
      if (!matchAgente(t, agente)) continue
      if (!matchDocumento(t, tipo, docNorm)) continue
      flat.push(t)
    }
  }
  flat.sort((a, b) => {
    const f = a.fecha.localeCompare(b.fecha)
    if (f !== 0) return f
    return (a.secuencia || 0) - (b.secuencia || 0)
  })
  return { turnos: flat, diasConsultados: dias.length, truncado, fuente: 'firestore' }
}

/** Texto de documento del turno para tablas/PDF. */
export function formatearDocumentoTurno(t: Turno): string {
  if (t.ciudadanoKeyAtus) return t.ciudadanoKeyAtus
  const tipo = (t.ciudadanoTipoDoc as TipoDocumentoAtus | undefined) || 'DUI-'
  if (t.ciudadanoDocNorm) {
    return `${etiquetaTipoDocumento(tipo)} ${t.ciudadanoDocNorm}`
  }
  if (t.ciudadanoDui) return `DUI ${t.ciudadanoDui}`
  return '—'
}

/** Nombre mostrado en informe (ciudadano o criterio de documento). */
export function nombreBusquedaTurno(t: Turno, docFiltroLabel?: string): string {
  if (t.ciudadanoNombre?.trim()) return t.ciudadanoNombre.trim()
  if (t.ciudadanoKeyAtus) return t.ciudadanoKeyAtus
  const doc = formatearDocumentoTurno(t)
  if (doc !== '—') return doc
  if (docFiltroLabel) return docFiltroLabel
  return '—'
}
