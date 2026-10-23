/**
 * Motor de turnos (F05.1 / F05.2) — transacciones sobre `turnos` + `colaState`.
 *
 * Todo corre en el cliente con `runTransaction` (sin Cloud Functions: el proyecto es Spark puro,
 * ver docs/10 y docs/18). La transacción es lo que garantiza que dos kioscos que emiten al mismo
 * tiempo no repitan correlativo: ambos leen `colaState.secuencia` y Firestore reintenta al perdedor.
 *
 * Toda transición operativa actualiza `colaState` en la misma transacción, porque ese documento es
 * lo único que escuchan las TV (1 listener, 0 lecturas en reposo — doc 12 §2, estrategia S2).
 * `turnosPublicos` es una proyección posterior best-effort: una falla de la fila móvil nunca
 * bloquea la atención presencial.
 *
 * No se escribe `auditLog` aquí a propósito: la auditoría es para cambios de configuración admin,
 * y un turno ya es su propio registro. Escribir un log por turno duplicaría el volumen de escrituras
 * contra la cuota Spark (~20k/día) sin aportar trazabilidad nueva.
 *
 * @see docs/23-modelo-sedes-colas-servicios.md §5 §7 §9 · docs/12-firestore-lecturas-minimo-cero.md
 */

import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  where,
  type DocumentReference,
  type Firestore,
  type Transaction,
} from 'firebase/firestore'
import { getFirebaseAuth, getSiacFirestore } from '@/core'
import { armarEntradaHistorialTurno } from '@/core/seguridad/historialTurno'
import type {
  AgenteAtencion,
  ColaState,
  ColaStateEnEspera,
  ColaStateLlamado,
  CrearTurnoInput,
  Turno,
  TurnoEstado,
  TurnoEvento,
  TurnoPublico,
} from '@/types/turnos'
import { casoIdDesdeTurno, cerrarCaso, txAbrirCaso } from '@/modules/casos'
import {
  appendTurnoEvento,
  aplicarMetricsDelta,
  leerMetricsDaily,
  metricsDailyRef,
  serializarMetricsDaily,
  type MetricsDelta,
} from './metricsDaily'
import { tiemposAlCerrar } from '../lib/tiemposTurno'

function db(): Firestore {
  return getSiacFirestore()
}

/** El Salvador no tiene horario de verano, pero se resuelve por zona igual para no depender del reloj del equipo. */
const ZONA_HORARIA = 'America/El_Salvador'

/** Tope de la lista que la TV muestra como "atendidos recientemente". */
export const MAX_ATENDIDOS_RECIENTES = 8

/** Antirrebote manual de rellamado (evita escrituras duplicadas en colaState). */
const RELLAMAR_MIN_MS = 5_000
const ultimoRellamadoPorTurno = new Map<string, number>()

function exigirEstado(turno: Turno, accion: string, permitidos: TurnoEstado[]): void {
  if (!permitidos.includes(turno.estado)) {
    throw new Error(
      `No se puede ${accion} el turno ${turno.codigo}: su estado actual es ${turno.estado}.`
    )
  }
}

/** Fecha operativa `YYYY-MM-DD` — marca el corte diario del correlativo. */
export function fechaOperativa(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: ZONA_HORARIA,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now)
}

export function colaStateDocId(sedeId: string, colaId: string): string {
  return `${sedeId}_${colaId}`
}

export function turnoDocId(sedeId: string, colaId: string, fecha: string, secuencia: number): string {
  return `${sedeId}_${colaId}_${fecha.replace(/-/g, '')}_${String(secuencia).padStart(3, '0')}`
}

export function formatCodigoTurno(prefijo: string, secuencia: number): string {
  return `${prefijo}-${String(secuencia).padStart(3, '0')}`
}

/**
 * Firestore rechaza `undefined` en cualquier nivel (también dentro de arrays/mapas).
 * Los opcionales se omiten; `null` se conserva (p. ej. para borrar colaDestinoId).
 */
function sinUndefinedDeep(value: unknown): unknown {
  if (value === undefined) return undefined
  if (value === null || typeof value !== 'object') return value
  if (Array.isArray(value)) {
    return value.map((item) => sinUndefinedDeep(item))
  }
  const out: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if (v === undefined) continue
    out[k] = sinUndefinedDeep(v)
  }
  return out
}

function sinUndefined<T extends Record<string, unknown>>(obj: T): Record<string, unknown> {
  return sinUndefinedDeep(obj) as Record<string, unknown>
}

function mapLlamado(raw: unknown): ColaStateLlamado | null {
  if (!raw || typeof raw !== 'object') return null
  const data = raw as Record<string, unknown>
  if (!data.turnoId || !data.codigo) return null
  return {
    turnoId: String(data.turnoId),
    codigo: String(data.codigo),
    puestoEtiqueta: data.puestoEtiqueta ? String(data.puestoEtiqueta) : undefined,
    ts: String(data.ts || ''),
    primerLlamadoAt: data.primerLlamadoAt ? String(data.primerLlamadoAt) : undefined,
    inicioAtencionAt: data.inicioAtencionAt ? String(data.inicioAtencionAt) : undefined,
    agenteUid: data.agenteUid ? String(data.agenteUid) : undefined,
    agenteEmail: data.agenteEmail ? String(data.agenteEmail) : undefined,
    atendiendo: data.atendiendo === true,
    zonaLabel: data.zonaLabel ? String(data.zonaLabel) : undefined,
    edificio: data.edificio ? String(data.edificio) : undefined,
    nivel: data.nivel ? String(data.nivel) : undefined,
  }
}

/** Snapshot de zona del turno en `colaState.llamando` (TV recepción). */
function llamadoDesdeTurno(
  turno: Pick<
    Turno,
    'turnoId' | 'codigo' | 'zonaLabel' | 'edificio' | 'nivel' | 'llamadoAt' | 'inicioAtencionAt'
  >,
  extra: Pick<
    ColaStateLlamado,
    | 'puestoEtiqueta'
    | 'ts'
    | 'atendiendo'
    | 'primerLlamadoAt'
    | 'inicioAtencionAt'
    | 'agenteUid'
    | 'agenteEmail'
  >
): ColaStateLlamado {
  const primer = extra.primerLlamadoAt || turno.llamadoAt || extra.ts
  const inicio = extra.inicioAtencionAt || turno.inicioAtencionAt
  return {
    turnoId: turno.turnoId,
    codigo: turno.codigo,
    puestoEtiqueta: extra.puestoEtiqueta,
    ts: extra.ts,
    ...(primer ? { primerLlamadoAt: primer } : {}),
    ...(inicio ? { inicioAtencionAt: inicio } : {}),
    ...(extra.agenteUid ? { agenteUid: extra.agenteUid } : {}),
    ...(extra.agenteEmail ? { agenteEmail: extra.agenteEmail } : {}),
    ...(extra.atendiendo ? { atendiendo: true } : {}),
    ...(turno.zonaLabel ? { zonaLabel: turno.zonaLabel } : {}),
    ...(turno.edificio ? { edificio: turno.edificio } : {}),
    ...(turno.nivel ? { nivel: turno.nivel } : {}),
  }
}

export function mapColaState(data: Record<string, unknown>): ColaState {
  const esperaRaw = Array.isArray(data.espera) ? data.espera : []
  const atendidosRaw = Array.isArray(data.atendidosRecientes) ? data.atendidosRecientes : []
  return {
    sedeId: String(data.sedeId || ''),
    colaId: String(data.colaId || ''),
    prefijo: String(data.prefijo || ''),
    fecha: String(data.fecha || ''),
    secuencia: Number(data.secuencia || 0),
    llamando: mapLlamado(data.llamando),
    espera: esperaRaw
      .map((e) => {
        const item = e as Record<string, unknown>
        return {
          turnoId: String(item?.turnoId || ''),
          codigo: String(item?.codigo || ''),
          prioridad: Boolean(item?.prioridad),
          desdeTs: item?.desdeTs ? String(item.desdeTs) : undefined,
          grupoId: item?.grupoId ? String(item.grupoId) : undefined,
          grupoEsRepresentante: item?.grupoEsRepresentante === true ? true : undefined,
        } satisfies ColaStateEnEspera
      })
      .filter((e) => e.turnoId),
    atendidosRecientes: atendidosRaw
      .map((a) => mapLlamado(a))
      .filter((a): a is ColaStateLlamado => a !== null),
    totalEmitidos: Number(data.totalEmitidos || 0),
    totalAtendidos: Number(data.totalAtendidos || 0),
    mensajeTicker: data.mensajeTicker ? String(data.mensajeTicker) : undefined,
    version: Number(data.version || 0),
    actualizadoEn: String(data.actualizadoEn || ''),
  }
}

