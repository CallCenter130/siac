import { leerKpiRecalculoAplicadoCc } from '@/modules/callcenter/api/kpiRecalculoAplicadoCc'
import { cicloVigenteRecalculoAplicadoCc, type KpiRecalculoAplicadoCc } from '@/modules/callcenter/lib/kpiRecalculoAplicadoCc'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { fechaSvHoy } from '@/modules/callcenter/api/llamadasDiaCc'
import {
  cargarPlantaManualLocal,
  esAvisoTransporteGas,
  fetchBaseInformeSemanalCc,
  fetchPlantaInformeSemanalCc,
  guardarPlantaManualLocal,
  PLANTA_TIMEOUT_MS,
  limpiarPlantaManualLocal,
  type BaseInformeSemanalCc,
  type PlantaManualInputCc,
} from '@/modules/callcenter/api/informeSemanalCc'
import {
  construirInformeSemanalCc,
  etiquetaDiaCompleto,
  etiquetaDiaCorto,
  formatearHoraActualizacionSv,
  rangoSemanaJueMieActual,
  rangoSemanaJueMieCerrada,
  rangoSemanaJueMieOffset,
  resumirPromediosColaboradorCc,
  type DatosPlantaSemanalCc,
} from '@/modules/callcenter/lib/informeSemanalCc'
import {
  exportarExcelInformeSemanalCc,
  exportarPdfInformeSemanalCc,
} from '@/modules/callcenter/lib/exportarInformeSemanalCc'
import { fmtDuracionSeg } from '@/modules/callcenter/lib/pausasCc'
import {
  calcularMetaDiariaLlamadasCc,
  describirFormulaMetaKpiCc,
  diasEfectivosPeriodoCc,
  rangoMesActualSv,
  rangoMesAnteriorSv,
  type ModoMetaDiariaCc,
} from '@/modules/callcenter/lib/kpiSemanalCc'
import {
  loadSiacOperativo,
  SIAC_OPERATIVO_DEFAULTS,
  type SiacKpiUmbralesCc,
} from '@/modules/mantenimiento/api/siacOperativo'
import { fechasEntre } from '../api/productividad'
import { MapaElSalvadorZonasCc } from './MapaElSalvadorZonasCc'
import { useDirectorioNombresColaboradores } from '@/core/colaboradores/useDirectorioNombresColaboradores'
import { aplicarNombresRegistradosInformeSemanalCc } from '@/modules/callcenter/lib/nombresInformeSemanalCc'

const MAX_DIAS_SEMANAL = 31

function normalizarRango(
  desde: string,
  hasta: string,
  hoy: string
): { desde: string; hasta: string } {
  let a = desde || hoy
  let b = hasta || hoy
  if (a > hoy) a = hoy
  if (b > hoy) b = hoy
  if (a > b) [a, b] = [b, a]
  return { desde: a, hasta: b }
}

