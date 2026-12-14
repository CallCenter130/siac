/**
 * Evaluación de calidad de interacción CC (CC-PCD-MON-001 V2).
 * Escala conductual 0 (sin evaluar) / 1–5 × pesos; evidencia auditable.
 * Colección `ccMonitoreoCalidad`.
 */
import {
  collection,
  getDocs,
  limit,
  orderBy,
  query,

  doc,
  getDoc,
  where,
  runTransaction,
} from 'firebase/firestore'
import { getSiacFirestore } from '@/core'
import { fechaSvHoy } from './llamadasDiaCc'
import { idQaDiaColaboradorCc, mensajeDuplicadoQa } from '../lib/qaDiarioCc'
import {
  idQaGestionCc,
  origenEvaluacionQa,
  qaParaMetricasDiariasCc,
  type OrigenEvaluacionQa,
  type VinculoGestionQa,
} from '../lib/calidadVinculadaCc'

export { idQaDiaColaboradorCc, mensajeDuplicadoQa }
import {
  LABEL_CANAL_CONTACTO,
  LABEL_MEDIO_EVALUACION,
  LABEL_RESULTADO_INTERACCION,
  LABEL_TIPO_INTERACCION,
  folioCc,
  pctDesdeNivel,
  recomendacionDesdeScore,
  type CanalContactoQa,
  type MedioEvaluacionQa,
  type ResultadoInteraccionQa,
  type TipoInteraccionQa,
} from './calidadCcConfig'

const COL = 'ccMonitoreoCalidad'
const COL_CANDADO = 'ccQaDiaColaborador'

import {
  BANDERAS_ROJAS_CC,
  ERRORES_CRITICOS_QA,
  ITEMS_MONITOREO_CC,
  UMBRAL_QA_APROBADO,
  type BanderaRojaCc,
  type ErrorCriticoQa,
  type ItemMonitoreoId,
} from '../lib/criteriosQaCc'

export {
  BANDERAS_ROJAS_CC,
  ERRORES_CRITICOS_QA,
  ITEMS_MONITOREO_CC,
  UMBRAL_QA_APROBADO,
  type BanderaRojaCc,
  type ErrorCriticoQa,
  type ItemMonitoreoId,
}
export { LABEL_BANDERA_ROJA_CC, LABEL_ERROR_CRITICO_QA } from '../lib/criteriosQaCc'

export type MonitoreoCalidadCc = {
  id: string
  folio: string
  /** Fecha de registro de la evaluación (día SV; automática). */
  fecha: string
  /** Fecha del evento / gestión evaluada. */
  fechaEvento: string
  agenteEmail: string
  evaluadorEmail: string
  /** @deprecated usar telefono / correoContacto */
  llamadaRef: string
  canalContacto: CanalContactoQa | ''
  telefono: string
  correoContacto: string
  fechaCorreo: string
  asuntoCorreo: string
  canal: string
  medio: MedioEvaluacionQa | ''
  origenQueja: string
  tipoInteraccion: TipoInteraccionQa | ''
  resultadoInteraccion: ResultadoInteraccionQa | ''
  esquema: 'qa_v2' | 'v1_legacy'
  /** Niveles 0–5 por criterio (0 = sin evaluar). */
  items: Record<string, number>
  score: number
  clasificacion: string
  recomendacion: string
  aprobado: boolean
  incumplimientoCritico: boolean
  erroresCriticos: ErrorCriticoQa[]
  banderasRojas: BanderaRojaCc[]
  hechoObservado: string
  evidencia: string
  impacto: string
  coachingRequerido: boolean
  accionCorrectivaRequerida: boolean
  comentario: string
  /** El evaluador confirmó que escuchó la llamada completa, de inicio a fin. */
  escuchoLlamadaCompleta?: boolean
  creadoEn: string
  /** MUESTREO (candado diario) · GESTION / QUEJA (vinculada a una gestión, id `G_{gestionId}`). */
  origenEvaluacion?: OrigenEvaluacionQa
  /** Gestión evaluada (solo evaluaciones vinculadas). */
  gestionId?: string
  gestionTicket?: string
  gestionFechaSv?: string
  gestionTipoServicio?: string
}

function db() {
  return getSiacFirestore()
}


