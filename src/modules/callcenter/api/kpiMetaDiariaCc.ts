/**
 * Lectura y cierre de la meta KPI diaria registrada (`ccKpiMetaDiaria`). Ver lib/kpiMetaDiariaCc.ts.
 */
import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  where,
  writeBatch,
} from 'firebase/firestore'
import { getSiacFirestore } from '@/core'
import { fechaSvHoy } from './llamadasDiaCc'
import { fetchMetaKpiColaboradorCc } from './metaKpiDiaCc'
import { fetchGestionesRangoConDiasCc } from './gestionesDiaCc'
import { fetchLlamadasRangoEquipoCc } from './llamadasDiaCc'
import { fetchPausasRangoEquipoCc } from './pausasCc'
import {
  leerKpiRecalculoAplicadoCc,
  listarHistorialKpiRecalculoCc,
  leerKpiRecalculoCorreosAplicadoCc,
  listarHistorialKpiRecalculoCorreosCc,
} from './kpiRecalculoAplicadoCc'
import { loadSiacOperativo } from '@/modules/mantenimiento/api/siacOperativo'
import {
  JORNADA_MIN_DIA_CC,
  metaAjustadaPorPausasCc,
  minutosNoLineaPorAgenteCc,
} from '../lib/kpiPlantaRealCc'
import {
  COL_KPI_META_DIARIA,
  VERSION_KPI_META_DIARIA,
  cerradoTardeCc,
  idAgenteMetaCc,
  idDiaMetaCc,
  listarFechasYmdCc,
  recalculoVigenteAlCierreCc,
  recalculoCorreosVigenteAlCierreCc,
  sumarDiasYmdCc,
  type AgenteCierreDiaCc,
  type AgenteMetaCerradaCc,
  type DiaMetaCerradaCc,
  type OrigenCierreKpiMetaCc,
} from '../lib/kpiMetaDiariaCc'

function db() {
  return getSiacFirestore()
}

const num = (v: unknown, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : d)

function mapDia(x: Record<string, unknown>): DiaMetaCerradaCc {
  const agentes = Array.isArray(x.agentes) ? (x.agentes as Record<string, unknown>[]) : []
  return {
    ...(x as unknown as DiaMetaCerradaCc),
    tipo: 'dia',
    fechaSv: String(x.fechaSv || ''),
    metaDia: num(x.metaDia),
    metaCorreosDia: num(x.metaCorreosDia),
    agentes: agentes.map((a) => ({
      email: String(a.email || '').toLowerCase(),
      nombre: String(a.nombre || ''),
      gestiones: num(a.gestiones),
      minutosNoLinea: num(a.minutosNoLinea),
      metaAjustadaDia: num(a.metaAjustadaDia),
    })),
    origen: x.origen === 'trigger_gas' ? 'trigger_gas' : 'respaldo_acceso',
    cerradoTarde: x.cerradoTarde === true,
    cerradoEn: String(x.cerradoEn || ''),
    cerradoPor: String(x.cerradoPor || ''),
  }
}

function mapAgente(id: string, x: Record<string, unknown>): AgenteMetaCerradaCc {
  return {
    tipo: 'agente',
    version: num(x.version, 1),
    fechaSv: String(x.fechaSv || id.slice(0, 10)),
    email: String(x.email || '').toLowerCase(),
    nombre: String(x.nombre || ''),
    gestiones: num(x.gestiones),
    minutosNoLinea: num(x.minutosNoLinea),
    metaDia: num(x.metaDia),
    metaAjustadaDia: num(x.metaAjustadaDia),
    origen: x.origen === 'trigger_gas' ? 'trigger_gas' : 'respaldo_acceso',
    cerradoTarde: x.cerradoTarde === true,
    cerradoEn: String(x.cerradoEn || ''),
    cerradoPor: String(x.cerradoPor || ''),
  }
}

export type MetasCerradasRangoCc = {
  dias: Map<string, DiaMetaCerradaCc>
  agentes: Map<string, AgenteMetaCerradaCc>
}

/** Registros de cierre de los días [desde, hasta] (1 consulta por días + 1 por colaboradores). */
export async function leerMetasCerradasRangoCc(desde: string, hasta: string): Promise<MetasCerradasRangoCc> {
  const dias = new Map<string, DiaMetaCerradaCc>()
  const agentes = new Map<string, AgenteMetaCerradaCc>()
  if (!/^\d{4}-\d{2}-\d{2}$/.test(desde) || !/^\d{4}-\d{2}-\d{2}$/.test(hasta) || desde > hasta) {
    return { dias, agentes }
  }
  const col = collection(db(), COL_KPI_META_DIARIA)
  const sd = await getDocs(query(col, where('fechaSv', '>=', desde), where('fechaSv', '<=', hasta)))
  for (const d of sd.docs) {
    const raw = d.data() as Record<string, unknown>
    if (raw.tipo === 'agente') {
      agentes.set(d.id, mapAgente(d.id, raw))
      continue
    }
    if (raw.tipo !== 'dia') continue
    const x = mapDia(d.data() as Record<string, unknown>)
    if (x.fechaSv) dias.set(x.fechaSv, x)
  }
  return { dias, agentes }
}