function BarListCard({
  titulo,
  items,
  emptyText = 'Sin datos en el período.',
  barColor = 'bg-mtps-navy',
}: {
  titulo: string
  items: Array<{ key: string; label: string; count: number; pct: number }>
  emptyText?: string
  barColor?: string
}) {
  const max = Math.max(1, ...items.map((i) => i.count))
  return (
    <div className="rounded-lg border border-mtps-line bg-white p-4">
      <h4 className="mb-3 text-xs font-bold uppercase tracking-wide text-mtps-navy">
        {titulo}
      </h4>
      {items.length === 0 ? (
        <p className="py-6 text-center text-xs text-slate-400">{emptyText}</p>
      ) : (
        <div className="space-y-2.5">
          {items.map((item) => {
            const widthPct = Math.max(2, Math.round((item.count / max) * 100))
            return (
              <div key={item.key} className="space-y-1">
                <div className="flex items-baseline justify-between gap-2 text-xs">
                  <span className="truncate font-medium text-slate-700" title={item.label}>
                    {item.label}
                  </span>
                  <span className="shrink-0 tabular-nums text-slate-600">
                    <strong className="font-semibold text-mtps-navy">
                      {item.count.toLocaleString('es-SV')}
                    </strong>{' '}
                    <span className="text-[11px] text-slate-400">({item.pct}%)</span>
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className={`h-full rounded-full ${barColor} transition-all`}
                    style={{ width: `${item.count > 0 ? widthPct : 0}%` }}
                  />
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

function DonutEventosPlanta({ planta }: { planta: DatosPlantaSemanalCc }) {
  const r = 44
  const c = 2 * Math.PI * r
  const compLen =
    planta.totalLlamadas > 0 ? (planta.completadaPct / 100) * c : 0
  const abanLen =
    planta.totalLlamadas > 0 ? (planta.abandonadaPct / 100) * c : 0

  return (
    <div className="flex flex-col items-center justify-between gap-4 sm:flex-row">
      <div className="relative h-32 w-32 shrink-0">
        <svg viewBox="0 0 120 120" className="h-full w-full -rotate-90">
          <circle
            cx="60"
            cy="60"
            r={r}
            fill="none"
            stroke="#e2e8f0"
            strokeWidth="16"
          />
          {planta.totalLlamadas > 0 && (
            <>
              <circle
                cx="60"
                cy="60"
                r={r}
                fill="none"
                stroke="#16a34a"
                strokeWidth="16"
                strokeDasharray={`${compLen} ${c}`}
              />
              <circle
                cx="60"
                cy="60"
                r={r}
                fill="none"
                stroke="#dc2626"
                strokeWidth="16"
                strokeDasharray={`${abanLen} ${c}`}
                strokeDashoffset={-compLen}
              />
            </>
          )}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="text-lg font-bold tabular-nums text-mtps-navy">
            {planta.totalLlamadas.toLocaleString('es-SV')}
          </span>
          <span className="text-[10px] font-medium uppercase tracking-wide text-slate-400">
            Total
          </span>
        </div>
      </div>

      <div className="w-full flex-1 space-y-2.5 text-xs">
        <div className="flex items-center justify-between gap-2">
          <span className="flex items-center gap-2 font-medium text-slate-700">
            <span className="inline-block h-2.5 w-2.5 rounded-sm bg-emerald-600" />
            Completada
          </span>
          <span className="tabular-nums font-semibold text-slate-800">
            {planta.contestadas.toLocaleString('es-SV')}{' '}
            <span className="font-normal text-slate-500">
              ({planta.completadaPct}%)
            </span>
          </span>
        </div>
        <div className="flex items-center justify-between gap-2">
          <span className="flex items-center gap-2 font-medium text-slate-700">
            <span className="inline-block h-2.5 w-2.5 rounded-sm bg-rose-600" />
            Abandonada
          </span>
          <span className="tabular-nums font-semibold text-slate-800">
            {planta.noContestadas.toLocaleString('es-SV')}{' '}
            <span className="font-normal text-slate-500">
              ({planta.abandonadaPct}%)
            </span>
          </span>
        </div>
      </div>
    </div>
  )
}

export function PanelInformeSemanalCc() {
  const hoy = fechaSvHoy()
  const semanaDefault = useMemo(() => rangoSemanaJueMieCerrada(hoy), [hoy])
  const [desde, setDesde] = useState(semanaDefault.desde)
  const [hasta, setHasta] = useState(semanaDefault.hasta)
  const [aplicadoKpi, setAplicadoKpi] = useState<KpiRecalculoAplicadoCc | null>(null)
  const rangoInformeTocadoRef = useRef(false)
  const [colaboradorSel, setColaboradorSel] = useState<string>('TODOS')
  const [modoPlantaDist, setModoPlantaDist] = useState<'dia' | 'hora'>('dia')
  const [soloDiasHabilesColab, setSoloDiasHabilesColab] = useState(true)
  const [excluirResidualesColab, setExcluirResidualesColab] = useState(false)
  const [origenComentarios, setOrigenComentarios] = useState<'TODOS' | 'Incidentes' | 'Piso'>('TODOS')
  const [paginaComentarios, setPaginaComentarios] = useState(1)

  const [base, setBase] = useState<BaseInformeSemanalCc | null>(null)
  const [umbralesKpi, setUmbralesKpi] = useState<SiacKpiUmbralesCc>(
    SIAC_OPERATIVO_DEFAULTS.kpiUmbralesCc
  )
  const [plantaManual, setPlantaManual] = useState<DatosPlantaSemanalCc | null>(
    () => cargarPlantaManualLocal(semanaDefault.desde, semanaDefault.hasta)
  )
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [actualizadoEn, setActualizadoEn] = useState<Date | null>(null)
  // La planta se consulta aparte: el GAS puede tardar y no debe bloquear el resto del informe.
  const [plantaCargando, setPlantaCargando] = useState(false)
  const [plantaSegundos, setPlantaSegundos] = useState(0)
  const cargaIdRef = useRef(0)

  // Modal de captura manual / revisión de Planta Telefónica
  const [modalPlantaOpen, setModalPlantaOpen] = useState(false)
  const [formPlanta, setFormPlanta] = useState<PlantaManualInputCc>({
    contestadas: 0,
    noContestadas: 0,
    duracionPromedioSeg: 0,
    totalOperacionHoras: 0,
    nivelServicioPct: 0,
  })

  const cargar = useCallback(
    async (override?: { desde: string; hasta: string }) => {
      const rango = normalizarRango(
        override?.desde ?? desde,
        override?.hasta ?? hasta,
        hoy
      )
      setDesde(rango.desde)
      setHasta(rango.hasta)
      const cargaId = ++cargaIdRef.current
      setBusy(true)
      setErr(null)
      setPaginaComentarios(1)
      try {
        const fechas = fechasEntre(rango.desde, rango.hasta)
        if (fechas.length > MAX_DIAS_SEMANAL) {
          throw new Error(
            `El período máximo permitido es de ${MAX_DIAS_SEMANAL} días (seleccionó ${fechas.length}).`
          )
        }
        const data = await fetchBaseInformeSemanalCc({ ...rango, plantaDiferida: true })
        if (cargaId !== cargaIdRef.current) return
        setBase(data)
        setPlantaManual(cargarPlantaManualLocal(rango.desde, rango.hasta))
        setActualizadoEn(new Date())
        setBusy(false)

        setPlantaSegundos(0)
        setPlantaCargando(true)
        const planta = await fetchPlantaInformeSemanalCc(rango)
        if (cargaId !== cargaIdRef.current) return
        setBase((prev) =>
          prev && prev.desde === rango.desde && prev.hasta === rango.hasta
            ? {
                ...prev,
                plantaAuto: planta.plantaAuto,
                plantaAviso: planta.plantaAviso,
                plantaPendiente: false,
              }
            : prev
        )
        setActualizadoEn(new Date())
      } catch (e) {
        if (cargaId === cargaIdRef.current) setErr(e instanceof Error ? e.message : String(e))
      } finally {
        if (cargaId === cargaIdRef.current) {
          setBusy(false)
          setPlantaCargando(false)
        }
      }
    },
    [desde, hasta, hoy]
  )

  useEffect(() => {
    void cargar()
    void loadSiacOperativo()
      .then(async (cfg) => {
        // Recálculo aplicado por la jefatura (divisor y piso) tiene prioridad sobre Mantenimiento → Operativo.
        const ap = await leerKpiRecalculoAplicadoCc().catch(() => null)
        setAplicadoKpi(ap)
        setUmbralesKpi(
          ap
            ? { ...cfg.kpiUmbralesCc, colaboradoresEvaluados: ap.colaboradoresEvaluados, pisoGestionesDia: ap.pisoGestionesDia }
            : cfg.kpiUmbralesCc
        )
      })
      .catch(() => undefined)
    // Carga inicial de últimos 7 días.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (!plantaCargando) return undefined
    const id = window.setInterval(() => setPlantaSegundos((s) => s + 1), 1000)
    return () => window.clearInterval(id)
  }, [plantaCargando])

  const trabajando = busy || plantaCargando

  const { directorio: directorioNombres } = useDirectorioNombresColaboradores()

  const informe = useMemo(() => {
    if (!base) return null
    const plantaEfectiva = plantaManual ?? base.plantaAuto
    return aplicarNombresRegistradosInformeSemanalCc(construirInformeSemanalCc({
      desde: base.desde,
      hasta: base.hasta,
      fechas: base.fechas,
      filasCaptura: base.filasCaptura,
      pausas: base.pausas,
      comentarios: base.comentarios,
      checklistsPiso: base.checklistsPiso,
      huddlesPiso: base.huddlesPiso,
      flashesPiso: base.flashesPiso,
      planta: plantaEfectiva,
      colaboradorEmail: colaboradorSel,
    }), directorioNombres)
  }, [base, plantaManual, colaboradorSel, directorioNombres])

  const abrirModalPlanta = () => {
    const p = informe?.planta
    setFormPlanta({
      contestadas: p?.contestadas || 0,
      noContestadas: p?.noContestadas || 0,
      duracionPromedioSeg: p?.duracionPromedioSeg || 0,
      totalOperacionHoras: p?.totalOperacionHoras || 0,
      nivelServicioPct: p?.nivelServicioPct || 0,
    })
    setModalPlantaOpen(true)
  }

  const guardarManualPlanta = (e: React.FormEvent) => {
    e.preventDefault()
    if (!base) return
    const saved = guardarPlantaManualLocal(base.desde, base.hasta, formPlanta)
    setPlantaManual(saved)
    setModalPlantaOpen(false)
  }

  const restaurarPlantaSheet = () => {
    if (!base) return
    limpiarPlantaManualLocal(base.desde, base.hasta)
    setPlantaManual(null)
    setModalPlantaOpen(false)
  }

  // Ciclo por defecto: el elegido en la última aplicación hasta el siguiente jueves; luego el último cerrado.
  useEffect(() => {
    if (rangoInformeTocadoRef.current) return
    const c = cicloVigenteRecalculoAplicadoCc(aplicadoKpi, hoy)
    if (!c || c.origen !== 'aplicado') return
    if (c.desde === desde && c.hasta === hasta) return
    setDesde(c.desde)
    setHasta(c.hasta)
    void cargar({ desde: c.desde, hasta: c.hasta })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aplicadoKpi])

  const aplicarPreset = (r: { desde: string; hasta: string }) => {
    rangoInformeTocadoRef.current = true
    setDesde(r.desde)
    setHasta(r.hasta)
    void cargar(r)
  }

  const quitarFiltros = () => {
    setColaboradorSel('TODOS')
    setOrigenComentarios('TODOS')
    setModoPlantaDist('dia')
    setPaginaComentarios(1)
  }

  const comentariosFiltradosOrigen = useMemo(() => {
    const lista = informe?.comentariosUnificados || []
    if (origenComentarios === 'TODOS') return lista
    return lista.filter((c) => c.origen === origenComentarios)
  }, [informe, origenComentarios])

  const PAGE_SIZE_COM = 8
  const totalComentarios = comentariosFiltradosOrigen.length
  const maxPagCom = Math.max(1, Math.ceil(totalComentarios / PAGE_SIZE_COM))
  const comentariosPagina = useMemo(() => {
    const start = (paginaComentarios - 1) * PAGE_SIZE_COM
    return comentariosFiltradosOrigen.slice(start, start + PAGE_SIZE_COM)
  }, [comentariosFiltradosOrigen, paginaComentarios])

  const kpiPlanta = informe?.planta
  const kpiCap = informe?.captura.kpis
  const resPausas = informe?.pausas

  const promediosColaborador = useMemo(() => {
    if (!informe) return null
    return resumirPromediosColaboradorCc(
      informe.captura.porColaborador.filas,
      informe.captura.porColaborador.fechas,
      {
        soloDiasHabiles: soloDiasHabilesColab,
        excluirMaxGestiones: excluirResidualesColab ? 2 : 0,
      }
    )
  }, [informe, soloDiasHabilesColab, excluirResidualesColab])

  const kpiExigidoColaborador = useMemo(() => {
    if (!informe) return null
    const modo: ModoMetaDiariaCc = umbralesKpi.gestionesDiaModo || 'AUTO_RANGO'
    const activos = Math.max(
      1,
      promediosColaborador?.ranking.length || informe.colaboradoresDisponibles.length || 1
    )
    const { diasEfectivos } = diasEfectivosPeriodoCc(
      informe.fechas,
      soloDiasHabilesColab
    )
    const totalGestBase =
      promediosColaborador?.totalEquipo ?? informe.captura.kpis.usuariosAtendidos
    // En Informe Semanal mostramos la meta automática basada en el volumen de llamadas del período (o manual si está configurado así)
    const modoEfectivo: ModoMetaDiariaCc = modo === 'MANUAL' ? 'MANUAL' : 'AUTO_RANGO'
    const res = calcularMetaDiariaLlamadasCc({
      modo: modoEfectivo,
      manualUmbral: umbralesKpi.gestionesDiaMin,
      totalLlamadasPlanta: informe.planta.totalLlamadas,
      totalLlamadasSiac: 0,
      totalGestiones: totalGestBase,
      dias: diasEfectivos,
      agentesActivos: activos,
      colaboradoresEvaluados: umbralesKpi.colaboradoresEvaluados,
      pisoGestionesDia: umbralesKpi.pisoGestionesDia,
    })
    return {
      ...res,
      modoConfigurado: modo,
      ventanaRef:
        modo === 'AUTO_MES_ACTUAL'
          ? rangoMesActualSv(hoy)
          : modo === 'AUTO_MES_ANTERIOR'
            ? rangoMesAnteriorSv(hoy)
            : null,
    }
  }, [informe, umbralesKpi, promediosColaborador, hoy, soloDiasHabilesColab])

  const cumplimientoPausasPct = useMemo(() => {
    if (!resPausas || resPausas.total === 0) return 100
    const ok = Math.max(0, resPausas.total - resPausas.excedidas)
    return Math.round((ok / resPausas.total) * 1000) / 10
  }, [resPausas])

  const totalesPausasTiempo = useMemo(() => {
    if (!resPausas) return { pausasSeg: 0, correoBuzonSeg: 0 }
    return resPausas.porColaborador.reduce(
      (acc, c) => ({
        pausasSeg: acc.pausasSeg + c.tiempoPausasSeg,
        correoBuzonSeg: acc.correoBuzonSeg + c.tiempoCorreoBuzonSeg,
      }),
      { pausasSeg: 0, correoBuzonSeg: 0 }
    )
  }, [resPausas])

  return (
    <div className="space-y-6">
      {/* Cabecera de reporte y barra de filtros */}
      <section className="rounded-xl border border-mtps-line bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-mtps-line pb-4">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Ministerio de Trabajo y Previsión Social · Call Center 130
            </p>
            <h2 className="mt-0.5 font-display text-lg font-bold uppercase tracking-wide text-mtps-navy">
              Call Center — Informe Semanal
            </h2>
            {informe && (
              <p className="mt-1 text-xs text-slate-600">
                <span className="font-semibold text-mtps-navy">
                  Semana #{informe.semanaNum} · Ciclo Jueves a Miércoles
                </span>{' '}
                · Período:{' '}
                <strong className="font-semibold text-slate-800">
                  {etiquetaDiaCompleto(informe.desde)} —{' '}
                  {etiquetaDiaCompleto(informe.hasta)}
                </strong>{' '}
                <span className="text-slate-400">
                  ({informe.fechas.length}{' '}
                  {informe.fechas.length === 1 ? 'día' : 'días'})
                </span>
                {colaboradorSel !== 'TODOS' && (
                  <span className="ml-2 font-medium text-mtps-navy">
                    · Filtrado por colaborador: {colaboradorSel}
                  </span>
                )}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={abrirModalPlanta}
              disabled={!informe || trabajando}
              className="whitespace-nowrap shrink-0 rounded-lg border border-mtps-line bg-white px-3 py-1.5 text-xs font-semibold text-mtps-navy hover:bg-mtps-mist disabled:opacity-50"
            >
              Planta Telefónica (Manual / Sheet)
            </button>
            <button
              type="button"
              onClick={() => informe && exportarExcelInformeSemanalCc(informe)}
              disabled={!informe || trabajando}
              className="whitespace-nowrap shrink-0 rounded-lg border border-emerald-700/30 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-900 hover:bg-emerald-100 disabled:opacity-50"
            >
              Descargar Excel
            </button>
            <button
              type="button"
              onClick={() =>
                informe &&
                exportarPdfInformeSemanalCc(informe, {
                  soloDiasHabiles: soloDiasHabilesColab,
                  excluirMaxGestiones: excluirResidualesColab ? 2 : 0,
                  kpiExigidoMeta: kpiExigidoColaborador
                    ? {
                        metaPorAgenteDia: kpiExigidoColaborador.metaPorAgenteDia,
                        fuente: kpiExigidoColaborador.fuente,
                        totalRecibidas: kpiExigidoColaborador.totalRecibidas,
                        dias: kpiExigidoColaborador.dias,
                        agentesActivos: kpiExigidoColaborador.agentesActivos,
                        metaPorDemanda: kpiExigidoColaborador.metaPorDemanda,
                        pisoGestionesDia: kpiExigidoColaborador.pisoGestionesDia,
                        pisoAplicado: kpiExigidoColaborador.pisoAplicado,
                        modo: kpiExigidoColaborador.modo,
                      }
                    : null,
                })
              }
              disabled={!informe || trabajando}
              className="whitespace-nowrap shrink-0 rounded-lg border border-mtps-navy/30 bg-mtps-mist px-3 py-1.5 text-xs font-semibold text-mtps-navy hover:bg-blue-100 disabled:opacity-50"
            >
              Descargar PDF
            </button>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-end justify-between gap-3">
          <div className="flex flex-wrap items-end gap-3">
            <label className="text-xs">
              <span className="mb-1 block font-semibold uppercase tracking-wide text-slate-500">
                Desde
              </span>
              <input
                type="date"
                value={desde}
                max={hoy}
                onChange={(e) => {
                  rangoInformeTocadoRef.current = true
                  setDesde(e.target.value)
                }}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-800"
              />
            </label>
            <label className="text-xs">
              <span className="mb-1 block font-semibold uppercase tracking-wide text-slate-500">
                Hasta
              </span>
              <input
                type="date"
                value={hasta}
                max={hoy}
                onChange={(e) => {
                  rangoInformeTocadoRef.current = true
                  setHasta(e.target.value)
                }}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-800"
              />
            </label>
            <label className="min-w-[14rem] text-xs">
              <span className="mb-1 block font-semibold uppercase tracking-wide text-slate-500">
                Colaborador
              </span>
              <select
                value={colaboradorSel}
                onChange={(e) => setColaboradorSel(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-800"
              >
                <option value="TODOS">Todos los colaboradores</option>
                {(informe?.colaboradoresDisponibles || []).map((c) => (
                  <option key={c.email} value={c.email}>
                    {c.nombre} ({c.email})
                  </option>
                ))}
              </select>
            </label>

            <button
              type="button"
              onClick={() => void cargar()}
              disabled={busy}
              className="whitespace-nowrap shrink-0 rounded-lg bg-mtps-navy px-4 py-1.5 text-xs font-semibold text-white hover:bg-blue-900 disabled:opacity-50"
            >
              {busy ? 'Consultando…' : 'Consultar'}
            </button>
            <button
              type="button"
              onClick={quitarFiltros}
              disabled={colaboradorSel === 'TODOS'}
              className="whitespace-nowrap shrink-0 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
            >
              Quitar filtros
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => aplicarPreset(rangoSemanaJueMieCerrada(hoy))}
              className="whitespace-nowrap shrink-0 rounded border border-mtps-line bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-mtps-mist"
            >
              Jue–Mié cerrada
            </button>
            <button
              type="button"
              onClick={() => aplicarPreset(rangoSemanaJueMieActual(hoy))}
              className="whitespace-nowrap shrink-0 rounded border border-mtps-line bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-mtps-mist"
            >
              Jue–Mié en curso
            </button>
            <button
              type="button"
              onClick={() => aplicarPreset(rangoSemanaJueMieOffset(hoy, 1))}
              className="whitespace-nowrap shrink-0 rounded border border-mtps-line bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-mtps-mist"
            >
              Jue–Mié anterior
            </button>
          </div>
        </div>

        {err && (
          <p className="mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
            {err}
          </p>
        )}
      </section>

      {busy && !informe ? (
        <div className="rounded-xl border border-mtps-line bg-white p-8 text-center text-sm text-slate-500">
          Cargando datos de planta, captura SIAC, pausas e incidentes…
        </div>
      ) : null}

      {informe && kpiPlanta && kpiCap && resPausas && (
        <>
          {/* SECCIÓN 1: INFORMACIÓN SEGÚN PLANTA TELEFÓNICA */}
          <section className="space-y-4 rounded-xl border border-mtps-line bg-white p-5 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-mtps-line pb-3">
              <div>
                <h3 className="font-display text-sm font-bold uppercase tracking-wide text-mtps-navy">
                  1. Información según Planta Telefónica
                </h3>
                <p className="text-xs text-slate-500">
                  Fuente actual:{' '}
                  <strong className="font-semibold text-slate-700">
                    {kpiPlanta.detalleFuente ||
                      (kpiPlanta.fuente === 'sin_datos'
                        ? 'Sin datos en Google Sheet / snapshots para este rango'
                        : kpiPlanta.fuente)}
                  </strong>
                </p>
                {actualizadoEn ? (
                  <p className="text-[11px] text-slate-400">
                    Última actualización: {formatearHoraActualizacionSv(actualizadoEn)}
                  </p>
                ) : null}
              </div>
              <div className="flex flex-wrap items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => void cargar()}
                  disabled={trabajando}
                  className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg border border-mtps-navy bg-mtps-navy px-3 py-1 text-xs font-semibold text-white hover:bg-mtps-navy/90 disabled:cursor-wait disabled:opacity-70"
                >
                  {trabajando ? (
                    <span
                      className="h-3 w-3 animate-spin rounded-full border-2 border-white/40 border-t-white"
                      aria-hidden
                    />
                  ) : null}
                  {trabajando ? 'Actualizando…' : 'Actualizar'}
                </button>
                <button
                  type="button"
                  onClick={abrirModalPlanta}
                  className="whitespace-nowrap shrink-0 rounded-lg border border-mtps-line bg-slate-50 px-3 py-1 text-xs font-semibold text-mtps-navy hover:bg-mtps-mist"
                >
                  {plantaManual ? 'Editar ingreso manual' : 'Completar / ajustar datos'}
                </button>
              </div>
            </div>

            {plantaCargando && (
              <div
                role="status"
                className="flex items-center gap-2 rounded-lg border border-sky-200 bg-sky-50 px-3.5 py-2.5 text-xs text-sky-950"
              >
                <span
                  className="h-3 w-3 shrink-0 animate-spin rounded-full border-2 border-sky-300 border-t-sky-700"
                  aria-hidden
                />
                <span>
                  Consultando la Planta Telefónica en el Google Sheet… {plantaSegundos} s
                  {plantaSegundos >= 10
                    ? ` (puede tardar hasta ${Math.round(PLANTA_TIMEOUT_MS / 1000)} s). El resto del informe ya está disponible.`
                    : '.'}
                </span>
              </div>
            )}

            {!plantaCargando && kpiPlanta.fuente === 'sin_datos' && (
              <div
                className={
                  esAvisoTransporteGas(base?.plantaAviso || kpiPlanta.detalleFuente)
                    ? 'rounded-lg border border-rose-200 bg-rose-50/80 px-3.5 py-2.5 text-xs text-rose-950'
                    : 'rounded-lg border border-amber-200 bg-amber-50/70 px-3.5 py-2.5 text-xs text-amber-950'
                }
              >
                {esAvisoTransporteGas(base?.plantaAviso || kpiPlanta.detalleFuente) ? (
                  <>
                    <p className="font-semibold">
                      No se pudo consultar la Planta Telefónica en este momento.
                    </p>
                    <p className="mt-1">
                      {base?.plantaAviso || kpiPlanta.detalleFuente}
                    </p>
                    <p className="mt-1">
                      Pulse <strong>Actualizar</strong> para volver a consultar el
                      Google Sheet. Mientras tanto puede ingresar los datos
                      manualmente con <strong>Completar / ajustar datos</strong>.
                    </p>
                  </>
                ) : (
                  <>
                    {base?.plantaAviso ? (
                      <p className="mb-1">{base.plantaAviso}</p>
                    ) : null}
                    No se encontraron filas de Planta Telefónica en el Google Sheet (
                    <code>tbl_transacciones</code>) ni snapshots de planta para estas
                    fechas. Puedes ingresar los datos manualmente desde Looker/Planta con
                    el botón <strong>Completar / ajustar datos</strong> mientras subes la
                    hoja al Sheet.
                  </>
                )}
              </div>
            )}

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
              <div className="rounded-lg border border-mtps-line bg-slate-50/60 p-3">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  Contestadas
                </p>
                <p className="mt-1 text-2xl font-bold tabular-nums text-emerald-700">
                  {kpiPlanta.contestadas.toLocaleString('es-SV')}
                </p>
              </div>
              <div className="rounded-lg border border-mtps-line bg-slate-50/60 p-3">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  No contestadas
                </p>
                <p className="mt-1 text-2xl font-bold tabular-nums text-rose-700">
                  {kpiPlanta.noContestadas.toLocaleString('es-SV')}
                </p>
              </div>
              <div className="rounded-lg border border-mtps-line bg-slate-50/60 p-3">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  Total llamadas
                </p>
                <p className="mt-1 text-2xl font-bold tabular-nums text-mtps-navy">
                  {kpiPlanta.totalLlamadas.toLocaleString('es-SV')}
                </p>
              </div>
              <div className="rounded-lg border border-mtps-line bg-slate-50/60 p-3">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  Duración llamada (seg)
                </p>
                <p className="mt-1 text-2xl font-bold tabular-nums text-slate-800">
                  {kpiPlanta.duracionPromedioSeg.toLocaleString('es-SV', {
                    maximumFractionDigits: 2,
                  })}
                </p>
              </div>
              <div className="rounded-lg border border-mtps-line bg-slate-50/60 p-3">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  Total operación (hrs)
                </p>
                <p className="mt-1 text-2xl font-bold tabular-nums text-slate-800">
                  {kpiPlanta.totalOperacionHoras.toLocaleString('es-SV', {
                    maximumFractionDigits: 2,
                  })}
                </p>
              </div>
              <div className="rounded-lg border border-mtps-line bg-mtps-mist/60 p-3">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-mtps-navy">
                  Nivel de servicio
                </p>
                <p className="mt-1 text-2xl font-bold tabular-nums text-mtps-navy">
                  {kpiPlanta.nivelServicioPct.toLocaleString('es-SV', {
                    maximumFractionDigits: 2,
                  })}
                  %
                </p>
              </div>
            </div>

            <div className="grid gap-4 lg:grid-cols-3">
              {/* Composición por Evento */}
              <div className="rounded-lg border border-mtps-line bg-white p-4">
                <h4 className="mb-3 text-xs font-bold uppercase tracking-wide text-mtps-navy">
                  Composición de llamadas por Evento
                </h4>
                <DonutEventosPlanta planta={kpiPlanta} />
              </div>

              {/* Distribución por Día y Hora */}
              <div className="rounded-lg border border-mtps-line bg-white p-4">
                <div className="mb-3 flex items-center justify-between gap-2">
                  <h4 className="text-xs font-bold uppercase tracking-wide text-mtps-navy">
                    Distribución por Día y Hora
                  </h4>
                  <div className="flex rounded border border-mtps-line text-[11px]">
                    <button
                      type="button"
                      onClick={() => setModoPlantaDist('dia')}
                      className={`px-2 py-0.5 font-medium ${
                        modoPlantaDist === 'dia'
                          ? 'bg-mtps-navy text-white'
                          : 'text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      Día
                    </button>
                    <button
                      type="button"
                      onClick={() => setModoPlantaDist('hora')}
                      className={`px-2 py-0.5 font-medium ${
                        modoPlantaDist === 'hora'
                          ? 'bg-mtps-navy text-white'
                          : 'text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      Hora
                    </button>
                  </div>
                </div>
                {(() => {
                  const rows =
                    modoPlantaDist === 'dia' ? kpiPlanta.porDia : kpiPlanta.porHora
                  if (!rows.length) {
                    return (
                      <p className="py-8 text-center text-xs text-slate-400">
                        Sin serie horaria/diaria disponible (carga el Sheet{' '}
                        <code>tbl_transacciones</code> para ver barras por día y hora).
                      </p>
                    )
                  }
                  const maxRow = Math.max(1, ...rows.map((r) => r.total))
                  return (
                    <div className="max-h-40 space-y-2 overflow-y-auto pr-1">
                      {rows.map((row) => {
                        const cW = Math.round((row.completadas / maxRow) * 100)
                        const aW = Math.round((row.abandonadas / maxRow) * 100)
                        const key = 'fecha' in row ? row.fecha : String(row.hora)
                        return (
                          <div key={key} className="flex items-center gap-2 text-xs">
                            <span className="w-16 shrink-0 tabular-nums text-slate-600">
                              {row.label}
                            </span>
                            <div className="flex h-3 flex-1 overflow-hidden rounded bg-slate-100">
                              <div
                                className="bg-emerald-600"
                                style={{ width: `${cW}%` }}
                                title={`Completadas: ${row.completadas}`}
                              />
                              <div
                                className="bg-rose-500"
                                style={{ width: `${aW}%` }}
                                title={`Abandonadas: ${row.abandonadas}`}
                              />
                            </div>
                            <span className="w-10 shrink-0 text-right tabular-nums text-[11px] text-slate-600">
                              {row.total}
                            </span>
                          </div>
                        )
                      })}
                    </div>
                  )
                })()}
              </div>

              {/* Eficiencia Planta */}
              <div className="rounded-lg border border-mtps-line bg-white p-4">
                <h4 className="mb-3 text-xs font-bold uppercase tracking-wide text-mtps-navy">
                  Eficiencia de Atención (Planta)
                </h4>
                {kpiPlanta.totalLlamadas === 0 ? (
                  <p className="py-8 text-center text-xs text-slate-400">
                    Sin llamadas registradas.
                  </p>
                ) : (
                  <div className="space-y-4">
                    <div>
                      <div className="mb-1.5 flex justify-between text-xs font-semibold">
                        <span className="text-emerald-700 tabular-nums">
                          Completadas: {kpiPlanta.completadaPct}%
                        </span>
                        <span className="text-rose-700 tabular-nums">
                          Abandonadas: {kpiPlanta.abandonadaPct}%
                        </span>
                      </div>
                      <div className="flex h-6 w-full overflow-hidden rounded-md border border-slate-200 bg-slate-100">
                        <div
                          className="flex items-center justify-center bg-emerald-600 text-[11px] font-bold text-white tabular-nums"
                          style={{ width: `${kpiPlanta.completadaPct}%` }}
                        >
                          {kpiPlanta.completadaPct >= 15
                            ? `${kpiPlanta.completadaPct}%`
                            : ''}
                        </div>
                        <div
                          className="flex items-center justify-center bg-rose-600 text-[11px] font-bold text-white tabular-nums"
                          style={{ width: `${kpiPlanta.abandonadaPct}%` }}
                        >
                          {kpiPlanta.abandonadaPct >= 15
                            ? `${kpiPlanta.abandonadaPct}%`
                            : ''}
                        </div>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2 border-t border-slate-100 pt-3 text-xs">
                      <div>
                        <span className="block text-[11px] text-slate-500">
                          Llamadas atendidas
                        </span>
                        <strong className="tabular-nums text-slate-800">
                          {kpiPlanta.contestadas.toLocaleString('es-SV')}
                        </strong>
                      </div>
                      <div>
                        <span className="block text-[11px] text-slate-500">
                          Llamadas abandonadas
                        </span>
                        <strong className="tabular-nums text-slate-800">
                          {kpiPlanta.noContestadas.toLocaleString('es-SV')}
                        </strong>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </section>

          {/* SECCIÓN 2: INFORMACIÓN SEGÚN CAPTURA DE DATOS (SIAC) */}
          <section className="space-y-5 rounded-xl border border-mtps-line bg-white p-5 shadow-sm">
            <div className="border-b border-mtps-line pb-3">
              <h3 className="font-display text-sm font-bold uppercase tracking-wide text-mtps-navy">
                2. Información según Captura de Datos (SIAC)
              </h3>
              <p className="text-xs text-slate-500">
                Datos consolidados directamente desde las gestiones registradas en
                SIAC Call Center 130 y fichas ciudadanas.
              </p>
            </div>

            {/* 8 KPI Cards en 2 filas de 4 */}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-lg border border-mtps-line bg-slate-50/60 p-3">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  Hombres atendidos
                </p>
                <p className="mt-1 text-2xl font-bold tabular-nums text-mtps-navy">
                  {kpiCap.hombresAtendidos.toLocaleString('es-SV')}
                </p>
              </div>
              <div className="rounded-lg border border-mtps-line bg-slate-50/60 p-3">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  Mujeres atendidas
                </p>
                <p className="mt-1 text-2xl font-bold tabular-nums text-mtps-navy">
                  {kpiCap.mujeresAtendidas.toLocaleString('es-SV')}
                </p>
              </div>
              <div className="rounded-lg border border-mtps-line bg-slate-50/60 p-3">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  No contestan
                </p>
                <p className="mt-1 text-2xl font-bold tabular-nums text-slate-800">
                  {kpiCap.noContestan.toLocaleString('es-SV')}
                </p>
              </div>
              <div className="rounded-lg border border-mtps-line bg-mtps-mist/60 p-3">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-mtps-navy">
                  Usuarios atendidos
                </p>
                <p className="mt-1 text-2xl font-bold tabular-nums text-mtps-navy">
                  {kpiCap.usuariosAtendidos.toLocaleString('es-SV')}
                </p>
              </div>
              <div className="rounded-lg border border-mtps-line bg-white p-3">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  Asesorías
                </p>
                <p className="mt-1 text-xl font-bold tabular-nums text-slate-800">
                  {kpiCap.asesorias.toLocaleString('es-SV')}
                </p>
              </div>
              <div className="rounded-lg border border-mtps-line bg-white p-3">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  Denuncias (Inspección)
                </p>
                <p className="mt-1 text-xl font-bold tabular-nums text-slate-800">
                  {kpiCap.denuncias.toLocaleString('es-SV')}
                </p>
              </div>
              <div className="rounded-lg border border-mtps-line bg-white p-3">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  Quejas
                </p>
                <p className="mt-1 text-xl font-bold tabular-nums text-slate-800">
                  {kpiCap.quejas.toLocaleString('es-SV')}
                </p>
              </div>
              <div className="rounded-lg border border-mtps-line bg-white p-3">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  Otras (Conmutador / CR / Alcaldía)
                </p>
                <p className="mt-1 text-xl font-bold tabular-nums text-slate-800">
                  {kpiCap.otras.toLocaleString('es-SV')}
                </p>
              </div>
            </div>

            {/* Gestión por Zona Geográfica */}
            <div>
              <h4 className="mb-3 text-xs font-bold uppercase tracking-wide text-mtps-navy">
                Gestión por Zona Geográfica
              </h4>
              <MapaElSalvadorZonasCc
                zonas={informe.captura.porZona}
                fueraSv={informe.captura.fueraSv}
                sinZona={informe.captura.sinZona}
              />
            </div>

            {/* Desglose Día y Hora (lado a lado) */}
            <div className="grid gap-4 lg:grid-cols-2">
              <BarListCard
                titulo="Gestión por Día"
                items={informe.captura.porDia.map((d) => ({
                  key: d.fecha,
                  label: `${d.label} (${d.fecha})`,
                  count: d.count,
                  pct: d.pct,
                }))}
              />
              <BarListCard
                titulo="Gestión por Hora (El Salvador)"
                items={informe.captura.porHora.map((h) => ({
                  key: String(h.hora),
                  label: h.label,
                  count: h.count,
                  pct: h.pct,
                }))}
              />
            </div>

            {/* Tipo de Asesoría / Servicio y Top Motivos (uno al lado del otro) */}
            <div className="grid gap-4 lg:grid-cols-2">
              <BarListCard
                titulo="Gestión por Tipo de Asesoría / Servicio"
                items={informe.captura.porTipoServicio}
                barColor="bg-mtps-navy"
              />
              <BarListCard
                titulo="Top Motivos de Asesoría"
                items={informe.captura.topMotivosAsesoria}
                emptyText="Sin motivos de asesoría registrados en el período."
                barColor="bg-blue-600"
              />
            </div>

            {/* Sexo y Canal de Contacto (abajo de los anteriores, uno al lado del otro) */}
            <div className="grid gap-4 lg:grid-cols-2">
              <BarListCard
                titulo="Gestión por Sexo"
                items={informe.captura.porSexo}
                barColor="bg-indigo-600"
              />
              <BarListCard
                titulo="Gestión por Canal de Contacto"
                items={informe.captura.porCanal}
                barColor="bg-sky-700"
              />
            </div>

            {/* Matriz Gestión por Colaborador × Día */}
            <div>
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-xs font-bold uppercase tracking-wide text-mtps-navy">
                  Gestión por Colaborador
                </h4>
                <span className="text-[11px] text-slate-500">
                  Haz clic en un colaborador para filtrar todo el informe
                </span>
              </div>
              <div className="overflow-x-auto rounded-lg border border-mtps-line">
                <table className="w-full min-w-[640px] text-xs">
                  <thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-600">
                    <tr className="border-b border-mtps-line">
                      <th className="sticky left-0 bg-slate-50 px-3 py-2 text-left">
                        #
                      </th>
                      <th className="sticky left-8 bg-slate-50 px-3 py-2 text-left">
                        Colaborador
                      </th>
                      {informe.captura.porColaborador.fechas.map((f) => (
                        <th key={f} className="px-2.5 py-2 text-right tabular-nums">
                          {etiquetaDiaCorto(f)}
                        </th>
                      ))}
                      <th className="bg-mtps-mist/60 px-3 py-2 text-right text-mtps-navy">
                        Total
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {informe.captura.porColaborador.filas.length === 0 ? (
                      <tr>
                        <td
                          colSpan={informe.captura.porColaborador.fechas.length + 3}
                          className="px-4 py-6 text-center text-slate-400"
                        >
                          Sin gestiones registradas en el período.
                        </td>
                      </tr>
                    ) : (
                      informe.captura.porColaborador.filas.map((row, idx) => (
                        <tr key={row.email} className="hover:bg-slate-50">
                          <td className="sticky left-0 bg-white px-3 py-2 tabular-nums text-slate-400">
                            {idx + 1}
                          </td>
                          <td className="sticky left-8 bg-white px-3 py-2 font-medium text-slate-800">
                            <button
                              type="button"
                              onClick={() =>
                                setColaboradorSel((prev) =>
                                  prev === row.email ? 'TODOS' : row.email
                                )
                              }
                              className="text-left hover:text-mtps-navy hover:underline"
                              title={`${row.nombre} (${row.email})`}
                            >
                              {row.nombre}
                            </button>
                          </td>
                          {informe.captura.porColaborador.fechas.map((f) => (
                            <td
                              key={f}
                              className="px-2.5 py-2 text-right tabular-nums text-slate-700"
                            >
                              {row.porDia[f] || 0}
                            </td>
                          ))}
                          <td className="bg-mtps-mist/40 px-3 py-2 text-right font-bold tabular-nums text-mtps-navy">
                            {row.total.toLocaleString('es-SV')}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                  {informe.captura.porColaborador.filas.length > 0 && (
                    <tfoot className="border-t-2 border-mtps-line bg-slate-50 font-bold text-mtps-navy">
                      <tr>
                        <td className="sticky left-0 bg-slate-50 px-3 py-2" />
                        <td className="sticky left-8 bg-slate-50 px-3 py-2 uppercase">
                          Total
                        </td>
                        {informe.captura.porColaborador.fechas.map((f) => (
                          <td key={f} className="px-2.5 py-2 text-right tabular-nums">
                            {(
                              informe.captura.porColaborador.totalesDia[f] || 0
                            ).toLocaleString('es-SV')}
                          </td>
                        ))}
                        <td className="bg-mtps-mist px-3 py-2 text-right tabular-nums">
                          {informe.captura.porColaborador.totalGeneral.toLocaleString(
                            'es-SV'
                          )}
                        </td>
                      </tr>
                    </tfoot>
                  )}
                </table>
              </div>

              {/* Gráfico abajo de Gestión por Colaborador: Promedio más alto y más bajo */}
              {promediosColaborador && promediosColaborador.ranking.length > 0 && (
                <div className="mt-4 rounded-lg border border-mtps-line bg-white p-4">
                  <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <h5 className="text-xs font-bold uppercase tracking-wide text-mtps-navy">
                        Promedio diario por colaborador (más alto vs. más bajo)
                      </h5>
                      <p className="text-[11px] text-slate-500 tabular-nums">
                        Base:{' '}
                        <strong>
                          {promediosColaborador.diasPeriodo}{' '}
                          {promediosColaborador.soloDiasHabiles &&
                          promediosColaborador.diasHabiles > 0
                            ? `días hábiles L–V (${promediosColaborador.diasCalendario} cal., sin Sáb–Dom)`
                            : 'días calendario'}
                        </strong>{' '}
                        · Equipo:{' '}
                        <strong className="text-mtps-navy">
                          {promediosColaborador.promedioEquipoDiarioTotal} gest./día
                        </strong>{' '}
                        ({promediosColaborador.promedioEquipo} gest./día por gestor)
                      </p>
                      <div className="mt-1.5 flex flex-wrap items-center gap-4 text-[11px] text-slate-600">
                        <label className="inline-flex cursor-pointer items-center gap-1.5">
                          <input
                            type="checkbox"
                            checked={soloDiasHabilesColab}
                            onChange={(e) => setSoloDiasHabilesColab(e.target.checked)}
                            className="h-3.5 w-3.5 accent-mtps-navy"
                          />
                          Solo días hábiles L–V
                        </label>
                        <label className="inline-flex cursor-pointer items-center gap-1.5">
                          <input
                            type="checkbox"
                            checked={excluirResidualesColab}
                            onChange={(e) => setExcluirResidualesColab(e.target.checked)}
                            className="h-3.5 w-3.5 accent-mtps-navy"
                          />
                          Excluir filas inactivas/prueba (≤2 gest.)
                        </label>
                      </div>
                    </div>
                    {kpiExigidoColaborador && (
                      <div className="rounded-lg border border-mtps-navy/25 bg-mtps-mist/55 px-3 py-1.5 text-right">
                        <p className="text-[10px] font-bold uppercase tracking-wide text-mtps-navy">
                          KPI exigido al colaborador
                        </p>
                        <p className="text-sm font-bold tabular-nums text-mtps-navy">
                          {kpiExigidoColaborador.metaPorAgenteDia} gest./día
                          <span className="ml-1.5 text-[11px] font-normal text-slate-600">
                            ({kpiExigidoColaborador.fuente}:{' '}
                            {describirFormulaMetaKpiCc(kpiExigidoColaborador)})
                          </span>
                        </p>
                      </div>
                    )}
                  </div>

                  <div className="mb-4 grid gap-3 sm:grid-cols-2">
                    {promediosColaborador.masAlto && (
                      <div className="rounded-lg border border-emerald-200 bg-emerald-50/60 p-3">
                        <p className="text-[11px] font-semibold uppercase tracking-wide text-emerald-800">
                          Promedio diario más alto
                        </p>
                        <div className="mt-1 flex items-baseline justify-between gap-2">
                          <span className="truncate text-sm font-bold text-slate-900">
                            {promediosColaborador.masAlto.nombre}
                          </span>
                          <span className="shrink-0 text-lg font-bold tabular-nums text-emerald-700">
                            {promediosColaborador.masAlto.promedioDiario} /día
                          </span>
                        </div>
                        <p className="mt-0.5 text-[11px] tabular-nums text-slate-600">
                          {promediosColaborador.masAlto.total.toLocaleString('es-SV')} gestiones ·{' '}
                          {promediosColaborador.masAlto.diasActivos} día(s) con actividad
                        </p>
                      </div>
                    )}

                    {promediosColaborador.masBajo && (
                      <div className="rounded-lg border border-amber-200 bg-amber-50/60 p-3">
                        <p className="text-[11px] font-semibold uppercase tracking-wide text-amber-900">
                          Promedio diario más bajo
                        </p>
                        <div className="mt-1 flex items-baseline justify-between gap-2">
                          <span className="truncate text-sm font-bold text-slate-900">
                            {promediosColaborador.masBajo.nombre}
                          </span>
                          <span className="shrink-0 text-lg font-bold tabular-nums text-amber-800">
                            {promediosColaborador.masBajo.promedioDiario} /día
                          </span>
                        </div>
                        <p className="mt-0.5 text-[11px] tabular-nums text-slate-600">
                          {promediosColaborador.masBajo.total.toLocaleString('es-SV')} gestiones ·{' '}
                          {promediosColaborador.masBajo.diasActivos} día(s) con actividad
                        </p>
                      </div>
                    )}
                  </div>

                  <div className="space-y-2">
                    {(() => {
                      const metaReq = kpiExigidoColaborador?.metaPorAgenteDia ?? 0
                      const maxProm = Math.max(
                        0.1,
                        metaReq,
                        ...promediosColaborador.ranking.map((r) => r.promedioDiario)
                      )
                      return promediosColaborador.ranking.map((r, idx) => {
                        const esMax =
                          promediosColaborador.masAlto?.email === r.email
                        const esMin =
                          promediosColaborador.ranking.length > 1 &&
                          promediosColaborador.masBajo?.email === r.email
                        const cumpleKpi = metaReq > 0 ? r.promedioDiario >= metaReq : true
                        const widthPct = Math.max(
                          3,
                          Math.round((r.promedioDiario / maxProm) * 100)
                        )
                        const barCls = esMax
                          ? 'bg-emerald-600'
                          : esMin
                            ? 'bg-amber-600'
                            : 'bg-mtps-navy'
                        return (
                          <div key={r.email} className="space-y-1">
                            <div className="flex items-baseline justify-between gap-2 text-xs">
                              <span className="flex min-w-0 items-center gap-2 font-medium text-slate-700">
                                <span className="w-4 shrink-0 tabular-nums text-[11px] text-slate-400">
                                  {idx + 1}.
                                </span>
                                <span className="truncate" title={r.nombre}>{r.nombre}</span>
                                {esMax && (
                                  <span className="shrink-0 rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-800">
                                    Más alto
                                  </span>
                                )}
                                {esMin && (
                                  <span className="shrink-0 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-900">
                                    Más bajo
                                  </span>
                                )}
                                {metaReq > 0 && (
                                  <span
                                    className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                                      cumpleKpi
                                        ? 'bg-sky-50 text-mtps-navy'
                                        : 'bg-rose-50 text-rose-800'
                                    }`}
                                  >
                                    {cumpleKpi ? `Sobre KPI (${metaReq})` : `Bajo KPI (${metaReq})`}
                                  </span>
                                )}
                              </span>
                              <span className="shrink-0 tabular-nums text-slate-600">
                                <strong className="font-semibold text-mtps-navy">
                                  {r.promedioDiario} /día
                                </strong>{' '}
                                <span className="text-[11px] text-slate-400">
                                  ({r.total} total)
                                </span>
                              </span>
                            </div>
                            <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                              <div
                                className={`h-full rounded-full ${barCls} transition-all`}
                                style={{ width: `${widthPct}%` }}
                              />
                            </div>
                          </div>
                        )
                      })
                    })()}
                  </div>
                </div>
              )}
            </div>
          </section>

          {/* SECCIÓN 3: ESTADÍSTICO DE PAUSAS */}
          <section className="space-y-4 rounded-xl border border-mtps-line bg-white p-5 shadow-sm">
            <div className="border-b border-mtps-line pb-3">
              <h3 className="font-display text-sm font-bold uppercase tracking-wide text-mtps-navy">
                3. Estadístico de Pausas y Estados de Calificación
              </h3>
              <p className="text-xs text-slate-500">
                Consolidado semanal de pausas bloqueantes (Alimentación, Baño,
                Descanso, Capacitación, Misión Oficial, Clínica) y estados de
                calificación (En Correo / En Buzón). Descanso: bolsa de 30 minutos diarios en fracciones; una fracción cuenta como excedida solo si supera lo que quedaba de la bolsa al iniciarla.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
              <div className="rounded-lg border border-mtps-line bg-slate-50/60 p-3">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  Total registros
                </p>
                <p className="mt-1 text-2xl font-bold tabular-nums text-mtps-navy">
                  {resPausas.total.toLocaleString('es-SV')}
                </p>
                <p className="mt-0.5 text-[11px] tabular-nums text-slate-500">
                  Acumulado: {fmtDuracionSeg(resPausas.tiempoTotalSeg)}
                </p>
              </div>

              <div className="rounded-lg border border-mtps-line bg-slate-50/60 p-3">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  Pausas bloqueantes
                </p>
                <p className="mt-1 text-2xl font-bold tabular-nums text-slate-800">
                  {resPausas.pausasBloqueantes.toLocaleString('es-SV')}
                </p>
                <p className="mt-0.5 text-[11px] tabular-nums text-slate-500">
                  Tiempo: {fmtDuracionSeg(totalesPausasTiempo.pausasSeg)}
                </p>
              </div>

              <div className="rounded-lg border border-mtps-line bg-slate-50/60 p-3">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  En Correo / Buzón
                </p>
                <p className="mt-1 text-2xl font-bold tabular-nums text-blue-800">
                  {resPausas.calificaciones.toLocaleString('es-SV')}
                </p>
                <p className="mt-0.5 text-[11px] tabular-nums text-slate-500">
                  Tiempo: {fmtDuracionSeg(totalesPausasTiempo.correoBuzonSeg)}
                </p>
              </div>

              <div className="rounded-lg border border-mtps-line bg-slate-50/60 p-3">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  Pausas excedidas
                </p>
                <p
                  className={`mt-1 text-2xl font-bold tabular-nums ${
                    resPausas.excedidas > 0 ? 'text-rose-700' : 'text-emerald-700'
                  }`}
                >
                  {resPausas.excedidas.toLocaleString('es-SV')}
                </p>
                <p className="mt-0.5 text-[11px] tabular-nums text-slate-500">
                  Cumplimiento: {cumplimientoPausasPct}%
                </p>
              </div>

              <div className="rounded-lg border border-mtps-line bg-slate-50/60 p-3">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  Promedio por registro
                </p>
                <p className="mt-1 text-2xl font-bold tabular-nums text-slate-800">
                  {fmtDuracionSeg(resPausas.tiempoPromedioSeg)}
                </p>
                <p className="mt-0.5 text-[11px] tabular-nums text-slate-500">
                  En curso: {resPausas.enCurso}
                </p>
              </div>
            </div>

            <div className="grid gap-4 lg:grid-cols-2">
              {/* Estadístico por tipo de pausa */}
              <div className="overflow-x-auto rounded-lg border border-mtps-line">
                <div className="border-b border-mtps-line bg-slate-50 px-3 py-2 text-xs font-bold uppercase tracking-wide text-mtps-navy">
                  Por tipo de pausa / estado
                </div>
                <table className="w-full text-xs">
                  <thead className="bg-slate-50/60 text-[11px] font-semibold uppercase text-slate-500">
                    <tr className="border-b border-mtps-line">
                      <th className="px-3 py-2 text-left">Pausa / Estado</th>
                      <th className="px-2 py-2 text-right">Cant.</th>
                      <th className="px-2 py-2 text-right">Exced.</th>
                      <th className="px-2 py-2 text-right">T. Total</th>
                      <th className="px-3 py-2 text-right">Prom.</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {resPausas.porTipo.length === 0 ? (
                      <tr>
                        <td
                          colSpan={5}
                          className="px-4 py-6 text-center text-slate-400"
                        >
                          Sin pausas registradas en el período.
                        </td>
                      </tr>
                    ) : (
                      resPausas.porTipo.map((t) => (
                        <tr key={t.tipo} className="hover:bg-slate-50">
                          <td className="px-3 py-2">
                            <span className="font-medium text-slate-800">
                              {t.label}
                            </span>
                            <span className="ml-1.5 text-[10px] uppercase text-slate-400">
                              {t.categoria === 'CALIFICACION'
                                ? 'Calificación'
                                : 'Bloqueante'}
                            </span>
                          </td>
                          <td className="px-2 py-2 text-right font-semibold tabular-nums text-mtps-navy">
                            {t.cantidad}
                          </td>
                          <td
                            className={`px-2 py-2 text-right tabular-nums ${
                              t.excedidas > 0
                                ? 'font-semibold text-rose-700'
                                : 'text-slate-500'
                            }`}
                          >
                            {t.excedidas}
                          </td>
                          <td className="px-2 py-2 text-right tabular-nums text-slate-700">
                            {fmtDuracionSeg(t.tiempoTotalSeg)}
                          </td>
                          <td className="px-3 py-2 text-right tabular-nums text-slate-600">
                            {fmtDuracionSeg(t.promedioSeg)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              {/* Estadístico de pausas por colaborador */}
              <div className="overflow-x-auto rounded-lg border border-mtps-line">
                <div className="border-b border-mtps-line bg-slate-50 px-3 py-2 text-xs font-bold uppercase tracking-wide text-mtps-navy">
                  Pausas por colaborador
                </div>
                <table className="w-full text-xs">
                  <thead className="bg-slate-50/60 text-[11px] font-semibold uppercase text-slate-500">
                    <tr className="border-b border-mtps-line">
                      <th className="px-3 py-2 text-left">Colaborador</th>
                      <th className="px-2 py-2 text-right">Pausas</th>
                      <th className="px-2 py-2 text-right">Correo/Buzón</th>
                      <th className="px-2 py-2 text-right">Exced.</th>
                      <th className="px-3 py-2 text-right">Tiempo total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {resPausas.porColaborador.length === 0 ? (
                      <tr>
                        <td
                          colSpan={5}
                          className="px-4 py-6 text-center text-slate-400"
                        >
                          Sin actividad de pausas por colaborador.
                        </td>
                      </tr>
                    ) : (
                      resPausas.porColaborador.map((c) => (
                        <tr key={c.email} className="hover:bg-slate-50">
                          <td className="px-3 py-2 font-medium text-slate-800" title={c.nombre}>
                            {c.nombre}
                          </td>
                          <td className="px-2 py-2 text-right tabular-nums text-slate-700">
                            {c.pausasBloqueantes}{' '}
                            <span className="text-[10px] text-slate-400">
                              ({fmtDuracionSeg(c.tiempoPausasSeg)})
                            </span>
                          </td>
                          <td className="px-2 py-2 text-right tabular-nums text-slate-700">
                            {c.calificaciones}{' '}
                            <span className="text-[10px] text-slate-400">
                              ({fmtDuracionSeg(c.tiempoCorreoBuzonSeg)})
                            </span>
                          </td>
                          <td
                            className={`px-2 py-2 text-right tabular-nums ${
                              c.excedidas > 0
                                ? 'font-semibold text-rose-700'
                                : 'text-slate-500'
                            }`}
                          >
                            {c.excedidas}
                          </td>
                          <td className="px-3 py-2 text-right font-semibold tabular-nums text-mtps-navy">
                            {fmtDuracionSeg(c.tiempoTotalSeg)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </section>

          {/* SECCIÓN 4: COMENTARIOS DEL INFORME (INCIDENTES + PISO) */}
          <section className="space-y-3 rounded-xl border border-mtps-line bg-white p-5 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-mtps-line pb-3">
              <div>
                <h3 className="font-display text-sm font-bold uppercase tracking-wide text-mtps-navy">
                  4. Comentarios del Informe (Incidentes y Piso)
                </h3>
                <p className="text-xs text-slate-500">
                  Consolidado automático desde <strong>Incidentes</strong> (formulario semanal `?page=comentarios`) y <strong>Piso</strong> (Checklists, Flash intradía y Huddle) ·{' '}
                  {totalComentarios} registro{totalComentarios === 1 ? '' : 's'}.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex rounded border border-mtps-line text-[11px]">
                  {(['TODOS', 'Incidentes', 'Piso'] as const).map((op) => (
                    <button
                      key={op}
                      type="button"
                      onClick={() => {
                        setOrigenComentarios(op)
                        setPaginaComentarios(1)
                      }}
                      className={`px-2.5 py-1 font-medium ${
                        origenComentarios === op
                          ? 'bg-mtps-navy text-white'
                          : 'text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      {op === 'TODOS' ? 'Todos' : op}
                    </button>
                  ))}
                </div>
                {maxPagCom > 1 && (
                  <div className="flex items-center gap-2 text-xs text-slate-600">
                    <button
                      type="button"
                      disabled={paginaComentarios <= 1}
                      onClick={() => setPaginaComentarios((p) => Math.max(1, p - 1))}
                      className="rounded border border-slate-300 px-2 py-1 disabled:opacity-40"
                    >
                      Anterior
                    </button>
                    <span className="tabular-nums">
                      Página {paginaComentarios} / {maxPagCom}
                    </span>
                    <button
                      type="button"
                      disabled={paginaComentarios >= maxPagCom}
                      onClick={() =>
                        setPaginaComentarios((p) => Math.min(maxPagCom, p + 1))
                      }
                      className="rounded border border-slate-300 px-2 py-1 disabled:opacity-40"
                    >
                      Siguiente
                    </button>
                  </div>
                )}
              </div>
            </div>

            <div className="overflow-x-auto rounded-lg border border-mtps-line">
              <table className="w-full min-w-[920px] text-xs">
                <thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-600">
                  <tr className="border-b border-mtps-line">
                    <th className="px-3 py-2 text-left">Origen</th>
                    <th className="px-3 py-2 text-left">Folio / Sem.</th>
                    <th className="px-3 py-2 text-left">Fecha</th>
                    <th className="px-3 py-2 text-left">Categoría / KPI</th>
                    <th className="px-2 py-2 text-left">Prio.</th>
                    <th className="px-2 py-2 text-left">Turno</th>
                    <th className="px-3 py-2 text-left">Agente(s)</th>
                    <th className="px-3 py-2 text-left">Descripción</th>
                    <th className="px-3 py-2 text-left">Acción / Impacto</th>
                    <th className="px-2 py-2 text-left">Estado</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {comentariosPagina.length === 0 ? (
                    <tr>
                      <td
                        colSpan={10}
                        className="px-4 py-6 text-center text-slate-400"
                      >
                        Sin comentarios de Incidentes ni Piso en este período.
                      </td>
                    </tr>
                  ) : (
                    comentariosPagina.map((com) => (
                      <tr key={com.id} className="align-top hover:bg-slate-50">
                        <td className="px-3 py-2 whitespace-nowrap font-semibold text-mtps-navy">
                          {com.origen}
                        </td>
                        <td className="px-3 py-2 font-mono text-[11px] text-slate-700">
                          <div className="font-semibold text-mtps-navy">{com.folio}</div>
                          <div className="text-[10px] text-slate-400">
                            Sem {com.semanaNum}
                          </div>
                        </td>
                        <td className="px-3 py-2 whitespace-nowrap tabular-nums text-slate-700">
                          {com.fecha}
                        </td>
                        <td className="px-3 py-2 text-slate-700">
                          <div className="font-medium">{com.categoria}</div>
                          {com.kpiAfectado && com.kpiAfectado !== '—' && (
                            <div className="text-[11px] text-slate-400">
                              {com.kpiAfectado}
                            </div>
                          )}
                        </td>
                        <td className="px-2 py-2 font-semibold text-slate-800">
                          {com.prioridad}
                        </td>
                        <td className="px-2 py-2 text-slate-600">
                          {com.turno}
                        </td>
                        <td className="px-3 py-2 text-slate-700">
                          {com.agentes}
                        </td>
                        <td className="max-w-xs px-3 py-2 text-slate-700">
                          {com.descripcion}
                        </td>
                        <td className="max-w-xs px-3 py-2 text-slate-600">
                          <div>{com.accion}</div>
                          {com.impactoMetricas && com.impactoMetricas !== '—' && (
                            <div className="mt-0.5 text-[11px] text-slate-400">
                              Impacto: {com.impactoMetricas}
                              {com.requiereEscalamiento === 'Si' ? ' · Escalar' : ''}
                            </div>
                          )}
                        </td>
                        <td className="px-2 py-2 whitespace-nowrap text-slate-600">
                          {com.estado}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>

            {/* 5. Quejas */}
            <section className="rounded-xl border border-mtps-line bg-white p-4 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-display text-sm font-bold uppercase tracking-wide text-mtps-navy">5. Quejas</h3>
                  <p className="text-xs text-slate-500">
                    Quejas registradas en SIAC (tipo de servicio «Buzón de quejas») en el mismo período del informe ·{' '}
                    <strong>{informe.quejas.total}</strong> queja{informe.quejas.total === 1 ? '' : 's'}.
                  </p>
                </div>
              </div>
              <div className="mt-3 grid gap-3 lg:grid-cols-2">
                {(
                  [
                    ['Por dirección denunciada', informe.quejas.porDireccion, 'Dirección'],
                    ['Por motivo', informe.quejas.porMotivo, 'Motivo'],
                  ] as const
                ).map(([titulo, filas, col]) => (
                  <div key={titulo} className="overflow-x-auto rounded-lg border border-mtps-line">
                    <p className="bg-slate-50 px-3 py-1.5 text-xs font-semibold text-mtps-navy">{titulo}</p>
                    <table className="w-full text-xs">
                      <thead className="text-[11px] uppercase tracking-wide text-slate-600">
                        <tr className="border-b border-mtps-line">
                          <th className="px-3 py-1.5 text-left">{col}</th>
                          <th className="px-3 py-1.5 text-right">Cantidad</th>
                          <th className="px-3 py-1.5 text-right">%</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {filas.length === 0 ? (
                          <tr>
                            <td colSpan={3} className="px-3 py-4 text-center text-slate-400">Sin quejas en este período.</td>
                          </tr>
                        ) : (
                          filas.map((f) => (
                            <tr key={f.key}>
                              <td className="px-3 py-1.5 text-slate-700">{f.label}</td>
                              <td className="px-3 py-1.5 text-right tabular-nums">{f.count}</td>
                              <td className="px-3 py-1.5 text-right tabular-nums">{`${f.pct.toLocaleString('es-SV', { maximumFractionDigits: 1 })} %`}</td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                ))}
              </div>
              <p className="mt-1 text-[11px] text-slate-500">
                Una queja con varios motivos cuenta en cada motivo, por eso la suma de «Por motivo» puede ser mayor que el total de quejas. El % es sobre el total de quejas.
              </p>

              <div className="mt-3 overflow-x-auto rounded-lg border border-mtps-line">
                <p className="bg-slate-50 px-3 py-1.5 text-xs font-semibold text-mtps-navy">Detalle de las quejas</p>
                <table className="w-full min-w-[920px] text-xs">
                  <thead className="text-[11px] uppercase tracking-wide text-slate-600">
                    <tr className="border-b border-mtps-line">
                      <th className="px-3 py-1.5 text-left">Fecha / hora</th>
                      <th className="px-3 py-1.5 text-left">Ticket</th>
                      <th className="px-3 py-1.5 text-left">Dirección</th>
                      <th className="px-3 py-1.5 text-left">Motivos</th>
                      <th className="px-3 py-1.5 text-left">Canal / servicio</th>
                      <th className="px-3 py-1.5 text-left">Colaborador</th>
                      <th className="px-3 py-1.5 text-left">Resumen / comentario</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {informe.quejas.detalle.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="px-3 py-4 text-center text-slate-400">Sin quejas en este período.</td>
                      </tr>
                    ) : (
                      informe.quejas.detalle.map((q, i) => (
                        <tr key={q.gestionId || i} className="align-top hover:bg-slate-50">
                          <td className="whitespace-nowrap px-3 py-1.5 tabular-nums text-slate-700">
                            {q.fechaSv}
                            {q.hora ? ` ${q.hora}` : ''}
                          </td>
                          <td className="px-3 py-1.5 font-mono text-[11px] text-slate-700">{q.ticket || '—'}</td>
                          <td className="px-3 py-1.5 text-slate-700">
                            {q.direccion}
                            {q.sede ? <div className="text-[11px] text-slate-400">Sede: {q.sede}</div> : null}
                          </td>
                          <td className="px-3 py-1.5 text-slate-700">{q.motivos.length ? q.motivos.join(' · ') : '—'}</td>
                          <td className="px-3 py-1.5 text-slate-700">
                            {q.canal || '—'}
                            <div className="text-[11px] text-slate-400">{q.tipoServicio}</div>
                          </td>
                          <td className="px-3 py-1.5 text-slate-700" title={q.colaborador || undefined}>{q.colaborador || '—'}</td>
                          <td className="max-w-sm px-3 py-1.5 text-slate-700">{q.resumen || '—'}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </section>
        </>
      )}

      {/* Modal Planta Telefónica (Ingreso manual / respaldo Sheet) */}
      {modalPlantaOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-planta-semanal-titulo"
        >
          <form
            onSubmit={guardarManualPlanta}
            className="w-full max-w-md rounded-xl border border-mtps-line bg-white p-5 shadow-xl"
          >
            <h3
              id="modal-planta-semanal-titulo"
              className="font-display text-sm font-bold uppercase tracking-wide text-mtps-navy"
            >
              Datos de Planta Telefónica ({desde} a {hasta})
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              Si aún no has actualizado el Google Sheet{' '}
              <code>tbl_transacciones</code> o deseas ajustar los totales mostrados en
              este informe, ingrésalos aquí.
            </p>

            <div className="mt-4 grid grid-cols-2 gap-3 text-xs">
              <label>
                <span className="mb-1 block font-semibold text-slate-600">
                  Contestadas
                </span>
                <input
                  type="number"
                  min={0}
                  value={formPlanta.contestadas}
                  onChange={(e) =>
                    setFormPlanta((s) => ({
                      ...s,
                      contestadas: Number(e.target.value) || 0,
                    }))
                  }
                  className="w-full rounded border border-slate-300 px-2.5 py-1.5 tabular-nums"
                />
              </label>
              <label>
                <span className="mb-1 block font-semibold text-slate-600">
                  No contestadas
                </span>
                <input
                  type="number"
                  min={0}
                  value={formPlanta.noContestadas}
                  onChange={(e) =>
                    setFormPlanta((s) => ({
                      ...s,
                      noContestadas: Number(e.target.value) || 0,
                    }))
                  }
                  className="w-full rounded border border-slate-300 px-2.5 py-1.5 tabular-nums"
                />
              </label>
              <label>
                <span className="mb-1 block font-semibold text-slate-600">
                  Duración prom. (seg)
                </span>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={formPlanta.duracionPromedioSeg}
                  onChange={(e) =>
                    setFormPlanta((s) => ({
                      ...s,
                      duracionPromedioSeg: Number(e.target.value) || 0,
                    }))
                  }
                  className="w-full rounded border border-slate-300 px-2.5 py-1.5 tabular-nums"
                />
              </label>
              <label>
                <span className="mb-1 block font-semibold text-slate-600">
                  Total operación (horas)
                </span>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={formPlanta.totalOperacionHoras}
                  onChange={(e) =>
                    setFormPlanta((s) => ({
                      ...s,
                      totalOperacionHoras: Number(e.target.value) || 0,
                    }))
                  }
                  className="w-full rounded border border-slate-300 px-2.5 py-1.5 tabular-nums"
                />
              </label>
              <label className="col-span-2">
                <span className="mb-1 block font-semibold text-slate-600">
                  Nivel de servicio (%)
                </span>
                <input
                  type="number"
                  min={0}
                  max={100}
                  step="0.01"
                  value={formPlanta.nivelServicioPct}
                  onChange={(e) =>
                    setFormPlanta((s) => ({
                      ...s,
                      nivelServicioPct: Number(e.target.value) || 0,
                    }))
                  }
                  className="w-full rounded border border-slate-300 px-2.5 py-1.5 tabular-nums"
                />
              </label>
            </div>

            <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-mtps-line pt-3">
              {plantaManual ? (
                <button
                  type="button"
                  onClick={restaurarPlantaSheet}
                  className="text-xs font-medium text-rose-700 hover:underline"
                >
                  Usar datos del Sheet / Snapshots
                </button>
              ) : (
                <span />
              )}
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setModalPlantaOpen(false)}
                  className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-mtps-navy px-4 py-1.5 text-xs font-semibold text-white hover:bg-blue-900"
                >
                  Guardar valores
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}