/** Permite 0 (sin evaluar) en UI; al guardar exige 1–5. */
export function clampNivelUi(n: number): number {
  if (!Number.isFinite(n)) return 0
  return Math.min(5, Math.max(0, Math.round(n)))
}

function clampNivelGuardado(n: number): number {
  if (!Number.isFinite(n) || n < 1) {
    throw new Error('Todos los criterios deben evaluarse (1–5). No deje ninguno en 0.')
  }
  return Math.min(5, Math.max(1, Math.round(n)))
}

export function criteriosCompletos(items: Record<string, number>): boolean {
  return ITEMS_MONITOREO_CC.every((i) => {
    const n = Number(items[i.id])
    return Number.isFinite(n) && n >= 1 && n <= 5
  })
}

/** Score 0–100 desde niveles 1–5. Si hay 0, retorna 0 (incompleto). */
export function scoreDesdeItems(items: Record<string, number>): number {
  if (!criteriosCompletos(items)) return 0
  let sum = 0
  let pesos = 0
  for (const i of ITEMS_MONITOREO_CC) {
    const pct = pctDesdeNivel(clampNivelUi(Number(items[i.id])))
    sum += pct * i.peso
    pesos += i.peso
  }
  if (!pesos) return 0
  return Math.round(sum / pesos)
}

export function clasificacionQa(score: number): string {
  if (score >= 90) return 'Excelente'
  if (score >= 80) return 'Cumplimiento adecuado'
  if (score >= 70) return 'Requiere mejora'
  return 'Incumplimiento / intervención'
}

export function itemsVaciosMonitoreo(): Record<ItemMonitoreoId, number> {
  return Object.fromEntries(ITEMS_MONITOREO_CC.map((i) => [i.id, 0])) as Record<
    ItemMonitoreoId,
    number
  >
}

