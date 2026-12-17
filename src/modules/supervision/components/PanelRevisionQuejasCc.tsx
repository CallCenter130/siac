/**
 * Supervisión → «Quejas (revisión)»: el supervisor da su visto bueno a cada queja o la pasa a Monitoreo.
 * Toda decisión queda en un historial inmutable (quién, cuándo, comentario).
 */
import { resolverNombreColaborador } from '@/core/colaboradores/nombreColaboradorRegistrado'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { hasAnyRole, useAuth } from '@/core'
import { useDirectorioNombresColaboradores } from '@/core/colaboradores/useDirectorioNombresColaboradores'
import { fechaSvHoy } from '@/modules/callcenter/api/llamadasDiaCc'
import { fetchQuejasRevisionRangoCc } from '@/modules/callcenter/api/informeSemanalCc'
import {
  listarHistorialRevisionQueja,
  registrarDecisionQuejaCc,
} from '@/modules/callcenter/api/quejasRevisionCc'
import type { DetalleQuejaSemanalCc, ResumenQuejasSemanalCc } from '@/modules/callcenter/lib/quejasInformeSemanalCc'
import { useListasMaestras } from '@/modules/mantenimiento/hooks/useCatalog'
import { leerQaDeGestionCc, type MonitoreoCalidadCc } from '@/modules/callcenter/api/monitoreoCalidadCc'
import { leerGestionConsultaCc } from '@/modules/callcenter/api/consultaGestionesCc'
import type { FilaGestionConsultaCc } from '@/modules/callcenter/lib/consultaGestionesCc'
import { observacionMonitoreoDesdeQa, resultadoQuejaSugeridoDesdeQa } from '@/modules/callcenter/lib/calidadVinculadaCc'
import { DetalleGestionSoloLecturaCc } from './DetalleGestionSoloLecturaCc'
import { EtiquetaUsoGemCc } from './EtiquetaUsoGemCc'
import { ModalEvaluacionVinculadaCc, ResumenEvaluacionQaCc } from './ModalEvaluacionVinculadaCc'
import { opcionesListaConFallback } from '@/modules/mantenimiento/lib/catalogoUnificado'
import {
  CC_CAT_DIRECCION_DENUNCIADA,
  CC_CAT_MOTIVO_QUEJA,
  CC_CAT_SEDE,
} from '@/modules/callcenter/lib/catalogosCc'
import {
  CC_DIRECCIONES_DENUNCIADAS_FALLBACK,
  CC_MOTIVOS_QUEJA_FALLBACK,
  CC_SEDES_QUEJAS_FALLBACK,
} from '@/modules/mantenimiento/lib/seedListasQuejasCc'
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
  const { nombreColaborador } = useDirectorioNombresColaboradores()
  const roles = auth.profile?.roles
  const yo = (auth.user?.email || auth.profile?.email || '').trim().toLowerCase()
  const yoNombre = resolverNombreColaborador({
    email: yo,
    nombreGuardado: [auth.profile?.nombres, auth.profile?.apellidos].filter(Boolean).join(' '),
  })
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
  const [accionSel, setAccionSel] = useState<AccionRevisionQueja | null>(null)
  const [comentario, setComentario] = useState('')
  const [resultado, setResultado] = useState<ResultadoMonitoreoQueja | ''>('')
  const [obs, setObs] = useState('')
  const [editDir, setEditDir] = useState('')
  const [editSede, setEditSede] = useState('')
  const [editMotivos, setEditMotivos] = useState<string[]>([])
  const [evQueja, setEvQueja] = useState<MonitoreoCalidadCc | null>(null)
  const [modalEval, setModalEval] = useState(false)
  const [original, setOriginal] = useState<FilaGestionConsultaCc | null | 'cargando'>(null)
  const { data: listas } = useListasMaestras(true)
  const opcDireccion = useMemo(() => opcionesListaConFallback(listas || [], CC_CAT_DIRECCION_DENUNCIADA, CC_DIRECCIONES_DENUNCIADAS_FALLBACK), [listas])
  const opcSede = useMemo(() => opcionesListaConFallback(listas || [], CC_CAT_SEDE, CC_SEDES_QUEJAS_FALLBACK), [listas])
  const opcMotivoBase = useMemo(() => opcionesListaConFallback(listas || [], CC_CAT_MOTIVO_QUEJA, CC_MOTIVOS_QUEJA_FALLBACK), [listas])
  // Incluye los motivos que ya tiene la queja aunque no estén en la lista.
  const opcMotivo = useMemo(() => {
    const vals = new Set(opcMotivoBase.map((o) => o.value))
    return [...opcMotivoBase, ...editMotivos.filter((m) => !vals.has(m)).map((m) => ({ value: m, label: m }))]
  }, [opcMotivoBase, editMotivos])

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
    setAccionSel(null)
    setComentario('')
    setResultado('')
    setObs('')
    setEditDir(q.direccion === 'Sin dirección' ? '' : q.direccion)
    setEditSede(q.sede)
    setEditMotivos(q.motivos)
    setHist([])
    setEvQueja(null)
    setOriginal(null)
    void leerQaDeGestionCc(q.gestionId)
      .then(setEvQueja)
      .catch(() => setEvQueja(null))
    try {
      setHist(await listarHistorialRevisionQueja(q.gestionId))
    } catch {
      setHist([])
    }
  }

  function usarEvaluacion(ev: MonitoreoCalidadCc) {
    setEvQueja(ev)
    setModalEval(false)
    setAccionSel('REGISTRAR_RESULTADO')
    setObs((prev) => prev.trim() || observacionMonitoreoDesdeQa(ev))
    setResultado((prev) => prev || resultadoQuejaSugeridoDesdeQa(ev))
  }

  async function verOriginal() {
    if (!sel) return
    if (original && original !== 'cargando') {
      setOriginal(null)
      return
    }
    setOriginal('cargando')
    try {
      setOriginal(await leerGestionConsultaCc(sel.gestionId))
    } catch {
      setOriginal(null)
      setErr('No se pudo leer el formulario original de la queja.')
    }
  }

  async function guardar(forzada?: AccionRevisionQueja) {
    const accion = forzada ?? accionSel
    if (!sel || !accion) return
    const datosCapturados = {
      direccion: sel.direccion === 'Sin dirección' ? '' : sel.direccion,
      sede: sel.sede,
      motivos: sel.motivos,
    }
    setBusy(true)
    setErr(null)
    try {
      await registrarDecisionQuejaCc({
        queja: { gestionId: sel.gestionId, fechaSv: sel.fechaSv, ticket: sel.ticket, agenteEmail: sel.colaboradorEmail || '' },
        entrada: {
          accion,
          comentario,
          resultado,
          observacionMonitoreo: obs,
          datosIncompletos:
            sel.datosFaltantes.length > 0 &&
            !(editDir.trim() && editSede.trim() && editMotivos.length > 0),
          datosCapturados,
          evaluacion:
            accion === 'REGISTRAR_RESULTADO' && evQueja
              ? { id: evQueja.id, folio: evQueja.folio, score: evQueja.score, clasificacion: evQueja.clasificacion }
              : null,
          correccion:
            accion === 'CORREGIR_DATOS' || accion === 'APROBAR' || accion === 'ENVIAR_MONITOREO'
              ? { direccion: editDir, sede: editSede, motivos: editMotivos }
              : undefined,
        },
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
        enviadoMonitoreoPorEmail: sel.revision?.enviadoMonitoreoPorEmail,
        actorEmail: yo,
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
                {q.fechaSv} {q.hora} · {q.ticket} · {nombreColaborador({ email: q.colaboradorEmail, nombreGuardado: q.colaborador })}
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
                <p className="text-xs text-slate-500">{sel.fechaSv} {sel.hora} · {sel.canal} · {nombreColaborador({ email: sel.colaboradorEmail, nombreGuardado: sel.colaborador })}</p>
              </div>
              <button type="button" className={`${BTN} border border-slate-300`} onClick={() => setSel(null)}>Cerrar</button>
            </div>
            <p className="text-xs text-slate-700">
              <strong>{sel.direccion}</strong>{sel.sede ? ` · Sede: ${sel.sede}` : ''} · Motivos: {sel.motivos.length ? sel.motivos.join(' · ') : '—'}
            </p>
            {sel.datosFaltantes.length ? <p className="text-xs font-semibold text-red-700">Datos incompletos: falta {sel.datosFaltantes.join(', ')}. Para aprobarla deberá justificarlo.</p> : null}
            {typeof sel.usoGemCalidad === 'boolean' ? (
              <p>
                <EtiquetaUsoGemCc
                  usoGemCalidad={sel.usoGemCalidad}
                  usoGemCalidadAt={sel.usoGemCalidadAt}
                  usoGemCalidadVeces={sel.usoGemCalidadVeces}
                  editoTrasGem={sel.editoTrasGem}
                />
              </p>
            ) : null}
            <div className="rounded-lg bg-slate-50 p-2">
              <p className="text-[10px] font-semibold uppercase text-slate-500">Resumen / comentario del usuario</p>
              <p className="whitespace-pre-wrap break-words text-xs">{sel.resumen || '—'}</p>
            </div>
            <div className="rounded-lg bg-slate-50 p-2">
              <p className="text-[10px] font-semibold uppercase text-slate-500">Comentario del agente</p>
              <p className="whitespace-pre-wrap break-words text-xs">{sel.comentarioColaborador || '—'}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" className={`${BTN} border border-mtps-navy text-mtps-navy`} onClick={() => void verOriginal()}>
                {original === 'cargando' ? 'Cargando…' : original ? 'Ocultar formulario original' : 'Ver formulario original (solo lectura)'}
              </button>
            </div>
            {original && original !== 'cargando' ? <DetalleGestionSoloLecturaCc fila={original} titulo="Formulario original de la queja" /> : null}
            {evQueja ? (
              <div>
                <p className="text-[10px] font-semibold uppercase text-slate-500">Evaluación de calidad vinculada</p>
                <ResumenEvaluacionQaCc ev={evQueja} />
              </div>
            ) : null}
            {sel.revision ? (
              <p className="text-xs text-slate-700">
                <strong>{LABEL_ESTADO_REVISION_QUEJA[sel.revision.estado]}</strong> · {nombreColaborador({ email: sel.revision.revisadoPorEmail, nombreGuardado: sel.revision.revisadoPorNombre })} · {fechaHoraSvLegible(sel.revision.revisadoEn)}
                {sel.revision.resultado ? ` · Resultado: ${LABEL_RESULTADO_MONITOREO_QUEJA[sel.revision.resultado]}` : ''}
              </p>
            ) : null}

            {permitidas.includes('CORREGIR_DATOS') ? (
              <div className="space-y-2 rounded-lg border border-dashed border-mtps-line p-2">
                <p className="text-xs font-semibold text-mtps-navy">Completar o corregir datos de la queja</p>
                <p className="text-[11px] text-slate-500">Se guarda en la revisión (no modifica la captura original) y queda en el historial con quién cambió qué.</p>
                <div className="grid gap-2 sm:grid-cols-2">
                  <label className="text-xs">
                    <span className="siac-field-label">Dirección denunciada</span>
                    <select className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5 text-sm" value={editDir} onChange={(e) => setEditDir(e.target.value)}>
                      <option value="">— Sin dirección —</option>
                      {opcDireccion.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                    </select>
                  </label>
                  <label className="text-xs">
                    <span className="siac-field-label">Sede denunciada</span>
                    <select className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5 text-sm" value={editSede} onChange={(e) => setEditSede(e.target.value)}>
                      <option value="">— Sin sede —</option>
                      {opcSede.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                    </select>
                  </label>
                </div>
                <div className="text-xs">
                  <span className="siac-field-label">Motivos de la queja (máx. 3)</span>
                  <div className="mt-1 flex flex-wrap gap-1">
                    {opcMotivo.map((o) => {
                      const on = editMotivos.includes(o.value)
                      return (
                        <button
                          key={o.value}
                          type="button"
                          onClick={() => setEditMotivos((prev) => (on ? prev.filter((m) => m !== o.value) : prev.length >= 3 ? prev : [...prev, o.value]))}
                          className={`rounded-full border px-2 py-0.5 text-[11px] ${on ? 'border-mtps-navy bg-mtps-navy text-white' : 'border-slate-300 bg-white text-slate-700'}`}
                        >
                          {o.label}
                        </button>
                      )
                    })}
                  </div>
                </div>
                <button type="button" disabled={busy} onClick={() => { setAccionSel('CORREGIR_DATOS'); void guardar('CORREGIR_DATOS') }} className={`${BTN} border border-mtps-navy text-mtps-navy`}>
                  Guardar solo la corrección de datos
                </button>
              </div>
            ) : null}

            {permitidas.length === 0 ? (
              <p className="text-xs text-slate-500">No tiene acciones disponibles para esta queja (o es una queja que usted capturó).</p>
            ) : (
              <div className="space-y-2 rounded-lg border border-mtps-line p-2">
                <div className="flex flex-wrap gap-2">
                  {permitidas.filter((a) => a !== 'CORREGIR_DATOS').map((a) => (
                    <button key={a} type="button" onClick={() => setAccionSel(a)} className={`${BTN} ${accionSel === a ? 'bg-mtps-navy text-white' : 'border border-mtps-navy text-mtps-navy'}`}>
                      {a === 'APROBAR' ? 'Aprobar (OK)' : a === 'ENVIAR_MONITOREO' ? 'Pasar a Monitoreo' : a === 'REGISTRAR_RESULTADO' ? 'Registrar resultado' : 'Reabrir revisión'}
                    </button>
                  ))}
                </div>
                {accionSel === 'REGISTRAR_RESULTADO' && !evQueja ? (
                  <div className="space-y-2 rounded-lg border border-sky-200 bg-sky-50 p-2 text-xs text-sky-950">
                    <p>El resultado de Monitoreo sale de la evaluación de calidad (QA) vinculada a esta queja. Complétela primero.</p>
                    <button type="button" className={`${BTN} bg-mtps-navy text-white`} onClick={() => setModalEval(true)}>
                      Evaluar en QA (formulario vinculado)
                    </button>
                  </div>
                ) : accionSel === 'REGISTRAR_RESULTADO' ? (
                  <>
                    {evQueja && resultadoQuejaSugeridoDesdeQa(evQueja) ? (
                      <p className="text-[11px] text-amber-800">
                        Sugerido por el puntaje: {LABEL_RESULTADO_MONITOREO_QUEJA[resultadoQuejaSugeridoDesdeQa(evQueja) as ResultadoMonitoreoQueja]} (puede cambiarlo).
                      </p>
                    ) : null}
                    <select className="w-full rounded-lg border border-slate-300 px-2 py-1.5 text-sm" value={resultado} onChange={(e) => setResultado(e.target.value as ResultadoMonitoreoQueja | '')}>
                      <option value="">— Resultado de Monitoreo —</option>
                      {RESULTADOS_MONITOREO_QUEJA.map((r) => <option key={r} value={r}>{LABEL_RESULTADO_MONITOREO_QUEJA[r]}</option>)}
                    </select>
                    <textarea className="w-full rounded-lg border border-slate-300 px-2 py-1.5 text-sm" rows={3} placeholder="Observación de Monitoreo (mín. 10 caracteres)" value={obs} onChange={(e) => setObs(e.target.value)} />
                  </>
                ) : accionSel && accionSel !== 'CORREGIR_DATOS' ? (
                  <textarea className="w-full rounded-lg border border-slate-300 px-2 py-1.5 text-sm" rows={3} placeholder={accionSel === 'APROBAR' ? 'Comentario (obligatorio si la queja tiene datos incompletos)' : 'Comentario (mín. 10 caracteres)'} value={comentario} onChange={(e) => setComentario(e.target.value)} />
                ) : null}
                {accionSel && accionSel !== 'CORREGIR_DATOS' && !(accionSel === 'REGISTRAR_RESULTADO' && !evQueja) ? (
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
                      v{h.version} · {fechaHoraSvLegible(h.revisadoEn)} · {nombreColaborador({ email: h.revisadoPorEmail, nombreGuardado: h.revisadoPorNombre })}: {LABEL_ACCION_REVISION_QUEJA[h.accion]} ({LABEL_ESTADO_REVISION_QUEJA[h.estadoAnterior]} → {LABEL_ESTADO_REVISION_QUEJA[h.estado]})
                      {h.comentario ? ` — ${h.comentario}` : ''}{h.resultado ? ` — Resultado: ${LABEL_RESULTADO_MONITOREO_QUEJA[h.resultado]}: ${h.observacionMonitoreo}` : ''}
                      {h.cambiosDatos.length ? (
                        <span className="block text-slate-600">
                          Cambios de datos: {h.cambiosDatos.map((c) => `${c.campo === 'direccion' ? 'Dirección' : c.campo === 'sede' ? 'Sede' : 'Motivos'}: «${c.antes || '—'}» → «${c.despues || '—'}»`).join('; ')}
                        </span>
                      ) : null}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      ) : null}
      {sel && modalEval ? (
        <ModalEvaluacionVinculadaCc
          gestionId={sel.gestionId}
          origen="QUEJA"
          onCerrar={() => setModalEval(false)}
          onGuardado={usarEvaluacion}
        />
      ) : null}
    </div>
  )
}
