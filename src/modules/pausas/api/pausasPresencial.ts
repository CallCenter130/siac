/**
 * Persistencia de pausas de Ventanilla / Toma Turno (`pausasPresencial`) y sincronía con
 * `agentAssignments/{uid}.disponibilidad`.
 */
import {
  collection,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  runTransaction,
  setDoc,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore'
import { getSiacFirestore, hasFirebaseConfig } from '@/core'
import { fechaSvHoy } from '../../callcenter/api/llamadasDiaCc'
import { calcularExcedidoSeg, limiteFraccionSolicitadaMin, validarMinutosSolicitadosBolsa } from '../../callcenter/lib/pausasCc'
import type { TipoPausaConfig } from '../lib/configPausas'
import {
  TIPO_PAUSA_IMPUESTA,
  estadoBolsaPresencial,
  puedeIniciarPausaPresencial,
  type AreaPresencial,
  type PausaPresencial,
} from '../lib/pausasPresencial'
import { registrarEventoPausa } from './auditoriaPausas'
import {
  agregarAlConteo,
  idConteoPausasPresencial,
  pausaCuentaParaCantidad,
  quitarDelConteo,
  refConteoPausas,
} from './conteoPausas'

export const COL_PAUSAS_PRESENCIAL = 'pausasPresencial'

function db() {
  return getSiacFirestore()
}

function str(v: unknown): string | undefined {
  return v === null || v === undefined || v === '' ? undefined : String(v)
}

export function mapPausaPresencial(id: string, x: Record<string, unknown>): PausaPresencial {
  const auth = x.authEstado
  return {
    id,
    fecha: String(x.fecha || ''),
    area: x.area === 'VENTANILLA' ? 'VENTANILLA' : 'TOMA_TURNO',
    uid: String(x.uid || ''),
    email: String(x.email || '').toLowerCase(),
    sedeId: String(x.sedeId || ''),
    colaId: String(x.colaId || ''),
    puestoEtiqueta: String(x.puestoEtiqueta || ''),
    tipo: String(x.tipo || ''),
    label: String(x.label || x.tipo || ''),
    detalle: str(x.detalle),
    startedAt: String(x.startedAt || ''),
    endedAt: str(x.endedAt),
    duracionSeg: typeof x.duracionSeg === 'number' ? x.duracionSeg : undefined,
    excedidoSeg: typeof x.excedidoSeg === 'number' ? x.excedidoSeg : undefined,
    excedeCantidad: x.excedeCantidad === true ? true : undefined,
    numeroDelDia: typeof x.numeroDelDia === 'number' && x.numeroDelDia > 0 ? x.numeroDelDia : undefined,
    limiteMin: typeof x.limiteMin === 'number' ? x.limiteMin : null,
    maxPorDia: typeof x.maxPorDia === 'number' ? x.maxPorDia : null,
    bolsaDiariaMin: typeof x.bolsaDiariaMin === 'number' && x.bolsaDiariaMin > 0 ? x.bolsaDiariaMin : undefined,
    minutosSolicitados:
      typeof x.minutosSolicitados === 'number' && x.minutosSolicitados > 0 ? x.minutosSolicitados : undefined,
    bolsaRestanteSegAlInicio:
      typeof x.bolsaRestanteSegAlInicio === 'number' && x.bolsaRestanteSegAlInicio >= 0 ? x.bolsaRestanteSegAlInicio : undefined,
    impuesta: x.impuesta === true,
    impuestaPorEmail: str(x.impuestaPorEmail),
    authEstado:
      auth === 'PENDIENTE' || auth === 'AUTORIZADA' || auth === 'RECHAZADA' || auth === 'CANCELADA'
        ? auth
        : undefined,
    solicitadoEn: str(x.solicitadoEn),
    autorizadoPorEmail: str(x.autorizadoPorEmail),
    autorizadoEn: str(x.autorizadoEn),
    rechazoMotivo: str(x.rechazoMotivo),
    cerradoPorEmail: str(x.cerradoPorEmail),
    cierreForzado: x.cierreForzado === true ? true : undefined,
    cierreMotivo: str(x.cierreMotivo),
  }
}

function ordenar(rows: PausaPresencial[]): PausaPresencial[] {
  return rows.sort((a, b) => (a.startedAt < b.startedAt ? 1 : -1))
}

export async function fetchPausasDiaAgentePresencial(uid: string, fecha = fechaSvHoy()): Promise<PausaPresencial[]> {
  if (!hasFirebaseConfig() || !uid) return []
  const snap = await getDocs(
    query(collection(db(), COL_PAUSAS_PRESENCIAL), where('uid', '==', uid), where('fecha', '==', fecha))
  )
  return ordenar(snap.docs.map((d) => mapPausaPresencial(d.id, d.data())))
}

export function subscribePausasDiaAgentePresencial(
  uid: string,
  onData: (rows: PausaPresencial[]) => void,
  onError?: (err: Error) => void,
  fecha = fechaSvHoy()
): Unsubscribe {
  if (!hasFirebaseConfig() || !uid) {
    onData([])
    return () => undefined
  }
  return onSnapshot(
    query(collection(db(), COL_PAUSAS_PRESENCIAL), where('uid', '==', uid), where('fecha', '==', fecha)),
    (snap) => onData(ordenar(snap.docs.map((d) => mapPausaPresencial(d.id, d.data())))),
    (err) => onError?.(err)
  )
}

/**
 * Pausas abiertas del día de UN área y de las sedes indicadas (siempre filtradas: nunca se mezclan
 * Ventanilla con Toma Turno ni oficinas distintas). `sedeIds = null` solo para ROOT/ADMIN («todas»).
 * Una consulta por sede (las reglas exigen `sedeId ==` en la consulta del supervisor de sede).
 */
export function subscribePausasAbiertasPresencial(
  area: AreaPresencial,
  sedeIds: readonly string[] | null,
  onData: (rows: PausaPresencial[]) => void,
  onError?: (err: Error) => void,
  fecha = fechaSvHoy()
): Unsubscribe {
  if (!hasFirebaseConfig() || (sedeIds !== null && sedeIds.length === 0)) {
    onData([])
    return () => undefined
  }
  const filtros = [where('fecha', '==', fecha), where('endedAt', '==', null), where('area', '==', area)]
  const consultas =
    sedeIds === null
      ? [query(collection(db(), COL_PAUSAS_PRESENCIAL), ...filtros)]
      : sedeIds.map((sede) => query(collection(db(), COL_PAUSAS_PRESENCIAL), ...filtros, where('sedeId', '==', sede)))
  const porConsulta = consultas.map(() => [] as PausaPresencial[])
  const emitir = () => onData(ordenar(porConsulta.flat().filter((p) => p.area === area)))
  const unsubs = consultas.map((q, i) =>
    onSnapshot(
      q,
      (snap) => {
        porConsulta[i] = snap.docs.map((d) => mapPausaPresencial(d.id, d.data()))
        emitir()
      },
      (err) => onError?.(err)
    )
  )
  return () => unsubs.forEach((u) => u())
}

export async function iniciarPausaPresencial(input: {
  uid: string
  email: string
  area: AreaPresencial
  sedeId: string
  colaId: string
  puestoEtiqueta: string
  tipo: TipoPausaConfig
  detalle?: string
  /** Supervisor que se pausa a sí mismo: no pide autorización a nadie. */
  autoAutoriza?: boolean
  /** Tipos con bolsa (Descanso): minutos que el agente indica que durará la fracción (entero). */
  minutosSolicitados?: number | null
}): Promise<PausaPresencial> {
  if (!hasFirebaseConfig()) throw new Error('Firebase no está configurado para registrar pausas.')
  const email = input.email.trim().toLowerCase()
  if (!input.uid || !email) throw new Error('Falta la sesión del agente.')
  const t = input.tipo
  const detalle = String(input.detalle || '').trim().slice(0, 300)
  if (t.requiereDetalle && !detalle) throw new Error(`Ingresa el detalle de «${t.label}».`)
  const fecha = fechaSvHoy()
  const hoy = await fetchPausasDiaAgentePresencial(input.uid, fecha)
  const check = puedeIniciarPausaPresencial(hoy, t, input.area)
  if (!check.ok) throw new Error(check.motivo || 'No se puede iniciar la pausa.')
  const bolsaMin = typeof t.bolsaDiariaMin === 'number' && t.bolsaDiariaMin > 0 ? t.bolsaDiariaMin : null
  let minutosSolicitados: number | null = null
  let bolsaRestanteSegAlInicio: number | null = null
  if (bolsaMin != null) {
    bolsaRestanteSegAlInicio = check.bolsa ? check.bolsa.restanteSeg : Math.round(bolsaMin * 60)
    const v = validarMinutosSolicitadosBolsa(input.minutosSolicitados, bolsaRestanteSegAlInicio)
    if (!v.ok) throw new Error(v.motivo || 'Indique cuántos minutos durará el descanso.')
    minutosSolicitados = v.minutos ?? null
  }
  const pide = t.requiereAutorizacion && !input.autoAutoriza
  if (pide && hoy.some((r) => r.tipo === t.codigo && r.authEstado === 'PENDIENTE' && !r.endedAt)) {
    throw new Error(`Ya tiene una solicitud de ${t.label} pendiente de autorización.`)
  }
  if (!pide) {
    for (const r of hoy.filter((x) => !x.endedAt && !x.impuesta)) {
      await finalizarPausaPresencial({ pausaId: r.id, cerradoPorEmail: email }).catch(() => undefined)
    }
  }
  const ms = Date.now()
  const startedAt = new Date(ms).toISOString()
  const id = `${fecha}_${input.uid}_${t.codigo.toLowerCase()}_${ms}`
  const payload: Record<string, unknown> = {
    fecha,
    area: input.area,
    uid: input.uid,
    email,
    sedeId: input.sedeId || '',
    colaId: input.colaId || '',
    puestoEtiqueta: (input.puestoEtiqueta || '').slice(0, 80),
    tipo: t.codigo,
    label: t.label,
    detalle: detalle || null,
    startedAt,
    endedAt: null,
    duracionSeg: null,
    excedidoSeg: null,
    limiteMin:
      bolsaMin != null
        ? limiteFraccionSolicitadaMin(minutosSolicitados, bolsaRestanteSegAlInicio ?? 0)
        : t.duracionMaxMin,
    maxPorDia: t.maxPorDia,
    numeroDelDia: check.usados + 1,
    ...(check.excedeCantidad ? { excedeCantidad: true } : {}),
    ...(bolsaMin != null ? { bolsaDiariaMin: bolsaMin, minutosSolicitados, bolsaRestanteSegAlInicio } : {}),
    impuesta: false,
    actualizadoEn: startedAt,
    ...(pide
      ? { authEstado: 'PENDIENTE', solicitadoEn: startedAt, autorizadoPorEmail: null, autorizadoEn: null }
      : t.requiereAutorizacion
        ? { authEstado: 'AUTORIZADA', solicitadoEn: startedAt, autorizadoPorEmail: email, autorizadoEn: startedAt }
        : {}),
  }
  // Alta y conteo diario en la misma transacción: las reglas verifican con el conteo la marca
  // `excedeCantidad` (el colaborador no puede ponerla, quitarla ni alterarla).
  const refPausa = doc(db(), COL_PAUSAS_PRESENCIAL, id)
  const refConteo = refConteoPausas(db(), idConteoPausasPresencial(input.area, fecha, input.uid, t.codigo))
  await runTransaction(db(), async (tx) => {
    const conteo = await tx.get(refConteo)
    tx.set(refPausa, payload)
    if (pausaCuentaParaCantidad((payload as { authEstado?: string }).authEstado)) {
      agregarAlConteo(
        tx,
        refConteo,
        conteo.exists() ? (conteo.data() as Record<string, unknown>) : undefined,
        { area: input.area, fecha, clave: input.uid, tipo: t.codigo },
        id
      )
    }
  })
  return mapPausaPresencial(id, payload)
}

export async function finalizarPausaPresencial(opts: {
  pausaId: string
  cerradoPorEmail?: string
  forzado?: { motivo: string }
}): Promise<PausaPresencial | null> {
  if (!hasFirebaseConfig() || !opts.pausaId) return null
  const ref = doc(db(), COL_PAUSAS_PRESENCIAL, opts.pausaId)
  // Transacción: si era una solicitud PENDIENTE, se cancela y sale del conteo diario.
  return runTransaction(db(), async (tx): Promise<PausaPresencial | null> => {
  const snap = await tx.get(ref)
  if (!snap.exists()) return null
  const raw = snap.data() as Record<string, unknown>
  if (raw.endedAt) return mapPausaPresencial(snap.id, raw)
  const refConteo =
    raw.authEstado === 'PENDIENTE'
      ? refConteoPausas(
          db(),
          idConteoPausasPresencial(
            String(raw.area || ''),
            String(raw.fecha || fechaSvHoy()),
            String(raw.uid || ''),
            String(raw.tipo || '')
          )
        )
      : null
  const conteo = refConteo ? await tx.get(refConteo) : null
  const ahora = new Date()
  const endedAt = ahora.toISOString()
  const marca: Record<string, string | boolean> = opts.forzado
    ? { cierreForzado: true, cierreMotivo: opts.forzado.motivo.trim().slice(0, 300) }
    : {}
  const cerrado: Record<string, string> = opts.cerradoPorEmail
    ? { cerradoPorEmail: opts.cerradoPorEmail.trim().toLowerCase() }
    : {}
  let patch: Record<string, string | number | boolean | null>
  if (raw.authEstado === 'PENDIENTE') {
    patch = { endedAt, duracionSeg: 0, excedidoSeg: 0, authEstado: 'CANCELADA', ...marca, ...cerrado, actualizadoEn: endedAt }
  } else {
    const ini = Date.parse(String(raw.startedAt || ''))
    const dur = Number.isFinite(ini) && ini > 0 ? Math.max(0, Math.round((ahora.getTime() - ini) / 1000)) : 0
    const lim = typeof raw.limiteMin === 'number' ? raw.limiteMin : null
    patch = {
      endedAt,
      duracionSeg: dur,
      excedidoSeg: calcularExcedidoSeg(dur, lim),
      ...marca,
      ...cerrado,
      actualizadoEn: endedAt,
    }
  }
  tx.update(ref, patch)
  if (refConteo && conteo) {
    quitarDelConteo(tx, refConteo, conteo.exists() ? (conteo.data() as Record<string, unknown>) : undefined, snap.id)
  }
  return mapPausaPresencial(snap.id, { ...raw, ...patch })
  })
}

export async function resolverSolicitudPausaPresencial(opts: {
  pausaId: string
  decision: 'AUTORIZAR' | 'RECHAZAR'
  supervisorEmail: string
  motivo?: string
}): Promise<void> {
  const sup = opts.supervisorEmail.trim().toLowerCase()
  if (!sup) throw new Error('Falta el correo del supervisor.')
  const ref = doc(db(), COL_PAUSAS_PRESENCIAL, opts.pausaId)
  if (opts.decision === 'RECHAZAR') {
    // Rechazo y salida del conteo diario en la misma transacción.
    await runTransaction(db(), async (tx) => {
      const snap = await tx.get(ref)
      if (!snap.exists()) return
      const raw = snap.data() as Record<string, unknown>
      if (raw.authEstado !== 'PENDIENTE' || raw.endedAt) {
        throw new Error('La solicitud ya fue resuelta o cancelada por el agente.')
      }
      const ahora = new Date().toISOString()
      const refConteo = refConteoPausas(
        db(),
        idConteoPausasPresencial(
          String(raw.area || ''),
          String(raw.fecha || fechaSvHoy()),
          String(raw.uid || ''),
          String(raw.tipo || '')
        )
      )
      const conteo = await tx.get(refConteo)
      tx.update(ref, {
        authEstado: 'RECHAZADA',
        autorizadoPorEmail: sup,
        autorizadoEn: ahora,
        rechazoMotivo: String(opts.motivo || '').trim().slice(0, 300) || null,
        endedAt: ahora,
        duracionSeg: 0,
        excedidoSeg: 0,
        actualizadoEn: ahora,
      })
      quitarDelConteo(tx, refConteo, conteo.exists() ? (conteo.data() as Record<string, unknown>) : undefined, snap.id)
    })
    return
  }
  const snap = await getDoc(ref)
  if (!snap.exists()) return
  const raw = snap.data() as Record<string, unknown>
  if (raw.authEstado !== 'PENDIENTE' || raw.endedAt) {
    throw new Error('La solicitud ya fue resuelta o cancelada por el agente.')
  }
  const ahora = new Date().toISOString()
  // Cierra lo que el agente tuviera abierto (no impuestas) y arranca el reloj.
  const uid = String(raw.uid || '')
  const hoy = uid ? await fetchPausasDiaAgentePresencial(uid, String(raw.fecha || fechaSvHoy())) : []
  for (const r of hoy.filter((x) => !x.endedAt && x.id !== snap.id && !x.impuesta && x.authEstado !== 'PENDIENTE')) {
    await finalizarPausaPresencial({ pausaId: r.id, cerradoPorEmail: sup }).catch(() => undefined)
  }
  const patch: Record<string, string | number | null> = {
    authEstado: 'AUTORIZADA',
    autorizadoPorEmail: sup,
    autorizadoEn: ahora,
    startedAt: ahora,
    actualizadoEn: ahora,
  }
  // Bolsa diaria: el límite de la fracción es lo que queda de la bolsa al iniciar.
  if (typeof raw.bolsaDiariaMin === 'number' && raw.bolsaDiariaMin > 0) {
    const area = raw.area === 'VENTANILLA' || raw.area === 'TOMA_TURNO' ? raw.area : undefined
    const e = estadoBolsaPresencial(
      hoy.filter((r) => r.id !== snap.id),
      String(raw.tipo || ''),
      raw.bolsaDiariaMin,
      area,
      Date.parse(ahora)
    )
    patch.bolsaRestanteSegAlInicio = e.restanteSeg
    patch.limiteMin = limiteFraccionSolicitadaMin(
      typeof raw.minutosSolicitados === 'number' ? raw.minutosSolicitados : null,
      e.restanteSeg
    )
  }
  await updateDoc(ref, patch)
}

/** «Pausar atención» de Supervisión: registra la pausa impuesta (además de la asignación). */
export async function imponerPausaPresencial(input: {
  uid: string
  email: string
  area: AreaPresencial
  sedeId: string
  colaId: string
  puestoEtiqueta: string
  supervisorEmail: string
  motivo?: string
}): Promise<void> {
  if (!hasFirebaseConfig() || !input.uid) return
  const fecha = fechaSvHoy()
  const hoy = await fetchPausasDiaAgentePresencial(input.uid, fecha)
  if (hoy.some((r) => r.impuesta && !r.endedAt)) return
  const sup = input.supervisorEmail.trim().toLowerCase()
  const ms = Date.now()
  const startedAt = new Date(ms).toISOString()
  const id = `${fecha}_${input.uid}_impuesta_${ms}`
  await setDoc(doc(db(), COL_PAUSAS_PRESENCIAL, id), {
    fecha,
    area: input.area,
    uid: input.uid,
    email: input.email.trim().toLowerCase(),
    sedeId: input.sedeId || '',
    colaId: input.colaId || '',
    puestoEtiqueta: (input.puestoEtiqueta || '').slice(0, 80),
    tipo: TIPO_PAUSA_IMPUESTA,
    label: 'Pausa impuesta por Supervisión',
    detalle: input.motivo?.trim().slice(0, 300) || null,
    startedAt,
    endedAt: null,
    duracionSeg: null,
    excedidoSeg: null,
    limiteMin: null,
    maxPorDia: null,
    impuesta: true,
    impuestaPorEmail: sup,
    actualizadoEn: startedAt,
  })
  await registrarEventoPausa({
    area: input.area,
    accion: 'IMPUESTA_INICIO',
    agenteEmail: input.email,
    pausaId: id,
    sedeId: input.sedeId,
    motivo: input.motivo,
  }).catch(() => undefined)
}

/**
 * «Iniciar atención» de Supervisión: cierra todo lo abierto del agente (impuesta incluida).
 * La disponibilidad del agente es compartida por Ventanilla y Toma Turno; la auditoría se
 * registra en el área de CADA pausa cerrada.
 */
export async function reactivarAgentePresencial(input: {
  uid: string
  email: string
  supervisorEmail: string
}): Promise<number> {
  if (!hasFirebaseConfig() || !input.uid) return 0
  const hoy = await fetchPausasDiaAgentePresencial(input.uid)
  let n = 0
  const porArea = new Map<string, { area: AreaPresencial; sedeId: string; n: number }>()
  for (const r of hoy.filter((x) => !x.endedAt)) {
    await finalizarPausaPresencial({
      pausaId: r.id,
      cerradoPorEmail: input.supervisorEmail,
      ...(r.impuesta ? {} : { forzado: { motivo: 'Reactivado por Supervisión' } }),
    })
    n += 1
    const k = `${r.area}|${r.sedeId}`
    const g = porArea.get(k) || { area: r.area, sedeId: r.sedeId, n: 0 }
    g.n += 1
    porArea.set(k, g)
  }
  for (const g of porArea.values()) {
    await registrarEventoPausa({
      area: g.area,
      accion: 'IMPUESTA_FIN',
      agenteEmail: input.email,
      sedeId: g.sedeId,
      detalle: `${g.n} pausa(s) cerrada(s) al reactivar`,
    }).catch(() => undefined)
  }
  return n
}

/** El agente refleja su pausa propia en su asignación (solo los campos de disponibilidad). */
export async function sincronizarDisponibilidadPropia(input: {
  uid: string
  email: string
  accion: 'PAUSAR' | 'ACTIVAR'
  pausaId?: string
}): Promise<void> {
  if (!hasFirebaseConfig() || !input.uid) return
  const ahora = new Date().toISOString()
  await updateDoc(doc(db(), 'agentAssignments', input.uid), {
    disponibilidad: input.accion === 'PAUSAR' ? 'PAUSADO' : 'ACTIVO',
    disponibilidadAt: ahora,
    disponibilidadPorUid: input.uid,
    disponibilidadPorEmail: input.email.trim().toLowerCase(),
    pausaPresencialId: input.accion === 'PAUSAR' ? input.pausaId || '' : '',
  })
}
