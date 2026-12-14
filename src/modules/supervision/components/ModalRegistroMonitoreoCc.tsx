/**
 * Registro de QA / Monitoreo: evaluación completa en solo lectura (criterios, puntajes, error crítico,
 * observaciones, evaluador, gestión vinculada e historial de ediciones) y, para jefatura, ADMIN y ROOT,
 * edición con motivo obligatorio e historial inmutable.
 */
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useAuth } from '@/core'
import { useDirectorioNombresColaboradores } from '@/core/colaboradores/useDirectorioNombresColaboradores'
import { resolverNombreColaborador } from '@/core/colaboradores/nombreColaboradorRegistrado'
import { leerGestionConsultaCc } from '@/modules/callcenter/api/consultaGestionesCc'
import {
  ESCALA_CONDUCTUAL_QA,
  LABEL_MEDIO_EVALUACION,
  LABEL_RESULTADO_INTERACCION,
  LABEL_TIPO_INTERACCION,
  mensajePermisoFirestore,
  type MedioEvaluacionQa,
} from '@/modules/callcenter/api/calidadCcConfig'
import {
  BANDERAS_ROJAS_CC,
  ERRORES_CRITICOS_QA,
  ITEMS_MONITOREO_CC,
  LABEL_BANDERA_ROJA_CC,
  LABEL_ERROR_CRITICO_QA,
  type BanderaRojaCc,
  type ErrorCriticoQa,
} from '@/modules/callcenter/api/monitoreoCalidadCc'
import {
  editarEvaluacionQaCc,
  leerEvaluacionQaCc,
  listarHistorialEdicionQaCc,
  type EvaluacionEditableQa,
} from '@/modules/callcenter/api/edicionMonitoreoCc'
import { LABEL_ORIGEN_EVALUACION_QA, origenEvaluacionQa } from '@/modules/callcenter/lib/calidadVinculadaCc'
import {
  AVISO_EDICION_QA_QUEJA,
  MOTIVO_EDICION_QA_MAX,
  cambiosDesdeEvaluacionQa,
  puedeEditarRegistroQaCc,
  validarMotivoEdicionQa,
  valoresResultantesEdicionQa,
  type CambiosEdicionQa,
  type HistorialEdicionQa,
  type ValoresEdicionQa,
} from '@/modules/callcenter/lib/edicionMonitoreoCc'
import type { FilaGestionConsultaCc } from '@/modules/callcenter/lib/consultaGestionesCc'
import { invalidarCacheHallazgosSup } from '../api/pendientesSupervisorCc'
import { DetalleGestionSoloLecturaCc } from './DetalleGestionSoloLecturaCc'

function fechaHora(iso: string): string {
  if (!iso) return '—'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  return d.toLocaleString('es-SV', { timeZone: 'America/El_Salvador', dateStyle: 'short', timeStyle: 'short' })
}

function Texto({ etiqueta, valor }: { etiqueta: string; valor?: string }) {
  return (
    <div>
      <p className="siac-field-label">{etiqueta}</p>
      <p className="whitespace-pre-wrap break-words text-sm">{valor?.trim() ? valor : '—'}</p>
    </div>
  )
}

function resumenCambios(antes: ValoresEdicionQa, despues: ValoresEdicionQa): string[] {
  const out: string[] = []
  for (const it of ITEMS_MONITOREO_CC) {
    const a = Number(antes.items?.[it.id]) || 0
    const b = Number(despues.items?.[it.id]) || 0
    if (a !== b) out.push(`${it.label}: ${a} → ${b}`)
  }
  if (antes.score !== despues.score) out.push(`Puntaje: ${antes.score} → ${despues.score}`)
  if (Boolean(antes.incumplimientoCritico) !== Boolean(despues.incumplimientoCritico)) {
    out.push(`Incumplimiento crítico: ${antes.incumplimientoCritico ? 'sí' : 'no'} → ${despues.incumplimientoCritico ? 'sí' : 'no'}`)
  }
  const errs = (v: ValoresEdicionQa) => (v.erroresCriticos || []).map((e) => LABEL_ERROR_CRITICO_QA[e] || e).join(', ') || 'ninguno'
  if (errs(antes) !== errs(despues)) out.push(`Errores críticos: ${errs(antes)} → ${errs(despues)}`)
  const ban = (v: ValoresEdicionQa) => (v.banderasRojas || []).map((e) => LABEL_BANDERA_ROJA_CC[e] || e).join(', ') || 'ninguna'
  if (ban(antes) !== ban(despues)) out.push(`Alertas de integridad: ${ban(antes)} → ${ban(despues)}`)
  const textos: [keyof ValoresEdicionQa, string][] = [
    ['hechoObservado', 'Hecho observado'],
    ['evidencia', 'Evidencia'],
    ['impacto', 'Impacto'],
    ['comentario', 'Observación'],
  ]
  for (const [k, l] of textos) if ((antes[k] || '') !== (despues[k] || '')) out.push(`${l}: «${antes[k] || '—'}» → «${despues[k] || '—'}»`)
  return out
}

