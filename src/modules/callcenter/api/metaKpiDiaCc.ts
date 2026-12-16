import { cicloVigenteRecalculoAplicadoCc } from '../lib/kpiRecalculoAplicadoCc'
import { leerKpiRecalculoAplicadoCc, leerKpiRecalculoCorreosAplicadoCc } from './kpiRecalculoAplicadoCc'
import type { KpiRecalculoAplicadoCc, KpiRecalculoCorreosAplicadoCc } from '../lib/kpiRecalculoAplicadoCc'
import { listarSnapshotsDesempenoDiaCc, type DesempenoSnapshotCc } from './desempenoSnapshotsCc'
import { listarResumenPlantaDiasCc } from './desempenoCapturasCc'
import {
  demandaMixtaPorDiaCc,
  ultimaPlantaDelDiaCc,
  type DemandaMixtaCc,
  type PlantaDiaCc,
} from '../lib/kpiPlantaRealCc'
import { fetchBuzonRangoCc } from './buzonDiaCc'
import { fetchGestionesRangoCc } from './gestionesDiaCc'
import {
  fechaSvHoy,
  fetchLlamadasRangoEquipoCc,
} from './llamadasDiaCc'
import type { GestionesDiaCc } from '../lib/gestionesDiaCc'
import { totalRecibidosBuzonVentanaCc } from '../lib/buzonDiaCc'
import {
  calcularMetaDiariaCorreosCc,
  calcularMetaDiariaLlamadasCc,
  diasEfectivosPeriodoCc,
  resolverVentanaMetaKpiCc,
  type FaseVentanaMetaKpiCc,
  type ModoMetaDiariaCc,
  type ResultadoMetaDiariaCc,
  type ResultadoMetaDiariaCorreosCc,
} from '../lib/kpiSemanalCc'
import { loadSiacOperativo } from '@/modules/mantenimiento/api/siacOperativo'
import { fechasEntre } from '@/modules/supervision/api/productividad'

export type MetaKpiColaboradorLiveCc = ResultadoMetaDiariaCc & {
  etiquetaModo: string
  rangoDesde: string
  rangoHasta: string
  faseVentana: FaseVentanaMetaKpiCc
  fallbackUsado: boolean
  descripcionVentana: string
  correos: ResultadoMetaDiariaCorreosCc
}

/**
 * Ventana propia de la meta de correos cuando hay un recálculo de correos aplicado: igual que el de
 * llamadas, el ciclo elegido al aplicar vale hasta el siguiente jueves y luego avanza solo al último
 * ciclo Jue–Mié cerrado. null = usar la misma ventana que las llamadas (comportamiento actual).
 */
function ventanaCorreosRecalculoCc(
  aplicado: KpiRecalculoCorreosAplicadoCc | null,
  hoy: string,
  modo: ModoMetaDiariaCc,
  opts?: { rangoDesde?: string }
): { desde: string; hasta: string } | null {
  if (!aplicado || modo !== 'AUTO_HIBRIDO_MES' || opts?.rangoDesde) return null
  const c = cicloVigenteRecalculoAplicadoCc(aplicado, hoy)
  return c ? { desde: c.desde, hasta: c.hasta } : null
}

const CACHE_TTL_MS = 5 * 60 * 1000
const cache = new Map<string, { at: number; res: MetaKpiColaboradorLiveCc }>()
const hoyDemandaCache = new Map<
  string,
  {
    at: number
    totalLlamadasPlanta: number
    totalLlamadasSiac: number
    agentesLlamadas: string[]
    fuenteDemanda: DemandaMixtaCc['fuente']
  }
>()

function pickUltimoSnap(snaps: DesempenoSnapshotCc[]): DesempenoSnapshotCc | null {
  if (!snaps.length) return null
  return [...snaps].sort((a, b) => b.slot.localeCompare(a.slot))[0] ?? null
}

/**
 * Demanda de llamadas por día: último acumulado de planta (resumen 15 min o corte fijo)
 * y, si ese día no hay planta, llamadas registradas en SIAC.
 */
async function demandaLlamadasRangoCc(
  fechas: string[],
  llamadas: ReadonlyArray<{ fecha: string }>
): Promise<DemandaMixtaCc> {
  const [snapsPorFecha, resumen] = await Promise.all([
    Promise.all(fechas.map((f) => listarSnapshotsDesempenoDiaCc(f).catch(() => []))),
    listarResumenPlantaDiasCc(fechas).catch(() => ({}) as Record<string, PlantaDiaCc | null>),
  ])
  const plantaPorDia: Record<string, PlantaDiaCc | null> = {}
  fechas.forEach((f, i) => {
    const u = pickUltimoSnap(snapsPorFecha[i] || [])
    plantaPorDia[f] = ultimaPlantaDelDiaCc(f, [
      resumen[f] || null,
      u ? { hora: u.slotLabel, metricas: u.metricas } : null,
    ])
  })
  const siacPorDia: Record<string, number> = {}
  for (const l of llamadas) siacPorDia[l.fecha] = (siacPorDia[l.fecha] || 0) + 1
  return demandaMixtaPorDiaCc(fechas, plantaPorDia, siacPorDia)
}

