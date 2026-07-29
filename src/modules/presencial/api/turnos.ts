/**
 * Motor de turnos (F05.1 / F05.2) — transacciones sobre `turnos` + `colaState`.
 *
 * Todo corre en el cliente con `runTransaction` (sin Cloud Functions: el proyecto es Spark puro,
 * ver docs/10 y docs/18). La transacción es lo que garantiza que dos kioscos que emiten al mismo
 * tiempo no repitan correlativo: ambos leen `colaState.secuencia` y Firestore reintenta al perdedor.
 *
 * Toda transición operativa actualiza `colaState` en la misma transacción, porque ese documento es
 * lo único que escuchan las TV (1 listener, 0 lecturas en reposo — doc 12 §2, estrategia S2).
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
  where,
  type Firestore,
  type Transaction,
} from 'firebase/firestore'
import { getSiacFirestore } from '@/core'
import type {
  AgenteAtencion,
  ColaState,
  ColaStateEnEspera,
  ColaStateLlamado,
  CrearTurnoInput,
  Turno,
  TurnoEstado,
} from '@/types/turnos'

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

/** Firestore rechaza `undefined`: los opcionales se omiten en vez de enviarse vacíos. */
function sinUndefined<T extends Record<string, unknown>>(obj: T): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) out[k] = v
  }
  return out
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
    atendiendo: data.atendiendo === true,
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
    atendidoPorUid: opt('atendidoPorUid'),
    atendidoPorEmail: opt('atendidoPorEmail'),
    puestoId: opt('puestoId'),
    puestoEtiqueta: opt('puestoEtiqueta'),
    vecesLlamado: Number(data.vecesLlamado || 0),
    reencolados: Number(data.reencolados || 0),
    origenDeviceCode: opt('origenDeviceCode'),
    notas: opt('notas'),
  }
}

function colaStateRef(sedeId: string, colaId: string) {
  return doc(db(), 'colaState', colaStateDocId(sedeId, colaId))
}

function turnoRef(turnoId: string) {
  return doc(db(), 'turnos', turnoId)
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
 */
export async function crearTurno(input: CrearTurnoInput): Promise<TurnoEmitido> {
  const sedeId = input.sedeId.trim()
  const colaId = input.colaId.trim()
  const servicioId = input.servicioId.trim()
  if (!sedeId || !colaId) throw new Error('sedeId y colaId son requeridos para emitir un turno')
  if (!servicioId) throw new Error('Selecciona un servicio antes de emitir el turno')

  const fecha = fechaOperativa()
  const ahora = new Date().toISOString()

  return runTransaction(db(), async (tx) => {
    const prev = await leerColaState(tx, sedeId, colaId)
    const base = estadoVigente(prev, sedeId, colaId, input.prefijo.trim(), fecha)

    const secuencia = base.secuencia + 1
    const prefijo = base.prefijo
    const codigo = formatCodigoTurno(prefijo, secuencia)
    const id = turnoDocId(sedeId, colaId, fecha, secuencia)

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
      vecesLlamado: 0,
      reencolados: 0,
      origenDeviceCode: input.origenDeviceCode,
    }

    const nuevoEstado = sellar({
      ...base,
      secuencia,
      espera: [
        ...base.espera,
        { turnoId: id, codigo, prioridad: turno.prioridad, desdeTs: turno.tomadoAt },
      ],
      totalEmitidos: base.totalEmitidos + 1,
    })

    tx.set(turnoRef(id), sinUndefined({ ...turno }))
    tx.set(colaStateRef(sedeId, colaId), serializarColaState(nuevoEstado))
    return { turno, estado: nuevoEstado }
  })
}

/** Cambios a aplicar sobre el turno y el estado de cola dentro de una transición. */
type ResultadoTransicion = {
  turnoPatch: Partial<Turno>
  estado: ColaState
}

/**
 * Lee turno + `colaState` y escribe ambos en una transacción.
 * Centraliza el orden lecturas→escrituras que Firestore exige.
 */
