/**
 * Carga datos reales del Informe Semanal CC:
 *  - Gestiones CALLCENTER + ficha ciudadanos (sexo / departamento)
 *  - Pausas del equipo (`ccPausas`)
 *  - Incidentes (`ccIncidentes`) como comentarios del informe
 *  - Planta Telefónica desde Google Sheet (`tbl_transacciones` vía GAS `plantaSemanalCc`)
 *    con respaldo automático desde `ccDesempenoSnapshots` y ajuste manual opcional en sesión.
 */
import { leerTrazabilidadGemCc } from '../lib/gemCalidadCc'
import { collection, doc, getDoc, getDocs, query, where } from 'firebase/firestore'
import { getSiacFirestore } from '@/core'
import { fechasEntre } from '@/modules/supervision/api/productividad'
import { listarIncidentesCc, type IncidenteCc } from './incidentesCc'
import { listarChecklistTurnoCc, type ChecklistTurnoCc } from './checklistTurnoCc'
import { listarHuddleCc, type HuddleCc } from './huddleCc'
import { listarFlashTurnoCc, type FlashTurnoCc } from './flashTurnoCc'
import { fetchPausasRangoEquipoCc } from './pausasCc'
import { listarRevisionesQuejasRango } from './quejasRevisionCc'
import { resumirQuejasInformeSemanalCc } from '../lib/quejasInformeSemanalCc'
import type { RevisionQueja } from '../lib/quejasRevisionCc'
import {
  listarSnapshotsDesempenoDiaCc,
  type DesempenoSnapshotCc,
} from './desempenoSnapshotsCc'
import { listarResumenPlantaDiasCc } from './desempenoCapturasCc'
import { ultimaPlantaDelDiaCc, type PlantaDiaCc } from '../lib/kpiPlantaRealCc'
import {
  etiquetaDiaCorto,
  extraerHoraSv,
  nombreDepartamentoSv,
  normalizarPlantaSemanal,
  plantaVacia,
  type DatosPlantaSemanalCc,
  type FilaCapturaSemanalCc,
} from '../lib/informeSemanalCc'
import type { PausaRegistroCc } from '../lib/pausasCc'
import {
  esAvisoTransporteGas,
  mensajeFalloTransporteGas,
} from '@/core/siacGasClient'

export { esAvisoTransporteGas }

const STORAGE_PLANTA_PREFIX = 'siac.cc.plantaSemanal.'

export type PlantaManualInputCc = {
  contestadas: number
  noContestadas: number
  duracionPromedioSeg: number
  totalOperacionHoras: number
  nivelServicioPct: number
}

export type BaseInformeSemanalCc = {
  desde: string
  hasta: string
  fechas: string[]
  filasCaptura: FilaCapturaSemanalCc[]
  pausas: PausaRegistroCc[]
  comentarios: IncidenteCc[]
  checklistsPiso: ChecklistTurnoCc[]
  huddlesPiso: HuddleCc[]
  flashesPiso: FlashTurnoCc[]
  /** Revisión de calidad de las quejas (gestionId → revisión); null si no se pudo leer. */
  revisionesQuejas: Record<string, RevisionQueja> | null
  plantaAuto: DatosPlantaSemanalCc
  plantaAviso?: string
  /** true si la planta se consulta aparte (fetchPlantaInformeSemanalCc) y aún no llegó. */
  plantaPendiente?: boolean
}

/** Espera máxima de la consulta de planta al GAS (POST; el respaldo JSONP usa el tiempo restante). */
export const PLANTA_TIMEOUT_MS = 60_000

function db() {
  return getSiacFirestore()
}

function asRecord(v: unknown): Record<string, unknown> {
  return v && typeof v === 'object' && !Array.isArray(v)
    ? (v as Record<string, unknown>)
    : {}
}

function etiquetaSexoDoc(raw: unknown): 'HOMBRE' | 'MUJER' | '' {
  const s = String(raw || '')
    .trim()
    .toUpperCase()
  if (s === 'H' || s === 'HOMBRE' || s === 'MASCULINO') return 'HOMBRE'
  if (s === 'M' || s === 'MUJER' || s === 'FEMENINO') return 'MUJER'
  return ''
}