/**
 * Calcula la meta que regía el día `fechaSv` con los valores de fin de ese día: configuración y ventana
 * evaluadas con «hoy» = ese día, y el recálculo aplicado que estaba vigente al terminar ese día.
 */
export async function calcularCierreDiaCc(
  fechaSv: string,
  opts: { origen: OrigenCierreKpiMetaCc; cerradoPor: string; ahoraIso?: string }
): Promise<{ dia: DiaMetaCerradaCc; agentes: AgenteMetaCerradaCc[] }> {
  const [cfg, actual, historial] = await Promise.all([
    loadSiacOperativo().catch(() => null),
    leerKpiRecalculoAplicadoCc().catch(() => null),
    listarHistorialKpiRecalculoCc(500).catch(() => []),
  ])
  const vigente = recalculoVigenteAlCierreCc(historial, actual, fechaSv)
  const [actualCorreos, historialCorreos] = await Promise.all([
    leerKpiRecalculoCorreosAplicadoCc().catch(() => null),
    listarHistorialKpiRecalculoCorreosCc(500).catch(() => []),
  ])
  const vigenteCorreos = recalculoCorreosVigenteAlCierreCc(historialCorreos, actualCorreos, fechaSv)
  const modo = cfg?.kpiUmbralesCc?.gestionesDiaModo || 'AUTO_HIBRIDO_MES'
  const meta = await fetchMetaKpiColaboradorCc({
    hoy: fechaSv,
    forceRefresh: true,
    aplicadoOverride: vigente
      ? {
          colaboradoresEvaluados: vigente.colaboradoresEvaluados,
          pisoGestionesDia: vigente.pisoGestionesDia,
          cicloDesde: vigente.cicloDesde,
          cicloHasta: vigente.cicloHasta,
          aplicadoPorEmail: '',
          aplicadoEn: vigente.aplicadoEn,
        }
      : null,
    aplicadoCorreosOverride: vigenteCorreos
      ? { ...vigenteCorreos, aplicadoPorEmail: '' }
      : null,
  })

  const [gestPack, llamadas, pausas] = await Promise.all([
    fetchGestionesRangoConDiasCc(fechaSv, fechaSv, [fechaSv]),
    fetchLlamadasRangoEquipoCc([fechaSv]).catch(() => []),
    fetchPausasRangoEquipoCc([fechaSv]).catch(() => []),
  ])
  const diaGest = gestPack.porFecha[fechaSv]
  const nombres = new Map<string, string>()
  const gestiones = new Map<string, number>()
  for (const a of Object.values(diaGest?.porAgente || {})) {
    const em = a.email.trim().toLowerCase()
    if (!em) continue
    nombres.set(em, a.nombre || em)
    gestiones.set(em, a.count)
  }
  for (const l of llamadas) {
    const em = (l.agenteEmail || '').trim().toLowerCase()
    if (em && !nombres.has(em)) nombres.set(em, em)
  }
  const finDiaMs = Date.parse(sumarDiasYmdCc(fechaSv, 1) + 'T06:00:00.000Z') - 1
  const minutos = minutosNoLineaPorAgenteCc(pausas, { nowMs: finDiaMs })
  for (const em of Object.keys(minutos)) if (!nombres.has(em)) nombres.set(em, em)

  const cerradoEn = opts.ahoraIso || new Date().toISOString()
  const cerradoTarde = cerradoTardeCc(fechaSv, cerradoEn)
  const agentesLista: AgenteCierreDiaCc[] = [...nombres.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([em, nombre]) => {
      const m = minutos[em] || 0
      const aj = metaAjustadaPorPausasCc({
        metaDiaria: meta.metaPorAgenteDia,
        dias: 1,
        minutosNoLinea: m,
        jornadaMin: JORNADA_MIN_DIA_CC,
      })
      return {
        email: em,
        nombre,
        gestiones: gestiones.get(em) || 0,
        minutosNoLinea: aj.minutosNoLinea,
        metaAjustadaDia: aj.metaAjustadaPeriodo,
      }
    })

  const dia: DiaMetaCerradaCc = {
    tipo: 'dia',
    version: VERSION_KPI_META_DIARIA,
    fechaSv,
    metaDia: meta.metaPorAgenteDia,
    metaCorreosDia: meta.correos?.metaPorAgenteDia ?? 0,
    insumos: {
      modo,
      etiquetaModo: meta.etiquetaModo,
      ventanaDesde: meta.rangoDesde,
      ventanaHasta: meta.rangoHasta,
      faseVentana: meta.faseVentana,
      descripcionVentana: meta.descripcionVentana,
      totalRecibidas: meta.totalRecibidas,
      fuente: meta.fuente,
      dias: meta.dias,
      agentesActivos: meta.agentesActivos,
      colaboradoresEvaluados: meta.divisorConfigurado ? meta.agentesActivos : null,
      pisoGestionesDia: meta.pisoGestionesDia ?? null,
      metaPorDemanda: meta.metaPorDemanda ?? meta.metaPorAgenteDia,
      pisoAplicado: meta.pisoAplicado ?? false,
      manualUmbral: cfg?.kpiUmbralesCc?.gestionesDiaMin ?? 8,
      fallbackUsado: meta.fallbackUsado,
      aplicadoRecalculo: vigente,
      correos: {
        metaPorAgenteDia: meta.correos?.metaPorAgenteDia ?? 0,
        fuente: meta.correos?.fuente ?? 'Sin datos',
        totalRecibidas: meta.correos?.totalRecibidas ?? 0,
      },
      soloDiasHabiles: true,
      jornadaMin: JORNADA_MIN_DIA_CC,
    },
    agentes: agentesLista,
    origen: opts.origen,
    cerradoTarde,
    cerradoEn,
    cerradoPor: opts.cerradoPor.trim().toLowerCase(),
  }
  const agentes: AgenteMetaCerradaCc[] = agentesLista.map((a) => ({
    ...a,
    tipo: 'agente',
    version: VERSION_KPI_META_DIARIA,
    fechaSv,
    metaDia: meta.metaPorAgenteDia,
    origen: opts.origen,
    cerradoTarde,
    cerradoEn,
    cerradoPor: dia.cerradoPor,
  }))
  return { dia, agentes }
}