function etiquetaDeModo(
  modo: ModoMetaDiariaCc,
  fase?: FaseVentanaMetaKpiCc
): string {
  if (modo === 'AUTO_HIBRIDO_MES') {
    return fase === 'ULTIMA_SEMANA_MES_ANTERIOR'
      ? 'Automático · Último corte Jue–Mié cerrado'
      : 'Automático · Mes actual desde día 1'
  }
  if (modo === 'AUTO_MES_ACTUAL') return 'Automático · mes actual'
  if (modo === 'AUTO_MES_ANTERIOR') return 'Automático · mes anterior'
  if (modo === 'MANUAL') return 'Manual (Mantenimiento)'
  return 'Automático · demanda del día/rango'
}

function agentesDesdeGestiones(gest: GestionesDiaCc, into: Set<string>): void {
  for (const a of Object.values(gest.porAgente)) {
    if (a.count > 0 && a.email) into.add(a.email.trim().toLowerCase())
  }
}

/**
 * Resuelve el valor de KPI diario exigido al colaborador según la configuración
 * vigente en Mantenimiento → Operativo (con caché corta de 5 min para evitar
 * múltiples lecturas de rango mensual). Incluye la meta de correos análoga
 * (buzón institucional o gestiones canal correo / agentes activos).
 */
