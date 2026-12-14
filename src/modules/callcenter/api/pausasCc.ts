/**
 * Persistencia y tiempo real de pausas / estados de calificación — Call Center 130.
 *
 * Usa `ccLlamadasDia` con discriminador `registroTipo: 'PAUSA_CC'` para reutilizar
 * las reglas e índices ya desplegados en `mtpssv` (E2/E4) sin permisos faltantes.
 */
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  runTransaction,
  orderBy,
  query,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore'
import { getSiacFirestore, hasFirebaseConfig } from '@/core'
import { fechaSvHoy } from './llamadasDiaCc'
import {
  agregarAlConteo,
  idConteoPausasCc,
  pausaCuentaParaCantidad,
  quitarDelConteo,
  refConteoPausas,
} from '../../pausas/api/conteoPausas'
import {
  calcularExcedidoSeg,
  esTipoPausaCcValido,
  getDefinicionPausaCc,
  limiteFraccionPausaCc,
  limiteFraccionSolicitadaMin,
  validarMinutosSolicitadosBolsa,
  puedeIniciarPausaCc,
  requiereAutorizacionPausaCc,
  type AuthEstadoPausaCc,
  type PausaRegistroCc,
  type TipoPausaCc,
} from '../lib/pausasCc'

const COL = 'ccLlamadasDia'

function db() {
  return getSiacFirestore()
}

function emailKey(email: string): string {
  return email.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_').slice(0, 48)
}

function mapPausaDoc(
  id: string,
  x: Record<string, unknown>,
  fechaFallback: string
): PausaRegistroCc {
  const rawTipo = String(x.pausaTipo || 'DESCANSO')
  const tipo: TipoPausaCc = esTipoPausaCcValido(rawTipo) ? rawTipo : 'DESCANSO'
  const def = getDefinicionPausaCc(tipo)
  const limiteMin =
    typeof x.limiteMin === 'number'
      ? x.limiteMin
      : x.limiteMin === null
        ? null
        : def.duracionMaxMin
  const maxPorDia =
    typeof x.maxPorDia === 'number'
      ? x.maxPorDia
      : x.maxPorDia === null
        ? null
        : def.maxPorDia

  return {
    id,
    fecha: String(x.fecha || fechaFallback),
    agenteEmail: String(x.agenteEmail || '').trim().toLowerCase(),
    tipo,
    label: String(x.pausaLabel || def.label),
    categoria:
      x.pausaCategoria === 'CALIFICACION' || x.pausaCategoria === 'PAUSA'
        ? x.pausaCategoria
        : def.categoria,
    modoFormulario:
      x.modoFormulario === 'EN_CORREO' ||
      x.modoFormulario === 'EN_BUZON' ||
      x.modoFormulario === 'BLOQUEA'
        ? x.modoFormulario
        : def.modoFormulario,
    bloqueaFormulario:
      typeof x.bloqueaFormulario === 'boolean' ? x.bloqueaFormulario : def.bloqueaFormulario,
    estadoAgenteActivo: String(x.estadoAgenteActivo || def.estadoAgenteActivo),
    detalle: x.pausaDetalle ? String(x.pausaDetalle) : undefined,
    startedAt: String(x.startedAt || ''),
    endedAt: x.endedAt ? String(x.endedAt) : undefined,
    duracionSeg: typeof x.duracionSeg === 'number' ? x.duracionSeg : undefined,
    limiteMin,
    maxPorDia,
    bolsaDiariaMin:
      typeof x.bolsaDiariaMin === 'number' && x.bolsaDiariaMin > 0 ? x.bolsaDiariaMin : undefined,
    minutosSolicitados:
      typeof x.minutosSolicitados === 'number' && x.minutosSolicitados > 0 ? x.minutosSolicitados : undefined,
    bolsaRestanteSegAlInicio:
      typeof x.bolsaRestanteSegAlInicio === 'number' && x.bolsaRestanteSegAlInicio >= 0
        ? x.bolsaRestanteSegAlInicio
        : undefined,
    excedidoSeg: typeof x.excedidoSeg === 'number' ? x.excedidoSeg : undefined,
    excedeCantidad: x.excedeCantidad === true ? true : undefined,
    numeroDelDia: typeof x.numeroDelDia === 'number' && x.numeroDelDia > 0 ? x.numeroDelDia : undefined,
    cerradoPorEmail: x.cerradoPorEmail ? String(x.cerradoPorEmail) : undefined,
    cierreForzado: x.cierreForzado === true ? true : undefined,
    cierreMotivo: x.cierreMotivo ? String(x.cierreMotivo) : undefined,
    authEstado:
      x.authEstado === 'PENDIENTE' ||
      x.authEstado === 'AUTORIZADA' ||
      x.authEstado === 'RECHAZADA' ||
      x.authEstado === 'CANCELADA'
        ? (x.authEstado as AuthEstadoPausaCc)
        : undefined,
    solicitadoEn: x.solicitadoEn ? String(x.solicitadoEn) : undefined,
    autorizadoPorEmail: x.autorizadoPorEmail ? String(x.autorizadoPorEmail) : undefined,
    autorizadoEn: x.autorizadoEn ? String(x.autorizadoEn) : undefined,
    rechazoMotivo: x.rechazoMotivo ? String(x.rechazoMotivo) : undefined,
  }
}

