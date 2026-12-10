/**
 * Supervisión → «Quejas (revisión)»: el supervisor da su visto bueno a cada queja o la pasa a Monitoreo.
 * Toda decisión queda en un historial inmutable (quién, cuándo, comentario).
 */
import { useCallback, useEffect, useMemo, useState } from 'react'
import { hasAnyRole, useAuth } from '@/core'
import { fechaSvHoy } from '@/modules/callcenter/api/llamadasDiaCc'
import { fetchQuejasRevisionRangoCc } from '@/modules/callcenter/api/informeSemanalCc'
import {
  listarHistorialRevisionQueja,
  registrarDecisionQuejaCc,
} from '@/modules/callcenter/api/quejasRevisionCc'
import type { DetalleQuejaSemanalCc, ResumenQuejasSemanalCc } from '@/modules/callcenter/lib/quejasInformeSemanalCc'
import {
  CLASE_ESTADO_REVISION_QUEJA,
  LABEL_ACCION_REVISION_QUEJA,
  LABEL_ESTADO_REVISION_QUEJA,
  LABEL_RESULTADO_MONITOREO_QUEJA,
  RESULTADOS_MONITOREO_QUEJA,
  accionesPermitidasRevisionQueja,
  fechaHoraSvLegible,
  type AccionRevisionQueja,
  type EstadoRevisionQueja,
  type HistorialRevisionQueja,
  type ResultadoMonitoreoQueja,
} from '@/modules/callcenter/lib/quejasRevisionCc'

const sumar = (ymd: string, n: number) => {
  const x = new Date(`${ymd}T12:00:00Z`)
  x.setUTCDate(x.getUTCDate() + n)
  return x.toISOString().slice(0, 10)
}

/** Ciclos Jueves–Miércoles: 0 = el que está en curso, 1 = el último cerrado, etc. */
function ciclo(hoy: string, atras: number): { desde: string; hasta: string } {
  const dow = new Date(`${hoy}T12:00:00Z`).getUTCDay()
  const inicio = sumar(hoy, -((dow - 4 + 7) % 7) - 7 * atras)
  return { desde: inicio, hasta: sumar(inicio, 6) }
}

const BTN = 'rounded-lg px-3 py-1.5 text-xs font-semibold disabled:opacity-50'

