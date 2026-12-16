/**
 * Supervisión CC — KPI semanal vs umbrales (CC-PCD-KPI-001).
 * Reutiliza snapshots planta + gestiones + llamadas (sin scrapear iframe).
 * Muestra el acumulado desde el 1.º del mes (con cortes semanales Jueves→Miércoles)
 * y aplica la meta híbrida mensual:
 *  - Hasta que cierre el primer corte Jue–Mié del mes con ≥ 5 días calendario
 *    dentro del mes (del 1.º a ese miércoles): pondera el último corte Jue–Mié
 *    cerrado (puede incluir días del mes nuevo).
 *  - Desde el jueves siguiente a ese corte: pondera en tiempo real desde el 1.º del mes.
 */
import { useDirectorioNombresColaboradores } from '@/core/colaboradores/useDirectorioNombresColaboradores'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { fetchGestionesRangoConDiasCc } from '@/modules/callcenter/api/gestionesDiaCc'
import {
  listarSnapshotsDesempenoDiaCc,
  type DesempenoSnapshotCc,
} from '@/modules/callcenter/api/desempenoSnapshotsCc'
import {
  listarCapturasDesempenoRangoCc,
  listarResumenPlantaDiasCc,
} from '@/modules/callcenter/api/desempenoCapturasCc'
import { fetchPausasRangoEquipoCc } from '@/modules/callcenter/api/pausasCc'
import type { PausaRegistroCc } from '@/modules/callcenter/lib/pausasCc'
import type { MetricasDesempenoCc } from '@/modules/callcenter/lib/desempenoPlantaCc'
import {
  agentesEnPausaEnInstanteCc,
  demandaMixtaPorDiaCc,
  esMuestraBajaPlantaCc,
  esDiaHabilParaMetaCc,
  franjasPlantaCc,
  instanteBucketSvMs,
  JORNADA_MIN_DIA_CC,
  metaAjustadaPorPausasCc,
  minutosNoLineaPorAgenteCc,
  MUESTRA_MINIMA_PLANTA_CC,
  ultimaPlantaDelDiaCc,
  type CapturaPlantaCc,
  type DemandaMixtaCc,
  type MetaAjustadaCc,
  type PlantaDiaCc,
} from '@/modules/callcenter/lib/kpiPlantaRealCc'
import {
  fechaSvHoy,
  fetchLlamadasRangoEquipoCc,
  resumirLlamadasDia,
  type LlamadaDiaCc,
  type ResumenLlamadasDiaCc,
} from '@/modules/callcenter/api/llamadasDiaCc'
import {
  gestionesDiaVacio,
  rankingGestionesDia,
  type GestionesDiaCc,
} from '@/modules/callcenter/lib/gestionesDiaCc'
import {
  etiquetaDiaCorto,
  numeroSemanaIso,
  rangoSemanaJueMieActual,
  rangoSemanaJueMieCerrada,
} from '@/modules/callcenter/lib/informeSemanalCc'
import {
  calcularMetaDiariaLlamadasCc,
  COLABORADORES_EVALUADOS_DEFAULT,
  describirFormulaMetaKpiCc,
  diasEfectivosPeriodoCc,
  PISO_GESTIONES_DIA_DEFAULT,
  rangoMesActualSv,
  resolverVentanaMetaKpiCc,
  semanasJueMieEnRangoSv,
  type ModoMetaDiariaCc,
} from '@/modules/callcenter/lib/kpiSemanalCc'
import {
  loadSiacOperativo,
  SIAC_OPERATIVO_DEFAULTS,
  type SiacKpiUmbralesCc,
} from '@/modules/mantenimiento/api/siacOperativo'
import { fechasEntre } from '../api/productividad'
import { useAuth } from '@/core'
import { hasAnyRole } from '@/core/auth/roles'
import {
  aplicarKpiRecalculoCc,
  leerKpiRecalculoAplicadoCc,
  listarHistorialKpiRecalculoCc,
} from '@/modules/callcenter/api/kpiRecalculoAplicadoCc'
import {
  cicloKpiRecalculoCc,
  cicloVigenteRecalculoAplicadoCc,
  mismosValoresKpiRecalculoCc,
  type HistorialKpiRecalculoCc,
  type KpiRecalculoAplicadoCc,
} from '@/modules/callcenter/lib/kpiRecalculoAplicadoCc'
import { SeccionMetaCorreosKpiCc } from './SeccionMetaCorreosKpiCc'
import { useMetasCerradasKpiCc } from '@/modules/callcenter/hooks/useMetasCerradasKpiCc'
import {
  ETIQUETA_ESTADO_DIA_META_CC,
  etiquetaOrigenCierreCc,
  resumirAgentePeriodoMetaCc,
  resumirPeriodoMetaCc,
} from '@/modules/callcenter/lib/kpiMetaDiariaCc'
import { HistorialMetaDiariaKpiCc } from './HistorialMetaDiariaKpiCc'

const MAX_DIAS = 31

const red2 = (n: number) => Math.round(n * 100) / 100

type FilaAgente = {
  email: string
  nombre: string
  gestiones: number
  gestionesDiaProm: number
  llamadas: ResumenLlamadasDiaCc
  bajoUmbral: boolean
  /** Meta del período ajustada por pausas fuera de línea (capacitación, misión oficial, clínica). */
  meta: MetaAjustadaCc
  /** Días pasados del rango sin registro de cierre (se usó la meta vigente). */
  diasSinRegistro: number
}

type FilaPlanta = {
  fecha: string
  hora: string
  metricas: MetricasDesempenoCc
  alertas: string[]
  /** Total del día < MUESTRA_MINIMA_PLANTA_CC: no se evalúan alertas. */
  muestraBaja: boolean
}

type BenchmarkMes = {
  desde: string
  hasta: string
  totalLlamadasPlanta: number
  fuenteDemanda: DemandaMixtaCc['fuente']
  totalLlamadasSiac: number
  totalGestionesAll: number
  totalGestionesSinRes: number
  dias: number
  agentesAll: number
  agentesSinRes: number
}

function normalizarRango(desde: string, hasta: string, hoy: string): { desde: string; hasta: string } {
  let a = desde || hoy
  let b = hasta || hoy
  if (a > hoy) a = hoy
  if (b > hoy) b = hoy
  if (a > b) [a, b] = [b, a]
  const fechas = fechasEntre(a, b)
  if (fechas.length > MAX_DIAS) {
    a = fechas[fechas.length - MAX_DIAS]
  }
  return { desde: a, hasta: b }
}

function pickUltimoSnap(snaps: DesempenoSnapshotCc[]): DesempenoSnapshotCc | null {
  if (!snaps.length) return null
  return [...snaps].sort((a, b) => b.slot.localeCompare(a.slot))[0] ?? null
}

function evaluarPlanta(m: MetricasDesempenoCc, u: SiacKpiUmbralesCc): string[] {
  // Con muy pocas llamadas una sola llamada mueve TMO / NS / Acc: no se alerta («muestra baja»).
  if (esMuestraBajaPlantaCc(m)) return []
  const alertas: string[] = []
  if (m.tmoSeg > u.tmoSegMax) alertas.push(`TMO ${m.tmoSeg}s > ${u.tmoSegMax}`)
  if (m.nivelServicioPct < u.nivelServicioPctMin)
    alertas.push(`NS ${m.nivelServicioPct}% < ${u.nivelServicioPctMin}`)
  if (m.accesibilidadPct < u.accesibilidadPctMin)
    alertas.push(`Acc ${m.accesibilidadPct}% < ${u.accesibilidadPctMin}`)
  if (m.ocupacionPct > u.ocupacionPctMax)
    alertas.push(`Ocup ${m.ocupacionPct}% > ${u.ocupacionPctMax}`)
  return alertas
}

/** Planta del día: último acumulado entre resumen 15 min, último corte fijo y última captura. */
function plantaDelDia(
  fecha: string,
  snaps: DesempenoSnapshotCc[],
  resumen: PlantaDiaCc | null | undefined,
  capturasDia: CapturaPlantaCc[]
): PlantaDiaCc | null {
  const u = pickUltimoSnap(snaps)
  const c = capturasDia.length ? capturasDia[capturasDia.length - 1] : null
  return ultimaPlantaDelDiaCc(fecha, [
    resumen || null,
    u ? { hora: u.slotLabel, metricas: u.metricas } : null,
    c ? { hora: `${c.bucket.slice(0, 2)}:${c.bucket.slice(2, 4)}`, metricas: c.metricas } : null,
  ])
}

function contarPorFecha(rows: ReadonlyArray<{ fecha: string }>): Record<string, number> {
  const out: Record<string, number> = {}
  for (const r of rows) out[r.fecha] = (out[r.fecha] || 0) + 1
  return out
}

