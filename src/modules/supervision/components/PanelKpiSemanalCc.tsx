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
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { fetchGestionesRangoConDiasCc } from '@/modules/callcenter/api/gestionesDiaCc'
import {
  listarSnapshotsDesempenoDiaCc,
  type DesempenoSnapshotCc,
} from '@/modules/callcenter/api/desempenoSnapshotsCc'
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

const MAX_DIAS = 31

type FilaAgente = {
  email: string
  nombre: string
  gestiones: number
  gestionesDiaProm: number
  llamadas: ResumenLlamadasDiaCc
  bajoUmbral: boolean
}

type FilaPlanta = {
  fecha: string
  snap: DesempenoSnapshotCc
  alertas: string[]
}

type BenchmarkMes = {
  desde: string
  hasta: string
  totalLlamadasPlanta: number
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

function evaluarPlanta(snap: DesempenoSnapshotCc, u: SiacKpiUmbralesCc): string[] {
  const m = snap.metricas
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

function csvEscape(v: string | number): string {
  const s = String(v)
  if (/[",\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`
  return s
}

export function PanelKpiSemanalCc() {
  const hoy = fechaSvHoy()
  const mesDefault = useMemo(() => rangoMesActualSv(hoy), [hoy])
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
        const [gestPack, rows, snapsList] = await Promise.all([
          fetchGestionesRangoConDiasCc(r.desde, r.hasta, fechas),
          fetchLlamadasRangoEquipoCc(fechas),
          Promise.all(fechas.map((f) => listarSnapshotsDesempenoDiaCc(f).catch(() => []))),
        ])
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

  const colaboradoresConfig =
    umbrales.colaboradoresEvaluados ?? COLABORADORES_EVALUADOS_DEFAULT
  const pisoConfig = umbrales.pisoGestionesDia ?? PISO_GESTIONES_DIA_DEFAULT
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
    ])
      .then(([gestPack, llBench, snapsBench]) => {
        if (cancelled) return
        const gestMes = gestPack.resumen
        const totalLlamadasPlanta = snapsBench.reduce((acc, list) => {
          const u = pickUltimoSnap(list)
          return acc + (u ? Number(u.metricas.totalLlamadas) || 0 : 0)
        }, 0)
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

  const filasPlanta: FilaPlanta[] = useMemo(() => {
    const out: FilaPlanta[] = []
    for (const fecha of fechasEntre(rango.desde, rango.hasta)) {
      const snap = pickUltimoSnap(snapsPorDia[fecha] || [])
      if (!snap) continue
      out.push({
        fecha,
        snap,
        alertas: evaluarPlanta(snap, umbrales),
      })
    }
    return out
  }, [rango, snapsPorDia, umbrales])

  const metaDiaria = useMemo(() => {
    const rangoPlanta = filasPlanta.reduce(
      (s, f) => s + (f.snap ? Number(f.snap.metricas.totalLlamadas) || 0 : 0),
      0
    )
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
      totalLlamadasSiac: llamadas.length,
      totalGestiones: gestionesConsideradas,
      dias,
      agentesActivos: agentesRango,
      colaboradoresEvaluados: colaboradoresAplicados,
      pisoGestionesDia: pisoAplicadoCfg,
    })
  }, [
    filasPlanta,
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
      return {
        email: row.email,
        nombre: row.nombre,
        gestiones: row.count,
        gestionesDiaProm: Math.round(prom * 100) / 100,
        llamadas: ll,
        bajoUmbral: prom < metaDiaria.metaPorAgenteDia,
      }
    })
  }, [llamadas, ranking.porAgente, dias, metaDiaria.metaPorAgenteDia, excluirResiduales])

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
        const snap = pickUltimoSnap(snapsPorDia[f] || [])
        if (snap) {
          totalLlamadasPlanta += Number(snap.metricas.totalLlamadas) || 0
        }
      }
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
    snapsPorDia,
    excluirResiduales,
  ])

  const alertasPlanta = filasPlanta.filter((f) => f.alertas.length > 0).length
  const bajoGest = filasAgente.filter((f) => f.bajoUmbral).length
  const metaPeriodo = Math.round(metaDiaria.metaPorAgenteDia * dias * 100) / 100

  const aplicarPreset = (r: { desde: string; hasta: string }) => {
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
    for (const f of filasPlanta) {
      const m = f.snap.metricas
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
    for (const a of filasAgente) {
      lines.push(
        [
          'agente',
          a.email,
          'gestiones',
          a.gestiones,
          a.bajoUmbral ? `prom ${a.gestionesDiaProm} < meta ${metaDiaria.metaPorAgenteDia}` : 'OK',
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
            Acumulado mensual desde el 1.º día · semanas Jueves a Miércoles · {rango.desde} →{' '}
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
              onChange={(e) => setDesde(e.target.value || hoy)}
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
              onChange={(e) => setHasta(e.target.value || hoy)}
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
                Automático · último corte Jue–Mié → Mes actual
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
                {benchBusy ? '…' : metaDiaria.metaPorAgenteDia}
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
            {recalcAviso ? <p className="font-medium text-mtps-navy">{recalcAviso}</p> : null}
          </div>
        </form>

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
          Agentes bajo KPI ({metaDiaria.metaPorAgenteDia}/día): {bajoGest}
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

      {filasPlanta.length > 0 ? (
        <section className="border border-mtps-line bg-white">
          <div className="border-b border-mtps-line bg-mtps-mist/50 px-3 py-2 text-xs font-semibold uppercase tracking-wide text-mtps-navy">
            Planta · último snapshot del día vs umbrales
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-white text-[11px] font-semibold uppercase tracking-wide text-mtps-navy/65">
                <tr className="border-b border-mtps-line">
                  <th className="px-3 py-2">Fecha</th>
                  <th className="px-3 py-2">Slot</th>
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
                    <td className="px-3 py-2">{f.snap.slotLabel || '—'}</td>
                    <td className="px-3 py-2 text-right tabular-nums">
                      {f.snap.metricas.tmoSeg}
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums">
                      {f.snap.metricas.nivelServicioPct}
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums">
                      {f.snap.metricas.accesibilidadPct}
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums">
                      {f.snap.metricas.ocupacionPct}
                    </td>
                    <td className="px-3 py-2">
                      {f.alertas.length === 0 ? (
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

      <section className="border border-mtps-line bg-white">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-mtps-line bg-mtps-mist/50 px-3 py-2 text-xs font-semibold uppercase tracking-wide text-mtps-navy">
          <span>Agentes · gestiones y llamadas en el rango</span>
          <span className="tabular-nums text-mtps-navy/80">
            KPI exigido: {metaDiaria.metaPorAgenteDia}/día · {metaPeriodo} en el período
          </span>
        </div>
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
                    metaDiaria.metaPorAgenteDia > 0
                      ? Math.round((a.gestionesDiaProm / metaDiaria.metaPorAgenteDia) * 100)
                      : 100
                  const diffDia =
                    Math.round((a.gestionesDiaProm - metaDiaria.metaPorAgenteDia) * 10) / 10
                  return (
                    <tr
                      key={a.email}
                      className={`border-b border-mtps-line/60 ${a.bajoUmbral ? 'bg-amber-50/70' : ''}`}
                    >
                      <td className="px-3 py-2">
                        <span className="block font-medium text-mtps-navy">{a.nombre}</span>
                        <span className="block text-xs text-slate-500">{a.email}</span>
                      </td>
                      <td className="px-3 py-2 text-right font-bold tabular-nums">{a.gestiones}</td>
                      <td className="px-3 py-2 text-right tabular-nums text-slate-500">
                        {metaPeriodo}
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