async function transicionTurno(
  turnoId: string,
  calcular: (turno: Turno, estado: ColaState) => ResultadoTransicion
): Promise<Turno> {
  const id = turnoId.trim()
  if (!id) throw new Error('turnoId requerido')

  return runTransaction(db(), async (tx) => {
    const turnoSnap = await tx.get(turnoRef(id))
    if (!turnoSnap.exists()) throw new Error(`El turno ${id} ya no existe`)
    const turno = mapTurno(turnoSnap.id, turnoSnap.data() as Record<string, unknown>)

    const prev = await leerColaState(tx, turno.sedeId, turno.colaId)
    const base = estadoVigente(prev, turno.sedeId, turno.colaId, turno.prefijo, turno.fecha)

    const { turnoPatch, estado } = calcular(turno, base)

    tx.set(turnoRef(id), sinUndefined({ ...turnoPatch }), { merge: true })
    if (!colaStateOperativoIgual(base, estado)) {
      tx.set(colaStateRef(turno.sedeId, turno.colaId), serializarColaState(sellar(estado)))
    }

    return { ...turno, ...turnoPatch }
  })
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

  return runTransaction(db(), async (tx) => {
    const prev = await leerColaState(tx, sedeId, colaId)
    const base = estadoVigente(prev, sedeId, colaId, '', fecha)
    if (base.espera.length === 0) return null

    const siguiente = base.espera.find((e) => e.prioridad) || base.espera[0]

    const ref = turnoRef(siguiente.turnoId)
    const turnoSnap = await tx.get(ref)
    if (!turnoSnap.exists()) {
      // La fila quedó apuntando a un turno borrado: se depura y se reintenta en el próximo llamado.
      tx.set(
        colaStateRef(sedeId, colaId),
        serializarColaState(sellar({ ...base, espera: quitarDeEspera(base, siguiente.turnoId) }))
      )
      return null
    }
    const turno = mapTurno(turnoSnap.id, turnoSnap.data() as Record<string, unknown>)
    const ahora = new Date().toISOString()

    const patch: Partial<Turno> = {
      estado: 'LLAMADO',
      llamadoAt: ahora,
      vecesLlamado: turno.vecesLlamado + 1,
      atendidoPorUid: agente.uid,
      atendidoPorEmail: agente.email,
      puestoId: agente.puestoId,
      puestoEtiqueta: agente.puestoEtiqueta,
    }

    const nuevoEstado = sellar({
      ...base,
      espera: quitarDeEspera(base, turno.turnoId),
      llamando: {
        turnoId: turno.turnoId,
        codigo: turno.codigo,
        puestoEtiqueta: agente.puestoEtiqueta,
        ts: ahora,
      },
    })

    tx.set(ref, sinUndefined({ ...patch }), { merge: true })
    tx.set(colaStateRef(sedeId, colaId), serializarColaState(nuevoEstado))

    return { ...turno, ...patch }
  })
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

  return llamarSiguiente(sedeId, candidatos[0].colaId, agente)
}

/** Repite el anuncio del turno en pantalla (sube `ts` para que la TV lo vuelva a resaltar). */
export async function rellamarTurno(turnoId: string): Promise<Turno> {
  const id = turnoId.trim()
  if (!id) throw new Error('turnoId requerido')

  const ahoraMs = Date.now()
  const ultimo = ultimoRellamadoPorTurno.get(id) || 0
  if (ahoraMs - ultimo < RELLAMAR_MIN_MS) {
    const snap = await getDoc(turnoRef(id))
    if (!snap.exists()) throw new Error(`El turno ${id} ya no existe`)
    return mapTurno(snap.id, snap.data() as Record<string, unknown>)
  }
  ultimoRellamadoPorTurno.set(id, ahoraMs)

  return transicionTurno(id, (turno, estado) => {
    const ahora = new Date().toISOString()
    return {
      turnoPatch: { estado: 'LLAMADO', llamadoAt: ahora, vecesLlamado: turno.vecesLlamado + 1 },
      estado: {
        ...estado,
        llamando: {
          turnoId: turno.turnoId,
          codigo: turno.codigo,
          puestoEtiqueta: turno.puestoEtiqueta,
          ts: ahora,
        },
        espera: quitarDeEspera(estado, turno.turnoId),
      },
    }
  })
}

/**
 * El ciudadano se presentó y empieza la atención.
 *
 * La TV sigue mostrando el mismo turno en el puesto, pero marca `llamando.atendiendo`: esa es la
 * confirmación que corta la repetición automática de la locución (si no llega, la TV vuelve a llamar).
 */
export async function iniciarAtencion(turnoId: string, agente: AgenteAtencion = {}): Promise<Turno> {
  return transicionTurno(turnoId, (turno, estado) => ({
    turnoPatch: {
      estado: 'ATENDIENDO',
      inicioAtencionAt: new Date().toISOString(),
      atendidoPorUid: agente.uid || turno.atendidoPorUid,
      atendidoPorEmail: agente.email || turno.atendidoPorEmail,
      puestoId: agente.puestoId || turno.puestoId,
      puestoEtiqueta: agente.puestoEtiqueta || turno.puestoEtiqueta,
    },
    estado:
      estado.llamando?.turnoId === turno.turnoId
        ? { ...estado, llamando: { ...estado.llamando, atendiendo: true } }
        : estado,
  }))
}