export function mapTurno(id: string, data: Record<string, unknown>): Turno {
  const opt = (k: string) => (data[k] ? String(data[k]) : undefined)
  return {
    turnoId: String(data.turnoId || id),
    sedeId: String(data.sedeId || ''),
    colaId: String(data.colaId || ''),
    servicioId: String(data.servicioId || ''),
    codigo: String(data.codigo || ''),
    prefijo: String(data.prefijo || ''),
    secuencia: Number(data.secuencia || 0),
    fecha: String(data.fecha || ''),
    estado: (String(data.estado || 'ESPERA') as TurnoEstado) || 'ESPERA',
    prioridad: Boolean(data.prioridad),
    edificio: opt('edificio'),
    nivel: opt('nivel'),
    zonaLabel: opt('zonaLabel'),
    ciudadanoNombre: opt('ciudadanoNombre'),
    ciudadanoDui: opt('ciudadanoDui'),
    ciudadanoTipoDoc: opt('ciudadanoTipoDoc'),
    ciudadanoDocNorm: opt('ciudadanoDocNorm'),
    ciudadanoKeyAtus: opt('ciudadanoKeyAtus'),
    requiereRegistro: data.requiereRegistro === true,
    duiVerificado: typeof data.duiVerificado === 'boolean' ? data.duiVerificado : undefined,
    colaDestinoId: opt('colaDestinoId'),
    servicioDestinoId: opt('servicioDestinoId'),
    origenLlegada: data.origenLlegada === 'CITA' ? 'CITA' : 'ESPONTANEO',
    citaCodigo: opt('citaCodigo'),
    citaEnVentana: typeof data.citaEnVentana === 'boolean' ? data.citaEnVentana : undefined,
    citaDependencia: opt('citaDependencia'),
    tomadoAt: String(data.tomadoAt || ''),
    llamadoAt: opt('llamadoAt'),
    inicioAtencionAt: opt('inicioAtencionAt'),
    finAtencionAt: opt('finAtencionAt'),
    esperaTrasLlamadoMs:
      typeof data.esperaTrasLlamadoMs === 'number' ? data.esperaTrasLlamadoMs : undefined,
    atencionMs: typeof data.atencionMs === 'number' ? data.atencionMs : undefined,
    atendidoPorUid: opt('atendidoPorUid'),
    atendidoPorEmail: opt('atendidoPorEmail'),
    puestoId: opt('puestoId'),
    puestoEtiqueta: opt('puestoEtiqueta'),
    agentePreferidoUid: opt('agentePreferidoUid'),
    agentePreferidoEmail: opt('agentePreferidoEmail'),
    motivoReencolado:
      data.motivoReencolado === 'CORRECCION' ||
      data.motivoReencolado === 'OTRO_TRAMITE' ||
      data.motivoReencolado === 'GRUPO'
        ? data.motivoReencolado
        : undefined,
    grupoId: opt('grupoId'),
    grupoEtiqueta: opt('grupoEtiqueta'),
    grupoEsRepresentante: data.grupoEsRepresentante === true ? true : undefined,
    colaEmisionId: opt('colaEmisionId'),
    ultimoReencoladoA: mapUltimoReencolado(data.ultimoReencoladoA),
    eventos: mapEventos(data.eventos),
    vecesLlamado: Number(data.vecesLlamado || 0),
    reencolados: Number(data.reencolados || 0),
    origenDeviceCode: opt('origenDeviceCode'),
    notas: opt('notas'),
    casoId: opt('casoId'),
  }
}

function mapUltimoReencolado(raw: unknown): Turno['ultimoReencoladoA'] {
  if (!raw || typeof raw !== 'object') return undefined
  const d = raw as Record<string, unknown>
  if (!d.colaId || !d.ts) return undefined
  return {
    colaId: String(d.colaId),
    ts: String(d.ts),
    porUid: d.porUid ? String(d.porUid) : undefined,
    porEmail: d.porEmail ? String(d.porEmail) : undefined,
  }
}

function mapEventos(raw: unknown): TurnoEvento[] | undefined {
  if (!Array.isArray(raw)) return undefined
  const out: TurnoEvento[] = []
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue
    const d = item as Record<string, unknown>
    const tipo = String(d.tipo || '')
    if (
      tipo !== 'LLAMADO' &&
      tipo !== 'INICIADO' &&
      tipo !== 'REENCOLADO' &&
      tipo !== 'FINALIZADO' &&
      tipo !== 'NO_PRESENTADO'
    ) {
      continue
    }
    out.push({
      tipo,
      ts: String(d.ts || ''),
      uid: d.uid ? String(d.uid) : undefined,
      email: d.email ? String(d.email) : undefined,
      puestoEtiqueta: d.puestoEtiqueta ? String(d.puestoEtiqueta) : undefined,
      colaId: d.colaId ? String(d.colaId) : undefined,
      colaDestinoId: d.colaDestinoId ? String(d.colaDestinoId) : undefined,
    })
  }
  return out.length ? out : undefined
}

function colaStateRef(sedeId: string, colaId: string) {
  return doc(db(), 'colaState', colaStateDocId(sedeId, colaId))
}

function turnoRef(turnoId: string) {
  return doc(db(), 'turnos', turnoId)
}

/**
 * Añade una entrada al mapa `historial` y escribe el turno en la transacción.
 * El SDK no admite serverTimestamp dentro de un arreglo; la rev es la clave del mapa.
 * // SIAC-2026-10-0001
 */
export function conHistorial(
  tx: Transaction,
  ref: DocumentReference,
  antes: Record<string, unknown>,
  cambios: Record<string, unknown>
): void {
  const user = getFirebaseAuth().currentUser
  if (!user?.uid) {
    throw new Error('No hay sesión para registrar el historial del turno.')
  }
  const entrada = armarEntradaHistorialTurno(antes, cambios, {
    uid: user.uid,
    email: user.email || '',
  })
  const previo =
    antes.historial && typeof antes.historial === 'object' && !Array.isArray(antes.historial)
      ? (antes.historial as Record<string, unknown>)
      : {}
  const historial = {
    ...previo,
    [entrada.clave]: {
      ts: serverTimestamp(),
      actorUid: entrada.actorUid,
      actorEmail: entrada.actorEmail,
      campos: entrada.campos,
      antes: entrada.antes,
      despues: entrada.despues,
    },
  }
  const payload: Record<string, unknown> = { historial }
  for (const [k, v] of Object.entries(cambios)) {
    if (k === 'historial') continue
    payload[k] = v
  }
  tx.set(ref, payload, { merge: true })
}

function turnoPublicoRef(turnoId: string) {
  return doc(db(), 'turnosPublicos', turnoId)
}

/**
 * Proyección sin PII del turno para el seguimiento móvil.
 */
function proyeccionPublica(turno: Turno, puestoEtiqueta?: string): Record<string, unknown> {
  const publico: TurnoPublico = {
    turnoId: turno.turnoId,
    sedeId: turno.sedeId,
    colaId: turno.colaId,
    codigo: turno.codigo,
    estado: turno.estado,
    prioridad: turno.prioridad,
    fecha: turno.fecha,
    zonaLabel: turno.zonaLabel,
    edificio: turno.edificio,
    nivel: turno.nivel,
    puestoEtiqueta,
    actualizadoEn: new Date().toISOString(),
  }
  return sinUndefined({ ...publico })
}

/**
 * La fila móvil es una proyección secundaria: nunca debe impedir la operación presencial.
 * Se reemplaza completa (no merge) para sanear documentos viejos con campos fuera de whitelist.
 */
