/**
 * Incidentes CC V2 — formulario alineado a operación:
 * Servicios | Severidad | Usuarios → Alcance | Agente | Turno | Escalado → Descripción | Afectación | Acción
 */
import { useCallback, useEffect, useState } from 'react'
import { useAuth, hasAnyRole } from '@/core'
import { fechaSvHoy } from '@/modules/callcenter/api/llamadasDiaCc'
import { fetchUsers } from '@/modules/mantenimiento/api/usersDevices'
import { mensajePermisoFirestore } from '@/modules/callcenter/api/calidadCcConfig'
import { TURNOS_CC, type TurnoCc } from '@/modules/callcenter/api/checklistTurnoCc'
import {
  AFECTACIONES_INCIDENTE,
  ALCANCES_INCIDENTE,
  ESTADOS_INCIDENTE_CC,
  LABEL_SEVERIDAD,
  LABEL_TIPO_INCIDENTE,
  SERVICIOS_INCIDENTE_UI,
  actualizarEstadoIncidenteCc,
  guardarIncidenteCc,
  listarIncidentesCc,
  type AlcanceIncidente,
  type EstadoIncidenteCc,
  type IncidenteCc,
  type SeveridadIncidenteCc,
  type TipoIncidenteCc,
} from '@/modules/callcenter/api/incidentesCc'

type AgenteOpt = { email: string; label: string }