export async function guardarMonitoreoCalidadCc(input: {
  fechaEvento?: string
  agenteEmail: string
  evaluadorEmail: string
  canalContacto?: CanalContactoQa | ''
  telefono?: string
  correoContacto?: string
  fechaCorreo?: string
  asuntoCorreo?: string
  medio?: MedioEvaluacionQa | ''
  origenQueja?: string
  tipoInteraccion?: TipoInteraccionQa | ''
  resultadoInteraccion?: ResultadoInteraccionQa | ''
  items: Record<string, number>
  erroresCriticos?: ErrorCriticoQa[]
  banderasRojas?: BanderaRojaCc[]
  incumplimientoCritico?: boolean
  hechoObservado?: string
  evidencia?: string
  impacto?: string
  coachingRequerido?: boolean
  accionCorrectivaRequerida?: boolean
  comentario?: string
  /** Obligatorio para guardar: confirmación de escucha completa. */
  escuchoLlamadaCompleta?: boolean
  /** Evaluación vinculada a una gestión (no usa el candado diario; una por gestión). */
  vinculo?: VinculoGestionQa | null
}): Promise<MonitoreoCalidadCc> {
  const fecha = fechaSvHoy()
  const fechaEvento = (input.fechaEvento || fecha).trim()
  const agenteEmail = input.agenteEmail.trim().toLowerCase()
  const evaluadorEmail = input.evaluadorEmail.trim().toLowerCase()
  if (!agenteEmail || !evaluadorEmail) throw new Error('Agente y evaluador son obligatorios')
  if (input.escuchoLlamadaCompleta !== true) {
    throw new Error('Marque «Confirmo que escuché la llamada completa, de inicio a fin» antes de guardar.')
  }
  if (!criteriosCompletos(input.items)) {
    throw new Error('Complete todos los criterios (1–5). Valores en 0 = sin evaluar.')
  }

  const medio = input.medio || ''
  if (medio === 'queja_agente' && !String(input.origenQueja || '').trim()) {
    throw new Error('Indique de dónde proviene la queja al agente')
  }
  const vinculo = input.vinculo || null
  if (vinculo) {
    if (vinculo.agenteEmail.trim().toLowerCase() !== agenteEmail) {
      throw new Error('El colaborador evaluado debe ser quien registró la gestión.')
    }
    if (agenteEmail === evaluadorEmail) throw new Error('No puede evaluar una gestión que usted registró.')
  }
  const canalContacto = input.canalContacto || ''
  const telefono = String(input.telefono || '').trim().slice(0, 40)
  const correoContacto = String(input.correoContacto || '').trim().toLowerCase().slice(0, 120)
  // En la evaluación vinculada la referencia es la propia gestión (ticket); teléfono/correo son opcionales.
  if (vinculo) {
    /* sin validación de referencia manual */
  } else if (canalContacto === 'telefono' && !telefono) {
    throw new Error('Indique el número de teléfono de la gestión')
  }
  if (canalContacto === 'correo') {
    if (!correoContacto) throw new Error('Indique el correo electrónico de la gestión')
    if (!String(input.asuntoCorreo || '').trim()) {
      throw new Error('Indique el asunto del correo electrónico')
    }
  }

  const items = { ...itemsVaciosMonitoreo() } as Record<string, number>
  for (const i of ITEMS_MONITOREO_CC) {
    items[i.id] = clampNivelGuardado(Number(input.items[i.id]))
  }
  const erroresCriticos = (input.erroresCriticos || []).filter((b) =>
    (ERRORES_CRITICOS_QA as readonly string[]).includes(b)
  ) as ErrorCriticoQa[]
  const banderasRojas = (input.banderasRojas || []).filter((b) =>
    (BANDERAS_ROJAS_CC as readonly string[]).includes(b)
  ) as BanderaRojaCc[]
  const critico = Boolean(input.incumplimientoCritico) || erroresCriticos.length > 0
  const score = scoreDesdeItems(items)
  const creadoEn = new Date().toISOString()
  const id = idQaDiaColaboradorCc(fecha, agenteEmail)
  const folio = folioCc('MQ', fecha)
  const refLegacy =
    canalContacto === 'correo'
      ? correoContacto
      : canalContacto === 'telefono'
        ? telefono
        : telefono || correoContacto

  const docRow: MonitoreoCalidadCc = {
    id,
    folio,
    fecha,
    fechaEvento,
    agenteEmail,
    evaluadorEmail,
    llamadaRef: refLegacy,
    canalContacto,
    telefono,
    correoContacto,
    fechaCorreo: String(input.fechaCorreo || '').trim().slice(0, 12),
    asuntoCorreo: String(input.asuntoCorreo || '').trim().slice(0, 300),
    canal:
      canalContacto === 'correo'
        ? LABEL_CANAL_CONTACTO.correo
        : canalContacto === 'telefono'
          ? LABEL_CANAL_CONTACTO.telefono
          : 'Voz',
    medio,
    origenQueja: String(input.origenQueja || '').trim().slice(0, 500),
    tipoInteraccion: input.tipoInteraccion || '',
    resultadoInteraccion: input.resultadoInteraccion || '',
    esquema: 'qa_v2',
    items,
    score,
    clasificacion: critico ? 'INCUMPLIMIENTO CRÍTICO' : clasificacionQa(score),
    recomendacion: recomendacionDesdeScore(score, critico),
    aprobado: !critico && score >= UMBRAL_QA_APROBADO,
    incumplimientoCritico: critico,
    erroresCriticos,
    banderasRojas,
    hechoObservado: String(input.hechoObservado || '').trim().slice(0, 2000),
    evidencia: String(input.evidencia || '').trim().slice(0, 2000),
    impacto: String(input.impacto || '').trim().slice(0, 1000),
    coachingRequerido:
      Boolean(input.coachingRequerido) || critico || score < UMBRAL_QA_APROBADO,
    accionCorrectivaRequerida: Boolean(input.accionCorrectivaRequerida) || critico,
    comentario: String(input.comentario || '').trim().slice(0, 2000),
    escuchoLlamadaCompleta: input.escuchoLlamadaCompleta === true,
    creadoEn,
    origenEvaluacion: vinculo ? vinculo.origen : 'MUESTREO',
  }
  if (vinculo) {
    docRow.gestionId = vinculo.gestionId
    docRow.gestionTicket = vinculo.ticket.slice(0, 100)
    docRow.gestionFechaSv = vinculo.fechaSv.slice(0, 10)
    docRow.gestionTipoServicio = vinculo.tipoServicio.slice(0, 120)
    if (!docRow.llamadaRef) docRow.llamadaRef = vinculo.ticket.slice(0, 100)
    // Una evaluación por gestión: id determinístico `G_{gestionId}` (create falla si ya existe).
    const idG = idQaGestionCc(vinculo.gestionId)
    const ref = doc(db(), COL, idG)
    await runTransaction(db(), async (tx) => {
      const prev = await tx.get(ref)
      if (prev.exists()) {
        const p = prev.data() as Partial<MonitoreoCalidadCc>
        throw new Error(
          `Esta gestión ya tiene su evaluación de calidad (folio ${p.folio || idG}, por ${p.evaluadorEmail || '—'}).`
        )
      }
      tx.set(ref, { ...docRow, id: idG })
    })
    return { ...docRow, id: idG }
  }

  // Un monitoreo por colaborador por día hábil (cualquier supervisor): la evaluación se guarda en
  // un documento con id determinístico `{fecha}_{colaborador}` y, en la misma transacción, se crea
  // el candado `ccQaDiaColaborador/{fecha}_{colaborador}` que exigen las reglas de Firestore.
  // Las evaluaciones anteriores (id con timestamp) se detectan con la consulta previa.
  const previos = await listarQaDiaAgenteCc(fecha, input.agenteEmail)
  if (previos.length) throw new Error(mensajeDuplicadoQa(previos[0]))
  const idDia = idQaDiaColaboradorCc(fecha, input.agenteEmail)
  const candadoRef = doc(db(), COL_CANDADO, idDia)
  try {
    await runTransaction(db(), async (tx) => {
      const [det, cand] = await Promise.all([tx.get(doc(db(), COL, idDia)), tx.get(candadoRef)])
      if (det.exists()) throw new Error(mensajeDuplicadoQa(det.data() as Partial<MonitoreoCalidadCc>))
      if (cand.exists()) throw new Error(mensajeDuplicadoQa(cand.data() as Partial<MonitoreoCalidadCc>))
      tx.set(doc(db(), COL, idDia), { ...docRow, id: idDia })
      tx.set(candadoRef, {
        fecha,
        agenteEmail: docRow.agenteEmail,
        evaluadorEmail: docRow.evaluadorEmail,
        folio: docRow.folio,
        monitoreoId: idDia,
        creadoEn,
      })
    })
  } catch (e) {
    const code = e && typeof e === 'object' && 'code' in e ? String((e as { code: unknown }).code) : ''
    if (code === 'permission-denied') {
      // Otro supervisor pudo registrarlo al mismo tiempo (el candado ya existe), o faltan reglas.
      const otra = await listarQaDiaAgenteCc(fecha, input.agenteEmail).catch(() => [])
      if (otra.length) throw new Error(mensajeDuplicadoQa(otra[0]))
    }
    throw e
  }
  return { ...docRow, id: idDia }
}