export async function fetchPausasDiaAgenteCc(
  agenteEmail: string,
  fecha = fechaSvHoy(),
  max = 80
): Promise<PausaRegistroCc[]> {
  if (!hasFirebaseConfig()) return []
  const email = agenteEmail.trim().toLowerCase()
  if (!email) return []
  const q = query(
    collection(db(), COL),
    where('fecha', '==', fecha),
    where('agenteEmail', '==', email),
    orderBy('startedAt', 'desc'),
    limit(max)
  )
  const snap = await getDocs(q)
  return snap.docs
    .filter((d) => d.data().registroTipo === 'PAUSA_CC')
    .map((d) => mapPausaDoc(d.id, d.data() as Record<string, unknown>, fecha))
}

/**
 * Pausas de un colaborador en un rango de fechas (una consulta por día, reutiliza
 * el índice `fecha + agenteEmail + startedAt` ya desplegado). Sin fechas futuras.
 */
export async function fetchPausasRangoAgenteCc(
  agenteEmail: string,
  fechas: string[],
  maxPorDia = 80
): Promise<PausaRegistroCc[]> {
  const unicas = [...new Set(fechas.filter((f) => /^\d{4}-\d{2}-\d{2}$/.test(f)))].sort()
  if (!unicas.length) return []
  const lists = await Promise.all(
    unicas.map((f) => fetchPausasDiaAgenteCc(agenteEmail, f, maxPorDia))
  )
  return lists.flat().sort((a, b) => {
    if (a.fecha !== b.fecha) return b.fecha.localeCompare(a.fecha)
    return String(b.startedAt).localeCompare(String(a.startedAt))
  })
}