export function PanelIncidentesCc() {
  const auth = useAuth()
  const yo = (auth.user?.email || auth.profile?.email || '').trim().toLowerCase()
  const hoy = fechaSvHoy()
  const [servicio, setServicio] = useState<TipoIncidenteCc>('SIAC')
  const [severidad, setSeveridad] = useState<SeveridadIncidenteCc>(3)
  const [usuariosAf, setUsuariosAf] = useState('0-5')
  const [alcance, setAlcance] = useState<AlcanceIncidente>('institucional')
  const [turno, setTurno] = useState<TurnoCc | ''>('matutino')
  const [escaladoA, setEscaladoA] = useState('JEFE_CC')
  const [agentes, setAgentes] = useState<AgenteOpt[]>([])
  const [agentesTodos, setAgentesTodos] = useState(false)
  const [agentesSel, setAgentesSel] = useState<string[]>([])
  const [descripcion, setDescripcion] = useState('')
  const [afectacion, setAfectacion] = useState<string>(AFECTACIONES_INCIDENTE[0])
  const [afectacionOtro, setAfectacionOtro] = useState('')
  const [accion, setAccion] = useState('')
  const [lista, setLista] = useState<IncidenteCc[]>([])
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [msg, setMsg] = useState<string | null>(null)

  const cargar = useCallback(async () => {
    try {
      setLista(await listarIncidentesCc({ desde: hoy, hasta: hoy }))
      setErr(null)
    } catch (e) {
      setErr(mensajePermisoFirestore(e, 'consultar incidentes'))
    }
  }, [hoy])

  useEffect(() => {
    void cargar()
  }, [cargar])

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
              const nombre = [u.nombres, u.apellidos].filter(Boolean).join(' ').trim()
              const email = u.email.trim().toLowerCase()
              return { email, label: nombre ? `${nombre} · ${email}` : email }
            })
            .sort((a, b) => a.label.localeCompare(b.label, 'es'))
        )
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [])

  const toggleAgente = (email: string) => {
    setAgentesSel((p) =>
      p.includes(email) ? p.filter((x) => x !== email) : [...p, email]
    )
  }

  const guardar = async () => {
    if (!yo) return
    if (alcance === 'agente' && !agentesTodos && agentesSel.length === 0) {
      setErr('Seleccione agentes o marque «Todos los agentes CC».')
      return
    }
    setBusy(true)
    setErr(null)
    setMsg(null)
    try {
      const afectacionFinal =
        afectacion === 'Otro'
          ? afectacionOtro.trim() || 'Otro'
          : afectacion
      const row = await guardarIncidenteCc({
        tipo: servicio,
        severidad,
        descripcion,
        afectacion: afectacionFinal,
        accionInmediata: accion,
        escaladoA: severidad <= 2 ? escaladoA || 'JEFE_CC' : escaladoA,
        alcance,
        turno: turno || undefined,
        agentesTodos: alcance === 'agente' ? agentesTodos : false,
        agentesAfectados:
          alcance === 'agente' && !agentesTodos ? agentesSel : [],
        usuariosAfectados: usuariosAf,
        serviciosAfectados: [LABEL_TIPO_INCIDENTE[servicio]],
        registradoPor: yo,
      })
      setMsg(`${row.folio} registrado · estado ${row.estado}`)
      setDescripcion('')
      setAccion('')
      setAfectacionOtro('')
      setAgentesSel([])
      setAgentesTodos(false)
      await cargar()
    } catch (e) {
      setErr(mensajePermisoFirestore(e, 'registrar incidentes'))
    } finally {
      setBusy(false)
    }
  }

  const avanzar = async (id: string, estado: EstadoIncidenteCc) => {
    if (!yo) return
    setBusy(true)
    try {
      await actualizarEstadoIncidenteCc({ id, estado, por: yo })
      await cargar()
    } catch (e) {
      setErr(mensajePermisoFirestore(e, 'actualizar incidentes'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-4">
      <header>
        <h2 className="font-display text-lg font-bold uppercase tracking-wide text-mtps-navy">
          Incidentes operativos · ciclo de vida
        </h2>
        <p className="text-sm text-slate-500">
          SUP-LOG-004 / 005. Ticket formal de falla. P1–P2: escalar de inmediato. Hecho objetivo,
          sin especulación.
        </p>
      </header>

      <section className="border border-mtps-line bg-white p-3">
        <div className="mb-2 rounded bg-mtps-mist/40 px-2 py-1 text-xs text-slate-600">
          Reportado por: <strong>{yo || '—'}</strong> · Folio automático INC-…
        </div>

        {/* Línea 1 */}
        <div className="grid gap-3 sm:grid-cols-3">
          <label className="text-sm">
            <span className="siac-field-label">Servicios afectados</span>
            <select id="panelincidentescc-servicio" name="panelincidentescc-servicio"
              className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5"
              value={servicio}
              onChange={(e) => setServicio(e.target.value as TipoIncidenteCc)}
            >
              {SERVICIOS_INCIDENTE_UI.map((t) => (
                <option key={t} value={t}>
                  {LABEL_TIPO_INCIDENTE[t]}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm">
            <span className="siac-field-label">Severidad</span>
            <select id="panelincidentescc-severidad" name="panelincidentescc-severidad"
              className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5"
              value={severidad}
              onChange={(e) => setSeveridad(Number(e.target.value) as SeveridadIncidenteCc)}
            >
              {([1, 2, 3, 4] as const).map((s) => (
                <option key={s} value={s}>
                  {LABEL_SEVERIDAD[s]}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm">
            <span className="siac-field-label">Usuarios afectados</span>
            <select id="panelincidentescc-usuariosaf" name="panelincidentescc-usuariosaf"
              className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5"
              value={usuariosAf}
              onChange={(e) => setUsuariosAf(e.target.value)}
            >
              {['0-5', '6-20', '21-50', '51-100', '>100', 'desconocido'].map((u) => (
                <option key={u} value={u}>
                  {u}
                </option>
              ))}
            </select>
          </label>
        </div>

        {/* Línea 2 */}
        <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className="text-sm">
            <span className="siac-field-label">Alcance</span>
            <select id="panelincidentescc-alcance" name="panelincidentescc-alcance"
              className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5"
              value={alcance}
              onChange={(e) => {
                const v = e.target.value as AlcanceIncidente
                setAlcance(v)
                if (v !== 'agente') {
                  setAgentesSel([])
                  setAgentesTodos(false)
                }
              }}
            >
              {ALCANCES_INCIDENTE.map((a) => (
                <option key={a} value={a}>
                  {a === 'agente' ? 'Agente(s)' : 'Institucional / CC'}
                </option>
              ))}
            </select>
          </label>
          {alcance === 'agente' ? (
            <div className="text-sm sm:col-span-2 lg:col-span-1">
              <span className="siac-field-label">Agentes CC</span>
              <label className="mt-1 flex items-center gap-2 text-xs font-semibold">
                <input id="panelincidentescc-agentestodos" name="panelincidentescc-agentestodos"
                  type="checkbox"
                  checked={agentesTodos}
                  onChange={(e) => {
                    setAgentesTodos(e.target.checked)
                    if (e.target.checked) setAgentesSel([])
                  }}
                />
                Todos los agentes CC
              </label>
              {!agentesTodos ? (
                <div className="mt-1 max-h-36 overflow-y-auto rounded border border-slate-300 bg-white p-1.5 text-xs">
                  {agentes.length === 0 ? (
                    <p className="px-1 text-slate-500">Sin listado de agentes.</p>
                  ) : (
                    agentes.map((a) => (
                      <label key={a.email} className="flex gap-1.5 py-0.5">
                        <input id={`panelincidentescc-email-${a.email}`} name={`panelincidentescc-email-${a.email}`}
                          type="checkbox"
                          checked={agentesSel.includes(a.email)}
                          onChange={() => toggleAgente(a.email)}
                        />
                        <span className="truncate">{a.label}</span>
                      </label>
                    ))
                  )}
                </div>
              ) : null}
            </div>
          ) : null}
          <label className="text-sm">
            <span className="siac-field-label">Turno afectado</span>
            <select id="panelincidentescc-turno" name="panelincidentescc-turno"
              className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5"
              value={turno}
              onChange={(e) => setTurno(e.target.value as TurnoCc | '')}
            >
              <option value="">—</option>
              {TURNOS_CC.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm">
            <span className="siac-field-label">Escalado a</span>
            <input id="panelincidentescc-escaladoa" name="panelincidentescc-escaladoa"
              className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5"
              value={escaladoA}
              onChange={(e) => setEscaladoA(e.target.value)}
              placeholder="JEFE_CC / TI / Protección datos"
            />
          </label>
        </div>

        {/* Línea 3 */}
        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          <label className="text-sm sm:col-span-3 lg:col-span-1">
            <span className="siac-field-label">Descripción (hecho objetivo)</span>
            <textarea id="panelincidentescc-descripcion" name="panelincidentescc-descripcion"
              className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5"
              rows={3}
              value={descripcion}
              onChange={(e) => setDescripcion(e.target.value)}
              placeholder="Qué ocurrió, cuándo, dónde — sin especulación"
            />
          </label>
          <label className="text-sm">
            <span className="siac-field-label">Afectación</span>
            <select id="panelincidentescc-afectacion" name="panelincidentescc-afectacion"
              className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5"
              value={afectacion}
              onChange={(e) => setAfectacion(e.target.value)}
            >
              {AFECTACIONES_INCIDENTE.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>
            {afectacion === 'Otro' ? (
              <input id="panelincidentescc-afectacionotro" name="panelincidentescc-afectacionotro"
                className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5"
                value={afectacionOtro}
                onChange={(e) => setAfectacionOtro(e.target.value)}
                placeholder="Describa la afectación"
              />
            ) : null}
          </label>
          <label className="text-sm">
            <span className="siac-field-label">Acción inmediata</span>
            <textarea id="panelincidentescc-accion" name="panelincidentescc-accion"
              className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5"
              rows={3}
              value={accion}
              onChange={(e) => setAccion(e.target.value)}
              placeholder="Contención aplicada"
            />
          </label>
        </div>

        <button
          type="button"
          disabled={busy || !yo || !descripcion.trim()}
          className="mt-3 rounded bg-mtps-navy px-3 py-1.5 text-sm font-semibold text-white disabled:opacity-50"
          onClick={() => void guardar()}
        >
          Registrar incidente
        </button>
        {msg ? <span className="ml-2 text-sm text-emerald-800">{msg}</span> : null}
      </section>

      {err ? (
        <p className="rounded border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-900">
          {err}
        </p>
      ) : null}

      <section className="border border-mtps-line bg-white">
        <div className="border-b border-mtps-line bg-mtps-mist/50 px-3 py-2 text-xs font-semibold uppercase text-mtps-navy">
          Hoy · incidentes ({lista.length})
        </div>
        {lista.length === 0 ? (
          <p className="px-3 py-4 text-sm text-slate-500">Sin incidentes hoy.</p>
        ) : (
          <ul className="divide-y divide-mtps-line/60 text-sm">
            {lista.map((r) => (
              <li key={r.id} className="space-y-2 px-3 py-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <span className="font-mono text-xs font-semibold text-mtps-navy">
                      {r.folio}
                    </span>{' '}
                    <span className="rounded bg-slate-100 px-1 text-[10px] font-bold uppercase">
                      P{r.severidad}
                    </span>{' '}
                    <span className="text-xs uppercase text-slate-500">{r.estado}</span>
                    <p className="mt-0.5">{r.descripcion.slice(0, 160)}</p>
                    <p className="text-xs text-slate-500">
                      {LABEL_TIPO_INCIDENTE[r.tipo] || r.tipo}
                      {r.turno ? ` · turno ${r.turno}` : ''}
                      {r.alcance === 'agente'
                        ? r.agentesTodos
                          ? ' · todos los agentes'
                          : r.agentesAfectados?.length
                            ? ` · ${r.agentesAfectados.length} agente(s)`
                            : ''
                        : ''}{' '}
                      · {r.horaDetectado} · {r.registradoPor}
                    </p>
                  </div>
                  {r.estado !== 'cerrado' && r.estado !== 'validado' ? (
                    <div className="flex flex-wrap gap-1">
                      {ESTADOS_INCIDENTE_CC.filter(
                        (e) => e !== r.estado && e !== 'detectado'
                      )
                        .slice(0, 5)
                        .map((e) => (
                          <button
                            key={e}
                            type="button"
                            className="rounded border border-slate-300 px-1.5 py-0.5 text-[10px] font-semibold uppercase"
                            onClick={() => void avanzar(r.id, e)}
                          >
                            {e}
                          </button>
                        ))}
                    </div>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