/** Evaluaciones QA registradas ese día (fecha de registro SV) para un colaborador. */
export async function listarQaDiaAgenteCc(
  fecha: string,
  agenteEmail: string
): Promise<MonitoreoCalidadCc[]> {
  const email = agenteEmail.trim().toLowerCase()
  if (!fecha || !email) return []
  // Una sola igualdad por `fecha` (sin índice compuesto); el colaborador se filtra en memoria.
  const q = query(collection(db(), COL), where('fecha', '==', fecha))
  const snap = await getDocs(q)
  return snap.docs
    .map((d) => ({ ...(d.data() as MonitoreoCalidadCc), id: d.id, folio: (d.data() as MonitoreoCalidadCc).folio || d.id }))
    .filter((r) => String(r.agenteEmail || '').trim().toLowerCase() === email)
}


/** Documento → evaluación (incluye las antiguas sin todos los campos). */
export function mapMonitoreoCalidadCc(id: string, data: Partial<MonitoreoCalidadCc>): MonitoreoCalidadCc {
  const d = { id }
    const score = typeof data.score === 'number' ? data.score : 0
    const critico = Boolean(data.incumplimientoCritico) || (data.erroresCriticos || []).length > 0
    return {
      id: d.id,
      folio: data.folio || d.id,
      fecha: data.fecha || '',
      fechaEvento: data.fechaEvento || data.fecha || '',
      agenteEmail: data.agenteEmail || '',
      evaluadorEmail: data.evaluadorEmail || '',
      llamadaRef: data.llamadaRef || '',
      canalContacto: (data.canalContacto || '') as CanalContactoQa | '',
      telefono: data.telefono || '',
      correoContacto: data.correoContacto || '',
      fechaCorreo: data.fechaCorreo || '',
      asuntoCorreo: data.asuntoCorreo || '',
      canal: data.canal || 'Voz',
      medio: (data.medio || '') as MedioEvaluacionQa | '',
      origenQueja: data.origenQueja || '',
      tipoInteraccion: (data.tipoInteraccion || '') as TipoInteraccionQa | '',
      resultadoInteraccion: (data.resultadoInteraccion || '') as ResultadoInteraccionQa | '',
      esquema: data.esquema || 'v1_legacy',
      items: (data.items || {}) as Record<string, number>,
      score,
      clasificacion: data.clasificacion || clasificacionQa(score),
      recomendacion: data.recomendacion || recomendacionDesdeScore(score, critico),
      aprobado: data.aprobado ?? (!critico && score >= UMBRAL_QA_APROBADO),
      incumplimientoCritico: critico,
      erroresCriticos: (data.erroresCriticos || []) as ErrorCriticoQa[],
      banderasRojas: (data.banderasRojas || []) as BanderaRojaCc[],
      hechoObservado: data.hechoObservado || '',
      evidencia: data.evidencia || '',
      impacto: data.impacto || '',
      coachingRequerido: Boolean(data.coachingRequerido),
      accionCorrectivaRequerida: Boolean(data.accionCorrectivaRequerida),
      comentario: data.comentario || '',
      escuchoLlamadaCompleta: data.escuchoLlamadaCompleta === true,
      creadoEn: data.creadoEn || '',
      origenEvaluacion: origenEvaluacionQa(data),
      gestionId: data.gestionId || undefined,
      gestionTicket: data.gestionTicket || undefined,
      gestionFechaSv: data.gestionFechaSv || undefined,
      gestionTipoServicio: data.gestionTipoServicio || undefined,
    } satisfies MonitoreoCalidadCc
}