async function sincronizarTurnoPublico(turno: Turno, puestoEtiqueta?: string): Promise<void> {
  try {
    await setDoc(turnoPublicoRef(turno.turnoId), proyeccionPublica(turno, puestoEtiqueta))
  } catch {
    // La TV y Ventanilla operan con `colaState`/`turnos`. Una rules antigua o un fallo temporal
    // de esta proyección no puede bloquear llamar, iniciar, finalizar ni reencolar.
  }
}

/** Estado inicial de una cola en un día sin turnos emitidos. */
function colaStateVacio(sedeId: string, colaId: string, prefijo: string, fecha: string): ColaState {
  return {
    sedeId,
    colaId,
    prefijo,
    fecha,
    secuencia: 0,
    llamando: null,
    espera: [],
    atendidosRecientes: [],
    totalEmitidos: 0,
    totalAtendidos: 0,
    version: 0,
    actualizadoEn: new Date().toISOString(),
  }
}

/**
 * Estado vigente para HOY: si el documento quedó de un día anterior, se devuelve reiniciado
 * (correlativo en 0, fila vacía) sin escribir todavía — el reinicio se persiste con el primer turno.
 */
function estadoVigente(
  prev: ColaState | null,
  sedeId: string,
  colaId: string,
  prefijo: string,
  fecha: string
): ColaState {
  if (!prev || prev.fecha !== fecha) {
    const base = colaStateVacio(sedeId, colaId, prefijo || prev?.prefijo || '', fecha)
    return { ...base, version: prev?.version || 0, mensajeTicker: prev?.mensajeTicker }
  }
  return prefijo ? { ...prev, prefijo } : prev
}

/**
 * Vista de HOY de un `colaState`.
 *
 * El documento persiste entre días y solo se reinicia al emitir el primer turno (ver
 * `estadoVigente`). Sin este filtro, TV y ventanilla pintarían la fila y los atendidos del día
 * anterior mientras `llamarSiguiente` —que sí aplica el corte— responde "no hay turnos".
 */
export function colaStateDelDia(
  estado: ColaState | null,
  fecha: string = fechaOperativa()
): ColaState | null {
  if (!estado || estado.fecha === fecha) return estado
  return {
    ...estado,
    fecha,
    secuencia: 0,
    llamando: null,
    espera: [],
    atendidosRecientes: [],
    totalEmitidos: 0,
    totalAtendidos: 0,
  }
}

/** Sella el estado que se va a escribir: versión monotónica + marca de tiempo (lo exigen las rules). */
function sellar(state: ColaState): ColaState {
  return { ...state, version: state.version + 1, actualizadoEn: new Date().toISOString() }
}

function serializarColaState(state: ColaState): Record<string, unknown> {
  return sinUndefined({
    sedeId: state.sedeId,
    colaId: state.colaId,
    prefijo: state.prefijo,
    fecha: state.fecha,
    secuencia: state.secuencia,
    llamando: state.llamando ? sinUndefined({ ...state.llamando }) : null,
    // `sinUndefined` por item: un turno viejo sin `desdeTs` reventaría la escritura.
    espera: state.espera.map((e) => sinUndefined({ ...e })),
    atendidosRecientes: state.atendidosRecientes.map((a) => sinUndefined({ ...a })),
    totalEmitidos: state.totalEmitidos,
    totalAtendidos: state.totalAtendidos,
    mensajeTicker: state.mensajeTicker,
    version: state.version,
    actualizadoEn: state.actualizadoEn,
  })
}

/** Compara estado operativo sin version/actualizadoEn (evita escrituras redundantes). */
function colaStateOperativoIgual(a: ColaState, b: ColaState): boolean {
  return (
    a.sedeId === b.sedeId &&
    a.colaId === b.colaId &&
    a.prefijo === b.prefijo &&
    a.fecha === b.fecha &&
    a.secuencia === b.secuencia &&
    a.totalEmitidos === b.totalEmitidos &&
    a.totalAtendidos === b.totalAtendidos &&
    a.mensajeTicker === b.mensajeTicker &&
    JSON.stringify(a.llamando) === JSON.stringify(b.llamando) &&
    JSON.stringify(a.espera) === JSON.stringify(b.espera) &&
    JSON.stringify(a.atendidosRecientes) === JSON.stringify(b.atendidosRecientes)
  )
}

async function leerColaState(tx: Transaction, sedeId: string, colaId: string): Promise<ColaState | null> {
  const snap = await tx.get(colaStateRef(sedeId, colaId))
  return snap.exists() ? mapColaState(snap.data() as Record<string, unknown>) : null
}

export interface TurnoEmitido {
  turno: Turno
  /** Estado de la fila justo después de encolar — evita una lectura extra para "personas antes que usted". */
  estado: ColaState
}

/**
 * Emite un turno: asigna el correlativo del día y lo encola, todo en una sola transacción.
 * Devuelve el turno ya con su código (`A-045`) para imprimirlo en el kiosco.
 *
 * `metricsDaily` va DESPUÉS de la txn: el kiosco anónimo no puede escribirlo (rules: canOperar)
 * y una sesión de AUDITOR/CC en la misma pestaña no debe tumbar el emitido. Supervisión usa
 * `colaState.totalEmitidos` como fuente de emitidos del kiosco.
 */
export async function crearTurno(input: CrearTurnoInput): Promise<TurnoEmitido> {
  const sedeId = input.sedeId.trim()
  const colaId = input.colaId.trim()
  const servicioId = input.servicioId.trim()
  if (!sedeId || !colaId) throw new Error('sedeId y colaId son requeridos para emitir un turno')
  if (!servicioId) throw new Error('Selecciona un servicio antes de emitir el turno')

  const fecha = fechaOperativa()
  const ahora = new Date().toISOString()

  const emitido = await runTransaction(db(), async (tx) => {
    const prev = await leerColaState(tx, sedeId, colaId)
    const base = estadoVigente(prev, sedeId, colaId, input.prefijo.trim(), fecha)

    const secuencia = base.secuencia + 1
    const prefijo = base.prefijo
    const codigo = formatCodigoTurno(prefijo, secuencia)
    const id = turnoDocId(sedeId, colaId, fecha, secuencia)
    const casoId = casoIdDesdeTurno(id)

    const turno: Turno = {
      turnoId: id,
      sedeId,
      colaId,
      servicioId,
      codigo,
      prefijo,
      secuencia,
      fecha,
      estado: 'ESPERA',
      prioridad: Boolean(input.prioridad),
      edificio: input.edificio,
      nivel: input.nivel,
      zonaLabel: input.zonaLabel,
      ciudadanoNombre: input.ciudadanoNombre?.trim() || undefined,
      ciudadanoDui: input.ciudadanoDui?.trim() || undefined,
      ciudadanoTipoDoc: input.ciudadanoTipoDoc?.trim() || undefined,
      ciudadanoDocNorm: input.ciudadanoDocNorm?.trim() || undefined,
      ciudadanoKeyAtus: input.ciudadanoKeyAtus?.trim() || undefined,
      requiereRegistro: Boolean(input.requiereRegistro),
      duiVerificado: typeof input.duiVerificado === 'boolean' ? input.duiVerificado : undefined,
      colaDestinoId: input.colaDestinoId?.trim() || undefined,
      servicioDestinoId: input.servicioDestinoId?.trim() || undefined,
      origenLlegada: input.origenLlegada || 'ESPONTANEO',
      citaCodigo: input.citaCodigo,
      citaEnVentana: input.citaEnVentana,
      citaDependencia: input.citaDependencia,
      tomadoAt: ahora,
      colaEmisionId: colaId,
      vecesLlamado: 0,
      reencolados: 0,
      origenDeviceCode: input.origenDeviceCode,
      agentePreferidoUid: input.agentePreferidoUid?.trim() || undefined,
      agentePreferidoEmail: input.agentePreferidoEmail?.trim() || undefined,
      grupoId: input.grupoId?.trim() || undefined,
      grupoEtiqueta: input.grupoEtiqueta?.trim() || undefined,
      grupoEsRepresentante: input.grupoEsRepresentante === true ? true : undefined,
      casoId,
    }

    const entryEspera = {
      turnoId: id,
      codigo,
      prioridad: turno.prioridad,
      desdeTs: turno.tomadoAt,
      ...(turno.grupoId ? { grupoId: turno.grupoId } : {}),
      ...(turno.grupoEsRepresentante ? { grupoEsRepresentante: true } : {}),
    }
    const nuevoEstado = sellar({
      ...base,
      secuencia,
      espera: input.alFrente
        ? [entryEspera, ...base.espera]
        : [...base.espera, entryEspera],
      totalEmitidos: base.totalEmitidos + 1,
    })

    txAbrirCaso(tx, {
      casoId,
      canalApertura: 'STT',
      keyAtus: turno.ciudadanoKeyAtus,
      ciudadanoTipoDoc: turno.ciudadanoTipoDoc,
      ciudadanoDocNorm: turno.ciudadanoDocNorm,
      ciudadanoNombre: turno.ciudadanoNombre,
      sedeId,
      servicioId,
      turnoId: id,
      abiertoAt: ahora,
    })
    tx.set(turnoRef(id), sinUndefined({ ...turno }))
    tx.set(colaStateRef(sedeId, colaId), serializarColaState(nuevoEstado))
    return { turno, estado: nuevoEstado }
  })
  await sincronizarTurnoPublico(emitido.turno)
  await incrementarEmitidosMetrics(sedeId, fecha, colaId)
  return emitido
}

