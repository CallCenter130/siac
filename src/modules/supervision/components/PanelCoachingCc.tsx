import { useDirectorioNombresColaboradores } from '@/core/colaboradores/useDirectorioNombresColaboradores'
import { formatearNombreRegistroCc, nombreDesdeUsuarioColaborador } from '@/core/colaboradores/nombreColaboradorRegistrado'
/**
 * Coaching V2 — selecciona QA del agente + criterios en foco (sin IDs libres).
 */
import { useCallback, useEffect, useState } from 'react'
import { useAuth, hasAnyRole } from '@/core'
import { fechaSvHoy } from '@/modules/callcenter/api/llamadasDiaCc'
import { fetchUsers } from '@/modules/mantenimiento/api/usersDevices'
import {
  AREAS_DESARROLLO_COACHING,
  CAUSAS_COACHING,
  LABEL_AREA_DESARROLLO,
  LABEL_CAUSA_COACHING,
  mensajePermisoFirestore,
  type AreaDesarrolloCoaching,
  type CausaCoaching,
} from '@/modules/callcenter/api/calidadCcConfig'
import {
  MOTIVOS_COACHING_CC,
  RESULTADOS_SEGUIMIENTO_COACHING,
  guardarCoachingCc,
  listarCoachingCc,
  type CoachingCc,
  type MotivoCoachingCc,
  type ResultadoSeguimientoCoaching,
} from '@/modules/callcenter/api/coachingCc'
import { HallazgosRepetidosCoachingCc } from './HallazgosRepetidosCoachingCc'
import { invalidarCacheHallazgosSup } from '../api/pendientesSupervisorCc'
import type { HallazgoRepetidoCc } from '@/modules/callcenter/lib/hallazgosCalidadCc'
import {
  ITEMS_MONITOREO_CC,
  listarMonitoreoCalidadCc,
  type MonitoreoCalidadCc,
} from '@/modules/callcenter/api/monitoreoCalidadCc'

const LABEL_MOTIVO: Record<MotivoCoachingCc, string> = {
  qa: 'QA',
  kpi: 'KPI',
  incumplimiento: 'Incumplimiento',
  error_informacion: 'Error de información',
  error_procedimiento: 'Error de procedimiento',
  comunicacion: 'Comunicación',
  registro: 'Registro',
  queja_ciudadana: 'Queja ciudadana',
  reincidencia: 'Reincidencia',
  otro: 'Otro',
}

type AgenteOpt = { email: string; label: string }