/** Evaluación vinculada a una gestión (`G_{gestionId}`), o null si aún no se evaluó. */
export async function leerQaDeGestionCc(gestionId: string): Promise<MonitoreoCalidadCc | null> {
  const id = idQaGestionCc(gestionId)
  const snap = await getDoc(doc(db(), COL, id))
  return snap.exists() ? mapMonitoreoCalidadCc(id, snap.data() as Partial<MonitoreoCalidadCc>) : null
}

/**
 * Para las métricas diarias del supervisor (metas QA, cobertura, eficiencia, alertas): como máximo una
 * evaluación por colaborador y día (prefiere el muestreo). Ver `qaParaMetricasDiariasCc`.
 */
export async function listarQaMetricasDiariasCc(opts: {
  desde: string
  hasta: string
  agenteEmail?: string
  max?: number
}): Promise<MonitoreoCalidadCc[]> {
  return qaParaMetricasDiariasCc(await listarMonitoreoCalidadCc(opts))
}

export async function listarMonitoreoCalidadCc(opts: {
  desde: string
  hasta: string
  agenteEmail?: string
  max?: number
}): Promise<MonitoreoCalidadCc[]> {
  const q = query(
    collection(db(), COL),
    where('fecha', '>=', opts.desde.trim()),
    where('fecha', '<=', opts.hasta.trim()),
    orderBy('fecha', 'desc'),
    orderBy('creadoEn', 'desc'),
    limit(Math.min(500, opts.max || 80))
  )
  const snap = await getDocs(q)
  let rows = snap.docs.map((d) => mapMonitoreoCalidadCc(d.id, d.data() as Partial<MonitoreoCalidadCc>))
  const agente = opts.agenteEmail?.trim().toLowerCase()
  if (agente) rows = rows.filter((r) => r.agenteEmail === agente)
  return rows
}

export {
  LABEL_TIPO_INTERACCION,
  LABEL_RESULTADO_INTERACCION,
  LABEL_MEDIO_EVALUACION,
  LABEL_CANAL_CONTACTO,
  pctDesdeNivel,
}