async function incrementarEmitidosMetrics(
  sedeId: string,
  fecha: string,
  colaId: string
): Promise<void> {
  try {
    await runTransaction(db(), async (tx) => {
      const prev = await leerMetricsDaily(tx, sedeId, fecha)
      tx.set(
        metricsDailyRef(sedeId, fecha),
        serializarMetricsDaily(aplicarMetricsDelta(prev, { colaId, emitidos: 1 }))
      )
    })
  } catch {
    // Supervisión puede quedar un emitido corto si falla; la colaState sí cuenta.
  }
}

export type MiembroGrupoEmpresa = {
  /** Número ya normalizado o crudo (se normaliza como DUI-). */
  documento: string
  /** Nombre completo (desde padrón ATUS). */
  nombre: string
  keyAtus: string
  tipoDoc?: string
  /** Representante del lote (atención colectiva). */
  esRepresentante?: boolean
}

/**
 * Emite N turnos (1 por ciudadano registrado) con el mismo `grupoId` y prioridad.
 * Requiere identidad ATUS (keyAtus + nombre); no emite anónimos.
 */
export async function emitirGrupoEmpresa(input: {
  sedeId: string
  colaId: string
  servicioId: string
  prefijo: string
  empresa: string
  miembros: MiembroGrupoEmpresa[]
  edificio?: string
  nivel?: string
  zonaLabel?: string
  /** Preferencial en fila (default true). */
  prioridad?: boolean
}): Promise<{
  grupoId: string
  grupoEtiqueta: string
  emitidos: TurnoEmitido[]
  errores: { documento: string; message: string }[]
}> {
  const empresa = input.empresa.trim()
  if (!empresa) throw new Error('Indique el nombre de la empresa / lote')
  const miembros = input.miembros
    .map((m) => {
      const documento = String(m.documento || '').replace(/\D/g, '')
      const docNorm = documento.padStart(9, '0').slice(-9)
      const keyAtus = (m.keyAtus || `DUI-${docNorm}`).trim().toUpperCase()
      const nombre = (m.nombre || '').trim()
      return {
        documento: docNorm,
        nombre,
        keyAtus,
        tipoDoc: (m.tipoDoc || 'DUI-').trim() || 'DUI-',
        esRepresentante: Boolean(m.esRepresentante),
      }
    })
    .filter((m) => m.documento.length >= 8 && m.nombre && m.keyAtus)
  if (!miembros.length) {
    throw new Error('Agregue al menos un trabajador identificado en ATUS (DUI + nombre)')
  }
  if (miembros.length > 40) throw new Error('Máximo 40 personas por lote')
  if (!miembros.some((m) => m.esRepresentante)) {
    throw new Error('Marque el DUI del representante del grupo')
  }

  const fecha = fechaOperativa()
  const grupoId = `GRP_${fecha}_${Date.now().toString(36).slice(-6)}`
  const grupoEtiqueta = empresa.slice(0, 80)
  const emitidos: TurnoEmitido[] = []
  const errores: { documento: string; message: string }[] = []
  const prioridad = input.prioridad !== false

  // Representante primero en la fila del lote (misma prioridad; orden de espera).
  const ordenados = [
    ...miembros.filter((m) => m.esRepresentante),
    ...miembros.filter((m) => !m.esRepresentante),
  ]

  for (const m of ordenados) {
    try {
      const out = await crearTurno({
        sedeId: input.sedeId,
        colaId: input.colaId,
        servicioId: input.servicioId,
        prefijo: input.prefijo,
        prioridad,
        alFrente: false,
        edificio: input.edificio,
        nivel: input.nivel,
        zonaLabel: input.zonaLabel,
        ciudadanoNombre: m.nombre,
        ciudadanoDui: m.documento,
        ciudadanoTipoDoc: m.tipoDoc,
        ciudadanoDocNorm: m.documento,
        ciudadanoKeyAtus: m.keyAtus,
        origenLlegada: 'ESPONTANEO',
        grupoId,
        grupoEtiqueta,
        grupoEsRepresentante: m.esRepresentante || undefined,
      })
      emitidos.push(out)
    } catch (e) {
      errores.push({
        documento: m.documento,
        message: e instanceof Error ? e.message : String(e),
      })
    }
  }

  if (!emitidos.length) {
    throw new Error(
      errores[0]?.message || 'No se pudo emitir ningún turno del grupo'
    )
  }

  return { grupoId, grupoEtiqueta, emitidos, errores }
}

/** Cambios a aplicar sobre el turno y el estado de cola dentro de una transición. */
type ResultadoTransicion = {
  turnoPatch: Partial<Turno>
  estado: ColaState
  metricsDelta?: MetricsDelta
}

/**
 * Lee turno + `colaState` (+ metricsDaily si aplica) y escribe en una transacción.
 * Centraliza el orden lecturas→escrituras que Firestore exige.
 */
async function transicionTurno(
  turnoId: string,
  calcular: (turno: Turno, estado: ColaState) => ResultadoTransicion
): Promise<Turno> {
  const id = turnoId.trim()
  if (!id) throw new Error('turnoId requerido')

  const actualizado = await runTransaction(db(), async (tx) => {
    const turnoSnap = await tx.get(turnoRef(id))
    if (!turnoSnap.exists()) throw new Error(`El turno ${id} ya no existe`)
    const crudo = turnoSnap.data() as Record<string, unknown>
    const turno = mapTurno(turnoSnap.id, crudo)

    const prev = await leerColaState(tx, turno.sedeId, turno.colaId)
    const base = estadoVigente(prev, turno.sedeId, turno.colaId, turno.prefijo, turno.fecha)

    const { turnoPatch, estado, metricsDelta } = calcular(turno, base)
    // Solo las transiciones que mueven contadores leen métricas; rellamar no paga esa lectura.
    // Sigue siendo lectura antes de escritura, que es lo que exige la transacción.
    const metricsPrev = metricsDelta ? await leerMetricsDaily(tx, turno.sedeId, turno.fecha) : null
    const actualizado = { ...turno, ...turnoPatch }

    conHistorial(tx, turnoRef(id), crudo, sinUndefined({ ...turnoPatch }) as Record<string, unknown>)
    if (!colaStateOperativoIgual(base, estado)) {
      tx.set(colaStateRef(turno.sedeId, turno.colaId), serializarColaState(sellar(estado)))
    }
    if (metricsDelta && metricsPrev) {
      tx.set(
        metricsDailyRef(turno.sedeId, turno.fecha),
        serializarMetricsDaily(aplicarMetricsDelta(metricsPrev, metricsDelta))
      )
    }

    return actualizado
  })
  await sincronizarTurnoPublico(actualizado, actualizado.puestoEtiqueta)
  return actualizado
}

