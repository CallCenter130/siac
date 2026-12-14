import { useDirectorioNombresColaboradores } from '@/core/colaboradores/useDirectorioNombresColaboradores'
import { formatearNombreRegistroCc, nombreDesdeUsuarioColaborador } from '@/core/colaboradores/nombreColaboradorRegistrado'
/**
 * PIP V2 — criterios QA + vínculos Coaching / Cumplimiento / QA.
 * Flujo: QA → Coaching → Cumplimiento → PIP → Piso.
 */
import { useCallback, useEffect, useState } from 'react'
import { useAuth, hasAnyRole } from '@/core'
import { fechaSvHoy } from '@/modules/callcenter/api/llamadasDiaCc'
import { fetchUsers } from '@/modules/mantenimiento/api/usersDevices'
import { mensajePermisoFirestore } from '@/modules/callcenter/api/calidadCcConfig'
import {
  cerrarPipCc,
  guardarPipCc,
  listarPipCc,
  objetivoDesdeCriterio,
  type PipCc,
  type PipObjetivoCc,
} from '@/modules/callcenter/api/pipCc'
import {
  ITEMS_MONITOREO_CC,
  listarMonitoreoCalidadCc,
  type MonitoreoCalidadCc,
} from '@/modules/callcenter/api/monitoreoCalidadCc'
import { listarCoachingCc, type CoachingCc } from '@/modules/callcenter/api/coachingCc'
import { listarCumplimientoCc, type CumplimientoCc } from '@/modules/callcenter/api/cumplimientoCc'

type AgenteOpt = { email: string; label: string }

function objVacio(): PipObjetivoCc {
  return { texto: '', lineaBase: '', meta: '', fuente: '', criterioId: '' }
}