export async function finalizarPausaCc(opts: {
  pausaId: string
  cerradoPorEmail?: string
  /** Cierre forzado por Supervisión (Administrador de pausas): queda el motivo en el registro. */
  forzado?: { motivo: string }
}): Promise<PausaRegistroCc | null> {
  const marcaForzado = opts.forzado
    ? { cierreForzado: true, cierreMotivo: opts.forzado.motivo.trim().slice(0, 300) }
    : {}
  if (!hasFirebaseConfig() || !opts.pausaId) return null
  const ref = doc(db(), COL, opts.pausaId)
  // Transacción: si la pausa era una solicitud PENDIENTE, se cancela y sale del conteo diario
  // (igual que contarUsosPorTipo, que no cuenta canceladas).
  return runTransaction(db(), async (tx): Promise<PausaRegistroCc | null> => {
  const snap = await tx.get(ref)
  if (!snap.exists()) return null
  const raw = snap.data() as Record<string, unknown>
  if (raw.endedAt) {
    return mapPausaDoc(snap.id, raw, fechaSvHoy())
  }
  const refConteo =
    raw.authEstado === 'PENDIENTE'
      ? refConteoPausas(
          db(),
          idConteoPausasCc(String(raw.fecha || fechaSvHoy()), String(raw.agenteEmail || ''), String(raw.pausaTipo || ''))
        )
      : null
  const conteo = refConteo ? await tx.get(refConteo) : null
  const quitar = () => {
    if (refConteo && conteo) {
      quitarDelConteo(tx, refConteo, conteo.exists() ? (conteo.data() as Record<string, unknown>) : undefined, snap.id)
    }
  }
  if (raw.authEstado === 'PENDIENTE') {
    // Solicitud sin autorizar: se cancela, no cuenta tiempo de pausa.
    const ahora = new Date().toISOString()
    const patchCancel = {
      endedAt: ahora,
      duracionSeg: 0,
      excedidoSeg: 0,
      authEstado: 'CANCELADA',
      ...marcaForzado,
      ...(opts.cerradoPorEmail
        ? { cerradoPorEmail: opts.cerradoPorEmail.trim().toLowerCase() }
        : {}),
      actualizadoEn: ahora,
    }
    tx.update(ref, patchCancel)
    quitar()
    return mapPausaDoc(snap.id, { ...raw, ...patchCancel }, fechaSvHoy())
  }
  const startedMs = Date.parse(String(raw.startedAt || ''))
  const endedMs = Date.now()
  const duracionSeg =
    Number.isFinite(startedMs) && startedMs > 0
      ? Math.max(0, Math.round((endedMs - startedMs) / 1000))
      : 0
  const def = getDefinicionPausaCc(String(raw.pausaTipo || ''))
  const limiteMin =
    typeof raw.limiteMin === 'number'
      ? raw.limiteMin
      : raw.limiteMin === null
        ? null
        : def.duracionMaxMin
  const excedidoSeg = calcularExcedidoSeg(duracionSeg, limiteMin)
  const endedAt = new Date(endedMs).toISOString()
  const patch = {
    endedAt,
    duracionSeg,
    excedidoSeg,
    ...marcaForzado,
    ...(opts.cerradoPorEmail
      ? { cerradoPorEmail: opts.cerradoPorEmail.trim().toLowerCase() }
      : {}),
    actualizadoEn: endedAt,
  }
  tx.update(ref, patch)
  return mapPausaDoc(snap.id, { ...raw, ...patch }, fechaSvHoy())
  })
}

export async function finalizarPausasAbiertasAgenteCc(opts: {
  agenteEmail: string
  cerradoPorEmail?: string
  fecha?: string
}): Promise<number> {
  if (!hasFirebaseConfig()) return 0
  const rows = await fetchPausasDiaAgenteCc(opts.agenteEmail, opts.fecha || fechaSvHoy(), 80)
  const abiertas = rows.filter((r) => !r.endedAt)
  let n = 0
  for (const r of abiertas) {
    await finalizarPausaCc({
      pausaId: r.id,
      cerradoPorEmail: opts.cerradoPorEmail,
    })
    n += 1
  }
  return n
}

