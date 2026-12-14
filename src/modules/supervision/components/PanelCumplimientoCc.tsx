import { useDirectorioNombresColaboradores } from '@/core/colaboradores/useDirectorioNombresColaboradores'
import { formatearNombreRegistroCc, nombreDesdeUsuarioColaborador } from '@/core/colaboradores/nombreColaboradorRegistrado'
/**
 * Cumplimiento V2 — criterios QA · ref coaching · servicio/dirección catálogo · responsable = auth.
 */
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useAuth, hasAnyRole } from '@/core'
import { fechaSvHoy } from '@/modules/callcenter/api/llamadasDiaCc'
import { fetchUsers } from '@/modules/mantenimiento/api/usersDevices'
import { useListasMaestras } from '@/modules/mantenimiento/hooks/useCatalog'
import { listasPorCategoria } from '@/modules/mantenimiento/lib/catalogoUnificado'
import { CC_TIPOS_SERVICIO } from '@/modules/callcenter/lib/catalogosCc'
import {
  LABEL_TIPO_INCUMPLIMIENTO,
  TIPOS_INCUMPLIMIENTO_CC,
  mensajePermisoFirestore,
  type TipoIncumplimientoCc,
} from '@/modules/callcenter/api/calidadCcConfig'
import {
  ITEMS_CUMPLIMIENTO_CC,
  criteriosCumplimientoCompletos,
  guardarCumplimientoCc,
  itemsVaciosCumplimiento,
  listarCumplimientoCc,
  pctDesdeItems,
  type CumplimientoCc,
  type ItemCumplimientoId,
  type ValorCumplimiento,
} from '@/modules/callcenter/api/cumplimientoCc'
import { listarCoachingCc, type CoachingCc } from '@/modules/callcenter/api/coachingCc'
import { listarMonitoreoCalidadCc, type MonitoreoCalidadCc } from '@/modules/callcenter/api/monitoreoCalidadCc'
import {
  ESTADOS_ACCION_CC,
  actualizarAccionCorrectivaCc,
  guardarAccionCorrectivaCc,
  listarAccionCorrectivaCc,
  type AccionCorrectivaCc,
  type EstadoAccionCc,
} from '@/modules/callcenter/api/accionCorrectivaCc'

type AgenteOpt = { email: string; label: string }