export function PanelCoachingCc() {
  const auth = useAuth()
  const { nombreColaborador } = useDirectorioNombresColaboradores()
  const yo = (auth.user?.email || auth.profile?.email || '').trim().toLowerCase()
  const hoy = fechaSvHoy()

  const [fechaSesion, setFechaSesion] = useState(hoy)
  const [agenteEmail, setAgenteEmail] = useState('')
  const [agentes, setAgentes] = useState<AgenteOpt[]>([])
  const [periodoDesde, setPeriodoDesde] = useState(hoy)
  const [periodoHasta, setPeriodoHasta] = useState(hoy)
  const [tipo, setTipo] = useState<'formal' | 'informal'>('formal')
  const [origen, setOrigen] = useState('monitoreo')
  const [motivos, setMotivos] = useState<MotivoCoachingCc[]>(['qa'])
  const [motivoObjetivo, setMotivoObjetivo] = useState('')
  const [brecha, setBrecha] = useState('')
  const [esperado, setEsperado] = useState('')
  const [causa, setCausa] = useState<CausaCoaching | ''>('')
  const [areaDev, setAreaDev] = useState<AreaDesarrolloCoaching | ''>('')
  const [fortalezas, setFortalezas] = useState('')
  const [mejoras, setMejoras] = useState('')
  const [planAccion, setPlanAccion] = useState('')
  const [compromiso, setCompromiso] = useState('')
  const [proximoSeguimiento, setProximoSeguimiento] = useState('')
  const [resultadoSeg, setResultadoSeg] = useState<ResultadoSeguimientoCoaching>('pendiente')
  const [qaSel, setQaSel] = useState<string[]>([])
  const [criteriosFoco, setCriteriosFoco] = useState<string[]>([])
  const [qasAgente, setQasAgente] = useState<MonitoreoCalidadCc[]>([])
  const [revHallazgos, setRevHallazgos] = useState(0)

  const [lista, setLista] = useState<CoachingCc[]>([])
  const [filtroDesde, setFiltroDesde] = useState(hoy)
  const [filtroHasta, setFiltroHasta] = useState(hoy)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)
  const [err, setErr] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    void fetchUsers()
      .then((users) => {
        if (cancelled) return
        setAgentes(
          users
            .filter(
              (u) =>
                u.activo !== false &&
                u.email &&
                hasAnyRole(u.roles, ['AGENTE_CC', 'CORREO_CC', 'SUPERVISOR_CC'])
            )
            .map((u) => {
              const email = u.email.trim().toLowerCase()
              return { email, label: `${formatearNombreRegistroCc(u.nombres, u.apellidos) || nombreDesdeUsuarioColaborador(email)} · ${email}` }
            })
            .sort((a, b) => a.label.localeCompare(b.label, 'es'))
        )
      })
      .catch(() => {
        if (!cancelled) setAgentes([])
      })
    return () => {
      cancelled = true
    }
  }, [])

  const cargarLista = useCallback(async () => {
    setErr(null)
    try {
      setLista(await listarCoachingCc({ desde: filtroDesde, hasta: filtroHasta }))
    } catch (e) {
      setErr(mensajePermisoFirestore(e, 'consultar coaching'))
    }
  }, [filtroDesde, filtroHasta])

  useEffect(() => {
    void cargarLista()
  }, [cargarLista])

  useEffect(() => {
    const email = agenteEmail.trim().toLowerCase()
    if (!email.includes('@')) {
      setQasAgente([])
      setQaSel([])
      return
    }
    let cancelled = false
    void listarMonitoreoCalidadCc({
      desde: periodoDesde,
      hasta: periodoHasta,
      agenteEmail: email,
      max: 30,
    })
      .then((rows) => {
        if (cancelled) return
        setQasAgente(rows)
        setQaSel((prev) => prev.filter((id) => rows.some((r) => r.id === id)))
      })
      .catch(() => {
        if (!cancelled) setQasAgente([])
      })
    return () => {
      cancelled = true
    }
  }, [agenteEmail, periodoDesde, periodoHasta])

  const toggleMotivo = (m: MotivoCoachingCc) => {
    setMotivos((prev) => (prev.includes(m) ? prev.filter((x) => x !== m) : [...prev, m]))
  }
  const toggleQa = (id: string) => {
    setQaSel((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]))
  }
  const toggleCriterio = (id: string) => {
    setCriteriosFoco((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    )
  }

  const guardar = async () => {
    if (!yo) {
      setErr('Debe iniciar sesión')
      return
    }
    if (!qaSel.length && origen === 'monitoreo') {
      setErr('Seleccione al menos una evaluación QA de referencia')
      return
    }
    setBusy(true)
    setErr(null)
    setMsg(null)
    try {
      const seleccion = qasAgente.filter((q) => qaSel.includes(q.id))
      const row = await guardarCoachingCc({
        fechaSesion,
        agenteEmail,
        coachEmail: yo,
        periodoDesde,
        periodoHasta,
        tipo,
        origen,
        motivos,
        motivoObjetivo,
        brecha: causa
          ? `[${LABEL_CAUSA_COACHING[causa]}${areaDev ? ` · ${LABEL_AREA_DESARROLLO[areaDev]}` : ''}] ${brecha}`
          : brecha,
        comportamientoEsperado: esperado,
        fortalezas,
        mejoras,
        planAccion,
        compromisoAgente: compromiso,
        proximoSeguimiento,
        resultadoSeguimiento: resultadoSeg,
        monitoreoIds: qaSel,
        qaFolios: seleccion.map((q) => q.folio || q.id),
        criteriosFoco,
        estado: resultadoSeg === 'pendiente' ? 'abierto' : 'en_seguimiento',
      })
      setMsg(`${row.folio} guardado`)
      invalidarCacheHallazgosSup()
      setRevHallazgos((n) => n + 1)
      setMotivos(['qa'])
      setMotivoObjetivo('')
      setBrecha('')
      setEsperado('')
      setCausa('')
      setAreaDev('')
      setFortalezas('')
      setMejoras('')
      setPlanAccion('')
      setCompromiso('')
      setProximoSeguimiento('')
      setQaSel([])
      setCriteriosFoco([])
      setResultadoSeg('pendiente')
      await cargarLista()
    } catch (e) {
      setErr(mensajePermisoFirestore(e, 'registrar coaching'))
    } finally {
      setBusy(false)
    }
  }

  const prepararDesdeHallazgo = (h: HallazgoRepetidoCc) => {
    setAgenteEmail(h.agenteEmail)
    setPeriodoDesde(h.desde)
    setPeriodoHasta(h.hasta > hoy ? hoy : h.hasta)
    setOrigen('monitoreo')
    setMotivos(['reincidencia', 'qa'])
    setQaSel(h.evaluaciones.map((e) => e.id))
    if (h.tipo === 'CRITERIO') setCriteriosFoco([h.codigo])
    setMotivoObjetivo(
      `Hallazgo repetido: ${h.etiqueta} en ${h.veces} evaluaciones (${h.evaluaciones.map((e) => e.folio).join(', ')}).`
    )
    setMsg('Formulario preparado con el hallazgo repetido: complete la sesión y guarde.')
  }

  return (
    <div className="space-y-4">
      <header>
        <h2 className="font-display text-lg font-bold uppercase tracking-wide text-mtps-navy">
          Coaching · intervención y desarrollo
        </h2>
        <p className="text-sm text-slate-500">
          Flujo: <strong>QA → Coaching → Cumplimiento</strong>. Referencie evaluaciones QA del
          agente (sin escribir IDs). Criterios en foco = mismos de QA.
        </p>
      </header>

      <HallazgosRepetidosCoachingCc onPreparar={prepararDesdeHallazgo} revision={revHallazgos} />

      <section className="border border-mtps-line bg-white p-3">
        <h3 className="mb-3 text-xs font-semibold uppercase tracking-wide text-mtps-navy">
          Nueva sesión
        </h3>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <label className="text-sm">
            <span className="siac-field-label">Fecha sesión</span>
            <input id="panelcoachingcc-fechasesion" name="panelcoachingcc-fechasesion"
              type="date"
              className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5"
              value={fechaSesion}
              max={hoy}
              onChange={(e) => setFechaSesion(e.target.value || hoy)}
            />
          </label>
          <label className="text-sm sm:col-span-2">
            <span className="siac-field-label">Agente</span>
            <select id="panelcoachingcc-agenteemail" name="panelcoachingcc-agenteemail"
              className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5"
              value={agenteEmail}
              onChange={(e) => setAgenteEmail(e.target.value)}
            >
              <option value="">Seleccione agente CC…</option>
              {agentes.map((a) => (
                <option key={a.email} value={a.email}>
                  {a.label}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm">
            <span className="siac-field-label">Tipo</span>
            <select id="panelcoachingcc-tipo" name="panelcoachingcc-tipo"
              className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5"
              value={tipo}
              onChange={(e) => setTipo(e.target.value as 'formal' | 'informal')}
            >
              <option value="formal">Formal</option>
              <option value="informal">Informal</option>
            </select>
          </label>
          <label className="text-sm">
            <span className="siac-field-label">Origen</span>
            <select id="panelcoachingcc-origen" name="panelcoachingcc-origen"
              className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5"
              value={origen}
              onChange={(e) => setOrigen(e.target.value)}
            >
              <option value="monitoreo">Monitoreo QA</option>
              <option value="kpi">KPI</option>
              <option value="queja">Queja ciudadano</option>
              <option value="piso">Observación piso</option>
              <option value="escucha">Escucha planta</option>
            </select>
          </label>
          <label className="text-sm">
            <span className="siac-field-label">Resultado seguimiento</span>
            <select id="panelcoachingcc-resultadoseg" name="panelcoachingcc-resultadoseg"
              className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5"
              value={resultadoSeg}
              onChange={(e) =>
                setResultadoSeg(e.target.value as ResultadoSeguimientoCoaching)
              }
            >
              {RESULTADOS_SEGUIMIENTO_COACHING.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm">
            <span className="siac-field-label">Periodo QA desde</span>
            <input id="panelcoachingcc-periododesde" name="panelcoachingcc-periododesde"
              type="date"
              className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5"
              value={periodoDesde}
              onChange={(e) => setPeriodoDesde(e.target.value || hoy)}
            />
          </label>
          <label className="text-sm">
            <span className="siac-field-label">Periodo QA hasta</span>
            <input id="panelcoachingcc-periodohasta" name="panelcoachingcc-periodohasta"
              type="date"
              className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5"
              value={periodoHasta}
              onChange={(e) => setPeriodoHasta(e.target.value || hoy)}
            />
          </label>
          <label className="text-sm">
            <span className="siac-field-label">Fecha seguimiento</span>
            <input id="panelcoachingcc-proximoseguimiento" name="panelcoachingcc-proximoseguimiento"
              type="date"
              className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5"
              value={proximoSeguimiento}
              onChange={(e) => setProximoSeguimiento(e.target.value)}
            />
          </label>
        </div>

        <div className="mt-3 rounded border border-mtps-line bg-mtps-mist/30 p-2">
          <p className="siac-field-label mb-1">Evaluaciones QA del agente (seleccione una o más)</p>
          {!agenteEmail ? (
            <p className="text-xs text-slate-500">Seleccione agente para cargar QA.</p>
          ) : qasAgente.length === 0 ? (
            <p className="text-xs text-amber-800">
              Sin QA en el periodo. Amplíe fechas o registre monitoreo primero.
            </p>
          ) : (
            <ul className="max-h-40 space-y-1 overflow-y-auto text-sm">
              {qasAgente.map((q) => (
                <li key={q.id}>
                  <label className="flex cursor-pointer items-start gap-2">
                    <input id={`panelcoachingcc-id-${q.id}`} name={`panelcoachingcc-id-${q.id}`}
                      type="checkbox"
                      className="mt-1"
                      checked={qaSel.includes(q.id)}
                      onChange={() => toggleQa(q.id)}
                    />
                    <span>
                      <span className="font-mono text-xs font-semibold text-mtps-navy">
                        {q.folio}
                      </span>{' '}
                      · {q.fechaEvento || q.fecha} · score {q.score} · {q.clasificacion}
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="mt-3">
          <p className="siac-field-label mb-1">Criterios QA en foco</p>
          <div className="flex flex-wrap gap-2">
            {ITEMS_MONITOREO_CC.map((c) => (
              <label
                key={c.id}
                className={`cursor-pointer rounded border px-2 py-1 text-xs font-medium ${
                  criteriosFoco.includes(c.id)
                    ? 'border-mtps-navy bg-mtps-mist text-mtps-navy'
                    : 'border-slate-200 bg-white text-slate-700'
                }`}
              >
                <input id={`panelcoachingcc-id-2-${c.id}`} name={`panelcoachingcc-id-2-${c.id}`}
                  type="checkbox"
                  className="mr-1.5"
                  checked={criteriosFoco.includes(c.id)}
                  onChange={() => toggleCriterio(c.id)}
                />
                {c.label}
              </label>
            ))}
          </div>
        </div>

        <div className="mt-3">
          <p className="siac-field-label mb-1">Motivo</p>
          <div className="flex flex-wrap gap-2">
            {MOTIVOS_COACHING_CC.map((m) => (
              <label
                key={m}
                className={`cursor-pointer rounded border px-2 py-1 text-xs font-medium ${
                  motivos.includes(m)
                    ? 'border-mtps-navy bg-mtps-mist text-mtps-navy'
                    : 'border-slate-200 bg-white text-slate-700'
                }`}
              >
                <input id={`panelcoachingcc-m-${m}`} name={`panelcoachingcc-m-${m}`}
                  type="checkbox"
                  className="mr-1.5"
                  checked={motivos.includes(m)}
                  onChange={() => toggleMotivo(m)}
                />
                {LABEL_MOTIVO[m]}
              </label>
            ))}
          </div>
        </div>

        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <label className="text-sm sm:col-span-2">
            <span className="siac-field-label">Hecho objetivo</span>
            <input id="panelcoachingcc-motivoobjetivo" name="panelcoachingcc-motivoobjetivo"
              className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5"
              value={motivoObjetivo}
              onChange={(e) => setMotivoObjetivo(e.target.value)}
            />
          </label>
          <label className="text-sm">
            <span className="siac-field-label">Brecha</span>
            <textarea id="panelcoachingcc-brecha" name="panelcoachingcc-brecha"
              className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5"
              rows={2}
              value={brecha}
              onChange={(e) => setBrecha(e.target.value)}
            />
          </label>
          <label className="text-sm">
            <span className="siac-field-label">Comportamiento esperado</span>
            <textarea id="panelcoachingcc-esperado" name="panelcoachingcc-esperado"
              className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5"
              rows={2}
              value={esperado}
              onChange={(e) => setEsperado(e.target.value)}
            />
          </label>
          <label className="text-sm">
            <span className="siac-field-label">Causa</span>
            <select id="panelcoachingcc-causa" name="panelcoachingcc-causa"
              className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5"
              value={causa}
              onChange={(e) => setCausa(e.target.value as CausaCoaching | '')}
            >
              <option value="">—</option>
              {CAUSAS_COACHING.map((c) => (
                <option key={c} value={c}>
                  {LABEL_CAUSA_COACHING[c]}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm">
            <span className="siac-field-label">Área de desarrollo</span>
            <select id="panelcoachingcc-areadev" name="panelcoachingcc-areadev"
              className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5"
              value={areaDev}
              onChange={(e) => setAreaDev(e.target.value as AreaDesarrolloCoaching | '')}
            >
              <option value="">—</option>
              {AREAS_DESARROLLO_COACHING.map((a) => (
                <option key={a} value={a}>
                  {LABEL_AREA_DESARROLLO[a]}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className="text-sm">
            <span className="siac-field-label">Fortalezas</span>
            <textarea id="panelcoachingcc-fortalezas" name="panelcoachingcc-fortalezas"
              className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5"
              rows={2}
              value={fortalezas}
              onChange={(e) => setFortalezas(e.target.value)}
            />
          </label>
          <label className="text-sm">
            <span className="siac-field-label">Mejoras</span>
            <textarea id="panelcoachingcc-mejoras" name="panelcoachingcc-mejoras"
              className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5"
              rows={2}
              value={mejoras}
              onChange={(e) => setMejoras(e.target.value)}
            />
          </label>
          <label className="text-sm">
            <span className="siac-field-label">Acción de mejora</span>
            <textarea id="panelcoachingcc-planaccion" name="panelcoachingcc-planaccion"
              className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5"
              rows={2}
              value={planAccion}
              onChange={(e) => setPlanAccion(e.target.value)}
            />
          </label>
          <label className="text-sm">
            <span className="siac-field-label">Compromiso del agente</span>
            <textarea id="panelcoachingcc-compromiso" name="panelcoachingcc-compromiso"
              className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5"
              rows={2}
              value={compromiso}
              onChange={(e) => setCompromiso(e.target.value)}
            />
          </label>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={busy || !agenteEmail.trim()}
            className="rounded bg-mtps-navy px-3 py-1.5 text-sm font-semibold text-white disabled:opacity-50"
            onClick={() => void guardar()}
          >
            {busy ? 'Guardando…' : 'Guardar coaching'}
          </button>
          {msg ? <span className="text-sm text-emerald-800">{msg}</span> : null}
        </div>
      </section>

      <section className="border border-mtps-line bg-white">
        <div className="flex flex-wrap items-end justify-between gap-2 border-b border-mtps-line bg-mtps-mist/50 px-3 py-2">
          <span className="text-xs font-semibold uppercase tracking-wide text-mtps-navy">
            Sesiones
          </span>
          <div className="flex flex-wrap items-end gap-2">
            <label className="text-xs">
              Desde
              <input id="panelcoachingcc-filtrodesde" name="panelcoachingcc-filtrodesde"
                type="date"
                className="ml-1 rounded border border-slate-300 px-1.5 py-1"
                value={filtroDesde}
                onChange={(e) => setFiltroDesde(e.target.value || hoy)}
              />
            </label>
            <label className="text-xs">
              Hasta
              <input id="panelcoachingcc-filtrohasta" name="panelcoachingcc-filtrohasta"
                type="date"
                className="ml-1 rounded border border-slate-300 px-1.5 py-1"
                value={filtroHasta}
                onChange={(e) => setFiltroHasta(e.target.value || hoy)}
              />
            </label>
            <button
              type="button"
              className="rounded border border-mtps-navy px-2 py-1 text-xs font-semibold text-mtps-navy"
              onClick={() => void cargarLista()}
            >
              Actualizar
            </button>
          </div>
        </div>
        {err ? <p className="bg-red-50 px-3 py-2 text-sm text-red-900">{err}</p> : null}
        {lista.length === 0 ? (
          <p className="px-3 py-4 text-sm text-slate-500">Sin sesiones.</p>
        ) : (
          <ul className="divide-y divide-mtps-line/60 text-sm">
            {lista.map((r) => (
              <li key={r.id} className="px-3 py-2">
                <span className="font-mono text-xs font-semibold text-mtps-navy">
                  {r.folio || r.id.slice(0, 12)}
                </span>{' '}
                · {r.fechaSesion} · <span title={r.agenteEmail}>{nombreColaborador({ email: r.agenteEmail })}</span>
                {r.qaFolios?.length ? (
                  <span className="ml-2 text-xs text-slate-500">
                    QA: {r.qaFolios.join(', ')}
                  </span>
                ) : r.monitoreoIds?.length ? (
                  <span className="ml-2 text-xs text-slate-500">
                    QA ids: {r.monitoreoIds.length}
                  </span>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