export async function iniciarPausaCc(input: {
  agenteEmail: string
  tipo: TipoPausaCc
  detalle?: string
  startedAtMs?: number
  /**
   * Quien inicia es supervisor/encargado/jefe (`puedeAutorizarPausaCc`): no necesita pedir
   * autorización a otra persona; la pausa inicia y queda autorizada por sí mismo.
   */
  autoAutoriza?: boolean
  /** Tipos con bolsa (Descanso): minutos que el colaborador indica que durará la fracción (entero). */
  minutosSolicitados?: number | null
}): Promise<PausaRegistroCc> {
  if (!hasFirebaseConfig()) {
    throw new Error('Firebase no está configurado para registrar pausas.')
  }
  const email = input.agenteEmail.trim().toLowerCase()
  if (!email) throw new Error('Falta el correo del colaborador.')

  const def = getDefinicionPausaCc(input.tipo)
  const detalle = String(input.detalle || '').trim()
  if (def.codigo !== input.tipo || def.activo === false) {
    throw new Error('Este tipo de pausa no está disponible. Actualiza la página.')
  }
  if (def.requiereDetalle && !detalle) {
    throw new Error(
      input.tipo === 'CAPACITACION'
        ? 'Ingresa el tema de la capacitación antes de activar la pausa.'
        : input.tipo === 'MISION_OFICIAL'
          ? 'Ingresa la descripción de la misión oficial antes de activar la pausa.'
          : `Ingresa el detalle de «${def.label}» antes de activar la pausa.`
    )
  }

  const fecha = fechaSvHoy()
  const hoyRows = await fetchPausasDiaAgenteCc(email, fecha, 100)
  const ahoraCheckMs = Date.now()
  const check = puedeIniciarPausaCc(hoyRows, input.tipo, ahoraCheckMs)
  if (!check.ok) {
    throw new Error(check.motivo || 'Límite diario alcanzado para esta pausa.')
  }
  // Bolsa diaria (Descanso 30 min): el colaborador indica cuántos minutos durará (1..lo que queda).
  // El límite de la fracción es lo solicitado; la bolsa descuenta el tiempo real usado.
  const limiteFraccion = limiteFraccionPausaCc(hoyRows, input.tipo, ahoraCheckMs)
  let minutosSolicitados: number | null = null
  let bolsaRestanteSegAlInicio: number | null = null
  if (limiteFraccion.bolsaDiariaMin != null) {
    bolsaRestanteSegAlInicio = Math.round((limiteFraccion.limiteMin ?? 0) * 60)
    const v = validarMinutosSolicitadosBolsa(input.minutosSolicitados, bolsaRestanteSegAlInicio)
    if (!v.ok) throw new Error(v.motivo || 'Indica cuántos minutos durará el descanso.')
    minutosSolicitados = v.minutos ?? null
    limiteFraccion.limiteMin = limiteFraccionSolicitadaMin(minutosSolicitados, bolsaRestanteSegAlInicio)
  }

  const pideAutorizacion = requiereAutorizacionPausaCc(input.tipo) && !input.autoAutoriza
  if (
    pideAutorizacion &&
    hoyRows.some((r) => r.tipo === input.tipo && r.authEstado === 'PENDIENTE' && !r.endedAt)
  ) {
    throw new Error(`Ya tienes una solicitud de ${def.label} pendiente de autorización.`)
  }

  // Cerrar cualquier pausa o calificación abierta previa del mismo agente.
  // Una solicitud pendiente NO cierra lo que el agente tiene en curso (sigue igual hasta que autoricen);
  // y al iniciar otra cosa se cancelan las solicitudes pendientes anteriores.
  if (!pideAutorizacion) {
    for (const abierta of hoyRows.filter((r) => !r.endedAt)) {
      await finalizarPausaCc({ pausaId: abierta.id, cerradoPorEmail: email }).catch(() => undefined)
    }
  }

  const startedAtMs = input.startedAtMs || Date.now()
  const startedAt = new Date(startedAtMs).toISOString()
  const id = `${fecha}_pausa_${emailKey(email)}_${input.tipo.toLowerCase()}_${startedAtMs}`
  const payload = {
    fecha,
    agenteEmail: email,
    telefono: `PAUSA:${input.tipo}`,
    callId: '',
    extension: '',
    startedAt,
    endedAt: null,
    duracionSeg: null,
    excedidoSeg: null,
    estadoLlamada: 'CONTESTADA',
    origen: 'PAUSA_CC',
    registroTipo: 'PAUSA_CC',
    pausaTipo: def.codigo,
    pausaLabel: def.label,
    pausaCategoria: def.categoria,
    modoFormulario: def.modoFormulario,
    bloqueaFormulario: def.bloqueaFormulario,
    estadoAgenteActivo: def.estadoAgenteActivo,
    pausaDetalle: detalle || null,
    limiteMin: limiteFraccion.limiteMin,
    maxPorDia: def.maxPorDia,
    numeroDelDia: check.usados + 1,
    ...(check.excedeCantidad ? { excedeCantidad: true } : {}),
    ...(limiteFraccion.bolsaDiariaMin != null
      ? { bolsaDiariaMin: limiteFraccion.bolsaDiariaMin, minutosSolicitados, bolsaRestanteSegAlInicio }
      : {}),
    actualizadoEn: startedAt,
    ...(pideAutorizacion
      ? {
          // startedAt = momento de la solicitud; se reinicia al autorizar (inicia la pausa real).
          authEstado: 'PENDIENTE',
          solicitadoEn: startedAt,
          autorizadoPorEmail: null,
          autorizadoEn: null,
        }
      : requiereAutorizacionPausaCc(input.tipo)
        ? {
            authEstado: 'AUTORIZADA',
            solicitadoEn: startedAt,
            autorizadoPorEmail: email,
            autorizadoEn: startedAt,
          }
        : {}),
  }

  // Alta y conteo diario en la misma transacción: las reglas verifican con el conteo la marca
  // `excedeCantidad` (el colaborador no puede ponerla, quitarla ni alterarla).
  const refPausa = doc(db(), COL, id)
  const refConteo = refConteoPausas(db(), idConteoPausasCc(fecha, email, def.codigo))
  await runTransaction(db(), async (tx) => {
    const conteo = await tx.get(refConteo)
    tx.set(refPausa, payload)
    if (pausaCuentaParaCantidad((payload as { authEstado?: string }).authEstado)) {
      agregarAlConteo(
        tx,
        refConteo,
        conteo.exists() ? (conteo.data() as Record<string, unknown>) : undefined,
        { area: 'CC', fecha, clave: email, tipo: def.codigo },
        id
      )
    }
  })
  return mapPausaDoc(id, payload, fecha)
}