function extraerMotivos(data: Record<string, unknown>): string[] {
  const extra = asRecord(data.datosExtra)
  const sec = asRecord(extra.seccionServicio || data.seccionServicio)
  const arr: string[] = []
  const pushArr = (v: unknown) => {
    if (Array.isArray(v)) {
      for (const x of v) {
        const t = String(x || '').trim()
        if (t) arr.push(t)
      }
    } else if (v) {
      const t = String(v).trim()
      if (t) arr.push(t)
    }
  }
  pushArr(sec.motivos)
  pushArr(extra.motivos)
  pushArr(sec.motivosJustifican)
  return arr
}

type CrudoCaptura = {
  keyAtus: string
  fila: FilaCapturaSemanalCc
}

function mapDocCaptura(
  id: string,
  data: Record<string, unknown>
): CrudoCaptura | null {
  const origen = String(data.origen || '')
  if (origen && origen !== 'CALLCENTER') return null

  const extra = asRecord(data.datosExtra)
  const sec = asRecord(extra.seccionServicio || data.seccionServicio)
  const empresa = asRecord(data.datosEmpresa)
  const du = asRecord(sec.datosUsuario || extra.datosUsuario)

  const keyAtus = String(data.keyAtus || '')
    .trim()
    .toUpperCase()

  const sexo =
    etiquetaSexoDoc(data.sexo) ||
    etiquetaSexoDoc(extra.sexo) ||
    etiquetaSexoDoc(sec.sexo) ||
    etiquetaSexoDoc(du.sexo)

  const rawDept =
    String(extra.departamento || '').trim() ||
    String(empresa.departamentoDenuncia || '').trim() ||
    String(data.departamento || '').trim()
  const rawIso =
    String(extra.regionIso || '').trim() ||
    String(empresa.regionIsoDenuncia || '').trim()
  const rawLugar =
    String(extra.lugarContacto || '').trim() ||
    String(extra.lugarInternacional || '').trim()
  const troncalIntl = extra.troncalIntl === true

  const depMeta = nombreDepartamentoSv(rawDept, rawIso, rawLugar, troncalIntl)
  const registradoEn = String(data.registradoEn || data.actualizadoEn || '')
  const fechaSv = String(data.fechaSv || registradoEn.slice(0, 10) || '').trim()

  const email = String(data.agenteEmail || '').trim().toLowerCase()
  const nombre =
    String(data.agenteNombre || '').trim() ||
    email.split('@')[0]?.replace(/\./g, ' ').toUpperCase() ||
    email

  return {
    keyAtus,
    fila: {
      gestionId: id,
      fechaSv,
      horaSv: extraerHoraSv(registradoEn),
      registradoEn,
      canal: String(data.canal || ''),
      tipoServicio: String(data.tipoServicio || data.tramiteCod || ''),
      tipoLlamada: String(sec.tipoLlamada || ''),
      motivos: extraerMotivos(data),
      sexo,
      departamento: depMeta.iso === 'SIN_DATO' ? '' : depMeta.nombre,
      regionIso: depMeta.iso === 'SIN_DATO' ? '' : depMeta.iso,
      agenteEmail: email,
      agenteNombre: nombre,
      anonimo: extra.anonimo === true || sec.denunciaAnonima === true,
      casoId: String(data.casoId || ''),
      quejaDireccion: String(asRecord(sec.quejas).direccion || ''),
      quejaSede: String(asRecord(sec.quejas).sede || empresa.quejaOficina || ''),
      comentarioUsuario: String(data.comentarioUsuario || ''),
      respuestaColaborador: String(data.respuestaColaborador || ''),
      comentarioAgente: String(data.comentarioAgente || ''),
      respuestaAgente: String(data.respuestaAgente || data.respuesta_colaborador || ''),
      respuestaColaboradorAnidada: String(extra.respuestaColaborador || sec.respuestaColaborador || ''),
      actualizadoEn: String(data.actualizadoEn || ''),
      ...leerTrazabilidadGemCc(data),
    },
  }
}

async function mapaCiudadanosInfo(
  keys: string[]
): Promise<Map<string, { sexo: 'HOMBRE' | 'MUJER' | ''; departamento: string }>> {
  const out = new Map<string, { sexo: 'HOMBRE' | 'MUJER' | ''; departamento: string }>()
  const unicas = Array.from(
    new Set(keys.map((k) => k.trim().toUpperCase()).filter(Boolean))
  )
  const CHUNK = 40
  for (let i = 0; i < unicas.length; i += CHUNK) {
    const slice = unicas.slice(i, i + CHUNK)
    await Promise.all(
      slice.map(async (key) => {
        try {
          const snap = await getDoc(doc(db(), 'ciudadanos', key))
          if (!snap.exists()) return
          const c = snap.data() as Record<string, unknown>
          const sx = etiquetaSexoDoc(c.sexo)
          const dep = String(c.departamento || '').trim()
          if (sx || dep) out.set(key, { sexo: sx, departamento: dep })
        } catch {
          /* ficha no legible */
        }
      })
    )
  }
  return out
}