export function PanelRevisionQuejasCc() {
  const auth = useAuth()
  const roles = auth.profile?.roles
  const yo = (auth.user?.email || auth.profile?.email || '').trim().toLowerCase()
  const yoNombre =
    [auth.profile?.nombres, auth.profile?.apellidos].filter(Boolean).join(' ').trim().toUpperCase() ||
    yo.split('@')[0].toUpperCase()
  const rolesRev = useMemo(
    () => ({ jefatura: hasAnyRole(roles, ['ROOT', 'ADMIN', 'JEFE_CC']), supervisor: hasAnyRole(roles, ['SUPERVISOR_CC']) }),
    [roles]
  )
  const hoy = fechaSvHoy()
  const [atras, setAtras] = useState(1)
  const rango = useMemo(() => ciclo(hoy, atras), [hoy, atras])
  const [data, setData] = useState<ResumenQuejasSemanalCc | null>(null)
  const [filtro, setFiltro] = useState<EstadoRevisionQueja | 'TODAS'>('TODAS')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [msg, setMsg] = useState<string | null>(null)
  const [sel, setSel] = useState<DetalleQuejaSemanalCc | null>(null)
  const [hist, setHist] = useState<HistorialRevisionQueja[]>([])
  const [accion, setAccion] = useState<AccionRevisionQueja | null>(null)
  const [comentario, setComentario] = useState('')
  const [resultado, setResultado] = useState<ResultadoMonitoreoQueja | ''>('')
  const [obs, setObs] = useState('')

  const cargar = useCallback(async () => {
    setBusy(true)
    setErr(null)
    try {
      setData(await fetchQuejasRevisionRangoCc(rango.desde, rango.hasta))
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }, [rango])

  useEffect(() => {
    void cargar()
  }, [cargar])

  async function abrir(q: DetalleQuejaSemanalCc) {
    setSel(q)
    setAccion(null)
    setComentario('')
    setResultado('')
    setObs('')
    setHist([])
    try {
      setHist(await listarHistorialRevisionQueja(q.gestionId))
    } catch {
      setHist([])
    }
  }

  async function guardar() {
    if (!sel || !accion) return
    setBusy(true)
    setErr(null)
    try {
      await registrarDecisionQuejaCc({
        queja: { gestionId: sel.gestionId, fechaSv: sel.fechaSv, ticket: sel.ticket, agenteEmail: sel.colaboradorEmail || '' },
        entrada: { accion, comentario, resultado, observacionMonitoreo: obs, datosIncompletos: sel.datosFaltantes.length > 0 },
        actorEmail: yo,
        actorNombre: yoNombre,
      })
      setMsg(`${LABEL_ACCION_REVISION_QUEJA[accion]} (${sel.ticket}).`)
      setSel(null)
      await cargar()
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
      setBusy(false)
    }
  }

  const lista = (data?.detalle ?? []).filter((q) => filtro === 'TODAS' || q.estadoRevision === filtro)
  const estadoSel = sel?.estadoRevision || 'PENDIENTE_REVISION'
  const permitidas = sel
    ? accionesPermitidasRevisionQueja(estadoSel as EstadoRevisionQueja, rolesRev, {
        esPropia: !!yo && sel.colaboradorEmail === yo,
      })
    : []

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end gap-3 rounded-xl border border-mtps-line bg-white p-3">
        <label className="text-xs">
          <span className="siac-field-label">Ciclo (jueves a miércoles)</span>
          <select className="mt-1 block rounded-lg border border-slate-300 px-2 py-1.5 text-sm" value={atras} onChange={(e) => setAtras(Number(e.target.value))}>
            {[0, 1, 2, 3, 4].map((n) => {
              const c = ciclo(hoy, n)
              return (
                <option key={n} value={n}>
                  {n === 0 ? 'En curso' : n === 1 ? 'Último cerrado' : `Hace ${n} ciclos`} · {c.desde} a {c.hasta}
                </option>
              )
            })}
          </select>
        </label>
        <label className="text-xs">
          <span className="siac-field-label">Estado</span>
          <select className="mt-1 block rounded-lg border border-slate-300 px-2 py-1.5 text-sm" value={filtro} onChange={(e) => setFiltro(e.target.value as EstadoRevisionQueja | 'TODAS')}>
            <option value="TODAS">Todas</option>
            {(Object.keys(LABEL_ESTADO_REVISION_QUEJA) as EstadoRevisionQueja[]).map((e) => (
              <option key={e} value={e}>
                {LABEL_ESTADO_REVISION_QUEJA[e]} {data ? `(${data.revisionConteo[e]})` : ''}
              </option>
            ))}
          </select>
        </label>
        <button type="button" className={`${BTN} bg-mtps-navy text-white`} disabled={busy} onClick={() => void cargar()}>
          {busy ? 'Cargando…' : 'Actualizar'}
        </button>
      </div>
      {err ? <p className="rounded border border-red-200 bg-red-50 p-2 text-sm text-red-800">{err}</p> : null}
      {msg ? <p className="rounded border border-emerald-200 bg-emerald-50 p-2 text-sm text-emerald-900">{msg}</p> : null}

      <div className="space-y-2">
        {lista.length === 0 && !busy ? <p className="rounded border border-slate-200 bg-white p-4 text-center text-sm text-slate-500">Sin quejas en este filtro.</p> : null}
        {lista.map((q) => (
          <div key={q.gestionId} className="rounded-xl border border-mtps-line bg-white p-3 text-xs shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-mono text-[11px] text-slate-700">
                {q.fechaSv} {q.hora} · {q.ticket} · {q.colaborador}
              </p>
              <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ${CLASE_ESTADO_REVISION_QUEJA[q.estadoRevision || 'PENDIENTE_REVISION']}`}>
                {LABEL_ESTADO_REVISION_QUEJA[q.estadoRevision || 'PENDIENTE_REVISION']}
              </span>
            </div>
            <p className="mt-1 text-slate-700">
              {q.direccion}
              {q.sede ? ` · Sede: ${q.sede}` : ''} · {q.motivos.length ? q.motivos.join(' · ') : 'Sin motivo'}
            </p>
            {q.datosFaltantes.length ? <p className="font-semibold text-red-700">Datos incompletos: falta {q.datosFaltantes.join(', ')}</p> : null}
            {q.revision?.modificadaTrasRevision ? <p className="font-semibold text-amber-800">Modificada después de la revisión.</p> : null}
            <button type="button" className={`${BTN} mt-2 border border-mtps-navy text-mtps-navy`} onClick={() => void abrir(q)}>
              Ver y revisar
            </button>
          </div>
        ))}
      </div>

      {sel ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4" role="dialog" aria-modal="true">
          <div className="max-h-[90vh] w-full max-w-3xl space-y-3 overflow-y-auto rounded-xl bg-white p-4 text-sm shadow-xl">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="font-display text-sm font-bold text-mtps-navy">Queja {sel.ticket}</h3>
                <p className="text-xs text-slate-500">{sel.fechaSv} {sel.hora} · {sel.canal} · {sel.colaborador}</p>
              </div>
              <button type="button" className={`${BTN} border border-slate-300`} onClick={() => setSel(null)}>Cerrar</button>
            </div>
            <p className="text-xs text-slate-700">
              <strong>{sel.direccion}</strong>{sel.sede ? ` · Sede: ${sel.sede}` : ''} · Motivos: {sel.motivos.length ? sel.motivos.join(' · ') : '—'}
            </p>
            {sel.datosFaltantes.length ? <p className="text-xs font-semibold text-red-700">Datos incompletos: falta {sel.datosFaltantes.join(', ')}. Para aprobarla deberá justificarlo.</p> : null}
            <div className="rounded-lg bg-slate-50 p-2">
              <p className="text-[10px] font-semibold uppercase text-slate-500">Resumen / comentario del usuario</p>
              <p className="whitespace-pre-wrap break-words text-xs">{sel.resumen || '—'}</p>
            </div>
            <div className="rounded-lg bg-slate-50 p-2">
              <p className="text-[10px] font-semibold uppercase text-slate-500">Comentario del colaborador</p>
              <p className="whitespace-pre-wrap break-words text-xs">{sel.comentarioColaborador || '—'}</p>
            </div>
            {sel.revision ? (
              <p className="text-xs text-slate-700">
                <strong>{LABEL_ESTADO_REVISION_QUEJA[sel.revision.estado]}</strong> · {sel.revision.revisadoPorNombre || sel.revision.revisadoPorEmail} · {fechaHoraSvLegible(sel.revision.revisadoEn)}
                {sel.revision.resultado ? ` · Resultado: ${LABEL_RESULTADO_MONITOREO_QUEJA[sel.revision.resultado]}` : ''}
              </p>
            ) : null}

            {permitidas.length === 0 ? (
              <p className="text-xs text-slate-500">No tiene acciones disponibles para esta queja (o es una queja que usted capturó).</p>
            ) : (
              <div className="space-y-2 rounded-lg border border-mtps-line p-2">
                <div className="flex flex-wrap gap-2">
                  {permitidas.map((a) => (
                    <button key={a} type="button" onClick={() => setAccion(a)} className={`${BTN} ${accion === a ? 'bg-mtps-navy text-white' : 'border border-mtps-navy text-mtps-navy'}`}>
                      {a === 'APROBAR' ? 'Aprobar (OK)' : a === 'ENVIAR_MONITOREO' ? 'Pasar a Monitoreo' : a === 'REGISTRAR_RESULTADO' ? 'Registrar resultado' : 'Reabrir revisión'}
                    </button>
                  ))}
                </div>
                {accion === 'REGISTRAR_RESULTADO' ? (
                  <>
                    <select className="w-full rounded-lg border border-slate-300 px-2 py-1.5 text-sm" value={resultado} onChange={(e) => setResultado(e.target.value as ResultadoMonitoreoQueja | '')}>
                      <option value="">— Resultado de Monitoreo —</option>
                      {RESULTADOS_MONITOREO_QUEJA.map((r) => <option key={r} value={r}>{LABEL_RESULTADO_MONITOREO_QUEJA[r]}</option>)}
                    </select>
                    <textarea className="w-full rounded-lg border border-slate-300 px-2 py-1.5 text-sm" rows={3} placeholder="Observación de Monitoreo (mín. 10 caracteres)" value={obs} onChange={(e) => setObs(e.target.value)} />
                  </>
                ) : accion ? (
                  <textarea className="w-full rounded-lg border border-slate-300 px-2 py-1.5 text-sm" rows={3} placeholder={accion === 'APROBAR' ? 'Comentario (obligatorio si la queja tiene datos incompletos)' : 'Comentario (mín. 10 caracteres)'} value={comentario} onChange={(e) => setComentario(e.target.value)} />
                ) : null}
                {accion ? (
                  <button type="button" disabled={busy} onClick={() => void guardar()} className={`${BTN} bg-emerald-700 text-white`}>
                    {busy ? 'Guardando…' : 'Guardar decisión'}
                  </button>
                ) : null}
              </div>
            )}

            <div>
              <p className="text-xs font-semibold text-mtps-navy">Historial (inmutable)</p>
              {hist.length === 0 ? <p className="text-xs text-slate-500">Sin decisiones registradas.</p> : (
                <ul className="mt-1 space-y-1 text-[11px] text-slate-700">
                  {hist.map((h) => (
                    <li key={h.version} className="rounded bg-slate-50 p-1.5">
                      v{h.version} · {fechaHoraSvLegible(h.revisadoEn)} · {h.revisadoPorNombre || h.revisadoPorEmail}: {LABEL_ACCION_REVISION_QUEJA[h.accion]} ({LABEL_ESTADO_REVISION_QUEJA[h.estadoAnterior]} → {LABEL_ESTADO_REVISION_QUEJA[h.estado]})
                      {h.comentario ? ` — ${h.comentario}` : ''}{h.resultado ? ` — Resultado: ${LABEL_RESULTADO_MONITOREO_QUEJA[h.resultado]}: ${h.observacionMonitoreo}` : ''}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}