export function subscribePausasDiaAgenteCc(
  agenteEmail: string,
  onData: (rows: PausaRegistroCc[]) => void,
  onError?: (err: Error) => void,
  fecha = fechaSvHoy()
): Unsubscribe {
  if (!hasFirebaseConfig()) {
    onData([])
    return () => undefined
  }
  const email = agenteEmail.trim().toLowerCase()
  if (!email) {
    onData([])
    return () => undefined
  }
  const q = query(
    collection(db(), COL),
    where('fecha', '==', fecha),
    where('agenteEmail', '==', email),
    orderBy('startedAt', 'desc'),
    limit(100)
  )
  return onSnapshot(
    q,
    (snap) => {
      const rows = snap.docs
        .filter((d) => d.data().registroTipo === 'PAUSA_CC')
        .map((d) => mapPausaDoc(d.id, d.data() as Record<string, unknown>, fecha))
      onData(rows)
    },
    (err) => onError?.(err)
  )
}

/**
 * Pausas abiertas del equipo (mismo listener de siempre). Por defecto solo las vigentes
 * (autorizadas); `incluirPendientes` agrega las solicitudes pendientes de autorización.
 */
export function subscribePausasAbiertasEquipoCc(
  onData: (rows: PausaRegistroCc[]) => void,
  onError?: (err: Error) => void,
  fecha = fechaSvHoy(),
  opts?: { incluirPendientes?: boolean }
): Unsubscribe {
  if (!hasFirebaseConfig()) {
    onData([])
    return () => undefined
  }
  const q = query(
    collection(db(), COL),
    where('fecha', '==', fecha),
    where('endedAt', '==', null),
    limit(160)
  )
  return onSnapshot(
    q,
    (snap) => {
      const rows = snap.docs
        .filter((d) => d.data().registroTipo === 'PAUSA_CC')
        .map((d) => mapPausaDoc(d.id, d.data() as Record<string, unknown>, fecha))
        .filter((p) => !p.endedAt)
        .filter((p) => opts?.incluirPendientes || p.authEstado !== 'PENDIENTE')
        .sort((a, b) => (a.startedAt < b.startedAt ? 1 : -1))
      onData(rows)
    },
    (err) => onError?.(err)
  )
}

export async function fetchPausasDiaEquipoCc(
  fecha = fechaSvHoy(),
  max = 500
): Promise<PausaRegistroCc[]> {
  if (!hasFirebaseConfig()) return []
  const q = query(
    collection(db(), COL),
    where('fecha', '==', fecha),
    orderBy('startedAt', 'desc'),
    limit(max)
  )
  const snap = await getDocs(q)
  return snap.docs
    .filter((d) => d.data().registroTipo === 'PAUSA_CC')
    .map((d) => mapPausaDoc(d.id, d.data() as Record<string, unknown>, fecha))
}

export async function fetchPausasRangoEquipoCc(
  fechas: string[],
  maxPorDia = 500
): Promise<PausaRegistroCc[]> {
  if (!hasFirebaseConfig()) return []
  const lists = await Promise.all(fechas.map((f) => fetchPausasDiaEquipoCc(f, maxPorDia)))
  return lists
    .flat()
    .sort((a, b) => (a.startedAt < b.startedAt ? 1 : -1))
}

/**
 * Supervisor / encargado / jefe resuelve una solicitud pendiente.
 * - Autorizar: la pausa inicia ahora (startedAt = ahora) y se cierra lo que el agente tuviera abierto.
 * - Rechazar: se cierra la solicitud sin tiempo de pausa; el agente lo ve en su panel.
 * Las reglas de Firestore solo permiten esta transición a roles supervisores.
 */
