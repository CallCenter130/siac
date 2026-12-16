/**
 * Supervisión → KPI semanal → «Meta de correos».
 *
 * Mismo funcionamiento que el recálculo de la meta de llamadas, adaptado a correos:
 *  - «Colaboradores evaluados para correos (divisor)» y «Piso mínimo (correos/día)»;
 *  - «Recalcular»: simulación solo en esta sesión;
 *  - «Aplicar recálculo»: guarda divisor, piso y ciclo Jue–Mié para todos los colaboradores
 *    (doc `ccKpiRecalculoAplicado/correos`), con historial (quién, cuándo, anterior y nuevo);
 *  - vacío = comportamiento automático (divisor = agentes activos, sin piso).
 * No modifica las metas diarias ya cerradas (historial inmutable): solo hoy y los días siguientes.
 */
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useAuth } from '@/core'
import { hasAnyRole } from '@/core/auth/roles'
import { useDirectorioNombresColaboradores } from '@/core/colaboradores/useDirectorioNombresColaboradores'
import {
  aplicarKpiRecalculoCorreosCc,
  leerKpiRecalculoCorreosAplicadoCc,
  listarHistorialKpiRecalculoCorreosCc,
} from '@/modules/callcenter/api/kpiRecalculoAplicadoCc'
import { fetchMetaKpiColaboradorCc } from '@/modules/callcenter/api/metaKpiDiaCc'
import {
  cicloKpiRecalculoCc,
  mismosValoresKpiRecalculoCorreosCc,
  type HistorialKpiRecalculoCorreosCc,
  type KpiRecalculoCorreosAplicadoCc,
} from '@/modules/callcenter/lib/kpiRecalculoAplicadoCc'
import {
  calcularMetaDiariaCorreosCc,
  type ResultadoMetaDiariaCorreosCc,
} from '@/modules/callcenter/lib/kpiSemanalCc'

const fmt = (n: number) => Number(n).toLocaleString('es-SV', { maximumFractionDigits: 2 })
const horaSv = (iso: string) => {
  const ms = Date.parse(iso)
  return Number.isFinite(ms) ? new Date(ms - 6 * 3600_000).toISOString().slice(0, 16).replace('T', ' ') : '—'
}
const divisorTxt = (v: number | null) => (v === null ? 'automático (agentes activos)' : String(v))