async function fetchFilasCapturaRango(
  fechas: string[]
): Promise<FilaCapturaSemanalCc[]> {
  const crudos: CrudoCaptura[] = []
  await Promise.all(
    fechas.map(async (fecha) => {
      const q = query(collection(db(), 'gestiones'), where('fechaSv', '==', fecha))
      const snap = await getDocs(q)
      for (const d of snap.docs) {
        const mapped = mapDocCaptura(d.id, d.data() as Record<string, unknown>)
        if (mapped) crudos.push(mapped)
      }
    })
  )

  const faltanFicha = crudos
    .filter((c) => (!c.fila.sexo || !c.fila.departamento) && c.keyAtus)
    .map((c) => c.keyAtus)
  const fichaMap = faltanFicha.length
    ? await mapaCiudadanosInfo(faltanFicha)
    : new Map<string, { sexo: 'HOMBRE' | 'MUJER' | ''; departamento: string }>()

  return crudos.map((c) => {
    const info = fichaMap.get(c.keyAtus)
    const sexo = c.fila.sexo || info?.sexo || ''
    let departamento = c.fila.departamento
    let regionIso = c.fila.regionIso
    if (!departamento && info?.departamento) {
      const depMeta = nombreDepartamentoSv(info.departamento)
      if (depMeta.iso !== 'SIN_DATO') {
        departamento = depMeta.nombre
        regionIso = depMeta.iso
      }
    }
    return {
      ...c.fila,
      sexo,
      departamento,
      regionIso,
    }
  })
}

type PlantaGasResp = {
  ok?: boolean
  success?: boolean
  message?: string
  contestadas?: number
  noContestadas?: number
  totalLlamadas?: number
  duracionPromedioSeg?: number
  totalOperacionHoras?: number
  nivelServicioPct?: number
  porDia?: Array<{
    fecha: string
    label?: string
    completadas: number
    abandonadas: number
    total: number
  }>
  porHora?: Array<{
    hora: number
    label?: string
    completadas: number
    abandonadas: number
    total: number
  }>
}

async function fetchPlantaDesdeGas(
  desde: string,
  hasta: string
): Promise<{ planta: DatosPlantaSemanalCc | null; aviso?: string }> {
  try {
    const { siacApiPost, siacGasUrl } = await import(
      '@/core/siacGasClient'
    )
    if (!siacGasUrl()) return { planta: null }
    const r = await siacApiPost<PlantaGasResp>(
      {
        action: 'plantaSemanalCc',
        desde,
        hasta,
      },
      PLANTA_TIMEOUT_MS
    )
    if (!r || r.ok === false || (r.success === false && r.ok !== true)) {
      return {
        planta: null,
        aviso: r?.message
          ? `Google Sheet (tbl_transacciones): ${r.message}`
          : undefined,
      }
    }
    const total = Number(r.totalLlamadas) || 0
    if (total <= 0) {
      return {
        planta: null,
        aviso:
          r.message ||
          'Google Sheet tbl_transacciones aún sin registros para el período seleccionado.',
      }
    }
    return {
      planta: normalizarPlantaSemanal({
        fuente: 'gas_sheet',
        detalleFuente: 'Google Sheet (tbl_transacciones)',
        contestadas: Number(r.contestadas) || 0,
        noContestadas: Number(r.noContestadas) || 0,
        totalLlamadas: total,
        duracionPromedioSeg: Number(r.duracionPromedioSeg) || 0,
        totalOperacionHoras: Number(r.totalOperacionHoras) || 0,
        nivelServicioPct: Number(r.nivelServicioPct) || 0,
        porDia: (r.porDia || []).map((d) => ({
          fecha: d.fecha,
          label: etiquetaDiaCorto(d.fecha),
          completadas: Number(d.completadas) || 0,
          abandonadas: Number(d.abandonadas) || 0,
          total: Number(d.total) || 0,
        })),
        porHora: (r.porHora || []).map((h) => ({
          hora: Number(h.hora) || 0,
          label: h.label || `${String(h.hora).padStart(2, '0')}:00`,
          completadas: Number(h.completadas) || 0,
          abandonadas: Number(h.abandonadas) || 0,
          total: Number(h.total) || 0,
        })),
      }),
    }
  } catch (e) {
    return {
      planta: null,
      aviso: mensajeFalloTransporteGas(
        e instanceof Error ? e : new Error('No se pudo consultar Google Sheet PBX.')
      ),
    }
  }
}