function quitarDeEspera(estado: ColaState, turnoId: string): ColaStateEnEspera[] {
  return estado.espera.filter((e) => e.turnoId !== turnoId)
}

function limpiarLlamando(estado: ColaState, turnoId: string): ColaStateLlamado | null {
  return estado.llamando?.turnoId === turnoId ? null : estado.llamando
}

/**
 * Llama al siguiente de la fila: primero los prioritarios, luego orden de llegada.
 *
 * No cierra automáticamente el turno anterior — si el agente llama al siguiente sin finalizar,
 * el previo queda en `LLAMADO`/`ATENDIENDO` para que decida (finalizar / no presentado / reencolar).
 * Devuelve `null` si la fila está vacía.
 */
export async function llamarSiguiente(
  sedeId: string,
  colaId: string,
  agente: AgenteAtencion = {}
): Promise<Turno | null> {
  const fecha = fechaOperativa()

  const llamado = await runTransaction(db(), async (tx) => {
    const prev = await leerColaState(tx, sedeId, colaId)
    const base = estadoVigente(prev, sedeId, colaId, '', fecha)
    if (base.espera.length === 0) return null

    // Prioritarios primero; dentro de cada grupo, preferir soft-sticky del agente que llama.
    const candidatos = [
      ...base.espera.filter((e) => e.prioridad),
      ...base.espera.filter((e) => !e.prioridad),
    ]
    const huerfanos = new Set<string>()
    const crudos = new Map<string, Record<string, unknown>>()
    let turno: Turno | null = null
    let turnoSticky: Turno | null = null
    const agenteUid = (agente.uid || '').trim()
    for (const candidato of candidatos) {
      const snap = await tx.get(turnoRef(candidato.turnoId))
      if (!snap.exists()) {
        huerfanos.add(candidato.turnoId)
        continue
      }
      const crudoCandidato = snap.data() as Record<string, unknown>
      crudos.set(snap.id, crudoCandidato)
      const encontrado = mapTurno(snap.id, crudoCandidato)
      if (encontrado.estado !== 'ESPERA') {
        huerfanos.add(candidato.turnoId)
        continue
      }
      if (
        agenteUid &&
        encontrado.agentePreferidoUid &&
        encontrado.agentePreferidoUid === agenteUid
      ) {
        turnoSticky = encontrado
        break
      }
      if (!turno) turno = encontrado
      if (!agenteUid) break
    }
    if (turnoSticky) turno = turnoSticky

    if (!turno) {
      // La fila solo contenía referencias borradas: se depuran en este mismo clic.
      tx.set(
        colaStateRef(sedeId, colaId),
        serializarColaState(
          sellar({ ...base, espera: base.espera.filter((e) => !huerfanos.has(e.turnoId)) })
        )
      )
      return null
    }

    const metricsPrev = await leerMetricsDaily(tx, sedeId, fecha)
    const ref = turnoRef(turno.turnoId)
    const ahora = new Date().toISOString()

    const patch: Partial<Turno> = {
      estado: 'LLAMADO',
      llamadoAt: ahora,
      vecesLlamado: turno.vecesLlamado + 1,
      atendidoPorUid: agente.uid,
      atendidoPorEmail: agente.email,
      puestoId: agente.puestoId,
      puestoEtiqueta: agente.puestoEtiqueta,
      colaEmisionId: turno.colaEmisionId || turno.colaId,
      eventos: appendTurnoEvento(turno, 'LLAMADO', {
        ts: ahora,
        uid: agente.uid,
        email: agente.email,
        puestoEtiqueta: agente.puestoEtiqueta,
        colaId: turno.colaId,
      }),
    }

    const nuevoEstado = sellar({
      ...base,
      espera: base.espera.filter(
        (e) => e.turnoId !== turno.turnoId && !huerfanos.has(e.turnoId)
      ),
      llamando: llamadoDesdeTurno(
        { ...turno, llamadoAt: ahora },
        {
          puestoEtiqueta: agente.puestoEtiqueta,
          ts: ahora,
          primerLlamadoAt: ahora,
          agenteUid: agente.uid,
          agenteEmail: agente.email,
        }
      ),
    })

    const metrics = aplicarMetricsDelta(metricsPrev, {
      colaId,
      agenteUid: agente.uid,
      agenteEmail: agente.email,
      llamados: 1,
    })

    conHistorial(tx, ref, crudos.get(turno.turnoId) || {}, sinUndefined({ ...patch }) as Record<string, unknown>)
    tx.set(colaStateRef(sedeId, colaId), serializarColaState(nuevoEstado))
    tx.set(metricsDailyRef(sedeId, fecha), serializarMetricsDaily(metrics))

    return { ...turno, ...patch }
  })
  if (llamado) await sincronizarTurnoPublico(llamado, agente.puestoEtiqueta)
  return llamado
}

/**
 * Llama al siguiente cuando el agente atiende **varias colas** (modo mixto).
 * Elige prioritarios primero y, a igualdad, quien lleva más tiempo (`desdeTs`).
 */
export async function llamarSiguienteEnColas(
  sedeId: string,
  colaIds: string[],
  agente: AgenteAtencion = {},
  estadosPrecargados?: (ColaState | null)[]
): Promise<Turno | null> {
  const ids = colaIds.filter(Boolean)
  if (ids.length === 0) return null
  if (ids.length === 1) return llamarSiguiente(sedeId, ids[0], agente)

  const estados =
    estadosPrecargados && estadosPrecargados.length === ids.length
      ? estadosPrecargados
      : await Promise.all(ids.map((colaId) => fetchColaState(sedeId, colaId)))
  const candidatos: { colaId: string; siguiente: ColaStateEnEspera }[] = []
  for (const estado of estados) {
    if (!estado) continue
    const siguiente = estado.espera.find((e) => e.prioridad) || estado.espera[0]
    if (siguiente) candidatos.push({ colaId: estado.colaId, siguiente })
  }
  if (candidatos.length === 0) return null

  candidatos.sort((a, b) => {
    if (a.siguiente.prioridad !== b.siguiente.prioridad) return a.siguiente.prioridad ? -1 : 1
    return (a.siguiente.desdeTs || '').localeCompare(b.siguiente.desdeTs || '')
  })

  // Si la cola elegida quedó vacía entre el snapshot y la transacción, se prueba la siguiente.
  for (const candidato of candidatos) {
    const llamado = await llamarSiguiente(sedeId, candidato.colaId, agente)
    if (llamado) return llamado
  }
  return null
}

/** Repite el anuncio del turno en pantalla (sube `ts` para que la TV lo vuelva a resaltar). */
export async function rellamarTurno(turnoId: string): Promise<Turno> {
  const id = turnoId.trim()
  if (!id) throw new Error('turnoId requerido')

  const ahoraMs = Date.now()
  const ultimo = ultimoRellamadoPorTurno.get(id) || 0
  if (ahoraMs - ultimo < RELLAMAR_MIN_MS) {
    const segundos = Math.ceil((RELLAMAR_MIN_MS - (ahoraMs - ultimo)) / 1000)
    throw new Error(`Espere ${segundos} s antes de volver a anunciar el turno.`)
  }

  const actualizado = await transicionTurno(id, (turno, estado) => {
    exigirEstado(turno, 'rellamar', ['LLAMADO', 'ATENDIENDO'])
    const ahora = new Date().toISOString()
    const yaAtendiendo =
      turno.estado === 'ATENDIENDO' || estado.llamando?.atendiendo === true
    return {
      turnoPatch: {
        // Si la atención ya arrancó no se degrada a LLAMADO: eso reabriría «Iniciar atención» y
        // el segundo clic pisaría `inicioAtencionAt`, falseando el tiempo de atención.
        // `llamadoAt` del primer llamado se conserva: el cronómetro de espera en Ventanilla
        // parte de ahí; solo sube `ts` en colaState para que la TV vuelva a anunciar.
        estado: yaAtendiendo ? 'ATENDIENDO' : 'LLAMADO',
        vecesLlamado: turno.vecesLlamado + 1,
      },
      estado: {
        ...estado,
        llamando: llamadoDesdeTurno(turno, {
          puestoEtiqueta: turno.puestoEtiqueta,
          ts: ahora,
          primerLlamadoAt:
            estado.llamando?.turnoId === turno.turnoId
              ? estado.llamando.primerLlamadoAt || turno.llamadoAt
              : turno.llamadoAt,
          inicioAtencionAt: yaAtendiendo
            ? estado.llamando?.inicioAtencionAt || turno.inicioAtencionAt
            : undefined,
          agenteUid: turno.atendidoPorUid,
          agenteEmail: turno.atendidoPorEmail,
          ...(yaAtendiendo ? { atendiendo: true } : {}),
        }),
        espera: quitarDeEspera(estado, turno.turnoId),
      },
    }
  })
  // Solo bloquea después de una escritura exitosa. Un rechazo de rules debe poder reintentarse.
  ultimoRellamadoPorTurno.set(id, Date.now())
  return actualizado
}