export function SeccionMetaCorreosKpiCc(props: {
  hoy: string
  rango: { desde: string; hasta: string }
}) {
  const { hoy, rango } = props
  const auth = useAuth()
  const yoEmail = (auth.user?.email || auth.profile?.email || '').trim().toLowerCase()
  const puedeAplicar = hasAnyRole(auth.profile?.roles, ['ROOT', 'ADMIN', 'JEFE_CC'])
  const { nombreColaborador } = useDirectorioNombresColaboradores()

  const [aplicado, setAplicado] = useState<KpiRecalculoCorreosAplicadoCc | null>(null)
  const [historial, setHistorial] = useState<HistorialKpiRecalculoCorreosCc[]>([])
  const [verHistorial, setVerHistorial] = useState(false)
  const [base, setBase] = useState<ResultadoMetaDiariaCorreosCc | null>(null)
  const [colabBorrador, setColabBorrador] = useState('')
  const [pisoBorrador, setPisoBorrador] = useState('')
  const [simulacion, setSimulacion] = useState<{ colab: number | null; piso: number } | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  const [confirmar, setConfirmar] = useState(false)
  const [aplicando, setAplicando] = useState(false)

  const cargarAplicado = useCallback(async () => {
    try {
      setAplicado(await leerKpiRecalculoCorreosAplicadoCc())
    } catch {
      setAplicado(null)
    }
  }, [])
  const cargarBase = useCallback(async () => {
    try {
      const m = await fetchMetaKpiColaboradorCc({ hoy, forceRefresh: true })
      setBase(m.correos)
    } catch {
      setBase(null)
    }
  }, [hoy])
  useEffect(() => {
    void cargarAplicado()
    void cargarBase()
  }, [cargarAplicado, cargarBase])

  // Los campos muestran los valores aplicados (si los hay) mientras no haya simulación.
  useEffect(() => {
    if (simulacion) return
    setColabBorrador(aplicado?.colaboradoresEvaluadosCorreos != null ? String(aplicado.colaboradoresEvaluadosCorreos) : '')
    setPisoBorrador(aplicado && aplicado.pisoCorreosDia > 0 ? String(aplicado.pisoCorreosDia) : '')
  }, [aplicado, simulacion])

  const leerCampos = (): { colab: number | null; piso: number } | string => {
    const cTxt = colabBorrador.trim()
    const pTxt = pisoBorrador.trim()
    let colab: number | null = null
    if (cTxt !== '') {
      const c = Math.round(Number(cTxt))
      if (!Number.isFinite(c) || c < 1 || c > 100) {
        return 'Ingresa un número de colaboradores evaluados para correos entre 1 y 100, o déjalo vacío para automático.'
      }
      colab = c
    }
    let piso = 0
    if (pTxt !== '') {
      const p = Number(pTxt)
      if (!Number.isFinite(p) || p < 0 || p > 500) return 'Ingresa un piso mínimo de correos entre 0 y 500.'
      piso = Math.round(p * 100) / 100
    }
    return { colab, piso }
  }

  const recalcular = () => {
    const v = leerCampos()
    if (typeof v === 'string') {
      setAviso(v)
      return
    }
    setColabBorrador(v.colab === null ? '' : String(v.colab))
    setPisoBorrador(v.piso > 0 ? String(v.piso) : '')
    setSimulacion(v)
    setAviso(
      `Meta de correos recalculada: divisor ${divisorTxt(v.colab)}, piso ${v.piso > 0 ? `${v.piso} correos/día` : 'sin piso'} (solo esta sesión).`
    )
  }

  const valoresCampos = simulacion ?? {
    colab: aplicado?.colaboradoresEvaluadosCorreos ?? null,
    piso: aplicado?.pisoCorreosDia ?? 0,
  }

  const ciclo = useMemo(() => {
    const c = cicloKpiRecalculoCc(hoy, rango)
    if (rango.desde && rango.hasta && rango.desde <= rango.hasta && c.origen !== 'seleccionado') {
      return { desde: rango.desde, hasta: rango.hasta, origen: 'rango' as const }
    }
    return c as { desde: string; hasta: string; origen: 'seleccionado' | 'ultimo_cerrado' | 'rango' }
  }, [hoy, rango])

  const valoresAAplicar = {
    colaboradoresEvaluadosCorreos: valoresCampos.colab,
    pisoCorreosDia: valoresCampos.piso,
    cicloDesde: ciclo.desde,
    cicloHasta: ciclo.hasta,
  }
  const yaAplicado = mismosValoresKpiRecalculoCorreosCc(aplicado, valoresAAplicar)

  const metaMostrada = useMemo(() => {
    if (!base) return null
    return calcularMetaDiariaCorreosCc({
      modo: base.modo,
      totalCorreosBuzon: base.fuente === 'Buzón institucional' ? base.totalRecibidas : 0,
      totalGestionesCorreo: base.fuente === 'Gestiones correo' ? base.totalRecibidas : 0,
      dias: base.dias,
      agentesActivos: base.agentesDetectados ?? base.agentesActivos,
      colaboradoresEvaluados: valoresCampos.colab,
      pisoCorreosDia: valoresCampos.piso,
    })
  }, [base, valoresCampos.colab, valoresCampos.piso])

  const aplicar = async () => {
    if (!puedeAplicar || !yoEmail || aplicando) return
    setAplicando(true)
    try {
      const r = await aplicarKpiRecalculoCorreosCc(valoresAAplicar, yoEmail)
      await cargarAplicado()
      setSimulacion(null)
      setConfirmar(false)
      setAviso(
        r.aplicado
          ? `Meta de correos aplicada a los colaboradores: divisor ${divisorTxt(valoresAAplicar.colaboradoresEvaluadosCorreos)}, piso ${valoresAAplicar.pisoCorreosDia > 0 ? `${valoresAAplicar.pisoCorreosDia} correos/día` : 'sin piso'}, ciclo ${valoresAAplicar.cicloDesde} a ${valoresAAplicar.cicloHasta}.`
          : 'Estos valores ya estaban aplicados; no se guardó nada nuevo.'
      )
      await cargarBase()
    } catch (e) {
      setAviso(`No se pudo aplicar: ${e instanceof Error ? e.message : 'error'}`)
    } finally {
      setAplicando(false)
    }
  }

  const abrirHistorial = async () => {
    setVerHistorial((v) => !v)
    if (!verHistorial) {
      try {
        setHistorial(await listarHistorialKpiRecalculoCorreosCc(10))
      } catch {
        setHistorial([])
      }
    }
  }

  const restablecer = () => {
    setSimulacion(null)
    setAviso(null)
  }

  return (
    <div className="space-y-2 rounded-lg border-2 border-sky-700/25 bg-sky-50/40 p-4" data-testid="seccion-meta-correos-kpi">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <p className="text-[11px] font-bold uppercase tracking-wider text-mtps-navy">Meta de correos</p>
        <span className="text-2xl font-bold tabular-nums text-mtps-navy">
          {metaMostrada ? fmt(metaMostrada.metaPorAgenteDia) : '…'}
        </span>
        <span className="text-sm font-semibold text-mtps-navy/80">correos / día hábil por colaborador</span>
        {simulacion ? (
          <span className="rounded border border-amber-300 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-950">
            simulación de esta sesión
          </span>
        ) : null}
      </div>
      {metaMostrada && base ? (
        <p className="text-xs text-slate-600 tabular-nums">
          Base ({metaMostrada.fuente}):{' '}
          <strong>
            {fmt(metaMostrada.totalRecibidas)} ÷ {fmt(metaMostrada.dias)} días hábiles ÷{' '}
            {fmt(metaMostrada.agentesActivos)}{' '}
            {metaMostrada.divisorConfigurado ? 'colaborador(es) evaluados' : 'agente(s) activo(s)'} ={' '}
            {fmt(metaMostrada.metaPorDemanda ?? 0)};{' '}
            {(metaMostrada.pisoGestionesDia ?? 0) > 0
              ? `piso ${fmt(metaMostrada.pisoGestionesDia ?? 0)}${metaMostrada.pisoAplicado ? ' (aplica piso)' : ''}`
              : 'sin piso'}{' '}
            → KPI {fmt(metaMostrada.metaPorAgenteDia)}
          </strong>
        </p>
      ) : null}

      <form
        className="flex flex-wrap items-end gap-3 rounded border border-mtps-navy/15 bg-white/80 px-3 py-2 text-xs"
        onSubmit={(e) => {
          e.preventDefault()
          recalcular()
        }}
      >
        <label className="text-xs">
          <span className="siac-field-label">Colaboradores evaluados para correos (divisor)</span>
          <input
            id="seccionmetacorreos-colaboradores"
            name="seccionmetacorreos-colaboradores"
            type="number"
            min={1}
            max={100}
            step={1}
            placeholder="Automático"
            className="block w-40 rounded border border-slate-300 bg-white px-2 py-1.5"
            value={colabBorrador}
            onChange={(e) => setColabBorrador(e.target.value)}
          />
        </label>
        <label className="text-xs">
          <span className="siac-field-label">Piso mínimo (correos/día)</span>
          <input
            id="seccionmetacorreos-piso"
            name="seccionmetacorreos-piso"
            type="number"
            min={0}
            max={500}
            step={0.5}
            placeholder="Sin piso"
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
            onClick={() => setConfirmar(true)}
            disabled={yaAplicado}
            className="rounded bg-emerald-700 px-3 py-1.5 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
            title="Guarda el divisor, el piso y el ciclo Jue–Mié de la meta de correos para todos los colaboradores"
          >
            {yaAplicado ? 'Ya aplicado a los colaboradores' : 'Aplicar recálculo'}
          </button>
        ) : null}
        {simulacion ? (
          <button
            type="button"
            onClick={restablecer}
            className="rounded border border-mtps-navy px-3 py-1.5 text-sm font-semibold text-mtps-navy hover:bg-mtps-mist"
          >
            Restablecer valores guardados
          </button>
        ) : null}
        <div className="text-[11px] text-slate-600">
          <p>
            Aplicado: divisor <strong>{divisorTxt(valoresCampos.colab)}</strong> · piso{' '}
            <strong>{valoresCampos.piso > 0 ? valoresCampos.piso : 'sin piso'}</strong>
            {simulacion ? ' (ajuste de esta sesión)' : aplicado ? ' (valores aplicados)' : ' (automático)'}
          </p>
          <p>Meta correos = max(correos recibidos ÷ días hábiles ÷ colaboradores evaluados, piso mínimo)</p>
          <p>
            Ciclo Jue–Mié del recálculo: <strong>{ciclo.desde} a {ciclo.hasta}</strong>
            {ciclo.origen === 'seleccionado' ? ' (ciclo seleccionado)' : ciclo.origen === 'rango' ? ' (rango consultado)' : ' (último ciclo cerrado)'}
          </p>
          {aplicado ? (
            <p>
              Aplicado a los colaboradores por{' '}
              <span title={aplicado.aplicadoPorEmail}>{nombreColaborador({ email: aplicado.aplicadoPorEmail })}</span> el{' '}
              {horaSv(aplicado.aplicadoEn)} (hora SV) · ciclo {aplicado.cicloDesde} a {aplicado.cicloHasta}
            </p>
          ) : null}
          <p>Las metas diarias ya cerradas no cambian; el recálculo rige desde hoy.</p>
          {puedeAplicar ? (
            <button type="button" onClick={() => void abrirHistorial()} className="text-mtps-navy underline">
              {verHistorial ? 'Ocultar' : 'Ver'} historial de aplicaciones (correos)
            </button>
          ) : null}
          {verHistorial ? (
            <ul className="mt-1 space-y-0.5">
              {historial.length === 0 ? <li>Sin aplicaciones registradas.</li> : null}
              {historial.map((h) => (
                <li key={h.id}>
                  {horaSv(h.aplicadoEn)} ·{' '}
                  <span title={h.aplicadoPorEmail}>{nombreColaborador({ email: h.aplicadoPorEmail })}</span> · divisor{' '}
                  {h.anterior ? `${divisorTxt(h.anterior.colaboradoresEvaluadosCorreos)} → ` : ''}
                  {divisorTxt(h.colaboradoresEvaluadosCorreos)} · piso{' '}
                  {h.anterior ? `${h.anterior.pisoCorreosDia || 'sin piso'} → ` : ''}
                  {h.pisoCorreosDia || 'sin piso'} · ciclo {h.cicloDesde} a {h.cicloHasta}
                </li>
              ))}
            </ul>
          ) : null}
          {aviso ? <p className="font-medium text-mtps-navy">{aviso}</p> : null}
        </div>
      </form>

      {confirmar ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-3" role="dialog" aria-modal="true" aria-label="Aplicar recálculo de la meta de correos">
          <div className="w-full max-w-md rounded bg-white p-4 shadow-lg">
            <h3 className="text-sm font-bold uppercase tracking-wide text-mtps-navy">Aplicar recálculo de la meta de correos</h3>
            <p className="mt-2 text-xs text-slate-700">
              Se guardarán estos valores para <strong>todos los colaboradores</strong> (su meta de correos en el Escritorio):
            </p>
            <ul className="mt-2 space-y-1 text-xs text-slate-800">
              <li>
                Colaboradores evaluados para correos (divisor):{' '}
                {aplicado ? `${divisorTxt(aplicado.colaboradoresEvaluadosCorreos)} → ` : 'automático → '}
                <strong>{divisorTxt(valoresAAplicar.colaboradoresEvaluadosCorreos)}</strong>
              </li>
              <li>
                Piso mínimo (correos/día): {aplicado ? `${aplicado.pisoCorreosDia || 'sin piso'} → ` : 'sin piso → '}
                <strong>{valoresAAplicar.pisoCorreosDia || 'sin piso'}</strong>
              </li>
              <li>
                Ciclo Jue–Mié: <strong>{valoresAAplicar.cicloDesde} a {valoresAAplicar.cicloHasta}</strong>
              </li>
            </ul>
            <p className="mt-2 text-[11px] text-slate-500">
              Queda registrado quién lo aplica, cuándo y los valores anteriores y nuevos. Las metas diarias ya cerradas no cambian.
            </p>
            <div className="mt-3 flex justify-end gap-2">
              <button type="button" onClick={() => setConfirmar(false)} className="rounded border border-mtps-line px-3 py-1 text-xs text-slate-700">
                Cancelar
              </button>
              <button
                type="button"
                disabled={aplicando}
                onClick={() => void aplicar()}
                className="rounded bg-emerald-700 px-3 py-1 text-xs font-semibold text-white disabled:opacity-50"
              >
                {aplicando ? 'Aplicando…' : 'Aplicar'}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}
