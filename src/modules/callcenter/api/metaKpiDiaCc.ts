import { listarSnapshotsDesempenoDiaCc, type DesempenoSnapshotCc } from './desempenoSnapshotsCc'
import { fetchGestionesRangoCc } from './gestionesDiaCc'
import {
  fechaSvHoy,
  fetchLlamadasRangoEquipoCc,
} from './llamadasDiaCc'
import type { GestionesDiaCc } from '../lib/gestionesDiaCc'
import {
  calcularMetaDiariaLlamadasCc,
  diasEfectivosPeriodoCc,
  resolverVentanaMetaKpiCc,
  type FaseVentanaMetaKpiCc,
  type ModoMetaDiariaCc,
  type ResultadoMetaDiariaCc,
} from '../lib/kpiSemanalCc'
import { loadSiacOperativo } from '@/modules/mantenimiento/api/siacOperativo'
import { fechasEntre } from '@/modules/supervision/api/productividad'

export type MetaKpiColaboradorLiveCc = ResultadoMetaDiariaCc & {
  etiquetaModo: string
  rangoDesde: string
  rangoHasta: string
  faseVentana: FaseVentanaMetaKpiCc
  fallbackUsado: boolean
}

const CACHE_TTL_MS = 5 * 60 * 1000
const cache = new Map<string, { at: number; res: MetaKpiColaboradorLiveCc }>()
const hoyDemandaCache = new Map<
  string,
  { at: number; totalLlamadasPlanta: number; totalLlamadasSiac: number; agentesLlamadas: string[] }
>()

function pickUltimoSnap(snaps: DesempenoSnapshotCc[]): DesempenoSnapshotCc | null {
  if (!snaps.length) return null
  return [...snaps].sort((a, b) => b.slot.localeCompare(a.slot))[0] ?? null
}

function etiquetaDeModo(
  modo: ModoMetaDiariaCc,
  fase?: FaseVentanaMetaKpiCc
): string {
  if (modo === 'AUTO_HIBRIDO_MES') {
    return fase === 'ULTIMA_SEMANA_MES_ANTERIOR'
      ? 'Automático · Últ. sem. Jue–Mié mes ant. (días 1–5)'
      : 'Automático · Mes actual desde día 1'
  }
  if (modo === 'AUTO_MES_ACTUAL') return 'Automático · mes actual'
  if (modo === 'AUTO_MES_ANTERIOR') return 'Automático · mes anterior'
  if (modo === 'MANUAL') return 'Manual (Mantenimiento)'
  return 'Automático · demanda del día/rango'
}

/**
 * Resuelve el valor de KPI diario exigido al colaborador según la configuración
 * vigente en Mantenimiento → Operativo (con caché corta de 5 min para evitar
 * múltiples lecturas de rango mensual).
 */