async function fetchPlantaDesdeSnapshots(
  fechas: string[]
): Promise<DatosPlantaSemanalCc | null> {
  try {
    const snapsPorDia = await Promise.all(
      fechas.map(async (f) => ({
        fecha: f,
        snaps: await listarSnapshotsDesempenoDiaCc(f).catch(
          () => [] as DesempenoSnapshotCc[]
        ),
      }))
    )
    let contestadas = 0
    let noContestadas = 0
    let sumTmoWeight = 0
    let sumSlWeight = 0
    let sumOperSeg = 0
    const porDia: DatosPlantaSemanalCc['porDia'] = []

    const resumenDias = await listarResumenPlantaDiasCc(fechas).catch(
      () => ({}) as Record<string, PlantaDiaCc | null>
    )
    for (const item of snapsPorDia) {
      const ultimoSlot = item.snaps.length ? item.snaps[item.snaps.length - 1] : null
      // Último acumulado del día: resumen de capturas cada 15 min o el último corte fijo.
      const ultimo = ultimaPlantaDelDiaCc(item.fecha, [
        resumenDias[item.fecha] || null,
        ultimoSlot ? { hora: ultimoSlot.slotLabel, metricas: ultimoSlot.metricas } : null,
      ])
      if (!ultimo) continue
      const m = ultimo.metricas
      const at = Number(m.contestadas) || 0
      const ab = Number(m.noContestadas) || 0
      const tot = Number(m.totalLlamadas) || at + ab
      contestadas += at
      noContestadas += ab
      if (m.tmoSeg > 0 && at > 0) {
        sumTmoWeight += m.tmoSeg * at
        sumOperSeg += m.tmoSeg * at
      }
      if (m.nivelServicioPct > 0 && tot > 0) {
        sumSlWeight += m.nivelServicioPct * tot
      }
      if (tot > 0) {
        porDia.push({
          fecha: item.fecha,
          label: etiquetaDiaCorto(item.fecha),
          completadas: at,
          abandonadas: ab,
          total: tot,
        })
      }
    }
    const total = contestadas + noContestadas
    if (total <= 0) return null
    return normalizarPlantaSemanal({
      fuente: 'snapshots',
      detalleFuente: 'Snapshots de planta SIAC (cierre diario)',
      contestadas,
      noContestadas,
      totalLlamadas: total,
      duracionPromedioSeg: contestadas > 0 ? sumTmoWeight / contestadas : 0,
      totalOperacionHoras: sumOperSeg / 3600,
      nivelServicioPct: total > 0 ? sumSlWeight / total : 0,
      porDia,
      porHora: [],
    })
  } catch {
    return null
  }
}

export function cargarPlantaManualLocal(
  desde: string,
  hasta: string
): DatosPlantaSemanalCc | null {
  try {
    const raw = window.localStorage.getItem(`${STORAGE_PLANTA_PREFIX}${desde}_${hasta}`)
    if (!raw) return null
    const parsed = JSON.parse(raw) as PlantaManualInputCc
    if (!parsed || typeof parsed !== 'object') return null
    return normalizarPlantaSemanal({
      fuente: 'manual',
      detalleFuente: 'Ingreso manual (en este equipo)',
      contestadas: Number(parsed.contestadas) || 0,
      noContestadas: Number(parsed.noContestadas) || 0,
      totalLlamadas:
        (Number(parsed.contestadas) || 0) + (Number(parsed.noContestadas) || 0),
      duracionPromedioSeg: Number(parsed.duracionPromedioSeg) || 0,
      totalOperacionHoras: Number(parsed.totalOperacionHoras) || 0,
      nivelServicioPct: Number(parsed.nivelServicioPct) || 0,
    })
  } catch {
    return null
  }
}