export function PanelPipCc() {
  const auth = useAuth()
  const { nombreColaborador } = useDirectorioNombresColaboradores()
  const yo = (auth.user?.email || auth.profile?.email || '').trim().toLowerCase()
  const puedeCerrar = hasAnyRole(auth.profile?.roles, ['ROOT', 'ADMIN', 'JEFE_CC'])
  const hoy = fechaSvHoy()
  const mesDesde = hoy.slice(0, 8) + '01'

  const [agentes, setAgentes] = useState<AgenteOpt[]>([])
  const [agenteEmail, setAgenteEmail] = useState('')
  const [diagnostico, setDiagnostico] = useState('')
  const [apoyo, setApoyo] = useState(
    'Reciclaje semana 1 · Mentoría en vivo · Revisión semanal viernes'
  )
  const [objs, setObjs] = useState<PipObjetivoCc[]>([objVacio(), objVacio()])
  const [criteriosFoco, setCriteriosFoco] = useState<string[]>([])
  const [coachSel, setCoachSel] = useState<string[]>([])
  const [qaSel, setQaSel] = useState<string[]>([])
  const [cumpSel, setCumpSel] = useState<string[]>([])
  const [coachings, setCoachings] = useState<CoachingCc[]>([])
  const [qas, setQas] = useState<MonitoreoCalidadCc[]>([])
  const [cumplimientos, setCumplimientos] = useState<CumplimientoCc[]>([])

  const [lista, setLista] = useState<PipCc[]>([])
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [msg, setMsg] = useState<string | null>(null)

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
      setLista(await listarPipCc({ desde: mesDesde, hasta: hoy }))
      setErr(null)
    } catch (e) {
      setErr(mensajePermisoFirestore(e, 'consultar PIP'))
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
      setCumplimientos([])
      setCoachSel([])
      setQaSel([])
      setCumpSel([])
      return
    }
    let cancelled = false
    void Promise.all([
      listarCoachingCc({ desde: mesDesde, hasta: hoy, agenteEmail: email, max: 40 }),
      listarMonitoreoCalidadCc({ desde: mesDesde, hasta: hoy, agenteEmail: email, max: 40 }),
      listarCumplimientoCc({ desde: mesDesde, hasta: hoy, max: 60 }),
    ])
      .then(([c, q, cu]) => {
        if (cancelled) return
        setCoachings(c)
        setQas(q)
        setCumplimientos(cu.filter((x) => x.agenteEmail === email))
        setCoachSel((prev) => prev.filter((id) => c.some((x) => x.id === id)))
        setQaSel((prev) => prev.filter((id) => q.some((x) => x.id === id)))
        setCumpSel((prev) => prev.filter((id) => cu.some((x) => x.id === id)))
      })
      .catch(() => {
        if (!cancelled) {
          setCoachings([])
          setQas([])
          setCumplimientos([])
        }
      })
    return () => {
      cancelled = true
    }
  }, [agenteEmail, hoy, mesDesde])

  const toggleCriterio = (id: string) => {
    setCriteriosFoco((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id].slice(0, 3)
      // Sync objetivos with selected criteria (máx 3)
      setObjs((old) => {
        const byCrit = next.map((cid) => {
          const existing = old.find((o) => o.criterioId === cid)
          return existing || objetivoDesdeCriterio(cid)
        })
        while (byCrit.length < 2) byCrit.push(objVacio())
        return byCrit.slice(0, 3)
      })
      return next
    })
  }

  const guardar = async () => {
    if (!yo) return
    setBusy(true)
    setErr(null)
    setMsg(null)
    try {
      const coaches = coachings.filter((c) => coachSel.includes(c.id))
      const qs = qas.filter((q) => qaSel.includes(q.id))
      const row = await guardarPipCc({
        agenteEmail,
        supervisorEmail: yo,
        diagnostico,
        apoyoEmpresa: apoyo,
        objetivos: objs,
        coachingIds: coachSel,
        coachingFolios: coaches.map((c) => c.folio || c.id),
        qaIds: qaSel,
        qaFolios: qs.map((q) => q.folio || q.id),
        cumplimientoIds: cumpSel,
        criteriosFoco,
      })
      setMsg(`PIP ${row.folio} · vigencia hasta ${row.fechaFin}`)
      setAgenteEmail('')
      setDiagnostico('')
      setObjs([objVacio(), objVacio()])
      setCriteriosFoco([])
      setCoachSel([])
      setQaSel([])
      setCumpSel([])
      await cargar()
    } catch (e) {
      setErr(mensajePermisoFirestore(e, 'abrir PIP'))
    } finally {
      setBusy(false)
    }
  }

  const cerrar = async (id: string, estado: 'cumplio' | 'parcial' | 'no_cumplio') => {
    if (!yo || !puedeCerrar) return
    setBusy(true)
    try {
      await cerrarPipCc({
        id,
        cerradoPor: yo,
        estado,
        decision: estado === 'cumplio' ? 'Retorno a gestión normal' : 'Revisar con RH',
      })
      await cargar()
    } catch (e) {
      setErr(mensajePermisoFirestore(e, 'cerrar PIP'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-4">
      <header>
        <h2 className="font-display text-lg font-bold uppercase tracking-wide text-mtps-navy">
          Plan de mejora (PIP) · agentes
        </h2>
        <p className="text-sm text-slate-500">
          RH-PIP-008. Flujo: <strong>QA → Coaching → Cumplimiento → PIP</strong>. Criterios QA en
          foco · máx. 3 objetivos · 30 días.{' '}
          <strong>SUPERVISOR_CC abre</strong> el plan; <strong>solo JEFE_CC / ADMIN cierra</strong>.
        </p>
      </header>

      <section className="border border-mtps-line bg-white p-3">
        <label className="block text-sm">
          <span className="siac-field-label">Agente</span>
          <select id="panelpipcc-agenteemail" name="panelpipcc-agenteemail"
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

        <div className="mt-3 rounded border border-mtps-line bg-mtps-mist/30 p-2">
          <p className="siac-field-label mb-1">Coaching previos (obligatorio)</p>
          {!agenteEmail ? (
            <p className="text-xs text-slate-500">Seleccione agente.</p>
          ) : coachings.length === 0 ? (
            <p className="text-xs text-amber-800">Sin coaching en el mes. Registre coaching primero.</p>
          ) : (
            <ul className="max-h-32 space-y-1 overflow-y-auto text-sm">
              {coachings.map((c) => (
                <li key={c.id}>
                  <label className="flex gap-2">
                    <input id={`panelpipcc-id-${c.id}`} name={`panelpipcc-id-${c.id}`}
                      type="checkbox"
                      checked={coachSel.includes(c.id)}
                      onChange={() =>
                        setCoachSel((p) =>
                          p.includes(c.id) ? p.filter((x) => x !== c.id) : [...p, c.id]
                        )
                      }
                    />
                    <span>
                      <span className="font-mono text-xs font-semibold">{c.folio}</span> ·{' '}
                      {c.fechaSesion}
                      {c.qaFolios?.length ? ` · QA ${c.qaFolios.join(', ')}` : ''}
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="mt-2 rounded border border-slate-200 p-2">
          <p className="siac-field-label mb-1">QA relacionados (recomendado)</p>
          {qas.length === 0 ? (
            <p className="text-xs text-slate-500">Sin QA en el mes.</p>
          ) : (
            <ul className="max-h-28 space-y-1 overflow-y-auto text-sm">
              {qas.map((q) => (
                <li key={q.id}>
                  <label className="flex gap-2">
                    <input id={`panelpipcc-id-2-${q.id}`} name={`panelpipcc-id-2-${q.id}`}
                      type="checkbox"
                      checked={qaSel.includes(q.id)}
                      onChange={() =>
                        setQaSel((p) =>
                          p.includes(q.id) ? p.filter((x) => x !== q.id) : [...p, q.id]
                        )
                      }
                    />
                    <span>
                      {q.folio} · score {q.score} · {q.clasificacion}
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="mt-2 rounded border border-slate-200 p-2">
          <p className="siac-field-label mb-1">Cumplimientos previos (opcional)</p>
          {cumplimientos.length === 0 ? (
            <p className="text-xs text-slate-500">Sin cumplimientos en el mes.</p>
          ) : (
            <ul className="max-h-24 space-y-1 overflow-y-auto text-sm">
              {cumplimientos.map((c) => (
                <li key={c.id}>
                  <label className="flex gap-2">
                    <input id={`panelpipcc-id-3-${c.id}`} name={`panelpipcc-id-3-${c.id}`}
                      type="checkbox"
                      checked={cumpSel.includes(c.id)}
                      onChange={() =>
                        setCumpSel((p) =>
                          p.includes(c.id) ? p.filter((x) => x !== c.id) : [...p, c.id]
                        )
                      }
                    />
                    <span>
                      {c.fecha} · {c.pctCumplimiento}% · coach {c.coachingIds?.length || 0}
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="mt-3">
          <p className="siac-field-label mb-1">Criterios QA en foco (máx. 3 · mismos de monitoreo)</p>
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
                <input id={`panelpipcc-id-4-${c.id}`} name={`panelpipcc-id-4-${c.id}`}
                  type="checkbox"
                  className="mr-1.5"
                  checked={criteriosFoco.includes(c.id)}
                  onChange={() => toggleCriterio(c.id)}
                  disabled={!criteriosFoco.includes(c.id) && criteriosFoco.length >= 3}
                />
                {c.label} ({c.peso}%)
              </label>
            ))}
          </div>
        </div>

        <label className="mt-3 block text-sm">
          <span className="siac-field-label">Diagnóstico (rendimiento, no conducta grave)</span>
          <textarea id="panelpipcc-diagnostico" name="panelpipcc-diagnostico"
            className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5"
            rows={2}
            value={diagnostico}
            onChange={(e) => setDiagnostico(e.target.value)}
          />
        </label>

        <div className="mt-3 space-y-2">
          <p className="text-xs font-semibold uppercase text-mtps-navy">Objetivos (máx. 3)</p>
          {objs.map((o, i) => (
            <div key={i} className="grid gap-2 rounded border border-slate-200 p-2 sm:grid-cols-4">
              <select id={`panelpipcc-criterioid-${i}`} name={`panelpipcc-criterioid-${i}`}
                className="rounded border border-slate-300 px-2 py-1 text-sm sm:col-span-4"
                value={o.criterioId}
                onChange={(e) => {
                  const cid = e.target.value
                  const next = [...objs]
                  next[i] = cid
                    ? { ...objetivoDesdeCriterio(cid), lineaBase: o.lineaBase, meta: o.meta }
                    : { ...o, criterioId: '' }
                  setObjs(next)
                }}
              >
                <option value="">Criterio QA…</option>
                {ITEMS_MONITOREO_CC.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
              <input id={`panelpipcc-texto-${i}`} name={`panelpipcc-texto-${i}`}
                className="rounded border border-slate-300 px-2 py-1 text-sm sm:col-span-4"
                placeholder={`Objetivo ${i + 1}`}
                value={o.texto}
                onChange={(e) => {
                  const next = [...objs]
                  next[i] = { ...next[i], texto: e.target.value }
                  setObjs(next)
                }}
              />
              <input id={`panelpipcc-lineabase-${i}`} name={`panelpipcc-lineabase-${i}`}
                className="rounded border border-slate-300 px-2 py-1 text-sm"
                placeholder="Línea base"
                value={o.lineaBase}
                onChange={(e) => {
                  const next = [...objs]
                  next[i] = { ...next[i], lineaBase: e.target.value }
                  setObjs(next)
                }}
              />
              <input id={`panelpipcc-meta-${i}`} name={`panelpipcc-meta-${i}`}
                className="rounded border border-slate-300 px-2 py-1 text-sm"
                placeholder="Meta día 30"
                value={o.meta}
                onChange={(e) => {
                  const next = [...objs]
                  next[i] = { ...next[i], meta: e.target.value }
                  setObjs(next)
                }}
              />
              <input id={`panelpipcc-fuente-${i}`} name={`panelpipcc-fuente-${i}`}
                className="rounded border border-slate-300 px-2 py-1 text-sm sm:col-span-2"
                placeholder="Fuente (QA / gestiones)"
                value={o.fuente}
                onChange={(e) => {
                  const next = [...objs]
                  next[i] = { ...next[i], fuente: e.target.value }
                  setObjs(next)
                }}
              />
            </div>
          ))}
          {objs.length < 3 ? (
            <button
              type="button"
              className="text-xs font-semibold text-mtps-navy underline"
              onClick={() => setObjs((p) => [...p, objVacio()])}
            >
              + Objetivo
            </button>
          ) : null}
        </div>

        <label className="mt-3 block text-sm">
          <span className="siac-field-label">Apoyo de la empresa (obligatorio)</span>
          <textarea id="panelpipcc-apoyo" name="panelpipcc-apoyo"
            className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5"
            rows={2}
            value={apoyo}
            onChange={(e) => setApoyo(e.target.value)}
          />
        </label>

        <button
          type="button"
          disabled={busy || !agenteEmail.trim() || !coachSel.length || !criteriosFoco.length}
          className="mt-3 rounded bg-mtps-navy px-3 py-1.5 text-sm font-semibold text-white disabled:opacity-50"
          onClick={() => void guardar()}
        >
          Abrir PIP 30 días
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
          PIP del mes
        </div>
        {lista.length === 0 ? (
          <p className="px-3 py-4 text-sm text-slate-500">Sin PIP en el periodo.</p>
        ) : (
          <ul className="divide-y divide-mtps-line/60 text-sm">
            {lista.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
                <div>
                  <span className="font-semibold text-mtps-navy">{p.folio}</span> ·{' '}
                  <span title={p.agenteEmail}>{nombreColaborador({ email: p.agenteEmail })}</span>
                  <span className="ml-2 text-xs text-slate-500">
                    {p.fechaInicio} → {p.fechaFin} · {p.estado}
                  </span>
                  {p.coachingFolios?.length || p.qaFolios?.length ? (
                    <p className="text-xs text-slate-500">
                      {p.coachingFolios?.length
                        ? `Coach: ${p.coachingFolios.join(', ')}`
                        : null}
                      {p.qaFolios?.length ? ` · QA: ${p.qaFolios.join(', ')}` : null}
                      {p.criteriosFoco?.length
                        ? ` · criterios: ${p.criteriosFoco.length}`
                        : null}
                    </p>
                  ) : null}
                </div>
                {p.estado === 'activo' && puedeCerrar ? (
                  <div className="flex gap-1">
                    <button
                      type="button"
                      className="rounded bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-emerald-900"
                      onClick={() => void cerrar(p.id, 'cumplio')}
                    >
                      Cumplió
                    </button>
                    <button
                      type="button"
                      className="rounded bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-950"
                      onClick={() => void cerrar(p.id, 'parcial')}
                    >
                      Parcial
                    </button>
                    <button
                      type="button"
                      className="rounded bg-red-100 px-2 py-0.5 text-xs font-semibold text-red-900"
                      onClick={() => void cerrar(p.id, 'no_cumplio')}
                    >
                      No cumplió
                    </button>
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
