/**
 * Carga de datos para «Pendientes del supervisor» (solo lectura, solo el día de hoy).
 *
 * Lecturas por actualización (todas acotadas):
 * - QA, checklist, huddle, flash, coaching y capturas de planta del día (decenas de docs).
 * - Incidentes de los últimos 30 días (tope 100).
 * - Usuarios (una vez por hora, se guarda en memoria).
 * - Gestiones largas del día: la consulta filtra por duración, así que solo cuesta lo que devuelve.
 * Las marcas manuales del día se leen con un get por id. Las solicitudes de pausa pendientes llegan por un listener que ya usa Agente activo.
 */
import { collection, getDocs, limit, query, where } from 'firebase/firestore'
import { getSiacFirestore, hasFirebaseConfig } from '@/core'
import { listarMonitoreoCalidadCc } from '@/modules/callcenter/api/monitoreoCalidadCc'
import { qaParaMetricasDiariasCc } from '@/modules/callcenter/lib/calidadVinculadaCc'
import { cicloJueMieDeFechaCc, mesCalendarioDeFechaCc } from '@/modules/callcenter/lib/hallazgosCalidadCc'
import { listarCoachingCc } from '@/modules/callcenter/api/coachingCc'
import { listarCorreccionesAbiertasCc } from '@/modules/callcenter/api/correccionesCalidadCc'
import { listarChecklistTurnoCc } from '@/modules/callcenter/api/checklistTurnoCc'
import { listarHuddleCc } from '@/modules/callcenter/api/huddleCc'
import { listarFlashTurnoCc } from '@/modules/callcenter/api/flashTurnoCc'
import { listarIncidentesCc } from '@/modules/callcenter/api/incidentesCc'
import { cargarEquipoUsuariosSup } from './usuariosEquipoSupCc'
import { CC_TIEMPO_OBJETIVO_CAPTURA_SEG } from '@/modules/callcenter/lib/tiempoCapturaCc'
import type { CapturaSupIn, PersonaSup } from '../lib/gestionSupervisionCc'
import { MAX_GESTIONES_LARGAS_DIA, type CorreccionAbiertaSup, type GestionLargaSup } from '../lib/pendientesSupervisorCc'

export type CargaPendientesSup = {
  checklists: { fecha: string; turno?: string; supervisorEmail: string; fase: string; creadoEn?: string; actualizadoEn?: string }[]
  huddles: { fecha: string; supervisorEmail: string; creadoEn?: string }[]
  /** QA de hoy, máximo una por colaborador (metas diarias). */
  qa: Awaited<ReturnType<typeof listarMonitoreoCalidadCc>>
  /** Todas las QA de hoy (incluye las vinculadas a gestiones), para la retroalimentación. */
  qaRetro: Awaited<ReturnType<typeof listarMonitoreoCalidadCc>>
  /** QA y coaching del ciclo Jue–Mié y del mes en curso (hallazgos repetidos). Caché de 30 min. */
  qaPeriodo: Awaited<ReturnType<typeof listarMonitoreoCalidadCc>>
  coachingsPeriodo: Awaited<ReturnType<typeof listarCoachingCc>>
  coachings: Awaited<ReturnType<typeof listarCoachingCc>>
  flashes: Awaited<ReturnType<typeof listarFlashTurnoCc>>
  incidentes: Awaited<ReturnType<typeof listarIncidentesCc>>
  capturas: CapturaSupIn[]
  agentes: PersonaSup[]
  gestionesLargas: GestionLargaSup[]
  /** Correcciones de calidad pedidas a colaboradores y sin hacer. */
  correccionesAbiertas: CorreccionAbiertaSup[]
  avisos: string[]
}