export async function resolverSolicitudPausaCc(opts: {
  pausaId: string
  decision: 'AUTORIZAR' | 'RECHAZAR'
  supervisorEmail: string
  motivo?: string
}): Promise<PausaRegistroCc | null> {
  if (!hasFirebaseConfig() || !opts.pausaId) return null
  const sup = opts.supervisorEmail.trim().toLowerCase()
  if (!sup) throw new Error('Falta el correo del supervisor.')
  const ref = doc(db(), COL, opts.pausaId)
  const previo = await getDoc(ref)
  if (!previo.exists()) return null
  const agentePrevio = String(previo.data().agenteEmail || '').trim().toLowerCase()

  if (opts.decision === 'RECHAZAR') {
    // Rechazo y salida del conteo diario en la misma transacción.
    return runTransaction(db(), async (tx): Promise<PausaRegistroCc | null> => {
      const snap = await tx.get(ref)
      if (!snap.exists()) return null
      const raw = snap.data() as Record<string, unknown>
      if (raw.authEstado !== 'PENDIENTE' || raw.endedAt) {
        throw new Error('La solicitud ya fue resuelta o cancelada por el colaborador.')
      }
      const ahora = new Date().toISOString()
      const refConteo = refConteoPausas(
        db(),
        idConteoPausasCc(String(raw.fecha || fechaSvHoy()), String(raw.agenteEmail || ''), String(raw.pausaTipo || ''))
      )
      const conteo = await tx.get(refConteo)
      const patch = {
        authEstado: 'RECHAZADA',
        autorizadoPorEmail: sup,
        autorizadoEn: ahora,
        rechazoMotivo: String(opts.motivo || '').trim() || null,
        endedAt: ahora,
        duracionSeg: 0,
        excedidoSeg: 0,
        actualizadoEn: ahora,
      }
      tx.update(ref, patch)
      quitarDelConteo(tx, refConteo, conteo.exists() ? (conteo.data() as Record<string, unknown>) : undefined, snap.id)
      return mapPausaDoc(snap.id, { ...raw, ...patch }, fechaSvHoy())
    })
  }

  const snap = previo
  const raw = snap.data() as Record<string, unknown>
  if (raw.authEstado !== 'PENDIENTE' || raw.endedAt) {
    throw new Error('La solicitud ya fue resuelta o cancelada por el colaborador.')
  }
  const ahora = new Date().toISOString()
  const agente = agentePrevio

  // Autorizar: cierra lo que el agente tenga en curso y arranca el reloj de la pausa.
  const rowsAgente = agente
    ? await fetchPausasDiaAgenteCc(agente, String(raw.fecha || fechaSvHoy()), 100)
    : []
  for (const abierta of rowsAgente.filter((r) => !r.endedAt && r.id !== snap.id)) {
    if (abierta.authEstado === 'PENDIENTE') continue
    await finalizarPausaCc({ pausaId: abierta.id, cerradoPorEmail: sup }).catch(() => undefined)
  }
  const patch: Record<string, string | number | null> = {
    authEstado: 'AUTORIZADA',
    autorizadoPorEmail: sup,
    autorizadoEn: ahora,
    startedAt: ahora,
    actualizadoEn: ahora,
  }
  // Bolsa diaria: recalcula el límite de la fracción al momento real de inicio.
  const tipoRaw = String(raw.pausaTipo || '')
  if (agente && typeof raw.bolsaDiariaMin === 'number' && raw.bolsaDiariaMin > 0) {
    const lim = limiteFraccionPausaCc(
      rowsAgente.filter((r) => r.id !== snap.id),
      tipoRaw,
      Date.parse(ahora),
      raw.bolsaDiariaMin as number
    )
    if (lim.bolsaDiariaMin != null) {
      const restanteSeg = Math.round((lim.limiteMin ?? 0) * 60)
      const sol = typeof raw.minutosSolicitados === 'number' ? raw.minutosSolicitados : null
      patch.bolsaRestanteSegAlInicio = restanteSeg
      patch.limiteMin = limiteFraccionSolicitadaMin(sol, restanteSeg)
    }
  }
  await updateDoc(ref, patch)
  return mapPausaDoc(snap.id, { ...raw, ...patch }, fechaSvHoy())
}