/**
 * El ciudadano se presentó y empieza la atención.
 *
 * La TV sigue mostrando el mismo turno en el puesto, pero marca `llamando.atendiendo`: esa es la
 * confirmación que corta la repetición automática de la locución (si no llega, la TV vuelve a llamar).
 */
export async function iniciarAtencion(turnoId: string, agente: AgenteAtencion = {}): Promise<Turno> {
  return transicionTurno(turnoId, (turno, estado) => {
    exigirEstado(turno, 'iniciar la atención de', ['LLAMADO', 'ATENDIENDO'])
    const yaIniciado = Boolean(turno.inicioAtencionAt) || turno.estado === 'ATENDIENDO'
    const puesto = agente.puestoEtiqueta || turno.puestoEtiqueta
    const ahora = new Date().toISOString()
    const patch: Partial<Turno> = {
      estado: 'ATENDIENDO',
      // Idempotente: un segundo clic (o un rellamado intermedio) no debe reiniciar el cronómetro.
      inicioAtencionAt: turno.inicioAtencionAt || ahora,
      atendidoPorUid: agente.uid || turno.atendidoPorUid,
      atendidoPorEmail: agente.email || turno.atendidoPorEmail,
      puestoId: agente.puestoId || turno.puestoId,
      puestoEtiqueta: puesto,
      ...(yaIniciado
        ? {}
        : {
            eventos: appendTurnoEvento(turno, 'INICIADO', {
              ts: ahora,
              uid: agente.uid || turno.atendidoPorUid,
              email: agente.email || turno.atendidoPorEmail,
              puestoEtiqueta: puesto,
              colaId: turno.colaId,
            }),
          }),
    }
    const inicioAt = turno.inicioAtencionAt || ahora
    // Si otro llamado pisó `colaState.llamando`, se reclama para este turno: sin eso la TV
    // nunca recibe `atendiendo` y sigue anunciando.
    const llamando: ColaStateLlamado = llamadoDesdeTurno(
      { ...turno, inicioAtencionAt: inicioAt },
      {
        puestoEtiqueta: puesto,
        ts:
          estado.llamando?.turnoId === turno.turnoId
            ? estado.llamando.ts
            : turno.llamadoAt || ahora,
        primerLlamadoAt:
          estado.llamando?.turnoId === turno.turnoId
            ? estado.llamando.primerLlamadoAt || turno.llamadoAt
            : turno.llamadoAt,
        inicioAtencionAt: inicioAt,
        atendiendo: true,
        agenteUid: agente.uid || turno.atendidoPorUid,
        agenteEmail: agente.email || turno.atendidoPorEmail,
      }
    )
    return {
      turnoPatch: {
        ...patch,
        inicioAtencionAt: inicioAt,
      },
      estado: { ...estado, llamando },
      metricsDelta: yaIniciado
        ? undefined
        : {
            colaId: turno.colaId,
            agenteUid: agente.uid || turno.atendidoPorUid,
            agenteEmail: agente.email || turno.atendidoPorEmail,
            iniciados: 1,
          },
    }
  })
}

/** Cierra la atención y lo pasa a la lista de atendidos recientes de la TV. */
export async function finalizarAtencion(
  turnoId: string,
  agente: AgenteAtencion = {},
  notas?: string
): Promise<Turno> {
  const actualizado = await transicionTurno(turnoId, (turno, estado) => {
    // Idempotente: un segundo clic (otra pestaña / carrera) no debe inflar totalAtendidos.
    if (turno.estado === 'ATENDIDO') {
      return { turnoPatch: {}, estado }
    }
    exigirEstado(turno, 'finalizar', ['LLAMADO', 'ATENDIENDO'])
    const ahora = new Date().toISOString()
    const puesto = agente.puestoEtiqueta || turno.puestoEtiqueta
    const uid = agente.uid || turno.atendidoPorUid
    const email = agente.email || turno.atendidoPorEmail
    const inicioAt = turno.inicioAtencionAt || turno.llamadoAt || ahora
    const tiempos = tiemposAlCerrar(
      {
        llamadoAt: turno.llamadoAt,
        inicioAtencionAt: inicioAt,
        finAtencionAt: ahora,
      },
      ahora
    )
    const atendido: ColaStateLlamado = {
      turnoId: turno.turnoId,
      codigo: turno.codigo,
      puestoEtiqueta: puesto,
      ts: ahora,
    }
    const yaEnRecientes = estado.atendidosRecientes.some((a) => a.turnoId === turno.turnoId)
    return {
      turnoPatch: {
        estado: 'ATENDIDO',
        finAtencionAt: ahora,
        // Si se cerró sin pasar por "iniciar", se toma el llamado como inicio para no romper el AST.
        inicioAtencionAt: inicioAt,
        esperaTrasLlamadoMs:
          typeof tiempos.esperaTrasLlamadoMs === 'number' ? tiempos.esperaTrasLlamadoMs : undefined,
        atencionMs: typeof tiempos.atencionMs === 'number' ? tiempos.atencionMs : undefined,
        atendidoPorUid: uid,
        atendidoPorEmail: email,
        puestoId: agente.puestoId || turno.puestoId,
        puestoEtiqueta: puesto,
        notas: notas?.trim() || turno.notas,
        eventos: appendTurnoEvento(turno, 'FINALIZADO', {
          ts: ahora,
          uid,
          email,
          puestoEtiqueta: puesto,
          colaId: turno.colaId,
        }),
      },
      estado: {
        ...estado,
        llamando: limpiarLlamando(estado, turno.turnoId),
        espera: quitarDeEspera(estado, turno.turnoId),
        atendidosRecientes: yaEnRecientes
          ? estado.atendidosRecientes
          : [atendido, ...estado.atendidosRecientes].slice(0, MAX_ATENDIDOS_RECIENTES),
        totalAtendidos: yaEnRecientes ? estado.totalAtendidos : estado.totalAtendidos + 1,
      },
      metricsDelta: yaEnRecientes
        ? undefined
        : {
            colaId: turno.colaId,
            agenteUid: uid,
            agenteEmail: email,
            finalizados: 1,
            ...(typeof tiempos.esperaTrasLlamadoMs === 'number'
              ? { esperaMs: tiempos.esperaTrasLlamadoMs }
              : {}),
            ...(typeof tiempos.atencionMs === 'number' ? { atencionMs: tiempos.atencionMs } : {}),
          },
    }
  })
  // F1.4: el caso STT queda listo para SIAC_HIST_CASOS al fin de día.
  const casoId = actualizado.casoId || casoIdDesdeTurno(actualizado.turnoId)
  if (casoId) {
    try {
      await cerrarCaso(casoId)
    } catch {
      // Best-effort: el turno ya quedó ATENDIDO.
    }
  }
  return actualizado
}

/** Devuelve el turno a la fila (u otra cola). Conserva el mismo código de ticket. */
/** Identidad capturada durante el registro, para que la ventanilla destino la vea. */
export type IdentidadReencolado = {
  ciudadanoNombre?: string
  ciudadanoTipoDoc?: string
  ciudadanoDocNorm?: string
  ciudadanoKeyAtus?: string
  ciudadanoDui?: string
}