function csvEscape(v: string | number): string {
  const s = String(v)
  if (/[",\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`
  return s
}

export function PanelKpiSemanalCc() {
  const hoy = fechaSvHoy()
  const { nombreColaborador } = useDirectorioNombresColaboradores()
  const mesDefault = useMemo(() => rangoSemanaJueMieCerrada(hoy), [hoy])
  const [desde, setDesde] = useState(mesDefault.desde)
  const [hasta, setHasta] = useState(mesDefault.hasta)
  const [umbrales, setUmbrales] = useState<SiacKpiUmbralesCc>(
    SIAC_OPERATIVO_DEFAULTS.kpiUmbralesCc
  )
  const [modoMeta, setModoMeta] = useState<ModoMetaDiariaCc>('AUTO_HIBRIDO_MES')
  const [modoEditadoUsuario, setModoEditadoUsuario] = useState(false)
  const [soloDiasHabiles, setSoloDiasHabiles] = useState(true)
  const [excluirResiduales, setExcluirResiduales] = useState(false)
  const [ranking, setRanking] = useState<GestionesDiaCc>(() => gestionesDiaVacio(hoy))
  const [gestionesPorFecha, setGestionesPorFecha] = useState<Record<string, GestionesDiaCc>>({})
  const [llamadas, setLlamadas] = useState<LlamadaDiaCc[]>([])
  const [snapsPorDia, setSnapsPorDia] = useState<Record<string, DesempenoSnapshotCc[]>>({})
  const [capturasRango, setCapturasRango] = useState<CapturaPlantaCc[]>([])
  const [resumenPlantaDias, setResumenPlantaDias] = useState<Record<string, PlantaDiaCc | null>>({})
  const [pausasRango, setPausasRango] = useState<PausaRegistroCc[]>([])
  const [benchCache, setBenchCache] = useState<Record<string, BenchmarkMes>>({})
  const [benchBusy, setBenchBusy] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [rango, setRango] = useState(mesDefault)
  // «Colaboradores evaluados» y «Piso mínimo»: valores por defecto desde Mantenimiento → Operativo
  // (kpiUmbralesCc). Los campos del panel son un borrador; «Recalcular» los aplica solo en la sesión.
  const [colabBorrador, setColabBorrador] = useState(String(COLABORADORES_EVALUADOS_DEFAULT))
  const [pisoBorrador, setPisoBorrador] = useState(String(PISO_GESTIONES_DIA_DEFAULT))
  const [ajusteSesion, setAjusteSesion] = useState<{
    colaboradoresEvaluados: number
    pisoGestionesDia: number
  } | null>(null)
  const [recalcAviso, setRecalcAviso] = useState<string | null>(null)

  const ajusteSesionRef = useRef(false)
  ajusteSesionRef.current = ajusteSesion !== null

  const cargar = useCallback(
    async (override?: { desde: string; hasta: string }) => {
      const r = normalizarRango(override?.desde ?? desde, override?.hasta ?? hasta, hoy)
      setDesde(r.desde)
      setHasta(r.hasta)
      setBusy(true)
      setErr(null)
      try {
        const cfg = await loadSiacOperativo().catch(() => null)
        if (cfg) {
          setUmbrales(cfg.kpiUmbralesCc)
          if (!ajusteSesionRef.current) {
            setColabBorrador(
              String(cfg.kpiUmbralesCc.colaboradoresEvaluados ?? COLABORADORES_EVALUADOS_DEFAULT)
            )
            setPisoBorrador(
              String(cfg.kpiUmbralesCc.pisoGestionesDia ?? PISO_GESTIONES_DIA_DEFAULT)
            )
          }
          if (!modoEditadoUsuario && cfg.kpiUmbralesCc.gestionesDiaModo) {
            setModoMeta(cfg.kpiUmbralesCc.gestionesDiaModo)
          }
        }
        const fechas = fechasEntre(r.desde, r.hasta)
        const [gestPack, rows, snapsList, capturas, resumenDias, pausas] = await Promise.all([
          fetchGestionesRangoConDiasCc(r.desde, r.hasta, fechas),
          fetchLlamadasRangoEquipoCc(fechas),
          Promise.all(fechas.map((f) => listarSnapshotsDesempenoDiaCc(f).catch(() => []))),
          listarCapturasDesempenoRangoCc(r.desde, r.hasta).catch(() => [] as CapturaPlantaCc[]),
          listarResumenPlantaDiasCc(fechas).catch(() => ({}) as Record<string, PlantaDiaCc | null>),
          fetchPausasRangoEquipoCc(fechas).catch(() => [] as PausaRegistroCc[]),
        ])
        setCapturasRango(capturas)
        setResumenPlantaDias(resumenDias)
        setPausasRango(pausas)
        setRanking(gestPack.resumen)
        setGestionesPorFecha(gestPack.porFecha)
        setLlamadas(rows)
        const map: Record<string, DesempenoSnapshotCc[]> = {}
        fechas.forEach((f, i) => {
          map[f] = snapsList[i] || []
        })
        setSnapsPorDia(map)
        setRango(r)
      } catch (e) {
        setErr(e instanceof Error ? e.message : String(e))
      } finally {
        setBusy(false)
      }
    },
    [desde, hasta, hoy, modoEditadoUsuario]
  )

  useEffect(() => {
    void cargar()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Recálculo aplicado a los colaboradores (guardado por la jefatura). Tiene prioridad sobre Mantenimiento → Operativo.
  const auth = useAuth()
  const yoEmail = (auth.user?.email || auth.profile?.email || '').trim().toLowerCase()
  const puedeAplicar = hasAnyRole(auth.profile?.roles, ['ROOT', 'ADMIN', 'JEFE_CC'])
  const [aplicadoGuardado, setAplicadoGuardado] = useState<KpiRecalculoAplicadoCc | null>(null)
  const [historialAplicado, setHistorialAplicado] = useState<HistorialKpiRecalculoCc[]>([])
  const [confirmarAplicar, setConfirmarAplicar] = useState(false)
  const [aplicando, setAplicando] = useState(false)
  const [verHistorial, setVerHistorial] = useState(false)

  const cargarAplicado = useCallback(async () => {
    try {
      setAplicadoGuardado(await leerKpiRecalculoAplicadoCc())
    } catch {
      setAplicadoGuardado(null)
    }
  }, [])
  useEffect(() => {
    void cargarAplicado()
  }, [cargarAplicado])
  // Ciclo por defecto del panel: el ciclo elegido en la última aplicación mientras no llegue el siguiente
  // jueves; desde ese jueves, el último ciclo cerrado. Solo si el usuario no cambió las fechas.
  const rangoTocadoRef = useRef(false)
  useEffect(() => {
    if (rangoTocadoRef.current) return
    const c = cicloVigenteRecalculoAplicadoCc(aplicadoGuardado, hoy)
    if (!c || c.origen !== 'aplicado') return
    if (c.desde === desde && c.hasta === hasta) return
    setDesde(c.desde)
    setHasta(c.hasta)
    void cargar({ desde: c.desde, hasta: c.hasta })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aplicadoGuardado])

  // Los campos muestran los valores aplicados a los colaboradores si los hay (y no hay ajuste de sesión).
  useEffect(() => {
    if (!aplicadoGuardado || ajusteSesionRef.current) return
    setColabBorrador(String(aplicadoGuardado.colaboradoresEvaluados))
    setPisoBorrador(String(aplicadoGuardado.pisoGestionesDia))
  }, [aplicadoGuardado])

  const colaboradoresConfig =
    aplicadoGuardado?.colaboradoresEvaluados ?? umbrales.colaboradoresEvaluados ?? COLABORADORES_EVALUADOS_DEFAULT
  const pisoConfig = aplicadoGuardado?.pisoGestionesDia ?? umbrales.pisoGestionesDia ?? PISO_GESTIONES_DIA_DEFAULT
  const colaboradoresAplicados = ajusteSesion?.colaboradoresEvaluados ?? colaboradoresConfig
  const pisoAplicadoCfg = ajusteSesion?.pisoGestionesDia ?? pisoConfig

  const recalcularKpi = () => {
    const colab = Math.round(Number(colabBorrador))
    const piso = Number(pisoBorrador)
    if (!Number.isFinite(colab) || colab < 1) {
      setRecalcAviso('Ingresa un número de colaboradores evaluados mayor o igual a 1.')
      return
    }
    if (!Number.isFinite(piso) || piso < 0) {
      setRecalcAviso('Ingresa un piso mínimo mayor o igual a 0.')
      return
    }
    const pisoRed = Math.round(piso * 100) / 100
    setColabBorrador(String(colab))
    setPisoBorrador(String(pisoRed))
    setAjusteSesion({ colaboradoresEvaluados: colab, pisoGestionesDia: pisoRed })
    setRecalcAviso(
      `KPI recalculado: divisor ${colab} colaborador(es), piso ${pisoRed} gest./día (solo esta sesión).`
    )
  }

  // Ciclo Jue–Mié del recálculo: el rango consultado si es un ciclo; si no, el último cerrado.
  // Periodo que se guarda al aplicar: el rango consultado en pantalla (ciclo Jue–Mié o cualquier rango elegido).
  // Vale hasta el siguiente jueves; después el KPI avanza solo al último ciclo cerrado.
  const cicloRecalculo = useMemo(() => {
    const c = cicloKpiRecalculoCc(hoy, rango)
    if (rango.desde && rango.hasta && rango.desde <= rango.hasta && c.origen !== 'seleccionado') {
      return { desde: rango.desde, hasta: rango.hasta, origen: 'rango' as const }
    }
    return c as { desde: string; hasta: string; origen: 'seleccionado' | 'ultimo_cerrado' | 'rango' }
  }, [hoy, rango])
  const valoresAAplicar = {
    colaboradoresEvaluados: colaboradoresAplicados,
    pisoGestionesDia: pisoAplicadoCfg,
    cicloDesde: cicloRecalculo.desde,
    cicloHasta: cicloRecalculo.hasta,
  }
  const yaAplicado = mismosValoresKpiRecalculoCc(aplicadoGuardado, valoresAAplicar)

  const aplicarRecalculo = async () => {
    if (!puedeAplicar || !yoEmail || aplicando) return
    setAplicando(true)
    try {
      const r = await aplicarKpiRecalculoCc(valoresAAplicar, yoEmail)
      await cargarAplicado()
      setAjusteSesion(null)
      setConfirmarAplicar(false)
      setRecalcAviso(
        r.aplicado
          ? `Recálculo aplicado a los colaboradores: divisor ${valoresAAplicar.colaboradoresEvaluados}, piso ${valoresAAplicar.pisoGestionesDia} gest./día, ciclo ${valoresAAplicar.cicloDesde} a ${valoresAAplicar.cicloHasta}.`
          : 'Estos valores ya estaban aplicados; no se guardó nada nuevo.'
      )
    } catch (e) {
      setRecalcAviso(`No se pudo aplicar: ${e instanceof Error ? e.message : 'error'}`)
    } finally {
      setAplicando(false)
    }
  }

  const abrirHistorial = async () => {
    setVerHistorial((v) => !v)
    if (!verHistorial) {
      try {
        setHistorialAplicado(await listarHistorialKpiRecalculoCc(10))
      } catch {
        setHistorialAplicado([])
      }
    }
  }

  const restablecerAjuste = () => {
    setAjusteSesion(null)
    setColabBorrador(String(colaboradoresConfig))
    setPisoBorrador(String(pisoConfig))
    setRecalcAviso(null)
  }

  const ventanaResuelta = useMemo(
    () =>
      resolverVentanaMetaKpiCc(hoy, {
        modo: modoMeta,
        rangoDesde: rango.desde,
        rangoHasta: rango.hasta,
      }),
    [hoy, modoMeta, rango.desde, rango.hasta]
  )

  // Carga bajo demanda de referencia mensual o último corte Jue–Mié cerrado
  useEffect(() => {
    if (
      modoMeta !== 'AUTO_HIBRIDO_MES' &&
      modoMeta !== 'AUTO_MES_ACTUAL' &&
      modoMeta !== 'AUTO_MES_ANTERIOR'
    ) {
      return
    }
    // Si la ventana de referencia coincide exactamente con el rango ya cargado, no duplica lecturas
    if (
      ventanaResuelta.desde === rango.desde &&
      ventanaResuelta.hasta === rango.hasta &&
      Object.keys(snapsPorDia).length > 0
    ) {
      return
    }

    const cacheKey = `${modoMeta}_${ventanaResuelta.desde}_${ventanaResuelta.hasta}`
    if (benchCache[cacheKey]) return

    let cancelled = false
    setBenchBusy(true)
    const fechasBench = fechasEntre(ventanaResuelta.desde, ventanaResuelta.hasta)
    void Promise.all([
      fetchGestionesRangoConDiasCc(ventanaResuelta.desde, ventanaResuelta.hasta, fechasBench),
      fetchLlamadasRangoEquipoCc(fechasBench, 300),
      Promise.all(
        fechasBench.map((f) => listarSnapshotsDesempenoDiaCc(f).catch(() => []))
      ),
      listarResumenPlantaDiasCc(fechasBench).catch(
        () => ({}) as Record<string, PlantaDiaCc | null>
      ),
    ])
      .then(([gestPack, llBench, snapsBench, resumenBench]) => {
        if (cancelled) return
        const gestMes = gestPack.resumen
        const plantaBench: Record<string, PlantaDiaCc | null> = {}
        fechasBench.forEach((f, i) => {
          plantaBench[f] = plantaDelDia(f, snapsBench[i] || [], resumenBench[f], [])
        })
        const demandaBench = demandaMixtaPorDiaCc(
          fechasBench,
          plantaBench,
          contarPorFecha(llBench)
        )
        const totalLlamadasPlanta = demandaBench.total
        const rowsGest = rankingGestionesDia(gestMes.porAgente)
        const rowsSinRes = rowsGest.filter((x) => x.count > 2)
        const baseSinRes = rowsSinRes.length > 0 ? rowsSinRes : rowsGest

        const agentesAllSet = new Set<string>()
        for (const a of rowsGest) {
          if (a.count > 0 && a.email) agentesAllSet.add(a.email.trim().toLowerCase())
        }
        for (const l of llBench) {
          if (l.agenteEmail) agentesAllSet.add(l.agenteEmail.trim().toLowerCase())
        }

        const agentesSinResSet = new Set<string>()
        for (const a of baseSinRes) {
          if (a.count > 0 && a.email) agentesSinResSet.add(a.email.trim().toLowerCase())
        }

        const totalGestionesSinRes = baseSinRes.reduce((s, r) => s + r.count, 0)
        const fechasBenchEfectivas = diasEfectivosPeriodoCc(fechasBench, soloDiasHabiles).diasEfectivos

        setBenchCache((prev) => ({
          ...prev,
          [cacheKey]: {
            desde: ventanaResuelta.desde,
            hasta: ventanaResuelta.hasta,
            totalLlamadasPlanta,
            fuenteDemanda: demandaBench.fuente,
            totalLlamadasSiac: llBench.length,
            totalGestionesAll: gestMes.total,
            totalGestionesSinRes,
            dias: fechasBenchEfectivas,
            agentesAll: Math.max(1, agentesAllSet.size),
            agentesSinRes: Math.max(1, agentesSinResSet.size),
          },
        }))
      })
      .catch(() => undefined)
      .finally(() => {
        if (!cancelled) setBenchBusy(false)
      })
    return () => {
      cancelled = true
    }
  }, [modoMeta, ventanaResuelta, rango.desde, rango.hasta, snapsPorDia, benchCache, soloDiasHabiles])

  const fechasRango = useMemo(
    () => fechasEntre(rango.desde, rango.hasta),
    [rango.desde, rango.hasta]
  )
  const infoDiasRango = useMemo(
    () => diasEfectivosPeriodoCc(fechasRango, soloDiasHabiles),
    [fechasRango, soloDiasHabiles]
  )
  const dias = infoDiasRango.diasEfectivos

  const capturasPorFecha = useMemo(() => {
    const m: Record<string, CapturaPlantaCc[]> = {}
    for (const c of capturasRango) {
      if (!m[c.fecha]) m[c.fecha] = []
      m[c.fecha].push(c)
    }
    return m
  }, [capturasRango])

  const plantaPorDia = useMemo(() => {
    const out: Record<string, PlantaDiaCc | null> = {}
    for (const fecha of fechasRango) {
      out[fecha] = plantaDelDia(
        fecha,
        snapsPorDia[fecha] || [],
        resumenPlantaDias[fecha],
        capturasPorFecha[fecha] || []
      )
    }
    return out
  }, [fechasRango, snapsPorDia, resumenPlantaDias, capturasPorFecha])

  const filasPlanta: FilaPlanta[] = useMemo(() => {
    const out: FilaPlanta[] = []
    for (const fecha of fechasRango) {
      const p = plantaPorDia[fecha]
      if (!p) continue
      out.push({
        fecha,
        hora: p.hora,
        metricas: p.metricas,
        alertas: evaluarPlanta(p.metricas, umbrales),
        muestraBaja: esMuestraBajaPlantaCc(p.metricas),
      })
    }
    return out
  }, [fechasRango, plantaPorDia, umbrales])

  /** Demanda por día: planta (último corte) o, si no hay, llamadas SIAC; + llamadas faltantes. */
  const demandaRango = useMemo(() => {
    const gestLl: Record<string, number> = {}
    for (const f of fechasRango) gestLl[f] = gestionesPorFecha[f]?.llamadas || 0
    return demandaMixtaPorDiaCc(fechasRango, plantaPorDia, contarPorFecha(llamadas), gestLl)
  }, [fechasRango, plantaPorDia, llamadas, gestionesPorFecha])

  const pausasPorFecha = useMemo(() => {
    const m: Record<string, PausaRegistroCc[]> = {}
    for (const p of pausasRango) {
      if (!m[p.fecha]) m[p.fecha] = []
      m[p.fecha].push(p)
    }
    return m
  }, [pausasRango])

  /** Demanda perdida por franja + agentes conectados (planta) vs en pausa (SIAC). */
  const franjas = useMemo(() => {
    const nowMs = Date.now()
    return franjasPlantaCc(capturasRango, {
      agentesEnPausaEn: (fecha, bucket) =>
        agentesEnPausaEnInstanteCc(
          pausasPorFecha[fecha] || [],
          instanteBucketSvMs(fecha, bucket),
          nowMs
        ),
    })
  }, [capturasRango, pausasPorFecha])

  const minutosNoLinea = useMemo(() => {
    const validas = new Set(
      fechasRango.filter((f) => esDiaHabilParaMetaCc(f, soloDiasHabiles))
    )
    return minutosNoLineaPorAgenteCc(pausasRango, { fechasValidas: validas })
  }, [pausasRango, fechasRango, soloDiasHabiles])

  const metaDiaria = useMemo(() => {
    const rangoPlanta = demandaRango.total
    const rankingRowsAll = rankingGestionesDia(ranking.porAgente)
    const rankingRowsConsiderados = excluirResiduales
      ? rankingRowsAll.filter((r) => r.count > 2)
      : rankingRowsAll
    const filasBase =
      rankingRowsConsiderados.length > 0 ? rankingRowsConsiderados : rankingRowsAll

    const gestionesConsideradas = filasBase.reduce((s, r) => s + r.count, 0)
    const agentesRangoSet = new Set<string>()
    for (const r of filasBase) {
      if (r.count > 0 && r.email) agentesRangoSet.add(r.email.trim().toLowerCase())
    }
    if (!excluirResiduales) {
      for (const l of llamadas) {
        if (l.agenteEmail) agentesRangoSet.add(l.agenteEmail.trim().toLowerCase())
      }
    }
    const agentesRango = Math.max(1, agentesRangoSet.size)

    if (
      (modoMeta === 'AUTO_HIBRIDO_MES' ||
        modoMeta === 'AUTO_MES_ACTUAL' ||
        modoMeta === 'AUTO_MES_ANTERIOR') &&
      !(
        ventanaResuelta.desde === rango.desde &&
        ventanaResuelta.hasta === rango.hasta
      )
    ) {
      const cacheKey = `${modoMeta}_${ventanaResuelta.desde}_${ventanaResuelta.hasta}`
      const b = benchCache[cacheKey]
      if (b) {
        const fechasMes = fechasEntre(b.desde, b.hasta)
        const diasMes = diasEfectivosPeriodoCc(fechasMes, soloDiasHabiles).diasEfectivos
        return calcularMetaDiariaLlamadasCc({
          modo: modoMeta,
          manualUmbral: umbrales.gestionesDiaMin,
          totalLlamadasPlanta: b.totalLlamadasPlanta,
          fuenteDemanda: b.fuenteDemanda,
          totalLlamadasSiac: b.totalLlamadasSiac,
          totalGestiones: excluirResiduales ? b.totalGestionesSinRes : b.totalGestionesAll,
          dias: diasMes,
          agentesActivos: excluirResiduales ? b.agentesSinRes : b.agentesAll,
          colaboradoresEvaluados: colaboradoresAplicados,
          pisoGestionesDia: pisoAplicadoCfg,
        })
      }
    }

    return calcularMetaDiariaLlamadasCc({
      modo: modoMeta,
      manualUmbral: umbrales.gestionesDiaMin,
      totalLlamadasPlanta: rangoPlanta,
      fuenteDemanda: demandaRango.fuente,
      totalLlamadasSiac: llamadas.length,
      totalGestiones: gestionesConsideradas,
      dias,
      agentesActivos: agentesRango,
      colaboradoresEvaluados: colaboradoresAplicados,
      pisoGestionesDia: pisoAplicadoCfg,
    })
  }, [
    demandaRango,
    ranking.porAgente,
    llamadas,
    modoMeta,
    ventanaResuelta,
    rango.desde,
    rango.hasta,
    benchCache,
    umbrales.gestionesDiaMin,
    dias,
    excluirResiduales,
    soloDiasHabiles,
    colaboradoresAplicados,
    pisoAplicadoCfg,
  ])

  const infoDiasBenchmark = useMemo(() => {
    const fBench = fechasEntre(ventanaResuelta.desde, ventanaResuelta.hasta)
    return diasEfectivosPeriodoCc(fBench, soloDiasHabiles)
  }, [ventanaResuelta.desde, ventanaResuelta.hasta, soloDiasHabiles])

  // Metas diarias registradas al cierre de cada día (historial inmutable). Días pasados sin cerrar se
  // cierran por respaldo al consultar (solo supervisión/jefatura/ADMIN/ROOT pueden crear el registro).
  const puedeCerrarDias = hasAnyRole(auth.profile?.roles, ['ROOT', 'ADMIN', 'JEFE_CC', 'SUPERVISOR_CC'])
  const metasCerradas = useMetasCerradasKpiCc(rango.desde, rango.hasta, {
    puedeCerrar: puedeCerrarDias,
    actorEmail: yoEmail,
  })
  // Un ajuste de sesión («Recalcular» sin aplicar) es una simulación: se muestra el cálculo vigente.
  const usarHistorial = ajusteSesion === null
  const minutosNoLineaDia = useMemo(() => {
    const m = new Map<string, Record<string, number>>()
    for (const f of fechasRango) {
      m.set(f, minutosNoLineaPorAgenteCc(pausasPorFecha[f] || []))
    }
    return m
  }, [fechasRango, pausasPorFecha])
  const cuentaDiaMeta = useCallback(
    (f: string) => esDiaHabilParaMetaCc(f, soloDiasHabiles),
    [soloDiasHabiles]
  )
  const resumenPeriodoHist = useMemo(
    () =>
      resumirPeriodoMetaCc({
        fechas: fechasRango,
        hoy,
        diasCerrados: metasCerradas.dias,
        metaVigenteDia: metaDiaria.metaPorAgenteDia,
        cuentaDia: cuentaDiaMeta,
      }),
    [fechasRango, hoy, metasCerradas.dias, metaDiaria.metaPorAgenteDia, cuentaDiaMeta]
  )
  const metaPeriodoMostrada =
    usarHistorial && resumenPeriodoHist.diasRegistrados > 0
      ? resumenPeriodoHist.metaPeriodo
      : Math.round(metaDiaria.metaPorAgenteDia * dias * 100) / 100
  const metaDiaMostrada =
    usarHistorial && resumenPeriodoHist.diasRegistrados > 0
      ? resumenPeriodoHist.metaPromedioDia
      : metaDiaria.metaPorAgenteDia

  const filasAgente: FilaAgente[] = useMemo(() => {
    const byEmail = new Map<string, LlamadaDiaCc[]>()
    for (const l of llamadas) {
      const e = l.agenteEmail.trim().toLowerCase()
      if (!byEmail.has(e)) byEmail.set(e, [])
      byEmail.get(e)!.push(l)
    }
    const base = rankingGestionesDia(ranking.porAgente)
    const filtradas = excluirResiduales ? base.filter((r) => r.count > 2) : base
    const usar = filtradas.length > 0 ? filtradas : base
    return usar.map((row) => {
      const ll = resumirLlamadasDia(byEmail.get(row.email) || [])
      const prom = row.count / dias
      let meta = metaAjustadaPorPausasCc({
        metaDiaria: metaDiaria.metaPorAgenteDia,
        dias,
        minutosNoLinea: minutosNoLinea[row.email.trim().toLowerCase()] || 0,
        jornadaMin: JORNADA_MIN_DIA_CC,
      })
      let diasSinRegistro = 0
      if (usarHistorial && metasCerradas.dias.size > 0) {
        const h = resumirAgentePeriodoMetaCc({
          email: row.email,
          fechas: fechasRango,
          hoy,
          diasCerrados: metasCerradas.dias,
          agentesCerrados: metasCerradas.agentes,
          metaVigenteDia: metaDiaria.metaPorAgenteDia,
          minutosNoLineaDia: (f, em) => minutosNoLineaDia.get(f)?.[em] || 0,
          cuentaDia: cuentaDiaMeta,
          jornadaMin: JORNADA_MIN_DIA_CC,
        })
        diasSinRegistro = h.diasSinRegistro
        meta = {
          metaBasePeriodo: h.metaBasePeriodo,
          minutosNoLinea: meta.minutosNoLinea,
          diasDescontados: meta.diasDescontados,
          metaAjustadaPeriodo: h.metaAjustadaPeriodo,
          metaAjustadaDia: dias > 0 ? red2(h.metaAjustadaPeriodo / dias) : 0,
          ajustada: h.metaAjustadaPeriodo < h.metaBasePeriodo,
        }
      }
      return {
        email: row.email,
        nombre: row.nombre,
        gestiones: row.count,
        gestionesDiaProm: Math.round(prom * 100) / 100,
        llamadas: ll,
        bajoUmbral: row.count < meta.metaAjustadaPeriodo,
        meta,
        diasSinRegistro,
      }
    })
  }, [
    llamadas,
    ranking.porAgente,
    dias,
    metaDiaria.metaPorAgenteDia,
    excluirResiduales,
    minutosNoLinea,
    usarHistorial,
    metasCerradas.dias,
    metasCerradas.agentes,
    fechasRango,
    hoy,
    minutosNoLineaDia,
    cuentaDiaMeta,
  ])

  const resumenSinResiduales = useMemo(() => {
    const base = rankingGestionesDia(ranking.porAgente)
    const residuales = base.filter((r) => r.count <= 2)
    if (residuales.length === 0 || base.length <= residuales.length) return null
    const activos = base.filter((r) => r.count > 2)
    const gestActivos = activos.reduce((s, r) => s + r.count, 0)
    return {
      excluidos: residuales.length,
      activos: activos.length,
      promedioPorActivo: Math.round((gestActivos / dias / activos.length) * 100) / 100,
    }
  }, [ranking.porAgente, dias])

  // Desglose por semanas institucionales Jueves -> Miércoles contenidas en el rango visible
  const semanasJueMie = useMemo(() => {
    const bloques = semanasJueMieEnRangoSv(rango.desde, rango.hasta)
    const rankingAll = rankingGestionesDia(ranking.porAgente)
    const activosSet = new Set(
      rankingAll
        .filter((r) => r.count > 2 && r.email)
        .map((r) => r.email.trim().toLowerCase())
    )
    const usarFiltroRes = excluirResiduales && activosSet.size > 0
    const llamadasPorFecha = new Map<string, number>()
    for (const l of llamadas) {
      llamadasPorFecha.set(l.fecha, (llamadasPorFecha.get(l.fecha) || 0) + 1)
    }
    return bloques.map((b) => {
      const { diasEfectivos, diasCalendario, diasHabiles } = diasEfectivosPeriodoCc(
        b.fechas,
        soloDiasHabiles
      )
      let totalGestiones = 0
      let totalLlamadasSiac = 0
      let totalLlamadasPlanta = 0
      const agentesSet = new Set<string>()
      for (const f of b.fechas) {
        const gDia = gestionesPorFecha[f]
        if (gDia) {
          const rowsDia = Object.values(gDia.porAgente)
          for (const a of rowsDia) {
            const emailNorm = a.email ? a.email.trim().toLowerCase() : ''
            if (usarFiltroRes && !activosSet.has(emailNorm)) continue
            if (a.count > 0) {
              totalGestiones += a.count
              if (emailNorm) agentesSet.add(emailNorm)
            }
          }
        }
        totalLlamadasSiac += llamadasPorFecha.get(f) || 0
      }
      // Demanda mixta de la semana: planta por día o llamadas SIAC si ese día no hay planta.
      const siacSem: Record<string, number> = {}
      for (const f of b.fechas) siacSem[f] = llamadasPorFecha.get(f) || 0
      totalLlamadasPlanta = demandaMixtaPorDiaCc(b.fechas, plantaPorDia, siacSem).total
      const agentes = Math.max(1, agentesSet.size)
      const promDiaEquipo =
        Math.round((totalGestiones / diasEfectivos) * 100) / 100
      const promDiaAgente =
        Math.round((totalGestiones / diasEfectivos / agentes) * 100) / 100
      return {
        ...b,
        semanaNum: numeroSemanaIso(b.cicloHasta),
        diasEfectivos,
        diasCalendario,
        diasHabiles,
        totalGestiones,
        totalLlamadasSiac,
        totalLlamadasPlanta,
        agentes,
        promDiaEquipo,
        promDiaAgente,
      }
    })
  }, [
    rango.desde,
    rango.hasta,
    ranking.porAgente,
    llamadas,
    soloDiasHabiles,
    gestionesPorFecha,
    plantaPorDia,
    excluirResiduales,
  ])

  const alertasPlanta = filasPlanta.filter((f) => f.alertas.length > 0).length
  const bajoGest = filasAgente.filter((f) => f.bajoUmbral).length
  const metaPeriodo = metaPeriodoMostrada

  const aplicarPreset = (r: { desde: string; hasta: string }) => {
    rangoTocadoRef.current = true
    setDesde(r.desde)
    setHasta(r.hasta)
    void cargar(r)
  }

  const exportCsv = () => {
    const lines: string[] = []
    lines.push('tipo,fecha_o_agente,metrica,valor,alerta')
    lines.push(
      [
        'kpi',
        `${ventanaResuelta.desde} a ${ventanaResuelta.hasta}`,
        'metaExigidaDiaColaborador',
        metaDiaria.metaPorAgenteDia,
        `${metaDiaria.fuente}: ${describirFormulaMetaKpiCc(metaDiaria)}`,
      ]
        .map(csvEscape)
        .join(',')
    )
    lines.push(
      ['kpi', '', 'colaboradoresEvaluados', colaboradoresAplicados, ajusteSesion ? 'ajuste de sesión' : 'configurado']
        .map(csvEscape)
        .join(',')
    )
    lines.push(
      ['kpi', '', 'pisoGestionesDia', pisoAplicadoCfg, metaDiaria.pisoAplicado ? 'aplica piso' : 'no aplica piso']
        .map(csvEscape)
        .join(',')
    )
    for (const d of demandaRango.filas) {
      lines.push(
        [
          'demanda',
          d.fecha,
          'demandaKpi',
          d.demanda,
          d.fuente === 'Planta' ? `Planta (corte ${d.horaCorte || '—'})` : d.fuente,
        ]
          .map(csvEscape)
          .join(',')
      )
      if (d.fuente === 'Planta') {
        lines.push(
          ['demanda', d.fecha, 'contestadasPlanta', d.plantaContestadas ?? '', ''].map(csvEscape).join(',')
        )
        lines.push(
          ['demanda', d.fecha, 'noContestadasPlanta', d.plantaNoContestadas ?? '', ''].map(csvEscape).join(',')
        )
        lines.push(
          ['demanda', d.fecha, 'gestionesLlamadaSiac', d.gestionesLlamada, ''].map(csvEscape).join(',')
        )
        lines.push(
          ['demanda', d.fecha, 'llamadasFaltantes', d.faltantes ?? '', 'contestadas planta − gestiones de llamada SIAC']
            .map(csvEscape)
            .join(',')
        )
      }
    }
    for (const fr of franjas.franjas) {
      lines.push(
        [
          'franja',
          fr.label,
          'noContestadas',
          fr.noContestadas,
          `entrantes ${fr.entrantes} · conectados ${fr.promAgentesConectados} · en pausa ${fr.promAgentesEnPausa}${fr.brechaDisponibilidad ? ' · brecha de disponibilidad' : ''}`,
        ]
          .map(csvEscape)
          .join(',')
      )
    }
    for (const f of filasPlanta) {
      const m = f.metricas
      lines.push(
        ['planta', f.fecha, 'totalLlamadas', m.totalLlamadas, f.muestraBaja ? 'muestra baja' : '']
          .map(csvEscape)
          .join(',')
      )
      lines.push(
        ['planta', f.fecha, 'tmoSeg', m.tmoSeg, f.alertas.find((a) => a.startsWith('TMO')) || '']
          .map(csvEscape)
          .join(',')
      )
      lines.push(
        [
          'planta',
          f.fecha,
          'nivelServicioPct',
          m.nivelServicioPct,
          f.alertas.find((a) => a.startsWith('NS')) || '',
        ]
          .map(csvEscape)
          .join(',')
      )
      lines.push(
        [
          'planta',
          f.fecha,
          'accesibilidadPct',
          m.accesibilidadPct,
          f.alertas.find((a) => a.startsWith('Acc')) || '',
        ]
          .map(csvEscape)
          .join(',')
      )
      lines.push(
        [
          'planta',
          f.fecha,
          'ocupacionPct',
          m.ocupacionPct,
          f.alertas.find((a) => a.startsWith('Ocup')) || '',
        ]
          .map(csvEscape)
          .join(',')
      )
    }
    for (const f of fechasRango) {
      if (f > hoy) continue
      const d = metasCerradas.dias.get(f)
      if (f < hoy && d) {
        lines.push(
          ['metaDiaRegistrada', f, 'metaDia', d.metaDia, `${etiquetaOrigenCierreCc(d.origen, d.cerradoTarde)} · ${d.insumos?.descripcionVentana || ''}`]
            .map(csvEscape)
            .join(',')
        )
        for (const a of d.agentes || []) {
          lines.push(
            ['metaDiaRegistradaColaborador', `${f} ${a.email}`, 'metaAjustadaDia', a.metaAjustadaDia, `gestiones ${a.gestiones} · ${a.minutosNoLinea} min fuera de línea`]
              .map(csvEscape)
              .join(',')
          )
        }
      } else {
        lines.push(
          ['metaDiaRegistrada', f, 'metaDia', metaDiaria.metaPorAgenteDia, f === hoy ? ETIQUETA_ESTADO_DIA_META_CC.hoy_en_vivo : ETIQUETA_ESTADO_DIA_META_CC.sin_registro]
            .map(csvEscape)
            .join(',')
        )
      }
    }
    for (const a of filasAgente) {
      lines.push(
        [
          'agente',
          a.email,
          'gestiones',
          a.gestiones,
          a.bajoUmbral
            ? `${a.gestiones} < meta ajustada ${a.meta.metaAjustadaPeriodo}`
            : 'OK',
        ]
          .map(csvEscape)
          .join(',')
      )
      lines.push(
        [
          'agente',
          a.email,
          'metaExigidaDia',
          metaDiaria.metaPorAgenteDia,
          `${metaDiaria.fuente} (${ventanaResuelta.desde} a ${ventanaResuelta.hasta})`,
        ]
          .map(csvEscape)
          .join(',')
      )
      lines.push(
        [
          'agente',
          a.email,
          'metaAjustadaPeriodo',
          a.meta.metaAjustadaPeriodo,
          `base ${a.meta.metaBasePeriodo} · ${a.meta.minutosNoLinea} min fuera de línea (capacitación/misión oficial/clínica)`,
        ]
          .map(csvEscape)
          .join(',')
      )
      lines.push(
        ['agente', a.email, 'contestadas', a.llamadas.contestadas, ''].map(csvEscape).join(',')
      )
    }
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const el = document.createElement('a')
    el.href = url
    el.download = `kpi-cc-${rango.desde}_${rango.hasta}.csv`
    el.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-bold uppercase tracking-wide text-mtps-navy">
            KPI semanal · Call Center
          </h2>
          <p className="text-sm text-slate-500">
            Ciclo semanal Jueves a Miércoles (por defecto, el último cerrado) · {rango.desde} →{' '}
            {rango.hasta}
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => aplicarPreset(rangoMesActualSv(hoy))}
              className="rounded border border-mtps-line bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-mtps-mist"
            >
              Mes actual (desde día 1)
            </button>
            <button
              type="button"
              onClick={() => aplicarPreset(rangoSemanaJueMieActual(hoy))}
              className="rounded border border-mtps-line bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-mtps-mist"
            >
              Jue–Mié en curso
            </button>
            <button
              type="button"
              onClick={() => aplicarPreset(rangoSemanaJueMieCerrada(hoy))}
              className="rounded border border-mtps-line bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-mtps-mist"
            >
              Jue–Mié cerrada
            </button>
          </div>
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <label className="text-sm">
            <span className="siac-field-label">Desde</span>
            <input
              id="panelkpisemanalcc-desde"
              name="panelkpisemanalcc-desde"
              type="date"
              className="block rounded border border-slate-300 bg-white px-2 py-1.5"
              value={desde}
              max={hoy}
              onChange={(e) => {
                rangoTocadoRef.current = true
                setDesde(e.target.value || hoy)
              }}
            />
          </label>
          <label className="text-sm">
            <span className="siac-field-label">Hasta</span>
            <input
              id="panelkpisemanalcc-hasta"
              name="panelkpisemanalcc-hasta"
              type="date"
              className="block rounded border border-slate-300 bg-white px-2 py-1.5"
              value={hasta}
              max={hoy}
              min={desde}
              onChange={(e) => {
                rangoTocadoRef.current = true
                setHasta(e.target.value || hoy)
              }}
            />
          </label>
          <label className="text-sm">
            <span className="siac-field-label">Meta promedio/día</span>
            <select
              id="panelkpisemanalcc-modometa"
              name="panelkpisemanalcc-modometa"
              className="block rounded border border-slate-300 bg-white px-2 py-1.5"
              value={modoMeta}
              onChange={(e) => {
                setModoEditadoUsuario(true)
                setModoMeta(e.target.value as ModoMetaDiariaCc)
              }}
            >
              <option value="AUTO_HIBRIDO_MES">
                Automático · ciclo Jue–Mié (último cerrado o seleccionado)
              </option>
              <option value="AUTO_MES_ACTUAL">Automático · mes actual (desde día 1)</option>
              <option value="AUTO_MES_ANTERIOR">Automático · mes anterior</option>
              <option value="AUTO_RANGO">Automático · rango consultado</option>
              <option value="MANUAL">Manual ({umbrales.gestionesDiaMin}/día)</option>
            </select>
          </label>
          <button
            type="button"
            className="rounded bg-mtps-navy px-3 py-1.5 text-sm font-semibold text-white hover:bg-mtps-navy-mid disabled:opacity-50"
            disabled={busy}
            onClick={() => void cargar()}
          >
            {busy ? 'Cargando…' : 'Consultar'}
          </button>
          <button
            type="button"
            className="rounded border border-mtps-navy px-3 py-1.5 text-sm font-semibold text-mtps-navy hover:bg-mtps-mist disabled:opacity-50"
            disabled={busy || (!filasPlanta.length && !filasAgente.length)}
            onClick={exportCsv}
          >
            Export CSV
          </button>
        </div>
      </header>

      {/* Tarjeta destacada: KPI exigido al colaborador */}
      <div className="space-y-3 rounded-lg border-2 border-mtps-navy/25 bg-mtps-mist/45 p-4">
        <div className="grid gap-3 sm:grid-cols-4">
          <div className="sm:col-span-2">
            <p className="text-[11px] font-bold uppercase tracking-wider text-mtps-navy">
              KPI exigido por colaborador
            </p>
            <div className="mt-1 flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <span className="text-3xl font-bold tabular-nums text-mtps-navy">
                {benchBusy ? '…' : metaDiaMostrada}
              </span>
              <span className="text-sm font-semibold text-mtps-navy/80">
                gestiones / día hábil por colaborador
              </span>
            </div>
            <p className="mt-1 text-xs text-slate-600 tabular-nums">
              Base ({metaDiaria.fuente}):{' '}
              <strong>
                {describirFormulaMetaKpiCc(metaDiaria, {
                  etiquetaDias:
                    soloDiasHabiles && infoDiasBenchmark.diasHabiles > 0
                      ? `días hábiles (${infoDiasBenchmark.diasCalendario} cal., sin Sáb–Dom)`
                      : 'días calendario',
                })}
              </strong>
            </p>
            {metaDiaria.pisoAplicado ? (
              <p className="mt-1 inline-block rounded border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-950">
                Aplica piso mínimo: la demanda por colaborador ({metaDiaria.metaPorDemanda}) es
                menor que el piso ({metaDiaria.pisoGestionesDia}).
              </p>
            ) : null}
            <p className="mt-1 rounded border border-mtps-navy/15 bg-white/80 px-2 py-1 text-[11px] text-slate-700">
              <strong>Ventana de ponderación:</strong> {ventanaResuelta.descripcion}
            </p>
            {usarHistorial && resumenPeriodoHist.diasRegistrados > 0 ? (
              <p className="mt-1 text-[11px] text-slate-700">
                Promedio de las metas diarias del rango: {resumenPeriodoHist.diasRegistrados} día(s) con meta
                registrada al cierre
                {resumenPeriodoHist.diasSinRegistro
                  ? ` · ${resumenPeriodoHist.diasSinRegistro} día(s) sin registro (calculados con valores vigentes)`
                  : ''}
                {resumenPeriodoHist.incluyeHoy ? ' · hoy en vivo' : ''}. Meta vigente hoy:{' '}
                {metaDiaria.metaPorAgenteDia}/día.
              </p>
            ) : usarHistorial && resumenPeriodoHist.diasSinRegistro > 0 ? (
              <p className="mt-1 text-[11px] font-semibold text-amber-900">
                {resumenPeriodoHist.diasSinRegistro} día(s) pasado(s) sin registro de cierre: calculada con valores vigentes.
              </p>
            ) : null}
          </div>

          <div className="rounded border border-mtps-line bg-white px-3 py-2">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
              Meta acumulada ({dias} {dias === 1 ? 'día hábil' : 'días hábiles'})
            </p>
            <p className="mt-0.5 text-xl font-bold tabular-nums text-mtps-navy">
              {benchBusy ? '…' : `${metaPeriodo} gest.`}
            </p>
            <p className="text-[11px] text-slate-500">
              Por colaborador ({rango.desde} → {rango.hasta})
            </p>
          </div>

          <div className="rounded border border-mtps-line bg-white px-3 py-2">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
              Promedio diario equipo
            </p>
            <p className="mt-0.5 text-xl font-bold tabular-nums text-mtps-navy">
              {benchBusy ? '…' : `${metaDiaria.promedioEquipoDia} /día`}
            </p>
            <p className="text-[11px] text-slate-500">
              {bajoGest} de {filasAgente.length} bajo KPI
            </p>
          </div>
        </div>

        <form
          className="flex flex-wrap items-end gap-3 rounded border border-mtps-navy/15 bg-white/80 px-3 py-2 text-xs"
          onSubmit={(e) => {
            e.preventDefault()
            recalcularKpi()
          }}
        >
          <label className="text-xs">
            <span className="siac-field-label">Colaboradores evaluados (divisor)</span>
            <input
              id="panelkpisemanalcc-colaboradores"
              name="panelkpisemanalcc-colaboradores"
              type="number"
              min={1}
              step={1}
              className="block w-32 rounded border border-slate-300 bg-white px-2 py-1.5"
              value={colabBorrador}
              onChange={(e) => setColabBorrador(e.target.value)}
            />
          </label>
          <label className="text-xs">
            <span className="siac-field-label">Piso mínimo (gest./día)</span>
            <input
              id="panelkpisemanalcc-piso"
              name="panelkpisemanalcc-piso"
              type="number"
              min={0}
              step={0.5}
              className="block w-32 rounded border border-slate-300 bg-white px-2 py-1.5"
              value={pisoBorrador}
              onChange={(e) => setPisoBorrador(e.target.value)}
            />
          </label>
          <button
            type="submit"
            className="rounded bg-mtps-navy px-3 py-1.5 text-sm font-semibold text-white hover:bg-mtps-navy-mid"
          >
            Recalcular
          </button>
          {puedeAplicar ? (
            <button
              type="button"
              onClick={() => setConfirmarAplicar(true)}
              disabled={yaAplicado}
              className="rounded bg-emerald-700 px-3 py-1.5 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
              title="Guarda el divisor, el piso y el ciclo Jue–Mié para todos los colaboradores"
            >
              {yaAplicado ? 'Ya aplicado a los colaboradores' : 'Aplicar recálculo'}
            </button>
          ) : null}
          {ajusteSesion ? (
            <button
              type="button"
              onClick={restablecerAjuste}
              className="rounded border border-mtps-navy px-3 py-1.5 text-sm font-semibold text-mtps-navy hover:bg-mtps-mist"
            >
              Restablecer valores guardados
            </button>
          ) : null}
          <div className="text-[11px] text-slate-600">
            <p>
              Aplicado: divisor <strong>{colaboradoresAplicados}</strong> colaborador(es) · piso{' '}
              <strong>{pisoAplicadoCfg}</strong> gest./día
              {ajusteSesion
                ? ' (ajuste de esta sesión)'
                : ' (valores guardados en Mantenimiento → Operativo)'}
            </p>
            <p>KPI = max(demanda ÷ días hábiles ÷ colaboradores evaluados, piso mínimo)</p>
            <p>
              Ciclo Jue–Mié del recálculo: <strong>{cicloRecalculo.desde} a {cicloRecalculo.hasta}</strong>
              {cicloRecalculo.origen === 'seleccionado' ? ' (ciclo seleccionado)' : cicloRecalculo.origen === 'rango' ? ' (rango consultado)' : ' (último ciclo cerrado)'}
            </p>
            {aplicadoGuardado ? (
              <p>
                Aplicado a los colaboradores por{' '}
                <span title={aplicadoGuardado.aplicadoPorEmail}>{nombreColaborador({ email: aplicadoGuardado.aplicadoPorEmail })}</span> el{' '}
                {new Date(Date.parse(aplicadoGuardado.aplicadoEn) - 6 * 3600_000).toISOString().slice(0, 16).replace('T', ' ')} (hora SV) · ciclo{' '}
                {aplicadoGuardado.cicloDesde} a {aplicadoGuardado.cicloHasta}
              </p>
            ) : null}
            {puedeAplicar ? (
              <button type="button" onClick={() => void abrirHistorial()} className="text-mtps-navy underline">
                {verHistorial ? 'Ocultar' : 'Ver'} historial de aplicaciones
              </button>
            ) : null}
            {verHistorial ? (
              <ul className="mt-1 space-y-0.5">
                {historialAplicado.length === 0 ? <li>Sin aplicaciones registradas.</li> : null}
                {historialAplicado.map((h) => (
                  <li key={h.id}>
                    {new Date(Date.parse(h.aplicadoEn) - 6 * 3600_000).toISOString().slice(0, 16).replace('T', ' ')} ·{' '}
                    <span title={h.aplicadoPorEmail}>{nombreColaborador({ email: h.aplicadoPorEmail })}</span> · divisor{' '}
                    {h.anterior ? `${h.anterior.colaboradoresEvaluados} → ` : ''}
                    {h.colaboradoresEvaluados} · piso {h.anterior ? `${h.anterior.pisoGestionesDia} → ` : ''}
                    {h.pisoGestionesDia} · ciclo {h.cicloDesde} a {h.cicloHasta}
                  </li>
                ))}
              </ul>
            ) : null}
            {recalcAviso ? <p className="font-medium text-mtps-navy">{recalcAviso}</p> : null}
          </div>
        </form>

        {confirmarAplicar ? (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-3" role="dialog" aria-modal="true" aria-label="Aplicar recálculo">
            <div className="w-full max-w-md rounded bg-white p-4 shadow-lg">
              <h3 className="text-sm font-bold uppercase tracking-wide text-mtps-navy">Aplicar recálculo a los colaboradores</h3>
              <p className="mt-2 text-xs text-slate-700">
                Se guardarán estos valores para <strong>todos los colaboradores</strong> (su KPI exigido y el KPI semanal):
              </p>
              <ul className="mt-2 space-y-1 text-xs text-slate-800">
                <li>
                  Colaboradores evaluados (divisor): {aplicadoGuardado ? `${aplicadoGuardado.colaboradoresEvaluados} → ` : `${umbrales.colaboradoresEvaluados ?? COLABORADORES_EVALUADOS_DEFAULT} (Mantenimiento) → `}
                  <strong>{valoresAAplicar.colaboradoresEvaluados}</strong>
                </li>
                <li>
                  Piso mínimo (gest./día): {aplicadoGuardado ? `${aplicadoGuardado.pisoGestionesDia} → ` : `${umbrales.pisoGestionesDia ?? PISO_GESTIONES_DIA_DEFAULT} (Mantenimiento) → `}
                  <strong>{valoresAAplicar.pisoGestionesDia}</strong>
                </li>
                <li>
                  Ciclo Jue–Mié: <strong>{valoresAAplicar.cicloDesde} a {valoresAAplicar.cicloHasta}</strong>
                </li>
              </ul>
              <p className="mt-2 text-[11px] text-slate-500">Queda registrado quién lo aplica, cuándo y los valores anteriores y nuevos.</p>
              <div className="mt-3 flex justify-end gap-2">
                <button type="button" onClick={() => setConfirmarAplicar(false)} className="rounded border border-mtps-line px-3 py-1 text-xs text-slate-700">
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={aplicando}
                  onClick={() => void aplicarRecalculo()}
                  className="rounded bg-emerald-700 px-3 py-1 text-xs font-semibold text-white disabled:opacity-50"
                >
                  {aplicando ? 'Aplicando…' : 'Aplicar'}
                </button>
              </div>
            </div>
          </div>
        ) : null}

        <SeccionMetaCorreosKpiCc hoy={hoy} rango={rango} />

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-mtps-line/70 pt-2.5 text-xs">
          <div className="flex flex-wrap items-center gap-4">
            <label className="inline-flex cursor-pointer items-center gap-1.5 font-medium text-slate-700">
              <input
                type="checkbox"
                checked={soloDiasHabiles}
                onChange={(e) => setSoloDiasHabiles(e.target.checked)}
                className="h-3.5 w-3.5 accent-mtps-navy"
              />
              Solo días hábiles L–V (excluye Sábado y Domingo)
            </label>
            <label className="inline-flex cursor-pointer items-center gap-1.5 font-medium text-slate-700">
              <input
                type="checkbox"
                checked={excluirResiduales}
                onChange={(e) => setExcluirResiduales(e.target.checked)}
                className="h-3.5 w-3.5 accent-mtps-navy"
              />
              Excluir filas inactivas / prueba (≤2 gestiones)
            </label>
          </div>
          {resumenSinResiduales && !excluirResiduales ? (
            <span className="text-[11px] tabular-nums text-slate-600">
              Nota: sin {resumenSinResiduales.excluidos} fila(s) con ≤2 gest., el promedio
              entre {resumenSinResiduales.activos} activos sería{' '}
              <strong className="text-mtps-navy">
                {resumenSinResiduales.promedioPorActivo} /día
              </strong>
            </span>
          ) : null}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="rounded border border-mtps-line bg-white px-2.5 py-1 font-semibold text-mtps-navy">
          Gestiones {ranking.total}
        </span>
        {filasPlanta.length > 0 ? (
          <span
            className={`rounded border px-2.5 py-1 font-semibold ${
              alertasPlanta
                ? 'border-amber-200 bg-amber-50 text-amber-950'
                : 'border-emerald-200 bg-emerald-50 text-emerald-950'
            }`}
          >
            Días planta en alerta {alertasPlanta}
          </span>
        ) : null}
        <span
          className={`rounded border px-2.5 py-1 font-semibold ${
            bajoGest
              ? 'border-amber-200 bg-amber-50 text-amber-950'
              : 'border-emerald-200 bg-emerald-50 text-emerald-950'
          }`}
        >
          Agentes bajo KPI ({metaDiaMostrada}/día): {bajoGest}
        </span>
        <span className="rounded border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs text-slate-600">
          TMO≤{umbrales.tmoSegMax}s · NS≥{umbrales.nivelServicioPctMin}% · Acc≥
          {umbrales.accesibilidadPctMin}% · Ocup≤{umbrales.ocupacionPctMax}%
        </span>
      </div>

      {err ? (
        <p className="rounded border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-900">
          {err}
        </p>
      ) : null}

      {/* Cortes semanales Jueves -> Miércoles incluidos en el período visible */}
      {semanasJueMie.length > 0 && (
        <section className="border border-mtps-line bg-white">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-mtps-line bg-mtps-mist/50 px-3 py-2 text-xs font-semibold uppercase tracking-wide text-mtps-navy">
            <span>Cortes semanales en el rango (ciclo Jueves a Miércoles)</span>
            <span className="text-[11px] font-normal normal-case text-slate-600">
              Haz clic en un ciclo para filtrar esa semana exacta
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-white text-[11px] font-semibold uppercase tracking-wide text-mtps-navy/65">
                <tr className="border-b border-mtps-line">
                  <th className="px-3 py-2">Semana ISO</th>
                  <th className="px-3 py-2">Ciclo Jue–Mié completo</th>
                  <th className="px-3 py-2">Tramo visible</th>
                  <th className="px-3 py-2 text-right">Días háb.</th>
                  <th className="px-3 py-2 text-right">Gestiones</th>
                  <th className="px-3 py-2 text-right">Llamadas</th>
                  <th className="px-3 py-2 text-right">Prom/día equipo</th>
                  <th className="px-3 py-2 text-right">Prom/día gestor</th>
                  <th className="px-3 py-2 text-right">Acción</th>
                </tr>
              </thead>
              <tbody>
                {semanasJueMie.map((sem) => {
                  const llamadasSem =
                    sem.totalLlamadasPlanta > 0
                      ? sem.totalLlamadasPlanta
                      : sem.totalLlamadasSiac
                  return (
                    <tr key={sem.cicloDesde} className="border-b border-mtps-line/60">
                      <td className="px-3 py-2 font-semibold text-mtps-navy">
                        Sem #{sem.semanaNum}
                      </td>
                      <td className="px-3 py-2 tabular-nums text-slate-700">
                        {etiquetaDiaCorto(sem.cicloDesde)} — {etiquetaDiaCorto(sem.cicloHasta)}
                      </td>
                      <td className="px-3 py-2 tabular-nums text-slate-500">
                        {etiquetaDiaCorto(sem.visibleDesde)} — {etiquetaDiaCorto(sem.visibleHasta)}
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums">
                        {sem.diasEfectivos}{' '}
                        <span className="text-slate-400">({sem.diasCalendario} cal.)</span>
                      </td>
                      <td className="px-3 py-2 text-right font-semibold tabular-nums text-mtps-navy">
                        {sem.totalGestiones.toLocaleString('es-SV')}
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums text-slate-700">
                        {llamadasSem.toLocaleString('es-SV')}
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums text-slate-700">
                        {sem.promDiaEquipo}
                      </td>
                      <td className="px-3 py-2 text-right font-semibold tabular-nums text-slate-800">
                        {sem.promDiaAgente}
                      </td>
                      <td className="px-3 py-2 text-right">
                        <button
                          type="button"
                          onClick={() =>
                            aplicarPreset({
                              desde: sem.cicloDesde,
                              hasta: sem.cicloHasta > hoy ? hoy : sem.cicloHasta,
                            })
                          }
                          className="rounded border border-mtps-line bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-mtps-navy hover:bg-mtps-mist"
                        >
                          Ver ciclo
                        </button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {demandaRango.filas.some((d) => d.fuente !== 'Sin datos') ? (
        <section className="border border-mtps-line bg-white">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-mtps-line bg-mtps-mist/50 px-3 py-2 text-xs font-semibold uppercase tracking-wide text-mtps-navy">
            <span>Demanda real por día · planta vs SIAC</span>
            <span className="font-normal normal-case text-slate-600">
              Días con planta: {demandaRango.diasPlanta} · con respaldo SIAC: {demandaRango.diasSiac} ·
              Faltantes = contestadas en planta − gestiones de llamada registradas en SIAC (solo equipo)
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-white text-[11px] font-semibold uppercase tracking-wide text-mtps-navy/65">
                <tr className="border-b border-mtps-line">
                  <th className="px-3 py-2">Fecha</th>
                  <th className="px-3 py-2">Fuente KPI</th>
                  <th className="px-3 py-2 text-right">Demanda KPI</th>
                  <th className="px-3 py-2 text-right">Entrantes planta</th>
                  <th className="px-3 py-2 text-right">Contestadas planta</th>
                  <th className="px-3 py-2 text-right">No contestadas</th>
                  <th className="px-3 py-2 text-right">Llamadas SIAC</th>
                  <th className="px-3 py-2 text-right">Gestiones llamada SIAC</th>
                  <th className="px-3 py-2 text-right">Faltantes</th>
                </tr>
              </thead>
              <tbody>
                {demandaRango.filas
                  .filter((d) => d.fuente !== 'Sin datos')
                  .map((d) => (
                    <tr key={d.fecha} className="border-b border-mtps-line/60">
                      <td className="px-3 py-2 font-medium tabular-nums">{etiquetaDiaCorto(d.fecha)}</td>
                      <td className="px-3 py-2">
                        {d.fuente === 'Planta' ? (
                          <span className="rounded bg-sky-100 px-1.5 py-0.5 font-semibold text-sky-900">
                            Planta · {d.horaCorte || '—'}
                          </span>
                        ) : (
                          <span
                            className="rounded bg-amber-100 px-1.5 py-0.5 font-semibold text-amber-950"
                            title="Ese día no hubo captura de planta: se usan las llamadas registradas en SIAC"
                          >
                            SIAC (sin planta)
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2 text-right font-semibold tabular-nums text-mtps-navy">
                        {d.demanda.toLocaleString('es-SV')}
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums">{d.plantaEntrantes ?? '—'}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{d.plantaContestadas ?? '—'}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{d.plantaNoContestadas ?? '—'}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{d.llamadasSiac}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{d.gestionesLlamada}</td>
                      <td
                        className={`px-3 py-2 text-right font-semibold tabular-nums ${
                          (d.faltantes ?? 0) > 0 ? 'text-amber-800' : 'text-slate-500'
                        }`}
                      >
                        {d.faltantes ?? '—'}
                      </td>
                    </tr>
                  ))}
                <tr className="bg-mtps-mist/40 font-semibold">
                  <td className="px-3 py-2" colSpan={2}>
                    Total · {demandaRango.fuente || '—'}
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums text-mtps-navy">
                    {demandaRango.total.toLocaleString('es-SV')}
                  </td>
                  <td className="px-3 py-2" />
                  <td className="px-3 py-2 text-right tabular-nums">
                    {demandaRango.totalContestadasPlanta.toLocaleString('es-SV')}
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums">
                    {demandaRango.totalNoContestadasPlanta.toLocaleString('es-SV')}
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums">{llamadas.length}</td>
                  <td className="px-3 py-2 text-right tabular-nums">
                    {demandaRango.totalGestionesLlamadaConPlanta.toLocaleString('es-SV')}
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums text-amber-800">
                    {demandaRango.totalFaltantes.toLocaleString('es-SV')}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>
      ) : null}

      <section className="border border-mtps-line bg-white">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-mtps-line bg-mtps-mist/50 px-3 py-2 text-xs font-semibold uppercase tracking-wide text-mtps-navy">
          <span>Demanda perdida por franja · disponibilidad</span>
          <span className="font-normal normal-case text-slate-600">
            Capturas de planta cada 15 min · conectados (planta) vs en pausa (SIAC)
          </span>
        </div>
        {franjas.franjas.length === 0 ? (
          <p className="px-3 py-4 text-sm text-slate-500">
            Aún no hay capturas de 15 min en el rango. Se generan solas mientras una sesión de
            jefatura o supervisión tenga SIAC abierto en la red del Ministerio con la extensión
            MTPS-Bridge.
          </p>
        ) : (
          <>
            {franjas.picos.length > 0 ? (
              <p className="border-b border-mtps-line/60 px-3 py-2 text-sm text-amber-950">
                Horas pico de pérdida:{' '}
                {franjas.picos.map((f) => `${f.label} (${f.noContestadas})`).join(' · ')}
              </p>
            ) : null}
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-white text-[11px] font-semibold uppercase tracking-wide text-mtps-navy/65">
                  <tr className="border-b border-mtps-line">
                    <th className="px-3 py-2">Franja</th>
                    <th className="px-3 py-2 text-right">Entrantes</th>
                    <th className="px-3 py-2 text-right">No contest.</th>
                    <th className="px-3 py-2 text-right">% perdida</th>
                    <th className="px-3 py-2 text-right">Conectados (prom.)</th>
                    <th className="px-3 py-2 text-right">En pausa (prom.)</th>
                    <th className="px-3 py-2 text-right">Disponibles (est.)</th>
                    <th className="px-3 py-2">Pérdida</th>
                  </tr>
                </thead>
                <tbody>
                  {franjas.franjas.map((f) => (
                    <tr
                      key={f.franja}
                      className={`border-b border-mtps-line/60 ${f.brechaDisponibilidad ? 'bg-amber-50/70' : ''}`}
                    >
                      <td className="px-3 py-2 font-medium tabular-nums">{f.label}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{f.entrantes}</td>
                      <td className="px-3 py-2 text-right font-semibold tabular-nums">{f.noContestadas}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{f.pctPerdida}%</td>
                      <td className="px-3 py-2 text-right tabular-nums">{f.promAgentesConectados}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{f.promAgentesEnPausa}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{f.promDisponibles}</td>
                      <td className="px-3 py-2">
                        <div className="flex items-center gap-2">
                          <div className="h-2 w-24 overflow-hidden rounded bg-slate-100">
                            <div
                              className="h-full bg-amber-500"
                              style={{
                                width: `${Math.round((f.noContestadas / Math.max(1, ...franjas.franjas.map((x) => x.noContestadas))) * 100)}%`,
                              }}
                            />
                          </div>
                          {f.brechaDisponibilidad ? (
                            <span className="text-[11px] font-semibold text-amber-900">
                              Sin agentes disponibles
                            </span>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>

      {filasPlanta.length > 0 ? (
        <section className="border border-mtps-line bg-white">
          <div className="border-b border-mtps-line bg-mtps-mist/50 px-3 py-2 text-xs font-semibold uppercase tracking-wide text-mtps-navy">
            Planta · último corte del día vs umbrales
            <span className="ml-2 font-normal normal-case text-slate-500">
              (con menos de {MUESTRA_MINIMA_PLANTA_CC} llamadas no se evalúan alertas: «muestra baja»)
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-white text-[11px] font-semibold uppercase tracking-wide text-mtps-navy/65">
                <tr className="border-b border-mtps-line">
                  <th className="px-3 py-2">Fecha</th>
                  <th className="px-3 py-2">Corte</th>
                  <th className="px-3 py-2 text-right">Entrantes</th>
                  <th className="px-3 py-2 text-right">Contestadas</th>
                  <th className="px-3 py-2 text-right">No contest.</th>
                  <th className="px-3 py-2 text-right">TMO</th>
                  <th className="px-3 py-2 text-right">NS %</th>
                  <th className="px-3 py-2 text-right">Acc %</th>
                  <th className="px-3 py-2 text-right">Ocup %</th>
                  <th className="px-3 py-2">Estado</th>
                </tr>
              </thead>
              <tbody>
                {filasPlanta.map((f) => (
                  <tr key={f.fecha} className="border-b border-mtps-line/60">
                    <td className="px-3 py-2 font-medium tabular-nums">{f.fecha}</td>
                    <td className="px-3 py-2">{f.hora || '—'}</td>
                    <td className="px-3 py-2 text-right font-semibold tabular-nums">
                      {f.metricas.totalLlamadas}
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums">
                      {f.metricas.contestadas}
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums">
                      {f.metricas.noContestadas}
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums">
                      {f.metricas.tmoSeg}
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums">
                      {f.metricas.nivelServicioPct}
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums">
                      {f.metricas.accesibilidadPct}
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums">
                      {f.metricas.ocupacionPct}
                    </td>
                    <td className="px-3 py-2">
                      {f.muestraBaja ? (
                        <span
                          className="rounded bg-slate-100 px-1.5 py-0.5 text-xs font-semibold text-slate-600"
                          title={`Solo ${f.metricas.totalLlamadas} llamadas: TMO, NS y Acc no son representativos`}
                        >
                          Muestra baja
                        </span>
                      ) : f.alertas.length === 0 ? (
                        <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-xs font-semibold text-emerald-900">
                          OK
                        </span>
                      ) : (
                        <span
                          className="rounded bg-amber-100 px-1.5 py-0.5 text-xs font-semibold text-amber-950"
                          title={f.alertas.join(' · ')}
                        >
                          {f.alertas.join(' · ')}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}

      <HistorialMetaDiariaKpiCc
        fechas={fechasRango}
        hoy={hoy}
        dias={metasCerradas.dias}
        agentes={metasCerradas.agentes}
        colaboradores={filasAgente.map((a) => ({ email: a.email, nombre: a.nombre }))}
        metaVigenteDia={metaDiaria.metaPorAgenteDia}
        cargado={metasCerradas.cargado}
        cerradosAhora={metasCerradas.cerradosAhora}
      />

      <section className="border border-mtps-line bg-white">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-mtps-line bg-mtps-mist/50 px-3 py-2 text-xs font-semibold uppercase tracking-wide text-mtps-navy">
          <span>Agentes · gestiones y llamadas en el rango</span>
          <span className="tabular-nums text-mtps-navy/80">
            KPI exigido: {metaDiaMostrada}/día · {metaPeriodo} en el período
          </span>
        </div>
        <p className="border-b border-mtps-line/60 px-3 py-1.5 text-[11px] text-slate-600">
          Meta ajustada = KPI/día × (días − minutos fuera de línea ÷ {JORNADA_MIN_DIA_CC}). Solo
          descuentan Capacitación, Misión Oficial y Clínica autorizadas; Descanso, Alimentación,
          Baño y Calificación son parte de la jornada y no reducen la meta.
        </p>
        {filasAgente.length === 0 ? (
          <p className="px-3 py-4 text-sm text-slate-500">Sin gestiones en el rango.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-white text-[11px] font-semibold uppercase tracking-wide text-mtps-navy/65">
                <tr className="border-b border-mtps-line">
                  <th className="px-3 py-2">Agente</th>
                  <th className="px-3 py-2 text-right">Gestiones</th>
                  <th className="px-3 py-2 text-right">Meta período</th>
                  <th
                    className="px-3 py-2 text-right"
                    title="Minutos de capacitación, misión oficial o clínica autorizados en el rango"
                  >
                    Min. fuera de línea
                  </th>
                  <th className="px-3 py-2 text-right">Meta ajustada</th>
                  <th className="px-3 py-2 text-right">Prom/día</th>
                  <th className="px-3 py-2 text-right">KPI exigido/día</th>
                  <th className="px-3 py-2 text-right">Cont.</th>
                  <th className="px-3 py-2 text-right">No cont.</th>
                  <th className="px-3 py-2 text-right">Perdidas</th>
                  <th className="px-3 py-2">Cumplimiento KPI</th>
                </tr>
              </thead>
              <tbody>
                {filasAgente.map((a) => {
                  const pctKpi =
                    a.meta.metaAjustadaPeriodo > 0
                      ? Math.round((a.gestiones / a.meta.metaAjustadaPeriodo) * 100)
                      : 100
                  const diffDia =
                    Math.round((a.gestionesDiaProm - a.meta.metaAjustadaDia) * 10) / 10
                  return (
                    <tr
                      key={a.email}
                      className={`border-b border-mtps-line/60 ${a.bajoUmbral ? 'bg-amber-50/70' : ''}`}
                    >
                      <td className="px-3 py-2">
                        <span className="block font-medium text-mtps-navy" title={nombreColaborador({ email: a.email, nombreGuardado: a.nombre })}>{nombreColaborador({ email: a.email, nombreGuardado: a.nombre })}</span>
                        <span className="block text-xs text-slate-500">{a.email}</span>
                      </td>
                      <td className="px-3 py-2 text-right font-bold tabular-nums">{a.gestiones}</td>
                      <td className="px-3 py-2 text-right tabular-nums text-slate-500">
                        {a.meta.metaBasePeriodo}
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums text-slate-500">
                        {a.meta.minutosNoLinea > 0 ? a.meta.minutosNoLinea : '—'}
                      </td>
                      <td
                        className={`px-3 py-2 text-right tabular-nums ${
                          a.meta.ajustada ? 'font-semibold text-sky-900' : 'text-slate-500'
                        }`}
                      >
                        {a.meta.metaAjustadaPeriodo}
                      </td>
                      <td className="px-3 py-2 text-right font-semibold tabular-nums">
                        {a.gestionesDiaProm}
                      </td>
                      <td className="px-3 py-2 text-right font-semibold tabular-nums text-mtps-navy">
                        {metaDiaria.metaPorAgenteDia}
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums">{a.llamadas.contestadas}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{a.llamadas.noContestadas}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{a.llamadas.perdidas}</td>
                      <td className="px-3 py-2">
                        {a.bajoUmbral ? (
                          <span className="inline-block rounded bg-amber-100 px-1.5 py-0.5 text-xs font-semibold tabular-nums text-amber-950">
                            {pctKpi}% ({diffDia}/día)
                          </span>
                        ) : (
                          <span className="inline-block rounded bg-emerald-100 px-1.5 py-0.5 text-xs font-semibold tabular-nums text-emerald-900">
                            {pctKpi}% OK
                          </span>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}