export async function fetchMetaKpiColaboradorCc(opts?: {
  hoy?: string
  rangoDesde?: string
  rangoHasta?: string
  gestionesHoy?: GestionesDiaCc
  forceRefresh?: boolean
}): Promise<MetaKpiColaboradorLiveCc> {
  const hoy = opts?.hoy || fechaSvHoy()
  const cfg = await loadSiacOperativo().catch(() => null)
  const umbrales = cfg?.kpiUmbralesCc
  const modo: ModoMetaDiariaCc = umbrales?.gestionesDiaModo || 'AUTO_HIBRIDO_MES'
  const manualUmbral = umbrales?.gestionesDiaMin ?? 8

  const ventana = resolverVentanaMetaKpiCc(hoy, {
    modo,
    rangoDesde: opts?.rangoDesde,
    rangoHasta: opts?.rangoHasta,
  })

  if (modo === 'MANUAL') {
    const res = calcularMetaDiariaLlamadasCc({
      modo: 'MANUAL',
      manualUmbral,
      totalLlamadasPlanta: 0,
      totalLlamadasSiac: 0,
      totalGestiones: 0,
      dias: 1,
      agentesActivos: 1,
    })
    return {
      ...res,
      etiquetaModo: etiquetaDeModo(modo, ventana.fase),
      rangoDesde: hoy,
      rangoHasta: hoy,
      faseVentana: ventana.fase,
      fallbackUsado: false,
    }
  }

  const targetRange = { desde: ventana.desde, hasta: ventana.hasta }

  const cacheKey = `${modo}_${ventana.fase}_${targetRange.desde}_${targetRange.hasta}`
  const hit = cache.get(cacheKey)
  const usarGestHoy =
    modo === 'AUTO_RANGO' &&
    targetRange.desde === hoy &&
    targetRange.hasta === hoy &&
    opts?.gestionesHoy

  if (!opts?.forceRefresh && hit && Date.now() - hit.at < CACHE_TTL_MS && !usarGestHoy) {
    return hit.res
  }

  const fechas = fechasEntre(targetRange.desde, targetRange.hasta)
  let totalLlamadasPlanta = 0
  let totalLlamadasSiac = 0
  let gest: GestionesDiaCc
  const agentesSet = new Set<string>()

  if (usarGestHoy && opts?.gestionesHoy) {
    gest = opts.gestionesHoy
    const hoyHit = hoyDemandaCache.get(hoy)
    if (!opts?.forceRefresh && hoyHit && Date.now() - hoyHit.at < CACHE_TTL_MS) {
      totalLlamadasPlanta = hoyHit.totalLlamadasPlanta
      totalLlamadasSiac = hoyHit.totalLlamadasSiac
      for (const em of hoyHit.agentesLlamadas) agentesSet.add(em)
    } else {
      const [llamadas, snapsPorFecha] = await Promise.all([
        fetchLlamadasRangoEquipoCc(fechas, 120).catch(() => []),
        Promise.all(fechas.map((f) => listarSnapshotsDesempenoDiaCc(f).catch(() => []))),
      ])
      totalLlamadasPlanta = snapsPorFecha.reduce((acc, list) => {
        const u = pickUltimoSnap(list)
        return acc + (u ? Number(u.metricas.totalLlamadas) || 0 : 0)
      }, 0)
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
      })
    }
  } else {
    const [gestFetched, llamadas, snapsPorFecha] = await Promise.all([
      fetchGestionesRangoCc(targetRange.desde, targetRange.hasta, fechas),
      fetchLlamadasRangoEquipoCc(fechas, modo === 'AUTO_RANGO' ? 120 : 300).catch(
        () => []
      ),
      Promise.all(fechas.map((f) => listarSnapshotsDesempenoDiaCc(f).catch(() => []))),
    ])
    gest = gestFetched
    totalLlamadasPlanta = snapsPorFecha.reduce((acc, list) => {
      const u = pickUltimoSnap(list)
      return acc + (u ? Number(u.metricas.totalLlamadas) || 0 : 0)
    }, 0)
    totalLlamadasSiac = llamadas.length
    for (const l of llamadas) {
      if (l.agenteEmail) agentesSet.add(l.agenteEmail.trim().toLowerCase())
    }
  }

  for (const a of Object.values(gest.porAgente)) {
    if (a.count > 0 && a.email) agentesSet.add(a.email.trim().toLowerCase())
  }

  const { diasEfectivos } = diasEfectivosPeriodoCc(fechas, true)
  const res = calcularMetaDiariaLlamadasCc({
    modo,
    manualUmbral,
    totalLlamadasPlanta,
    totalLlamadasSiac,
    totalGestiones: gest.total,
    dias: diasEfectivos,
    agentesActivos: Math.max(1, agentesSet.size),
  })

  // Si en arranque de jornada aún no hay llamadas ni gestiones, usar referencia manual para no exigir 0.
  const fallbackUsado = res.totalRecibidas === 0 && manualUmbral > 0
  const finalRes: MetaKpiColaboradorLiveCc = fallbackUsado
    ? {
        ...res,
        metaPorAgenteDia: manualUmbral,
        fuente: 'Manual',
        etiquetaModo: `${etiquetaDeModo(modo, ventana.fase)} (base inicial)`,
        rangoDesde: targetRange.desde,
        rangoHasta: targetRange.hasta,
        faseVentana: ventana.fase,
        fallbackUsado: true,
      }
    : {
        ...res,
        etiquetaModo: etiquetaDeModo(modo, ventana.fase),
        rangoDesde: targetRange.desde,
        rangoHasta: targetRange.hasta,
        faseVentana: ventana.fase,
        fallbackUsado: false,
      }

  cache.set(cacheKey, { at: Date.now(), res: finalRes })
  return finalRes
}