export type ResultadoCierreCc = 'cerrado' | 'ya_cerrado' | 'no_es_dia_pasado' | 'error'

/**
 * Cierra un día pasado si aún no está cerrado. Solo crea (nunca sobrescribe): el doc del día y los de
 * colaboradores van en un mismo lote; si otro cierre ganó la carrera, las reglas rechazan el lote.
 */
export async function cerrarDiaMetaCc(
  fechaSv: string,
  opts: { cerradoPor: string; hoy?: string }
): Promise<ResultadoCierreCc> {
  const hoy = opts.hoy || fechaSvHoy()
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fechaSv) || fechaSv >= hoy) return 'no_es_dia_pasado'
  const ref = doc(db(), COL_KPI_META_DIARIA, idDiaMetaCc(fechaSv))
  const prev = await getDoc(ref)
  if (prev.exists()) return 'ya_cerrado'
  const { dia, agentes } = await calcularCierreDiaCc(fechaSv, {
    origen: 'respaldo_acceso',
    cerradoPor: opts.cerradoPor,
  })
  const batch = writeBatch(db())
  batch.set(ref, dia)
  for (const a of agentes.slice(0, 400)) {
    batch.set(doc(db(), COL_KPI_META_DIARIA, idAgenteMetaCc(fechaSv, a.email)), a)
  }
  try {
    await batch.commit()
    return 'cerrado'
  } catch (e) {
    const otra = await getDoc(ref).catch(() => null)
    if (otra?.exists()) return 'ya_cerrado'
    throw e
  }
}

/**
 * Respaldo: cierra los días pasados del rango (hasta `maxDias` hacia atrás desde ayer) que sigan sin cierre.
 * Devuelve cuántos cerró.
 */
export async function cerrarDiasPendientesMetaCc(opts: {
  desde: string
  hasta: string
  cerradoPor: string
  hoy?: string
  maxDias?: number
}): Promise<{ cerrados: string[]; errores: string[] }> {
  const hoy = opts.hoy || fechaSvHoy()
  const ayer = sumarDiasYmdCc(hoy, -1)
  const limite = sumarDiasYmdCc(hoy, -(opts.maxDias ?? 62))
  const desde = opts.desde < limite ? limite : opts.desde
  const hasta = opts.hasta > ayer ? ayer : opts.hasta
  const cerrados: string[] = []
  const errores: string[] = []
  if (desde > hasta) return { cerrados, errores }
  const existentes = await leerMetasCerradasRangoCc(desde, hasta)
  for (const f of listarFechasYmdCc(desde, hasta)) {
    if (existentes.dias.has(f)) continue
    try {
      const r = await cerrarDiaMetaCc(f, { cerradoPor: opts.cerradoPor, hoy })
      if (r === 'cerrado') cerrados.push(f)
    } catch {
      errores.push(f)
    }
  }
  return { cerrados, errores }
}