export function guardarPlantaManualLocal(
  desde: string,
  hasta: string,
  input: PlantaManualInputCc
): DatosPlantaSemanalCc {
  try {
    window.localStorage.setItem(
      `${STORAGE_PLANTA_PREFIX}${desde}_${hasta}`,
      JSON.stringify(input)
    )
  } catch {
    /* ignore quota */
  }
  return normalizarPlantaSemanal({
    fuente: 'manual',
    detalleFuente: 'Ingreso manual (en este equipo)',
    contestadas: input.contestadas,
    noContestadas: input.noContestadas,
    totalLlamadas: input.contestadas + input.noContestadas,
    duracionPromedioSeg: input.duracionPromedioSeg,
    totalOperacionHoras: input.totalOperacionHoras,
    nivelServicioPct: input.nivelServicioPct,
  })
}

export function limpiarPlantaManualLocal(desde: string, hasta: string): void {
  try {
    window.localStorage.removeItem(`${STORAGE_PLANTA_PREFIX}${desde}_${hasta}`)
  } catch {
    /* ignore */
  }
}

/**
 * Planta Telefónica del período: Sheet vía GAS y, si no hay, snapshots.
 * No lanza: devuelve el aviso para mostrarlo.
 */
export async function fetchPlantaInformeSemanalCc(opts: {
  desde: string
  hasta: string
}): Promise<{ plantaAuto: DatosPlantaSemanalCc; plantaAviso?: string }> {
  const gasRes = await fetchPlantaDesdeGas(opts.desde, opts.hasta)
  if (gasRes.planta) return { plantaAuto: gasRes.planta, plantaAviso: gasRes.aviso }
  const snapPlanta = await fetchPlantaDesdeSnapshots(fechasEntre(opts.desde, opts.hasta))
  if (snapPlanta) return { plantaAuto: snapPlanta, plantaAviso: gasRes.aviso }
  return { plantaAuto: plantaVacia('sin_datos', gasRes.aviso), plantaAviso: gasRes.aviso }
}

export async function fetchBaseInformeSemanalCc(opts: {
  desde: string
  hasta: string
  /**
   * true: no espera a la planta (el GAS puede tardar). Devuelve el informe sin ella y
   * `plantaPendiente`; quien llama la consulta con fetchPlantaInformeSemanalCc.
   */
  plantaDiferida?: boolean
}): Promise<BaseInformeSemanalCc> {
  const fechas = fechasEntre(opts.desde, opts.hasta)
  const [
    filasCaptura,
    pausas,
    comentarios,
    checklistsPiso,
    huddlesPiso,
    flashesPiso,
    planta,
    revisionesQuejas,
  ] = await Promise.all([
    fetchFilasCapturaRango(fechas),
    fetchPausasRangoEquipoCc(fechas),
    listarIncidentesCc({ desde: opts.desde, hasta: opts.hasta, max: 150 }).catch(
      () => [] as IncidenteCc[]
    ),
    listarChecklistTurnoCc({ desde: opts.desde, hasta: opts.hasta, max: 100 }).catch(
      () => [] as ChecklistTurnoCc[]
    ),
    listarHuddleCc({ desde: opts.desde, hasta: opts.hasta, max: 80 }).catch(
      () => [] as HuddleCc[]
    ),
    listarFlashTurnoCc({ desde: opts.desde, hasta: opts.hasta, max: 100 }).catch(
      () => [] as FlashTurnoCc[]
    ),
    opts.plantaDiferida
      ? Promise.resolve(null)
      : fetchPlantaInformeSemanalCc({ desde: opts.desde, hasta: opts.hasta }),
    // Sin permiso o sin reglas desplegadas: el informe sigue y no muestra estados de revisión.
    listarRevisionesQuejasRango(opts.desde, opts.hasta).catch(() => null),
  ])

  return {
    desde: opts.desde,
    hasta: opts.hasta,
    fechas,
    filasCaptura,
    pausas,
    comentarios,
    checklistsPiso,
    huddlesPiso,
    flashesPiso,
    revisionesQuejas,
    plantaAuto: planta ? planta.plantaAuto : plantaVacia('sin_datos'),
    plantaAviso: planta?.plantaAviso,
    plantaPendiente: planta ? false : true,
  }
}

/** Quejas (con revisión de calidad) de un rango de fechas: lo usa la pestaña «Quejas (revisión)». */
export async function fetchQuejasRevisionRangoCc(desde: string, hasta: string) {
  const [filas, revisiones] = await Promise.all([
    fetchFilasCapturaRango(fechasEntre(desde, hasta)),
    listarRevisionesQuejasRango(desde, hasta),
  ])
  return resumirQuejasInformeSemanalCc(filas, revisiones)
}