/**
 * Opciones de reencolado operativo (indicaciones cliente):
 * - CORRECCION: salta fila (prioridad + al frente) y prefiere el mismo agente.
 * - OTRO_TRAMITE: fila normal (final).
 * - GRUPO: reencolado masivo a otra área (prioridad opcional).
 */
export type ReencolarOpciones = {
  motivo?: 'CORRECCION' | 'OTRO_TRAMITE' | 'GRUPO'
  /** Insertar al frente de espera. Default true si motivo=CORRECCION. */
  alFrente?: boolean
  /** Marcar prioritario en fila. Default true si motivo=CORRECCION. */
  prioridad?: boolean
  /** Soft sticky; default = agente que atiende / atendidoPor del turno. */
  preferirAgenteUid?: string
  preferirAgenteEmail?: string
}

function encolarEnEspera(
  espera: ColaStateEnEspera[],
  entry: ColaStateEnEspera,
  alFrente: boolean
): ColaStateEnEspera[] {
  const sin = espera.filter((e) => e.turnoId !== entry.turnoId)
  return alFrente ? [entry, ...sin] : [...sin, entry]
}

export async function reencolarTurno(
  turnoId: string,
  colaDestinoId?: string,
  identidad?: IdentidadReencolado,
  agente: AgenteAtencion = {},
  opciones: ReencolarOpciones = {}
): Promise<Turno> {
  const id = turnoId.trim()
  if (!id) throw new Error('turnoId requerido')
  const destinoId = colaDestinoId?.trim() || ''
  const identidadPatch: Partial<Turno> = identidad
    ? (sinUndefined({ ...identidad }) as Partial<Turno>)
    : {}
  const motivo = opciones.motivo || 'OTRO_TRAMITE'
  const esCorreccion = motivo === 'CORRECCION'
  const esGrupo = motivo === 'GRUPO'
  const alFrente = opciones.alFrente ?? esCorreccion
  const forzarPrioridad = opciones.prioridad ?? (esCorreccion || esGrupo)

  const actualizado = await runTransaction(db(), async (tx) => {
    const turnoSnap = await tx.get(turnoRef(id))
    if (!turnoSnap.exists()) throw new Error(`El turno ${id} ya no existe`)
    const crudo = turnoSnap.data() as Record<string, unknown>
    const turno = mapTurno(turnoSnap.id, crudo)
    exigirEstado(turno, 'reencolar', ['ESPERA', 'LLAMADO', 'ATENDIENDO'])
    const ahora = new Date().toISOString()
    const mismaCola = !destinoId || destinoId === turno.colaId
    const uid = agente.uid || turno.atendidoPorUid
    const email = agente.email || turno.atendidoPorEmail
    const prioridadEfectiva = forzarPrioridad || turno.prioridad
    const prefUid =
      opciones.preferirAgenteUid?.trim() ||
      (esCorreccion ? uid || turno.atendidoPorUid : undefined)
    const prefEmail =
      opciones.preferirAgenteEmail?.trim() ||
      (esCorreccion ? email || turno.atendidoPorEmail : undefined)

    const prevOrigen = await leerColaState(tx, turno.sedeId, turno.colaId)
    const origen = estadoVigente(prevOrigen, turno.sedeId, turno.colaId, turno.prefijo, turno.fecha)
    const metricsPrev = await leerMetricsDaily(tx, turno.sedeId, turno.fecha)

    const entryEspera = {
      turnoId: turno.turnoId,
      codigo: turno.codigo,
      prioridad: prioridadEfectiva,
      desdeTs: ahora,
      ...(turno.grupoId || esGrupo
        ? { grupoId: turno.grupoId || undefined }
        : {}),
      ...(turno.grupoEsRepresentante ? { grupoEsRepresentante: true } : {}),
    }

    if (mismaCola) {
      const patch: Partial<Turno> = {
        estado: 'ESPERA',
        prioridad: prioridadEfectiva,
        reencolados: turno.reencolados + 1,
        requiereRegistro: false,
        colaEmisionId: turno.colaEmisionId || turno.colaId,
        motivoReencolado: motivo,
        agentePreferidoUid: esCorreccion ? prefUid : undefined,
        agentePreferidoEmail: esCorreccion ? prefEmail : undefined,
        eventos: appendTurnoEvento(turno, 'REENCOLADO', {
          ts: ahora,
          uid,
          email,
          puestoEtiqueta: agente.puestoEtiqueta || turno.puestoEtiqueta,
          colaId: turno.colaId,
          colaDestinoId: turno.colaId,
        }),
        ...identidadPatch,
      }
      const nuevoOrigen = sellar({
        ...origen,
        llamando: limpiarLlamando(origen, turno.turnoId),
        espera: encolarEnEspera(quitarDeEspera(origen, turno.turnoId), entryEspera, alFrente),
      })
      const metrics = aplicarMetricsDelta(metricsPrev, {
        colaId: turno.colaId,
        agenteUid: uid,
        agenteEmail: email,
        reencolados: 1,
        reencoladoA: turno.colaId,
      })
      conHistorial(tx, turnoRef(id), crudo, {
        ...sinUndefined({ ...patch }),
        colaDestinoId: null,
        servicioDestinoId: null,
        ...(esCorreccion ? {} : { agentePreferidoUid: null, agentePreferidoEmail: null }),
      })
      tx.set(colaStateRef(turno.sedeId, turno.colaId), serializarColaState(nuevoOrigen))
      tx.set(metricsDailyRef(turno.sedeId, turno.fecha), serializarMetricsDaily(metrics))
      return {
        ...turno,
        ...patch,
        colaDestinoId: undefined,
        servicioDestinoId: undefined,
      }
    }

    // Lecturas de la cola destino + metadatos (antes de cualquier escritura).
    const prevDestino = await leerColaState(tx, turno.sedeId, destinoId)
    const colaDestSnap = await tx.get(doc(db(), 'colas', destinoId))
    if (!colaDestSnap.exists()) {
      throw new Error(`La cola destino «${destinoId}» no existe`)
    }
    const colaDest = colaDestSnap.data() as Record<string, unknown>
    const destPrefijo = String(colaDest.prefijoTicket || colaDest.codigo || '').trim()
    // No pasar el prefijo del turno origen (ej. RU): pisaría el de la cola destino.
    const destino = estadoVigente(prevDestino, turno.sedeId, destinoId, destPrefijo, turno.fecha)

    const servicioId =
      (turno.servicioDestinoId || '').trim() || turno.servicioId

    const patch: Partial<Turno> = {
      estado: 'ESPERA',
      colaId: destinoId,
      servicioId,
      prioridad: prioridadEfectiva,
      reencolados: turno.reencolados + 1,
      requiereRegistro: false,
      colaEmisionId: turno.colaEmisionId || turno.colaId,
      motivoReencolado: motivo,
      agentePreferidoUid: esCorreccion ? prefUid : undefined,
      agentePreferidoEmail: esCorreccion ? prefEmail : undefined,
      ultimoReencoladoA: sinUndefined({
        colaId: destinoId,
        ts: ahora,
        porUid: uid,
        porEmail: email,
      }) as Turno['ultimoReencoladoA'],
      edificio: colaDest.edificio ? String(colaDest.edificio) : undefined,
      nivel: colaDest.nivel ? String(colaDest.nivel) : undefined,
      zonaLabel: colaDest.zonaLabel ? String(colaDest.zonaLabel) : undefined,
      eventos: appendTurnoEvento(turno, 'REENCOLADO', {
        ts: ahora,
        uid,
        email,
        puestoEtiqueta: agente.puestoEtiqueta || turno.puestoEtiqueta,
        colaId: turno.colaId,
        colaDestinoId: destinoId,
      }),
      ...identidadPatch,
    }

    const nuevoOrigen = sellar({
      ...origen,
      llamando: limpiarLlamando(origen, turno.turnoId),
      espera: quitarDeEspera(origen, turno.turnoId),
    })
    const nuevoDestino = sellar({
      ...destino,
      prefijo: destPrefijo || destino.prefijo,
      espera: encolarEnEspera(quitarDeEspera(destino, turno.turnoId), entryEspera, alFrente),
    })

    const metrics = aplicarMetricsDelta(metricsPrev, {
      colaId: turno.colaId,
      agenteUid: uid,
      agenteEmail: email,
      reencolados: 1,
      reencoladoA: destinoId,
    })

    conHistorial(tx, turnoRef(id), crudo, {
      ...sinUndefined({ ...patch }),
      colaDestinoId: null,
      servicioDestinoId: null,
      ...(esCorreccion ? {} : { agentePreferidoUid: null, agentePreferidoEmail: null }),
    })
    tx.set(colaStateRef(turno.sedeId, turno.colaId), serializarColaState(nuevoOrigen))
    tx.set(colaStateRef(turno.sedeId, destinoId), serializarColaState(nuevoDestino))
    tx.set(metricsDailyRef(turno.sedeId, turno.fecha), serializarMetricsDaily(metrics))
    return {
      ...turno,
      ...patch,
      colaDestinoId: undefined,
      servicioDestinoId: undefined,
    }
  })
  await sincronizarTurnoPublico(actualizado, actualizado.puestoEtiqueta)
  return actualizado
}