export function ModalRegistroMonitoreoCc({
  id,
  onCerrar,
  onEditado,
}: {
  id: string
  onCerrar: () => void
  onEditado?: (ev: EvaluacionEditableQa) => void
}) {
  const auth = useAuth()
  const roles = auth.profile?.roles
  const puedeEditar = puedeEditarRegistroQaCc(roles)
  const { nombreColaborador } = useDirectorioNombresColaboradores()
  const yo = (auth.user?.email || auth.profile?.email || '').trim().toLowerCase()
  const yoNombre = resolverNombreColaborador({
    email: yo,
    nombreGuardado: [auth.profile?.nombres, auth.profile?.apellidos].filter(Boolean).join(' '),
  })

  const [ev, setEv] = useState<EvaluacionEditableQa | null>(null)
  const [hist, setHist] = useState<HistorialEdicionQa[]>([])
  const [gestion, setGestion] = useState<FilaGestionConsultaCc | null>(null)
  const [verGestion, setVerGestion] = useState(false)
  const [cargando, setCargando] = useState(true)
  const [err, setErr] = useState<string | null>(null)
  const [editando, setEditando] = useState(false)
  const [cambios, setCambios] = useState<CambiosEdicionQa | null>(null)
  const [motivo, setMotivo] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)

  const cargar = useCallback(async () => {
    setCargando(true)
    setErr(null)
    try {
      const e = await leerEvaluacionQaCc(id)
      setEv(e)
      if (!e) setErr('No se encontró la evaluación.')
      setHist(await listarHistorialEdicionQaCc(id).catch(() => []))
    } catch (e) {
      setErr(mensajePermisoFirestore(e, 'consultar la evaluación de calidad'))
    } finally {
      setCargando(false)
    }
  }, [id])

  useEffect(() => {
    void cargar()
  }, [cargar])

  useEffect(() => {
    const g = ev?.gestionId
    if (!g) {
      setGestion(null)
      return
    }
    let vivo = true
    void leerGestionConsultaCc(g)
      .then((f) => vivo && setGestion(f))
      .catch(() => vivo && setGestion(null))
    return () => {
      vivo = false
    }
  }, [ev?.gestionId])

  const origen = ev ? origenEvaluacionQa(ev) : 'MUESTREO'
  const esPropia = Boolean(ev && ev.agenteEmail.trim().toLowerCase() === yo)

  const vista = useMemo(() => {
    if (!cambios) return null
    try {
      return valoresResultantesEdicionQa(cambios, ev || undefined)
    } catch {
      return null
    }
  }, [cambios, ev])

  const iniciarEdicion = () => {
    if (!ev) return
    setCambios(cambiosDesdeEvaluacionQa(ev))
    setMotivo('')
    setErr(null)
    setMsg(null)
    setEditando(true)
  }

  const guardar = async () => {
    if (!cambios) return
    const e = validarMotivoEdicionQa(motivo)
    if (e) {
      setErr(e)
      return
    }
    setBusy(true)
    setErr(null)
    try {
      const nuevo = await editarEvaluacionQaCc({ id, cambios, motivo, editorEmail: yo, editorNombre: yoNombre })
      invalidarCacheHallazgosSup()
      setEv(nuevo)
      setHist(await listarHistorialEdicionQaCc(id).catch(() => hist))
      setEditando(false)
      setMsg(`Evaluación ${nuevo.folio} actualizada: ${nuevo.score}/100 · ${nuevo.clasificacion}.`)
      onEditado?.(nuevo)
    } catch (x) {
      setErr(mensajePermisoFirestore(x, 'editar la evaluación de calidad'))
    } finally {
      setBusy(false)
    }
  }

  const toggle = <T extends string>(campo: 'erroresCriticos' | 'banderasRojas', v: T) =>
    setCambios((c) => {
      if (!c) return c
      const lista = c[campo] as string[]
      return { ...c, [campo]: lista.includes(v) ? lista.filter((x) => x !== v) : [...lista, v] }
    })

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/50 p-4" role="dialog" aria-modal="true">
      <div className="max-h-[92vh] w-full max-w-4xl space-y-3 overflow-y-auto rounded-xl bg-white p-4 shadow-xl">
        <div className="flex items-start justify-between gap-2">
          <h3 className="font-display text-sm font-bold uppercase tracking-wide text-mtps-navy">
            Evaluación de calidad {ev ? <span className="font-mono">{ev.folio}</span> : null}
            {editando ? ' · Editando' : ' · Solo lectura'}
          </h3>
          <button type="button" className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold" onClick={onCerrar}>
            Cerrar
          </button>
        </div>
        {cargando ? <p className="text-sm text-slate-500">Cargando…</p> : null}
        {err ? <p className="rounded border border-red-200 bg-red-50 p-2 text-sm text-red-800">{err}</p> : null}
        {msg ? <p className="rounded border border-emerald-200 bg-emerald-50 p-2 text-sm text-emerald-900">{msg}</p> : null}

        {ev ? (
          <>
            <section className={`rounded-lg border p-3 text-sm ${ev.aprobado ? 'border-emerald-300 bg-emerald-50/60' : 'border-amber-300 bg-amber-50/60'}`}>
              <p className="font-display text-2xl font-bold tabular-nums text-mtps-navy">
                {editando ? (vista ? vista.score : '—') : ev.score}/100{' '}
                <span className="text-sm font-semibold">
                  {editando ? vista?.clasificacion || 'Evaluación incompleta' : ev.clasificacion}
                </span>
              </p>
              <p className="text-xs">
                {editando ? (vista ? (vista.aprobado ? 'Aprobada' : 'No aprobada') : '') : ev.aprobado ? 'Aprobada' : 'No aprobada'} ·{' '}
                {editando ? vista?.recomendacion || '' : ev.recomendacion}
                {(editando ? vista?.incumplimientoCritico : ev.incumplimientoCritico) ? ' · Con incumplimiento crítico' : ''}
              </p>
              <dl className="mt-2 grid gap-x-4 gap-y-1 text-xs sm:grid-cols-2">
                <div><dt className="inline font-semibold">Colaborador evaluado: </dt><dd className="inline">{nombreColaborador({ email: ev.agenteEmail })}</dd></div>
                <div><dt className="inline font-semibold">Evaluó: </dt><dd className="inline">{nombreColaborador({ email: ev.evaluadorEmail })}</dd></div>
                <div><dt className="inline font-semibold">Fecha de evaluación: </dt><dd className="inline">{ev.fecha}</dd></div>
                <div><dt className="inline font-semibold">Fecha del evento: </dt><dd className="inline">{ev.fechaEvento || '—'}</dd></div>
                <div><dt className="inline font-semibold">Guardada: </dt><dd className="inline">{fechaHora(ev.creadoEn)}</dd></div>
                <div><dt className="inline font-semibold">Origen: </dt><dd className="inline">{LABEL_ORIGEN_EVALUACION_QA[origen]}</dd></div>
                <div><dt className="inline font-semibold">Medio: </dt><dd className="inline">{ev.medio ? LABEL_MEDIO_EVALUACION[ev.medio as MedioEvaluacionQa] || ev.medio : '—'}</dd></div>
                <div>
                  <dt className="inline font-semibold">Referencia: </dt>
                  <dd className="inline font-mono">{ev.gestionTicket || ev.telefono || ev.correoContacto || ev.llamadaRef || '—'}</dd>
                </div>
                {ev.tipoInteraccion ? <div><dt className="inline font-semibold">Tipo: </dt><dd className="inline">{LABEL_TIPO_INTERACCION[ev.tipoInteraccion] || ev.tipoInteraccion}</dd></div> : null}
                {ev.resultadoInteraccion ? <div><dt className="inline font-semibold">Resultado: </dt><dd className="inline">{LABEL_RESULTADO_INTERACCION[ev.resultadoInteraccion] || ev.resultadoInteraccion}</dd></div> : null}
                {ev.editadoEn ? (
                  <div className="sm:col-span-2">
                    <dt className="inline font-semibold">Última edición: </dt>
                    <dd className="inline">{fechaHora(ev.editadoEn)} por {nombreColaborador({ email: ev.editadoPor || '' })}</dd>
                  </div>
                ) : null}
              </dl>
            </section>

            {ev.gestionId ? (
              <section className="rounded-lg border border-sky-200 bg-sky-50/60 p-3 text-sm">
                <p className="font-semibold text-mtps-navy">
                  Vinculada a la gestión <span className="font-mono">{ev.gestionTicket || ev.gestionId}</span>
                  {ev.gestionFechaSv ? ` · ${ev.gestionFechaSv}` : ''}{ev.gestionTipoServicio ? ` · ${ev.gestionTipoServicio}` : ''}
                </p>
                {gestion ? (
                  <>
                    <button type="button" className="mt-1 text-xs font-semibold text-mtps-navy underline" onClick={() => setVerGestion((v) => !v)}>
                      {verGestion ? 'Ocultar formulario original' : 'Ver formulario original'}
                    </button>
                    {verGestion ? <DetalleGestionSoloLecturaCc fila={gestion} titulo="Formulario original de la gestión" /> : null}
                  </>
                ) : null}
                {origen === 'QUEJA' ? (
                  <p role="note" className="mt-2 rounded border border-amber-300 bg-amber-50 px-2 py-1 text-xs text-amber-950">
                    {AVISO_EDICION_QA_QUEJA}
                  </p>
                ) : null}
              </section>
            ) : null}

            <section className="space-y-2">
              <p className="text-xs font-semibold uppercase text-mtps-navy">Criterios</p>
              {ITEMS_MONITOREO_CC.map((it) => {
                const nivel = editando && cambios ? cambios.items[it.id] || 0 : Number(ev.items?.[it.id]) || 0
                return (
                  <div key={it.id} className="flex flex-wrap items-center justify-between gap-2 rounded border border-slate-200 p-2 text-sm">
                    <span className="min-w-0 flex-1">{it.label} <span className="text-xs text-slate-500">({it.peso}%)</span></span>
                    {editando && cambios ? (
                      <select
                        id={`edicionqa-item-${it.id}`}
                        name={`edicionqa-item-${it.id}`}
                        className="rounded border border-slate-300 px-2 py-1 text-sm"
                        value={nivel}
                        onChange={(e) =>
                          setCambios((c) => (c ? { ...c, items: { ...c.items, [it.id]: Number(e.target.value) } } : c))
                        }
                      >
                        {ESCALA_CONDUCTUAL_QA.map((s) => (
                          <option key={s.nivel} value={s.nivel}>{s.nivel} — {s.label}</option>
                        ))}
                      </select>
                    ) : (
                      <span className="font-bold tabular-nums">{nivel || '—'}</span>
                    )}
                  </div>
                )
              })}
            </section>

            <section className="rounded border border-amber-200 bg-amber-50/40 p-3 text-sm">
              {editando && cambios ? (
                <>
                  <label className="flex items-center gap-2 font-semibold text-amber-950">
                    <input
                      id="edicionqa-critico"
                      name="edicionqa-critico"
                      type="checkbox"
                      checked={cambios.incumplimientoCritico || cambios.erroresCriticos.length > 0}
                      disabled={cambios.erroresCriticos.length > 0}
                      onChange={(e) => setCambios((c) => (c ? { ...c, incumplimientoCritico: e.target.checked } : c))}
                    />
                    Incumplimiento crítico (anula aprobación aunque el puntaje sea alto)
                  </label>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {ERRORES_CRITICOS_QA.map((b) => (
                      <label key={b} className="rounded border border-slate-200 bg-white px-2 py-1 text-xs">
                        <input type="checkbox" className="mr-1.5" checked={cambios.erroresCriticos.includes(b)} onChange={() => toggle<ErrorCriticoQa>('erroresCriticos', b)} />
                        {LABEL_ERROR_CRITICO_QA[b]}
                      </label>
                    ))}
                  </div>
                  <p className="siac-field-label mt-2">Alertas de integridad / datos</p>
                  <div className="flex flex-wrap gap-2">
                    {BANDERAS_ROJAS_CC.map((b) => (
                      <label key={b} className="rounded border border-slate-200 bg-white px-2 py-1 text-xs">
                        <input type="checkbox" className="mr-1.5" checked={cambios.banderasRojas.includes(b)} onChange={() => toggle<BanderaRojaCc>('banderasRojas', b)} />
                        {LABEL_BANDERA_ROJA_CC[b]}
                      </label>
                    ))}
                  </div>
                </>
              ) : (
                <>
                  <p><strong>Incumplimiento crítico:</strong> {ev.incumplimientoCritico ? 'Sí' : 'No'}</p>
                  <p><strong>Errores críticos:</strong> {(ev.erroresCriticos || []).map((e) => LABEL_ERROR_CRITICO_QA[e] || e).join(', ') || 'Ninguno'}</p>
                  <p><strong>Alertas de integridad / datos:</strong> {(ev.banderasRojas || []).map((e) => LABEL_BANDERA_ROJA_CC[e] || e).join(', ') || 'Ninguna'}</p>
                </>
              )}
            </section>

            <section className="grid gap-3 sm:grid-cols-2">
              {([
                ['hechoObservado', 'Hecho observado'],
                ['evidencia', 'Evidencia'],
                ['impacto', 'Impacto'],
                ['comentario', 'Observación / recomendación'],
              ] as const).map(([k, l]) =>
                editando && cambios ? (
                  <label key={k} className="text-sm">
                    <span className="siac-field-label">{l}</span>
                    <textarea
                      id={`edicionqa-${k}`}
                      name={`edicionqa-${k}`}
                      className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5"
                      rows={3}
                      value={cambios[k]}
                      onChange={(e) => setCambios((c) => (c ? { ...c, [k]: e.target.value } : c))}
                    />
                  </label>
                ) : (
                  <Texto key={k} etiqueta={l} valor={ev[k]} />
                )
              )}
            </section>

            {editando && cambios ? (
              <section className="space-y-2 rounded-lg border border-mtps-navy/30 p-3">
                <label className="block text-sm">
                  <span className="siac-field-label">Motivo de la edición (obligatorio, 10 a 500 caracteres)</span>
                  <textarea
                    id="edicionqa-motivo"
                    name="edicionqa-motivo"
                    className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5"
                    rows={2}
                    maxLength={MOTIVO_EDICION_QA_MAX}
                    value={motivo}
                    onChange={(e) => setMotivo(e.target.value)}
                  />
                </label>
                <p className="text-xs text-slate-600">
                  Queda en el historial quién editó, cuándo, el motivo y los valores antes y después. El historial no se puede modificar.
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={busy || !vista || Boolean(validarMotivoEdicionQa(motivo))}
                    className="rounded bg-mtps-navy px-3 py-1.5 text-sm font-semibold text-white disabled:opacity-50"
                    onClick={() => void guardar()}
                  >
                    {busy ? 'Guardando…' : 'Guardar edición'}
                  </button>
                  <button type="button" className="rounded border border-slate-300 px-3 py-1.5 text-sm" onClick={() => setEditando(false)} disabled={busy}>
                    Cancelar
                  </button>
                </div>
              </section>
            ) : puedeEditar ? (
              esPropia ? (
                <p className="text-xs text-slate-600">No puede editar una evaluación de su propia gestión.</p>
              ) : (
                <button type="button" className="rounded bg-mtps-navy px-3 py-1.5 text-sm font-semibold text-white" onClick={iniciarEdicion}>
                  Editar
                </button>
              )
            ) : null}

            <section className="space-y-2">
              <p className="text-xs font-semibold uppercase text-mtps-navy">Historial de cambios</p>
              {hist.length === 0 ? (
                <p className="text-sm text-slate-500">Sin ediciones. La evaluación está como se guardó.</p>
              ) : (
                <ol className="space-y-2">
                  {hist.map((h) => (
                    <li key={h.id} className="rounded border border-slate-200 p-2 text-xs">
                      <p className="font-semibold">
                        Edición {h.version} · {fechaHora(h.editadoEn)} · {h.editadoPorNombre || nombreColaborador({ email: h.editadoPor })}
                      </p>
                      <p className="whitespace-pre-wrap break-words"><strong>Motivo:</strong> {h.motivo}</p>
                      <ul className="mt-1 list-disc pl-4">
                        {resumenCambios(h.antes, h.despues).map((t, i) => (
                          <li key={i} className="whitespace-pre-wrap break-words">{t}</li>
                        ))}
                      </ul>
                    </li>
                  ))}
                </ol>
              )}
            </section>
          </>
        ) : null}
      </div>
    </div>
  )
}