/** Cierra la atención y lo pasa a la lista de atendidos recientes de la TV. */
export async function finalizarAtencion(
  turnoId: string,
  agente: AgenteAtencion = {},
  notas?: string
): Promise<Turno> {
  return transicionTurno(turnoId, (turno, estado) => {
    const ahora = new Date().toISOString()
    const atendido: ColaStateLlamado = {
      turnoId: turno.turnoId,
      codigo: turno.codigo,
      puestoEtiqueta: agente.puestoEtiqueta || turno.puestoEtiqueta,
      ts: ahora,
    }
    return {
      turnoPatch: {
        estado: 'ATENDIDO',
        finAtencionAt: ahora,
        // Si se cerró sin pasar por "iniciar", se toma el llamado como inicio para no romper el AST.
        inicioAtencionAt: turno.inicioAtencionAt || turno.llamadoAt || ahora,
        atendidoPorUid: agente.uid || turno.atendidoPorUid,
        atendidoPorEmail: agente.email || turno.atendidoPorEmail,
        puestoId: agente.puestoId || turno.puestoId,
        puestoEtiqueta: agente.puestoEtiqueta || turno.puestoEtiqueta,
        notas: notas?.trim() || turno.notas,
      },
      estado: {
        ...estado,
        llamando: limpiarLlamando(estado, turno.turnoId),
        espera: quitarDeEspera(estado, turno.turnoId),
        atendidosRecientes: [atendido, ...estado.atendidosRecientes].slice(0, MAX_ATENDIDOS_RECIENTES),
        totalAtendidos: estado.totalAtendidos + 1,
      },
    }
  })
}

/** Devuelve el turno al final de la fila (u otra cola). Conserva el mismo código de ticket. */
export async function reencolarTurno(turnoId: string, colaDestinoId?: string): Promise<Turno> {
  const id = turnoId.trim()
  if (!id) throw new Error('turnoId requerido')
  const destinoId = colaDestinoId?.trim() || ''

  return runTransaction(db(), async (tx) => {
    const turnoSnap = await tx.get(turnoRef(id))
    if (!turnoSnap.exists()) throw new Error(`El turno ${id} ya no existe`)
    const turno = mapTurno(turnoSnap.id, turnoSnap.data() as Record<string, unknown>)
    const ahora = new Date().toISOString()
    const mismaCola = !destinoId || destinoId === turno.colaId

    const prevOrigen = await leerColaState(tx, turno.sedeId, turno.colaId)
    const origen = estadoVigente(prevOrigen, turno.sedeId, turno.colaId, turno.prefijo, turno.fecha)

    if (mismaCola) {
      const patch: Partial<Turno> = {
        estado: 'ESPERA',
        reencolados: turno.reencolados + 1,
        requiereRegistro: false,
      }
      const nuevoOrigen = sellar({
        ...origen,
        llamando: limpiarLlamando(origen, turno.turnoId),
        espera: [
          ...quitarDeEspera(origen, turno.turnoId),
          {
            turnoId: turno.turnoId,
            codigo: turno.codigo,
            prioridad: turno.prioridad,
            desdeTs: ahora,
          },
        ],
      })
      tx.set(turnoRef(id), sinUndefined({ ...patch }), { merge: true })
      tx.set(colaStateRef(turno.sedeId, turno.colaId), serializarColaState(nuevoOrigen))
      return { ...turno, ...patch }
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
      reencolados: turno.reencolados + 1,
      requiereRegistro: false,
      edificio: colaDest.edificio ? String(colaDest.edificio) : undefined,
      nivel: colaDest.nivel ? String(colaDest.nivel) : undefined,
      zonaLabel: colaDest.zonaLabel ? String(colaDest.zonaLabel) : undefined,
    }

    const nuevoOrigen = sellar({
      ...origen,
      llamando: limpiarLlamando(origen, turno.turnoId),
      espera: quitarDeEspera(origen, turno.turnoId),
    })
    const nuevoDestino = sellar({
      ...destino,
      prefijo: destPrefijo || destino.prefijo,
      espera: [
        ...quitarDeEspera(destino, turno.turnoId),
        {
          turnoId: turno.turnoId,
          codigo: turno.codigo,
          prioridad: turno.prioridad,
          desdeTs: ahora,
        },
      ],
    })

    tx.set(
      turnoRef(id),
      {
        ...sinUndefined({ ...patch }),
        colaDestinoId: null,
        servicioDestinoId: null,
      },
      { merge: true }
    )
    tx.set(colaStateRef(turno.sedeId, turno.colaId), serializarColaState(nuevoOrigen))
    tx.set(colaStateRef(turno.sedeId, destinoId), serializarColaState(nuevoDestino))
    return {
      ...turno,
      ...patch,
      colaDestinoId: undefined,
      servicioDestinoId: undefined,
    }
  })
}

/** Se llamó y nadie se presentó. */
export async function marcarNoPresentado(turnoId: string): Promise<Turno> {
  return transicionTurno(turnoId, (turno, estado) => ({
    turnoPatch: { estado: 'NO_PRESENTADO', finAtencionAt: new Date().toISOString() },
    estado: {
      ...estado,
      llamando: limpiarLlamando(estado, turno.turnoId),
      espera: quitarDeEspera(estado, turno.turnoId),
    },
  }))
}

/** Anula un turno emitido por error (no cuenta como atendido). */
export async function cancelarTurno(turnoId: string, motivo?: string): Promise<Turno> {
  return transicionTurno(turnoId, (turno, estado) => ({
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
  }))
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
  return mapColaState(snap.data() as Record<string, unknown>)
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
    (snap) => onChange(snap.exists() ? mapColaState(snap.data() as Record<string, unknown>) : null),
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