/** Reencola varios turnos (grupo → otra área). Secuencial; mismo destino/opciones. */
export async function reencolarTurnosLote(
  turnoIds: string[],
  colaDestinoId: string,
  agente: AgenteAtencion = {},
  opciones: ReencolarOpciones = { motivo: 'GRUPO', prioridad: true }
): Promise<{ ok: Turno[]; errores: { turnoId: string; message: string }[] }> {
  const dest = colaDestinoId.trim()
  if (!dest) throw new Error('colaDestinoId requerido para reencolado de grupo')
  const ids = [...new Set(turnoIds.map((t) => t.trim()).filter(Boolean))]
  const ok: Turno[] = []
  const errores: { turnoId: string; message: string }[] = []
  for (const tid of ids) {
    try {
      ok.push(await reencolarTurno(tid, dest, undefined, agente, opciones))
    } catch (e) {
      errores.push({
        turnoId: tid,
        message: e instanceof Error ? e.message : String(e),
      })
    }
  }
  return { ok, errores }
}

/** Se llamó y nadie se presentó. */
export async function marcarNoPresentado(
  turnoId: string,
  agente: AgenteAtencion = {}
): Promise<Turno> {
  return transicionTurno(turnoId, (turno, estado) => {
    exigirEstado(turno, 'marcar como no presentado', ['LLAMADO'])
    const ahora = new Date().toISOString()
    const uid = agente.uid || turno.atendidoPorUid
    const email = agente.email || turno.atendidoPorEmail
    const tiempos = tiemposAlCerrar(
      { llamadoAt: turno.llamadoAt, finAtencionAt: ahora },
      ahora
    )
    return {
      turnoPatch: {
        estado: 'NO_PRESENTADO',
        finAtencionAt: ahora,
        esperaTrasLlamadoMs:
          typeof tiempos.esperaTrasLlamadoMs === 'number' ? tiempos.esperaTrasLlamadoMs : undefined,
        atendidoPorUid: uid,
        atendidoPorEmail: email,
        puestoId: agente.puestoId || turno.puestoId,
        puestoEtiqueta: agente.puestoEtiqueta || turno.puestoEtiqueta,
        eventos: appendTurnoEvento(turno, 'NO_PRESENTADO', {
          ts: ahora,
          uid,
          email,
          puestoEtiqueta: agente.puestoEtiqueta || turno.puestoEtiqueta,
          colaId: turno.colaId,
        }),
      },
      estado: {
        ...estado,
        llamando: limpiarLlamando(estado, turno.turnoId),
        espera: quitarDeEspera(estado, turno.turnoId),
      },
      metricsDelta: {
        colaId: turno.colaId,
        agenteUid: uid,
        agenteEmail: email,
        noPresentados: 1,
        ...(typeof tiempos.esperaTrasLlamadoMs === 'number'
          ? { esperaMs: tiempos.esperaTrasLlamadoMs }
          : {}),
      },
    }
  })
}

/** Anula un turno emitido por error (no cuenta como atendido). */
export async function cancelarTurno(turnoId: string, motivo?: string): Promise<Turno> {
  return transicionTurno(turnoId, (turno, estado) => {
    exigirEstado(turno, 'cancelar', ['ESPERA', 'LLAMADO'])
    return {
      turnoPatch: {
        estado: 'CANCELADO',
        finAtencionAt: new Date().toISOString(),
        notas: motivo?.trim() || turno.notas,
      },
      estado: {
        ...estado,
        llamando: limpiarLlamando(estado, turno.turnoId),
        espera: quitarDeEspera(estado, turno.turnoId),
      },
    }
  })
}

/** Lectura puntual de un turno — ventanilla la usa para recuperar el turno en curso tras recargar. */
export async function fetchTurno(turnoId: string): Promise<Turno | null> {
  if (!turnoId.trim()) return null
  const snap = await getDoc(turnoRef(turnoId))
  if (!snap.exists()) return null
  return mapTurno(snap.id, snap.data() as Record<string, unknown>)
}

/** Lectura puntual del estado de una cola (kiosco al imprimir: "hay N antes que usted"). */
export async function fetchColaState(sedeId: string, colaId: string): Promise<ColaState | null> {
  const snap = await getDoc(colaStateRef(sedeId, colaId))
  if (!snap.exists()) return null
  return colaStateDelDia(mapColaState(snap.data() as Record<string, unknown>))
}

/**
 * Suscripción en vivo al estado de una cola — 1 lectura al conectar y 1 por cambio real,
 * cero en reposo. Es el único listener que deben abrir TV y ventanilla (doc 12 §2).
 */
export function subscribeColaState(
  sedeId: string,
  colaId: string,
  onChange: (estado: ColaState | null) => void,
  onError?: (error: Error) => void
): () => void {
  return onSnapshot(
    colaStateRef(sedeId, colaId),
    (snap) =>
      onChange(
        snap.exists()
          ? colaStateDelDia(mapColaState(snap.data() as Record<string, unknown>))
          : null
      ),
    (err) => onError?.(err)
  )
}

function mapTurnoPublico(id: string, data: Record<string, unknown>): TurnoPublico {
  return {
    turnoId: id,
    sedeId: String(data.sedeId || ''),
    colaId: String(data.colaId || ''),
    codigo: String(data.codigo || ''),
    estado: (data.estado as TurnoEstado) || 'ESPERA',
    prioridad: data.prioridad === true,
    fecha: String(data.fecha || ''),
    zonaLabel: data.zonaLabel ? String(data.zonaLabel) : undefined,
    edificio: data.edificio ? String(data.edificio) : undefined,
    nivel: data.nivel ? String(data.nivel) : undefined,
    puestoEtiqueta: data.puestoEtiqueta ? String(data.puestoEtiqueta) : undefined,
    actualizadoEn: String(data.actualizadoEn || ''),
  }
}

/**
 * Suscripción pública a la proyección de un turno (fila virtual en móvil).
 * 1 lectura al conectar y 1 por cambio real; cero en reposo. Sin PII.
 */
export function subscribeTurnoPublico(
  turnoId: string,
  onChange: (turno: TurnoPublico | null) => void,
  onError?: (error: Error) => void
): () => void {
  return onSnapshot(
    turnoPublicoRef(turnoId),
    (snap) =>
      onChange(snap.exists() ? mapTurnoPublico(snap.id, snap.data() as Record<string, unknown>) : null),
    (err) => onError?.(err)
  )
}

/** Turnos del día de una cola — para el historial de ventanilla y el cierre diario, nunca para la TV. */
export async function fetchTurnosDelDia(
  sedeId: string,
  colaId: string,
  fecha: string = fechaOperativa()
): Promise<Turno[]> {
  const q = query(
    collection(db(), 'turnos'),
    where('sedeId', '==', sedeId),
    where('colaId', '==', colaId),
    where('fecha', '==', fecha),
    orderBy('secuencia', 'asc'),
    limit(500)
  )
  const snap = await getDocs(q)
  return snap.docs.map((d) => mapTurno(d.id, d.data() as Record<string, unknown>))
}