function restarDias(ymd: string, dias: number): string {
  const d = new Date(`${ymd}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() - dias)
  return d.toISOString().slice(0, 10)
}

/**
 * Gestiones CC de hoy con captura ≥ objetivo. Usa el índice (fechaSv, duracionCapturaSeg):
 * `firestore.indexes.json`. Solo trae lo que pasó del objetivo.
 */
export async function fetchGestionesLargasDiaCc(fecha: string): Promise<GestionLargaSup[]> {
  const q = query(
    collection(getSiacFirestore(), 'gestiones'),
    where('fechaSv', '==', fecha),
    where('duracionCapturaSeg', '>=', CC_TIEMPO_OBJETIVO_CAPTURA_SEG),
    limit(MAX_GESTIONES_LARGAS_DIA)
  )
  const snap = await getDocs(q)
  const out: GestionLargaSup[] = []
  for (const d of snap.docs) {
    const x = d.data() as Record<string, unknown>
    const origen = String(x.origen || '')
    if (origen && origen !== 'CALLCENTER') continue
    const seg = Number(x.duracionCapturaSeg)
    if (!Number.isFinite(seg)) continue
    out.push({
      id: d.id,
      ticket: String(x.casoId || x.ticket || d.id),
      agenteEmail: String(x.agenteEmail || '').trim().toLowerCase(),
      agenteNombre: String(x.agenteNombre || '').trim() || undefined,
      duracionCapturaSeg: seg,
      registradoEn: String(x.registradoEn || ''),
      tipoServicio: String(x.tipoServicio || '').trim() || undefined,
    })
  }
  return out
}

async function capturasDia(fecha: string): Promise<CapturaSupIn[]> {
  const snap = await getDocs(
    query(collection(getSiacFirestore(), 'ccDesempenoCapturas'), where('fecha', '==', fecha), limit(120))
  )
  const out: CapturaSupIn[] = []
  for (const d of snap.docs) {
    const x = d.data() as { fecha?: string; bucket?: string; estado?: string; capturadoPor?: string; metricas?: { noContestadas?: number } }
    if (x.estado !== 'ok' || !x.fecha || !x.bucket || !x.metricas) continue
    out.push({
      fecha: x.fecha,
      bucket: x.bucket,
      capturadoPor: String(x.capturadoPor || '').toLowerCase(),
      noContestadas: Number(x.metricas.noContestadas) || 0,
    })
  }
  return out
}

type PeriodoHallazgosCache = {
  qa: Awaited<ReturnType<typeof listarMonitoreoCalidadCc>>
  coachings: Awaited<ReturnType<typeof listarCoachingCc>>
}
let cachePeriodo: { clave: string; en: number; datos: PeriodoHallazgosCache } | null = null
const TTL_PERIODO_MS = 30 * 60_000

/**
 * QA y coaching desde el inicio del ciclo Jue–Mié o del mes en curso (lo que empiece antes) hasta hoy,
 * para detectar hallazgos repetidos. Se guarda en memoria 30 min (no se relee en cada actualización).
 */
async function cargarPeriodoHallazgosCacheado(hoy: string): Promise<PeriodoHallazgosCache> {
  const ciclo = cicloJueMieDeFechaCc(hoy)
  const mes = mesCalendarioDeFechaCc(hoy)
  const desde = ciclo.desde < mes.desde ? ciclo.desde : mes.desde
  const clave = `${desde}|${hoy}`
  if (cachePeriodo && cachePeriodo.clave === clave && Date.now() - cachePeriodo.en < TTL_PERIODO_MS) {
    return cachePeriodo.datos
  }
  const [qa, coachings] = await Promise.all([
    listarMonitoreoCalidadCc({ desde, hasta: hoy, max: 500 }),
    listarCoachingCc({ desde, hasta: hoy, max: 200 }),
  ])
  const datos = { qa, coachings }
  cachePeriodo = { clave, en: Date.now(), datos }
  return datos
}

/** Invalida la caché de hallazgos (p. ej. después de guardar una evaluación o un coaching). */
export function invalidarCacheHallazgosSup(): void {
  cachePeriodo = null
}

export async function cargarPendientesSupervisorCc(opts: { hoy: string }): Promise<CargaPendientesSup> {
  const vacio: CargaPendientesSup = {
    checklists: [], huddles: [], qa: [], qaRetro: [], qaPeriodo: [], coachingsPeriodo: [], coachings: [], flashes: [], incidentes: [],
    capturas: [], agentes: [], gestionesLargas: [], correccionesAbiertas: [], avisos: [],
  }
  if (!hasFirebaseConfig()) return vacio
  const { hoy } = opts
  const avisos: string[] = []
  async function seguro<T>(nombre: string, p: Promise<T>, vacioT: T): Promise<T> {
    try {
      return await p
    } catch (e) {
      const m = e instanceof Error ? e.message : 'error'
      avisos.push(
        /index/i.test(m)
          ? `${nombre}: falta un índice de Firestore (pida a TI desplegar los índices).`
          : `${nombre}: no se pudo leer (${m}).`
      )
      return vacioT
    }
  }
  const [checklists, huddles, qaRetro, coachings, flashes, incidentes, capturas, agentes, gestionesLargas, periodo, correcciones] =
    await Promise.all([
      seguro('Piso (checklist)', listarChecklistTurnoCc({ desde: hoy, hasta: hoy, max: 20 }), []),
      seguro('Piso (huddle)', listarHuddleCc({ desde: hoy, hasta: hoy, max: 20 }), []),
      seguro('QA / Monitoreo', listarMonitoreoCalidadCc({ desde: hoy, hasta: hoy, max: 100 }), []),
      seguro('Coaching', listarCoachingCc({ desde: hoy, hasta: hoy, max: 100 }), []),
      seguro('Piso (flash)', listarFlashTurnoCc({ desde: hoy, hasta: hoy, max: 40 }), []),
      seguro('Incidentes', listarIncidentesCc({ desde: restarDias(hoy, 30), hasta: hoy, max: 100 }), []),
      seguro('Capturas de planta', capturasDia(hoy), []),
      seguro('Usuarios', cargarEquipoUsuariosSup().then((x) => x.agentes), []),
      seguro('Gestiones largas', fetchGestionesLargasDiaCc(hoy), []),
      seguro('Hallazgos de calidad', cargarPeriodoHallazgosCacheado(hoy), { qa: [], coachings: [] }),
      seguro('Correcciones de calidad', listarCorreccionesAbiertasCc(100), []),
    ])
  const qa = qaParaMetricasDiariasCc(qaRetro)
  return {
    checklists: checklists.map((c) => ({ fecha: c.fecha, turno: c.turno, supervisorEmail: c.supervisorEmail, fase: c.fase, creadoEn: c.creadoEn, actualizadoEn: c.actualizadoEn })),
    huddles,
    qa,
    qaRetro,
    qaPeriodo: periodo.qa,
    coachingsPeriodo: periodo.coachings,
    coachings,
    flashes,
    incidentes,
    capturas,
    agentes,
    gestionesLargas,
    correccionesAbiertas: correcciones.map((c) => ({ gestionId: c.gestionId, ticket: c.ticket, agenteEmail: c.agenteEmail, fechaLimite: c.fechaLimite })),
    avisos,
  }
}