export async function fetchMetaKpiColaboradorCc(opts?: {
  hoy?: string
  rangoDesde?: string
  rangoHasta?: string
  gestionesHoy?: GestionesDiaCc
  forceRefresh?: boolean
  /**
   * Cierre de día: recálculo aplicado vigente al terminar ese día (en vez del vigente hoy).
   * `undefined` = leer el vigente; `null` = ninguno estaba aplicado.
   */
  aplicadoOverride?: KpiRecalculoAplicadoCc | null
  /**
   * Cierre de día: recálculo de la meta de correos vigente al terminar ese día.
   * `undefined` = leer el vigente; `null` = ninguno estaba aplicado (automático).
   */
  aplicadoCorreosOverride?: KpiRecalculoCorreosAplicadoCc | null
}): Promise<MetaKpiColaboradorLiveCc> {
  const hoy = opts?.hoy || fechaSvHoy()
  const usaOverride = opts !== undefined && 'aplicadoOverride' in opts
  const usaOverrideCorreos = opts !== undefined && 'aplicadoCorreosOverride' in opts
  const [cfg, aplicadoRecalculo, aplicadoCorreos] = await Promise.all([
    loadSiacOperativo().catch(() => null),
    usaOverride ? Promise.resolve(opts?.aplicadoOverride ?? null) : leerKpiRecalculoAplicadoCc().catch(() => null),
    usaOverrideCorreos
      ? Promise.resolve(opts?.aplicadoCorreosOverride ?? null)
      : leerKpiRecalculoCorreosAplicadoCc().catch(() => null),
  ])
  // Meta de correos: divisor/piso aplicados por la jefatura (vacío = agentes activos, sin piso).
  const corrColab = aplicadoCorreos?.colaboradoresEvaluadosCorreos ?? null
  const corrPiso = aplicadoCorreos?.pisoCorreosDia ?? null
  // El recálculo aplicado por la jefatura (divisor y piso) tiene prioridad sobre Mantenimiento → Operativo.
  const umbralesBase = cfg?.kpiUmbralesCc
  const umbrales = aplicadoRecalculo
    ? {
        ...(umbralesBase ?? {}),
        colaboradoresEvaluados: aplicadoRecalculo.colaboradoresEvaluados,
        pisoGestionesDia: aplicadoRecalculo.pisoGestionesDia,
      }
    : umbralesBase
  const modo: ModoMetaDiariaCc = umbrales?.gestionesDiaModo || 'AUTO_HIBRIDO_MES'
  const manualUmbral = umbrales?.gestionesDiaMin ?? 8

  // Ciclo elegido al aplicar: vale hasta el siguiente jueves; después avanza solo al último ciclo cerrado.
  const cicloVigente = cicloVigenteRecalculoAplicadoCc(aplicadoRecalculo, hoy)
  const cicloAplicado = cicloVigente && modo === 'AUTO_HIBRIDO_MES' && !opts?.rangoDesde ? cicloVigente : null
  const ventana = resolverVentanaMetaKpiCc(hoy, {
    modo,
    rangoDesde: cicloAplicado?.desde ?? opts?.rangoDesde,
    rangoHasta: cicloAplicado?.hasta ?? opts?.rangoHasta,
  })
  const etiquetaModo = etiquetaDeModo(modo, ventana.fase)

  if (modo === 'MANUAL') {
    const resLlamadas = calcularMetaDiariaLlamadasCc({
      modo: 'MANUAL',
      manualUmbral,
      totalLlamadasPlanta: 0,
      totalLlamadasSiac: 0,
      totalGestiones: 0,
      dias: 1,
      agentesActivos: 1,
      colaboradoresEvaluados: umbrales?.colaboradoresEvaluados,
    })
    const targetRange = { desde: ventana.desde, hasta: ventana.hasta }
    const fechas = fechasEntre(targetRange.desde, targetRange.hasta)
    const [gestFetched, buzones] = await Promise.all([
      fetchGestionesRangoCc(targetRange.desde, targetRange.hasta, fechas).catch(() => null),
      fetchBuzonRangoCc(fechas).catch(() => []),
    ])
    const agentesSet = new Set<string>()
    if (gestFetched) agentesDesdeGestiones(gestFetched, agentesSet)
    const { diasEfectivos } = diasEfectivosPeriodoCc(fechas, true)
    const correos = calcularMetaDiariaCorreosCc({
      modo,
      totalCorreosBuzon: totalRecibidosBuzonVentanaCc(buzones),
      totalGestionesCorreo: gestFetched?.correos || 0,
      dias: diasEfectivos,
      agentesActivos: Math.max(1, agentesSet.size),
      colaboradoresEvaluados: corrColab,
      pisoCorreosDia: corrPiso,
    })
    return {
      ...resLlamadas,
      etiquetaModo,
      rangoDesde: hoy,
      rangoHasta: hoy,
      faseVentana: ventana.fase,
      fallbackUsado: false,
      descripcionVentana: ventana.descripcion,
      correos,
    }
  }

  const targetRange = { desde: ventana.desde, hasta: ventana.hasta }
  const ventanaCorreos = ventanaCorreosRecalculoCc(aplicadoCorreos, hoy, modo, opts)

  const cacheKey = `${modo}_${ventana.fase}_${targetRange.desde}_${targetRange.hasta}_c${corrColab ?? 'a'}_${corrPiso ?? 0}_${ventanaCorreos ? ventanaCorreos.desde + '_' + ventanaCorreos.hasta : ''}`
  const hit = cache.get(cacheKey)
  const usarGestHoy =
    modo === 'AUTO_RANGO' &&
    targetRange.desde === hoy &&
    targetRange.hasta === hoy &&
    opts?.gestionesHoy

  if (!opts?.forceRefresh && !usaOverride && hit && Date.now() - hit.at < CACHE_TTL_MS && !usarGestHoy) {
    return hit.res
  }

  const fechas = fechasEntre(targetRange.desde, targetRange.hasta)
  let totalLlamadasPlanta = 0
  let totalLlamadasSiac = 0
  let fuenteDemanda: DemandaMixtaCc['fuente'] = null
  let gest: GestionesDiaCc
  const agentesSet = new Set<string>()
  let buzones: Awaited<ReturnType<typeof fetchBuzonRangoCc>> = []

  if (usarGestHoy && opts?.gestionesHoy) {
    gest = opts.gestionesHoy
    const hoyHit = hoyDemandaCache.get(hoy)
    if (!opts?.forceRefresh && hoyHit && Date.now() - hoyHit.at < CACHE_TTL_MS) {
      totalLlamadasPlanta = hoyHit.totalLlamadasPlanta
      totalLlamadasSiac = hoyHit.totalLlamadasSiac
      fuenteDemanda = hoyHit.fuenteDemanda
      for (const em of hoyHit.agentesLlamadas) agentesSet.add(em)
      buzones = await fetchBuzonRangoCc(fechas).catch(() => [])
    } else {
      const [llamadas, buzonFetched] = await Promise.all([
        fetchLlamadasRangoEquipoCc(fechas, 120).catch(() => []),
        fetchBuzonRangoCc(fechas).catch(() => []),
      ])
      buzones = buzonFetched
      const demanda = await demandaLlamadasRangoCc(fechas, llamadas)
      totalLlamadasPlanta = demanda.total
      fuenteDemanda = demanda.fuente
      totalLlamadasSiac = llamadas.length
      const agLl: string[] = []
      for (const l of llamadas) {
        const em = l.agenteEmail?.trim().toLowerCase()
        if (em) {
          agentesSet.add(em)
          agLl.push(em)
        }
      }
      hoyDemandaCache.set(hoy, {
        at: Date.now(),
        totalLlamadasPlanta,
        totalLlamadasSiac,
        agentesLlamadas: agLl,
        fuenteDemanda,
      })
    }
  } else {
    const [gestFetched, llamadas, buzonFetched] = await Promise.all([
      fetchGestionesRangoCc(targetRange.desde, targetRange.hasta, fechas),
      fetchLlamadasRangoEquipoCc(fechas, modo === 'AUTO_RANGO' ? 120 : 300).catch(
        () => []
      ),
      fetchBuzonRangoCc(fechas).catch(() => []),
    ])
    gest = gestFetched
    buzones = buzonFetched
    const demanda = await demandaLlamadasRangoCc(fechas, llamadas)
    totalLlamadasPlanta = demanda.total
    fuenteDemanda = demanda.fuente
    totalLlamadasSiac = llamadas.length
    for (const l of llamadas) {
      if (l.agenteEmail) agentesSet.add(l.agenteEmail.trim().toLowerCase())
    }
  }

  agentesDesdeGestiones(gest, agentesSet)

  // Ciclo propio del recálculo de correos (si la jefatura lo aplicó): la ventana de correos puede diferir.
  let correosInsumos: { buzon: number; gestCorreo: number; dias: number; agentes: number } | null = null
  if (ventanaCorreos && (ventanaCorreos.desde !== targetRange.desde || ventanaCorreos.hasta !== targetRange.hasta)) {
    const fC = fechasEntre(ventanaCorreos.desde, ventanaCorreos.hasta)
    const [gC, bC, llC] = await Promise.all([
      fetchGestionesRangoCc(ventanaCorreos.desde, ventanaCorreos.hasta, fC).catch(() => null),
      fetchBuzonRangoCc(fC).catch(() => []),
      fetchLlamadasRangoEquipoCc(fC, 300).catch(() => []),
    ])
    const agC = new Set<string>()
    for (const l of llC) if (l.agenteEmail) agC.add(l.agenteEmail.trim().toLowerCase())
    if (gC) agentesDesdeGestiones(gC, agC)
    correosInsumos = {
      buzon: totalRecibidosBuzonVentanaCc(bC),
      gestCorreo: gC?.correos || 0,
      dias: diasEfectivosPeriodoCc(fC, true).diasEfectivos,
      agentes: Math.max(1, agC.size),
    }
  }

  const { diasEfectivos } = diasEfectivosPeriodoCc(fechas, true)
  const agentesActivos = Math.max(1, agentesSet.size)
  const res = calcularMetaDiariaLlamadasCc({
    modo,
    manualUmbral,
    totalLlamadasPlanta,
    totalLlamadasSiac,
    fuenteDemanda,
    totalGestiones: gest.total,
    dias: diasEfectivos,
    agentesActivos,
    colaboradoresEvaluados: umbrales?.colaboradoresEvaluados,
    pisoGestionesDia: umbrales?.pisoGestionesDia,
  })
  const correos = calcularMetaDiariaCorreosCc({
    modo,
    totalCorreosBuzon: correosInsumos ? correosInsumos.buzon : totalRecibidosBuzonVentanaCc(buzones),
    totalGestionesCorreo: correosInsumos ? correosInsumos.gestCorreo : gest.correos || 0,
    dias: correosInsumos ? correosInsumos.dias : diasEfectivos,
    agentesActivos: correosInsumos ? correosInsumos.agentes : agentesActivos,
    colaboradoresEvaluados: corrColab,
    pisoCorreosDia: corrPiso,
  })

  // Si en arranque de jornada aún no hay llamadas ni gestiones, usar referencia manual para no exigir 0.
  const fallbackUsado = res.totalRecibidas === 0 && manualUmbral > 0 && !res.pisoAplicado
  const finalRes: MetaKpiColaboradorLiveCc = fallbackUsado
    ? {
        ...res,
        metaPorAgenteDia: manualUmbral,
        fuente: 'Manual',
        etiquetaModo: `${etiquetaModo} (base inicial)`,
        rangoDesde: targetRange.desde,
        rangoHasta: targetRange.hasta,
        faseVentana: ventana.fase,
        fallbackUsado: true,
        descripcionVentana: ventana.descripcion,
        correos,
      }
    : {
        ...res,
        etiquetaModo,
        rangoDesde: targetRange.desde,
        rangoHasta: targetRange.hasta,
        faseVentana: ventana.fase,
        fallbackUsado: false,
        descripcionVentana: ventana.descripcion,
        correos,
      }

  // Un cálculo histórico (cierre de día) no debe contaminar la caché de la meta vigente.
  if (!usaOverride) cache.set(cacheKey, { at: Date.now(), res: finalRes })
  return finalRes
}