export function PanelCumplimientoCc() {
  const auth = useAuth()
  const { nombreColaborador } = useDirectorioNombresColaboradores()
  const yo = (auth.user?.email || auth.profile?.email || '').trim().toLowerCase()
  const hoy = fechaSvHoy()
  const { data: listas } = useListasMaestras(true)

  const direcciones = useMemo(() => {
    const rows = listasPorCategoria(listas || [], 'LIST_DIREC')
    return rows
      .map((r) => {
        const label = String(r.lista || r.codLista || '').trim()
        return { value: label, label }
      })
      .filter((r) => r.value)
      .sort((a, b) => a.label.localeCompare(b.label, 'es'))
  }, [listas])

  const [agentes, setAgentes] = useState<AgenteOpt[]>([])
  const [agenteEmail, setAgenteEmail] = useState('')
  const [servicio, setServicio] = useState('')
  const [direccion, setDireccion] = useState('')
  const [area, setArea] = useState('')
  const [items, setItems] = useState(() => itemsVaciosCumplimiento())
  const [tipoInc, setTipoInc] = useState<TipoIncumplimientoCc | ''>('')
  const [gravedad, setGravedad] = useState('')
  const [evidencia, setEvidencia] = useState('')
  const [accionReq, setAccionReq] = useState('')
  const [fechaLimite, setFechaLimite] = useState('')
  const [coachSel, setCoachSel] = useState<string[]>([])
  const [qaSel, setQaSel] = useState<string[]>([])
  const [coachings, setCoachings] = useState<CoachingCc[]>([])
  const [qas, setQas] = useState<MonitoreoCalidadCc[]>([])

  const [acAgente, setAcAgente] = useState('')
  const [acProblema, setAcProblema] = useState('')
  const [acCausa, setAcCausa] = useState('')
  const [acAccion, setAcAccion] = useState('')
  const [acCompromiso, setAcCompromiso] = useState('')

  const [listaCump, setListaCump] = useState<CumplimientoCc[]>([])
  const [listaAc, setListaAc] = useState<AccionCorrectivaCc[]>([])
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)
  const [err, setErr] = useState<string | null>(null)

  const pct = criteriosCumplimientoCompletos(items) ? pctDesdeItems(items) : 0
  const mesDesde = hoy.slice(0, 8) + '01'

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

  const cargar = useCallback(async () => {
    try {
      const [c, a] = await Promise.all([
        listarCumplimientoCc({ desde: mesDesde, hasta: hoy }),
        listarAccionCorrectivaCc({ desde: mesDesde, hasta: hoy }),
      ])
      setListaCump(c)
      setListaAc(a)
      setErr(null)
    } catch (e) {
      setErr(mensajePermisoFirestore(e, 'consultar cumplimiento'))
    }
  }, [hoy, mesDesde])

  useEffect(() => {
    void cargar()
  }, [cargar])

  useEffect(() => {
    const email = agenteEmail.trim().toLowerCase()
    if (!email.includes('@')) {
      setCoachings([])
      setQas([])
      setCoachSel([])
      setQaSel([])
      return
    }
    let cancelled = false
    void Promise.all([
      listarCoachingCc({ desde: mesDesde, hasta: hoy, agenteEmail: email, max: 40 }),
      listarMonitoreoCalidadCc({ desde: mesDesde, hasta: hoy, agenteEmail: email, max: 40 }),
    ])
      .then(([c, q]) => {
        if (cancelled) return
        setCoachings(c)
        setQas(q)
        setCoachSel((prev) => prev.filter((id) => c.some((x) => x.id === id)))
        setQaSel((prev) => prev.filter((id) => q.some((x) => x.id === id)))
      })
      .catch(() => {
        if (!cancelled) {
          setCoachings([])
          setQas([])
        }
      })
    return () => {
      cancelled = true
    }
  }, [agenteEmail, hoy, mesDesde])

  const setItem = (id: ItemCumplimientoId, v: ValorCumplimiento) => {
    setItems((p) => ({ ...p, [id]: v }))
  }

  const guardarCump = async () => {
    if (!yo) return
    setBusy(true)
    setErr(null)
    setMsg(null)
    try {
      const row = await guardarCumplimientoCc({
        agenteEmail,
        supervisorEmail: yo,
        servicio,
        direccion,
        area,
        coachingIds: coachSel,
        qaIds: qaSel,
        items,
        tipoIncumplimiento: tipoInc,
        gravedad,
        evidencia,
        accionRequerida: accionReq,
        fechaLimite,
      })
      setMsg(`Cumplimiento ${row.pctCumplimiento}% · responsable ${row.responsable}`)
      setItems(itemsVaciosCumplimiento())
      setCoachSel([])
      setQaSel([])
      setTipoInc('')
      setArea('')
      await cargar()
    } catch (e) {
      setErr(mensajePermisoFirestore(e, 'registrar cumplimiento'))
    } finally {
      setBusy(false)
    }
  }

  const guardarAc = async () => {
    if (!yo) return
    setBusy(true)
    setErr(null)
    setMsg(null)
    try {
      await guardarAccionCorrectivaCc({
        agenteEmail: acAgente || agenteEmail,
        supervisorEmail: yo,
        problema: acProblema,
        causa: acCausa,
        accion: acAccion,
        fechaCompromiso: acCompromiso,
        origen: 'cumplimiento',
      })
      setMsg('Acción correctiva abierta')
      setAcProblema('')
      setAcAccion('')
      await cargar()
    } catch (e) {
      setErr(mensajePermisoFirestore(e, 'registrar acción correctiva'))
    } finally {
      setBusy(false)
    }
  }

  const cerrarAc = async (id: string, estado: EstadoAccionCc) => {
    setBusy(true)
    try {
      await actualizarAccionCorrectivaCc({
        id,
        estado,
        seguimiento: { fecha: hoy, resultado: estado, observacion: `Estado → ${estado}` },
      })
      await cargar()
    } catch (e) {
      setErr(mensajePermisoFirestore(e, 'actualizar acción'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-4">
      <header>
        <h2 className="font-display text-lg font-bold uppercase tracking-wide text-mtps-navy">
          Cumplimiento institucional
        </h2>
        <p className="text-sm text-slate-500">
          Flujo: QA → Coaching → <strong>Cumplimiento</strong>. Mismos criterios QA. Referencia
          obligatoria a coaching; QA opcional. Responsable = quien levanta (usted).
        </p>
      </header>

      <section className="border border-mtps-line bg-white p-3">
        <div className="mb-2 rounded bg-mtps-mist/40 px-2 py-1 text-xs text-slate-600">
          Responsable (quien levanta): <strong>{yo || '—'}</strong>
        </div>
        <div className="grid gap-2 sm:grid-cols-2">
          <label className="text-sm sm:col-span-2">
            <span className="siac-field-label">Agente</span>
            <select id="panelcumplimientocc-agenteemail" name="panelcumplimientocc-agenteemail"
              className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5"
              value={agenteEmail}
              onChange={(e) => setAgenteEmail(e.target.value)}
            >
              <option value="">Seleccione…</option>
              {agentes.map((a) => (
                <option key={a.email} value={a.email}>
                  {a.label}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm">
            <span className="siac-field-label">Tipo de servicio</span>
            <select id="panelcumplimientocc-servicio" name="panelcumplimientocc-servicio"
              className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5"
              value={servicio}
              onChange={(e) => setServicio(e.target.value)}
            >
              <option value="">—</option>
              {CC_TIPOS_SERVICIO.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm">
            <span className="siac-field-label">Dirección</span>
            <select id="panelcumplimientocc-direccion" name="panelcumplimientocc-direccion"
              className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5"
              value={direccion}
              onChange={(e) => setDireccion(e.target.value)}
            >
              <option value="">—</option>
              {direcciones.map((d) => (
                <option key={d.value} value={d.value}>
                  {d.label}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm sm:col-span-2">
            <span className="siac-field-label">Área</span>
            <input id="panelcumplimientocc-area" name="panelcumplimientocc-area"
              className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5"
              value={area}
              onChange={(e) => setArea(e.target.value)}
              placeholder="Área / unidad operativa"
            />
          </label>
        </div>

        <div className="mt-3 rounded border border-mtps-line bg-mtps-mist/30 p-2">
          <p className="siac-field-label mb-1">Coaching de referencia (obligatorio)</p>
          {!agenteEmail ? (
            <p className="text-xs text-slate-500">Seleccione agente.</p>
          ) : coachings.length === 0 ? (
            <p className="text-xs text-amber-800">
              Sin coaching este mes para el agente. Registre coaching primero.
            </p>
          ) : (
            <ul className="max-h-36 space-y-1 overflow-y-auto text-sm">
              {coachings.map((c) => (
                <li key={c.id}>
                  <label className="flex gap-2">
                    <input id={`panelcumplimientocc-id-${c.id}`} name={`panelcumplimientocc-id-${c.id}`}
                      type="checkbox"
                      checked={coachSel.includes(c.id)}
                      onChange={() =>
                        setCoachSel((p) =>
                          p.includes(c.id) ? p.filter((x) => x !== c.id) : [...p, c.id]
                        )
                      }
                    />
                    <span>
                      <span className="font-mono text-xs font-semibold">{c.folio || c.id.slice(0, 10)}</span>{' '}
                      · {c.fechaSesion} · {c.brecha?.slice(0, 60) || c.motivoObjetivo || '—'}
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="mt-2 rounded border border-slate-200 p-2">
          <p className="siac-field-label mb-1">QA relacionados (opcional)</p>
          {qas.length === 0 ? (
            <p className="text-xs text-slate-500">Sin QA en el mes / agente.</p>
          ) : (
            <ul className="max-h-28 space-y-1 overflow-y-auto text-sm">
              {qas.map((q) => (
                <li key={q.id}>
                  <label className="flex gap-2">
                    <input id={`panelcumplimientocc-id-2-${q.id}`} name={`panelcumplimientocc-id-2-${q.id}`}
                      type="checkbox"
                      checked={qaSel.includes(q.id)}
                      onChange={() =>
                        setQaSel((p) =>
                          p.includes(q.id) ? p.filter((x) => x !== q.id) : [...p, q.id]
                        )
                      }
                    />
                    <span>
                      {q.folio} · {q.fecha} · {q.score}
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="mt-3 space-y-1">
          <p className="text-xs font-semibold uppercase text-mtps-navy">
            Criterios QA (sin valor previo — evite sesgo)
          </p>
          {ITEMS_CUMPLIMIENTO_CC.map((it) => (
            <li key={it.id} className="flex list-none flex-wrap items-center justify-between gap-2 text-sm">
              <span>
                {it.label}{' '}
                <span className="text-xs text-slate-500">({it.peso}%)</span>
              </span>
              <select id={`panelcumplimientocc-id-3-${it.id}`} name={`panelcumplimientocc-id-3-${it.id}`}
                className={`rounded border px-2 py-1 ${
                  !items[it.id] ? 'border-amber-400 bg-amber-50' : 'border-slate-300'
                }`}
                value={items[it.id] || ''}
                onChange={(e) => setItem(it.id, e.target.value as ValorCumplimiento)}
              >
                <option value="">—</option>
                <option value="cumple">Cumple</option>
                <option value="no_cumple">No cumple</option>
                <option value="na">N/A</option>
              </select>
            </li>
          ))}
          <p className="text-sm font-semibold text-mtps-navy">
            % cumplimiento aplicables: {criteriosCumplimientoCompletos(items) ? pct : '—'}
          </p>
        </div>

        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          <label className="text-sm">
            <span className="siac-field-label">Tipo de incumplimiento</span>
            <select id="panelcumplimientocc-tipoinc" name="panelcumplimientocc-tipoinc"
              className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5"
              value={tipoInc}
              onChange={(e) => setTipoInc(e.target.value as TipoIncumplimientoCc | '')}
            >
              <option value="">— (si todo cumple)</option>
              {TIPOS_INCUMPLIMIENTO_CC.map((t) => (
                <option key={t} value={t}>
                  {LABEL_TIPO_INCUMPLIMIENTO[t]}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm">
            <span className="siac-field-label">Gravedad</span>
            <select id="panelcumplimientocc-gravedad" name="panelcumplimientocc-gravedad"
              className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5"
              value={gravedad}
              onChange={(e) => setGravedad(e.target.value)}
            >
              <option value="">—</option>
              <option value="baja">Baja</option>
              <option value="media">Media</option>
              <option value="alta">Alta</option>
            </select>
          </label>
          <label className="text-sm sm:col-span-2">
            <span className="siac-field-label">Evidencia</span>
            <input id="panelcumplimientocc-evidencia" name="panelcumplimientocc-evidencia"
              className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5"
              value={evidencia}
              onChange={(e) => setEvidencia(e.target.value)}
            />
          </label>
          <label className="text-sm sm:col-span-2">
            <span className="siac-field-label">Acción requerida</span>
            <input id="panelcumplimientocc-accionreq" name="panelcumplimientocc-accionreq"
              className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5"
              value={accionReq}
              onChange={(e) => setAccionReq(e.target.value)}
            />
          </label>
          <label className="text-sm">
            <span className="siac-field-label">Fecha límite</span>
            <input id="panelcumplimientocc-fechalimite" name="panelcumplimientocc-fechalimite"
              type="date"
              className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5"
              value={fechaLimite}
              onChange={(e) => setFechaLimite(e.target.value)}
            />
          </label>
        </div>

        <button
          type="button"
          disabled={
            busy ||
            !agenteEmail.trim() ||
            !coachSel.length ||
            !criteriosCumplimientoCompletos(items)
          }
          className="mt-3 rounded bg-mtps-navy px-3 py-1.5 text-sm font-semibold text-white disabled:opacity-50"
          onClick={() => void guardarCump()}
        >
          Guardar cumplimiento
        </button>
      </section>

      <section className="border border-mtps-line bg-white p-3">
        <h3 className="mb-2 text-xs font-semibold uppercase text-mtps-navy">
          Acción correctiva (piso)
        </h3>
        <div className="grid gap-2 sm:grid-cols-2">
          <label className="text-sm sm:col-span-2">
            <span className="siac-field-label">Agente</span>
            <select id="panelcumplimientocc-agenteemail-2" name="panelcumplimientocc-agenteemail-2"
              className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5"
              value={acAgente || agenteEmail}
              onChange={(e) => setAcAgente(e.target.value)}
            >
              <option value="">—</option>
              {agentes.map((a) => (
                <option key={a.email} value={a.email}>
                  {a.label}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm sm:col-span-2">
            <span className="siac-field-label">Problema</span>
            <textarea id="panelcumplimientocc-acproblema" name="panelcumplimientocc-acproblema"
              className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5"
              rows={2}
              value={acProblema}
              onChange={(e) => setAcProblema(e.target.value)}
            />
          </label>
          <label className="text-sm">
            <span className="siac-field-label">Causa</span>
            <input id="panelcumplimientocc-accausa" name="panelcumplimientocc-accausa"
              className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5"
              value={acCausa}
              onChange={(e) => setAcCausa(e.target.value)}
            />
          </label>
          <label className="text-sm">
            <span className="siac-field-label">Fecha compromiso</span>
            <input id="panelcumplimientocc-accompromiso" name="panelcumplimientocc-accompromiso"
              type="date"
              className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5"
              value={acCompromiso}
              onChange={(e) => setAcCompromiso(e.target.value)}
            />
          </label>
          <label className="text-sm sm:col-span-2">
            <span className="siac-field-label">Acción</span>
            <textarea id="panelcumplimientocc-acaccion" name="panelcumplimientocc-acaccion"
              className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5"
              rows={2}
              value={acAccion}
              onChange={(e) => setAcAccion(e.target.value)}
            />
          </label>
        </div>
        <button
          type="button"
          disabled={busy || !(acAgente || agenteEmail) || !acProblema.trim() || !acAccion.trim()}
          className="mt-3 rounded border border-mtps-navy px-3 py-1.5 text-sm font-semibold text-mtps-navy disabled:opacity-50"
          onClick={() => void guardarAc()}
        >
          Abrir acción
        </button>
      </section>

      {msg ? <p className="text-sm text-emerald-800">{msg}</p> : null}
      {err ? (
        <p className="rounded border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-900">
          {err}
        </p>
      ) : null}

      <section className="border border-mtps-line bg-white">
        <div className="border-b border-mtps-line bg-mtps-mist/50 px-3 py-2 text-xs font-semibold uppercase text-mtps-navy">
          Mes · cumplimientos ({listaCump.length}) · acciones ({listaAc.length})
        </div>
        <ul className="divide-y divide-mtps-line/60 text-sm">
          {listaAc.map((a) => (
            <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
              <div>
                <span className="font-semibold text-mtps-navy">{a.estado}</span> ·{' '}
                <span title={a.agenteEmail}>{nombreColaborador({ email: a.agenteEmail })}</span> ·{' '}
                {a.problema.slice(0, 80)}
              </div>
              {a.estado === 'abierta' || a.estado === 'en_seguimiento' ? (
                <div className="flex gap-1">
                  {ESTADOS_ACCION_CC.filter((e) => e !== 'abierta').slice(0, 4).map((e) => (
                    <button
                      key={e}
                      type="button"
                      className="rounded border border-slate-300 px-1.5 py-0.5 text-[10px] font-semibold uppercase"
                      onClick={() => void cerrarAc(a.id, e)}
                    >
                      {e}
                    </button>
                  ))}
                </div>
              ) : null}
            </li>
          ))}
          {listaCump.slice(0, 12).map((c) => (
            <li key={c.id} className="px-3 py-2 text-xs text-slate-600">
              Cumplimiento {c.pctCumplimiento}% ·{' '}
              <span title={c.agenteEmail}>{nombreColaborador({ email: c.agenteEmail })}</span> · {c.fecha} · coach{' '}
              {c.coachingIds?.length || 0} · resp.{' '}
              <span title={c.responsable || c.supervisorEmail}>{nombreColaborador(c.responsable || c.supervisorEmail)}</span>
            </li>
          ))}
          {!listaAc.length && !listaCump.length ? (
            <li className="px-3 py-3 text-slate-500">Sin registros este mes.</li>
          ) : null}
        </ul>
      </section>
    </div>
  )
}
