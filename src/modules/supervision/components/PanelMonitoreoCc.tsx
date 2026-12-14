import { useDirectorioNombresColaboradores } from '@/core/colaboradores/useDirectorioNombresColaboradores'
import { formatearNombreRegistroCc, nombreDesdeUsuarioColaborador } from '@/core/colaboradores/nombreColaboradorRegistrado'
/**
 * Evaluación de calidad V2 — sin sesgo (criterios en 0), agentes CC, ref. gestión, medio.
 */
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useAuth, hasAnyRole } from '@/core'
import {
  LABEL_ORIGEN_EVALUACION_QA,
  origenEvaluacionQa,
  type VinculoGestionQa,
} from '@/modules/callcenter/lib/calidadVinculadaCc'
import { LABEL_BANDERA_ROJA_CC, LABEL_ERROR_CRITICO_QA } from '@/modules/callcenter/lib/criteriosQaCc'
import { invalidarCacheHallazgosSup } from '../api/pendientesSupervisorCc'
import { ModalRegistroMonitoreoCc } from './ModalRegistroMonitoreoCc'
import { puedeVerRegistroQaCc } from '@/modules/callcenter/lib/edicionMonitoreoCc'
import { fechaSvHoy } from '@/modules/callcenter/api/llamadasDiaCc'
import { fetchUsers } from '@/modules/mantenimiento/api/usersDevices'
import {
  CANALES_CONTACTO_QA,
  ESCALA_CONDUCTUAL_QA,
  LABEL_CANAL_CONTACTO,
  LABEL_MEDIO_EVALUACION,
  LABEL_RESULTADO_INTERACCION,
  LABEL_TIPO_INTERACCION,
  MEDIOS_EVALUACION_QA,
  RESULTADOS_INTERACCION_QA,
  TIPOS_INTERACCION_QA,
  mensajePermisoFirestore,
  type CanalContactoQa,
  type MedioEvaluacionQa,
  type ResultadoInteraccionQa,
  type TipoInteraccionQa,
} from '@/modules/callcenter/api/calidadCcConfig'
import {
  BANDERAS_ROJAS_CC,
  ERRORES_CRITICOS_QA,
  ITEMS_MONITOREO_CC,
  UMBRAL_QA_APROBADO,
  clasificacionQa,
  criteriosCompletos,
  guardarMonitoreoCalidadCc,
  itemsVaciosMonitoreo,
  listarMonitoreoCalidadCc,
  listarQaDiaAgenteCc,
  mensajeDuplicadoQa,
  scoreDesdeItems,
  type BanderaRojaCc,
  type ErrorCriticoQa,
  type ItemMonitoreoId,
  type MonitoreoCalidadCc,
} from '@/modules/callcenter/api/monitoreoCalidadCc'

const LABEL_BANDERA: Record<BanderaRojaCc, string> = LABEL_BANDERA_ROJA_CC

const LABEL_ERROR: Record<ErrorCriticoQa, string> = LABEL_ERROR_CRITICO_QA

type AgenteOpt = { email: string; label: string }

export function PanelMonitoreoCc({
  vinculo = null,
  onGuardado,
  embebido = false,
}: {
  /** Evaluación vinculada a una gestión: el formulario llega cargado y la evaluación queda enlazada. */
  vinculo?: VinculoGestionQa | null
  onGuardado?: (row: MonitoreoCalidadCc) => void
  /** Dentro de un modal: oculta la lista de registros. */
  embebido?: boolean
} = {}) {
  const auth = useAuth()
  const { nombreColaborador } = useDirectorioNombresColaboradores()
  const yo = (auth.user?.email || auth.profile?.email || '').trim().toLowerCase()
  const hoy = fechaSvHoy()

  const [fechaEvento, setFechaEvento] = useState(() =>
    vinculo?.fechaSv && vinculo.fechaSv <= hoy ? vinculo.fechaSv : hoy
  )
  const [agenteEmail, setAgenteEmail] = useState(() => vinculo?.agenteEmail || '')
  const [agentes, setAgentes] = useState<AgenteOpt[]>([])
  const [canalContacto, setCanalContacto] = useState<CanalContactoQa | ''>(() => vinculo?.canalContacto || 'telefono')
  const [telefono, setTelefono] = useState(() => vinculo?.telefono || '')
  const [correoContacto, setCorreoContacto] = useState(() => vinculo?.correoContacto || '')
  const [fechaCorreo, setFechaCorreo] = useState(() => (vinculo?.canalContacto === 'correo' ? vinculo.fechaSv : ''))
  const [asuntoCorreo, setAsuntoCorreo] = useState('')
  const [medio, setMedio] = useState<MedioEvaluacionQa | ''>(() => (vinculo?.origen === 'QUEJA' ? 'queja_agente' : ''))
  const [origenQueja, setOrigenQueja] = useState(() =>
    vinculo?.origen === 'QUEJA' ? `Queja ${vinculo.ticket} · Supervisión → Quejas (revisión)` : ''
  )
  const [tipoIx, setTipoIx] = useState<TipoInteraccionQa | ''>('')
  const [resultadoIx, setResultadoIx] = useState<ResultadoInteraccionQa | ''>('')
  const [items, setItems] = useState(() => itemsVaciosMonitoreo())
  const [errores, setErrores] = useState<ErrorCriticoQa[]>([])
  const [banderas, setBanderas] = useState<BanderaRojaCc[]>([])
  const [critico, setCritico] = useState(false)
  const [hecho, setHecho] = useState('')
  const [evidencia, setEvidencia] = useState('')
  const [impacto, setImpacto] = useState('')
  const [comentario, setComentario] = useState('')
  const [lista, setLista] = useState<MonitoreoCalidadCc[]>([])
  const [filtroDesde, setFiltroDesde] = useState(hoy)
  const [filtroHasta, setFiltroHasta] = useState(hoy)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [ultimo, setUltimo] = useState<MonitoreoCalidadCc | null>(null)
  const [confirmoEscucha, setConfirmoEscucha] = useState(false)
  const [duplicado, setDuplicado] = useState<string | null>(null)
  const [revisionDup, setRevisionDup] = useState(0)
  const [registroAbierto, setRegistroAbierto] = useState<string | null>(null)
  const puedeAbrirRegistro = puedeVerRegistroQaCc(auth.profile?.roles)

  const completo = criteriosCompletos(items)
  const scorePreview = completo ? scoreDesdeItems(items) : 0
  const esCritico = critico || errores.length > 0
  const clasePreview = !completo
    ? 'Evaluación incompleta'
    : esCritico
      ? 'INCUMPLIMIENTO CRÍTICO'
      : clasificacionQa(scorePreview)

  const oportunidades = useMemo(() => {
    if (!completo) return []
    return ITEMS_MONITOREO_CC.map((it) => ({
      id: it.id,
      label: it.label,
      nivel: items[it.id as ItemMonitoreoId] || 0,
      peso: it.peso,
    }))
      .filter((x) => x.nivel >= 1 && x.nivel <= 3)
      .sort((a, b) => a.nivel - b.nivel || b.peso - a.peso)
      .slice(0, 3)
  }, [items, completo])

  useEffect(() => {
    let cancelled = false
    void fetchUsers()
      .then((users) => {
        if (cancelled) return
        const opts = users
          .filter(
            (u) =>
              u.activo !== false &&
              u.email &&
              hasAnyRole(u.roles, ['AGENTE_CC', 'CORREO_CC', 'SUPERVISOR_CC'])
          )
          .map((u) => {
            const email = u.email.trim().toLowerCase()
            return {
              email,
              label: `${formatearNombreRegistroCc(u.nombres, u.apellidos) || nombreDesdeUsuarioColaborador(email)} · ${email}`,
            }
          })
          .sort((a, b) => a.label.localeCompare(b.label, 'es'))
        // La gestión vinculada puede ser de alguien que ya no está activo: se agrega igual.
        const v = vinculo?.agenteEmail
        if (v && !opts.some((o) => o.email === v)) {
          opts.unshift({ email: v, label: `${nombreColaborador({ email: v, nombreGuardado: vinculo?.agenteNombre })} · ${v}` })
        }
        setAgentes(opts)
      })
      .catch(() => {
        if (!cancelled) setAgentes([])
      })
    return () => {
      cancelled = true
    }
  }, [nombreColaborador, vinculo?.agenteEmail, vinculo?.agenteNombre])

  const cargarLista = useCallback(async () => {
    if (embebido) return
    setErr(null)
    try {
      setLista(await listarMonitoreoCalidadCc({ desde: filtroDesde, hasta: filtroHasta }))
    } catch (e) {
      setErr(mensajePermisoFirestore(e, 'consultar evaluaciones de calidad'))
    }
  }, [filtroDesde, filtroHasta, embebido])

  useEffect(() => {
    void cargarLista()
  }, [cargarLista])

  // Anti-duplicado: avisa al elegir el colaborador si ya fue monitoreado hoy (cualquier supervisor).
  useEffect(() => {
    let cancelado = false
    // La evaluación vinculada a una gestión no usa el límite diario (una por gestión).
    if (!agenteEmail.trim() || vinculo) {
      setDuplicado(null)
      return
    }
    void listarQaDiaAgenteCc(fechaSvHoy(), agenteEmail)
      .then((rows) => {
        if (!cancelado) setDuplicado(rows.length ? mensajeDuplicadoQa(rows[0]) : null)
      })
      .catch(() => {
        if (!cancelado) setDuplicado(null)
      })
    return () => {
      cancelado = true
    }
  }, [agenteEmail, revisionDup, vinculo])

  const toggleErr = (b: ErrorCriticoQa) => {
    setErrores((prev) => (prev.includes(b) ? prev.filter((x) => x !== b) : [...prev, b]))
  }
  const toggleBandera = (b: BanderaRojaCc) => {
    setBanderas((prev) => (prev.includes(b) ? prev.filter((x) => x !== b) : [...prev, b]))
  }

  const guardar = async () => {
    if (!yo) {
      setErr('Debe iniciar sesión')
      return
    }
    setBusy(true)
    setErr(null)
    setMsg(null)
    try {
      if (!confirmoEscucha) {
        setErr('Marque «Confirmo que escuché la llamada completa, de inicio a fin» antes de guardar.')
        return
      }
      if (duplicado) {
        setErr(duplicado)
        return
      }
      const row = await guardarMonitoreoCalidadCc({
        escuchoLlamadaCompleta: confirmoEscucha,
        fechaEvento,
        agenteEmail,
        evaluadorEmail: yo,
        canalContacto,
        telefono,
        correoContacto,
        fechaCorreo,
        asuntoCorreo,
        medio,
        origenQueja,
        tipoInteraccion: tipoIx,
        resultadoInteraccion: resultadoIx,
        items,
        erroresCriticos: errores,
        banderasRojas: banderas,
        incumplimientoCritico: critico,
        hechoObservado: hecho,
        evidencia,
        impacto,
        comentario,
        vinculo,
      })
      invalidarCacheHallazgosSup()
      if (vinculo) {
        setUltimo(row)
        setConfirmoEscucha(false)
        setMsg(`${row.folio} · ${row.score}/100 · ${row.clasificacion} · vinculada a ${vinculo.ticket}`)
        onGuardado?.(row)
        return
      }
      setUltimo(row)
      setConfirmoEscucha(false)
      setRevisionDup((n) => n + 1)
      setMsg(`${row.folio} · ${row.score}/100 · ${row.recomendacion}`)
      setTelefono('')
      setCorreoContacto('')
      setFechaCorreo('')
      setAsuntoCorreo('')
      setOrigenQueja('')
      setMedio('')
      setHecho('')
      setEvidencia('')
      setImpacto('')
      setComentario('')
      setErrores([])
      setBanderas([])
      setCritico(false)
      setItems(itemsVaciosMonitoreo())
      await cargarLista()
    } catch (e) {
      setErr(mensajePermisoFirestore(e, 'registrar evaluación de calidad'))
    } finally {
      setBusy(false)
    }
  }

  const barW = completo ? Math.min(100, Math.max(0, scorePreview)) : 0

  return (
    <div className="space-y-4">
      {vinculo ? (
        <div role="note" className="rounded-lg border-2 border-sky-300 bg-sky-50 px-4 py-3 text-sm text-sky-950">
          <p className="font-bold">
            Evaluación vinculada a la gestión <span className="font-mono">{vinculo.ticket}</span> ·{' '}
            {LABEL_ORIGEN_EVALUACION_QA[vinculo.origen]}
          </p>
          <p className="mt-1 text-xs">
            {vinculo.fechaSv} · {vinculo.canal || '—'} · {vinculo.tipoServicio || '—'} · Colaborador:{' '}
            <strong>{nombreColaborador({ email: vinculo.agenteEmail, nombreGuardado: vinculo.agenteNombre })}</strong>
          </p>
          <p className="mt-1 text-xs">
            No usa el límite de un monitoreo por colaborador por día: es una evaluación por gestión y queda enlazada a
            ella. Para las metas diarias cuenta como máximo un QA por colaborador y día.
          </p>
        </div>
      ) : null}
      <header className={embebido ? 'hidden' : undefined}>
        <h2 className="font-display text-lg font-bold uppercase tracking-wide text-mtps-navy">
          Evaluación de calidad · interacción
        </h2>
        <p className="text-sm text-slate-500">
          CC-PCD-MON-001 V2. Criterios inician en <strong>0 (sin evaluar)</strong> para evitar
          sesgo. Fecha de evaluación = hoy (automática). Timestamp de guardado en{' '}
          <code>creadoEn</code>.
        </p>
      </header>

      <section
        className={`border p-4 ${
          !completo
            ? 'border-slate-200 bg-slate-50'
            : esCritico
              ? 'border-red-300 bg-red-50'
              : scorePreview >= UMBRAL_QA_APROBADO
                ? 'border-emerald-200 bg-emerald-50/60'
                : 'border-amber-200 bg-amber-50/50'
        }`}
      >
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wide text-mtps-navy/70">
              Puntaje {ultimo ? `· ${ultimo.folio}` : '(vista previa)'}
            </p>
            <p className="font-display text-3xl font-bold tabular-nums text-mtps-navy">
              {ultimo ? ultimo.score : completo ? scorePreview : '—'}
              <span className="text-lg font-semibold text-slate-500">/100</span>
            </p>
            <p className="text-sm font-semibold text-mtps-navy">
              {ultimo?.clasificacion ?? clasePreview}
            </p>
          </div>
          <div className="text-right text-xs text-slate-600">
            <p>
              Evaluación: <strong>{hoy}</strong>
            </p>
            <p>
              Críticos:{' '}
              <strong>
                {ultimo ? (ultimo.incumplimientoCritico ? 'Sí' : '0') : esCritico ? 'Sí' : '0'}
              </strong>
            </p>
          </div>
        </div>
        <div className="mt-3 h-2 w-full overflow-hidden rounded bg-white/80">
          <div
            className={`h-full rounded ${esCritico ? 'bg-red-600' : 'bg-mtps-navy'}`}
            style={{ width: `${ultimo ? ultimo.score : barW}%` }}
          />
        </div>
        {oportunidades.length > 0 && !ultimo ? (
          <p className="mt-2 text-xs text-slate-600">
            Oportunidades: {oportunidades.map((o) => o.label).join(' · ')}
          </p>
        ) : null}
      </section>

      <section className="border border-mtps-line bg-white p-3">
        <h3 className="mb-3 text-xs font-semibold uppercase tracking-wide text-mtps-navy">
          Nueva evaluación
        </h3>
        <div
          role="note"
          className="mb-3 rounded-lg border-2 border-amber-400 bg-amber-50 px-4 py-3 text-sm text-amber-950"
        >
          <p className="font-bold">
            Importante: el monitoreo debe realizarse escuchando la llamada completa, desde que inicia
            hasta que finaliza. No evalúe llamadas incompletas o escuchadas parcialmente; la evaluación
            debe reflejar toda la atención brindada al usuario.
          </p>
          {vinculo ? null : (
            <p className="mt-1 text-xs">
              Además, cada colaborador puede recibir <strong>un solo monitoreo por día</strong> (de cualquier
              supervisor), para que la cobertura del día llegue a todo el equipo. Para evaluar una gestión
              concreta (también de alguien ya monitoreado hoy) use «Evaluar calidad de esta gestión» en
              Consulta de gestiones o en Quejas (revisión).
            </p>
          )}
        </div>
        <div className="mb-3 rounded border border-slate-100 bg-mtps-mist/40 px-3 py-2 text-xs text-slate-600">
          Evaluador: <strong>{yo || '—'}</strong> · Fecha evaluación (automática):{' '}
          <strong>{hoy}</strong> · Umbral aprobación: {UMBRAL_QA_APROBADO}
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <label className="text-sm">
            <span className="siac-field-label">Fecha del evento / gestión</span>
            <input id="panelmonitoreocc-fechaevento" name="panelmonitoreocc-fechaevento"
              type="date"
              className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5"
              value={fechaEvento}
              max={hoy}
              disabled={Boolean(vinculo)}
              onChange={(e) => setFechaEvento(e.target.value || hoy)}
            />
          </label>
          <label className="text-sm sm:col-span-2">
            <span className="siac-field-label">Agente evaluado</span>
            <select id="panelmonitoreocc-agenteemail" name="panelmonitoreocc-agenteemail"
              className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5"
              value={agenteEmail}
              disabled={Boolean(vinculo)}
              onChange={(e) => setAgenteEmail(e.target.value)}
            >
              <option value="">Seleccione agente CC…</option>
              {agentes.map((a) => (
                <option key={a.email} value={a.email}>
                  {a.label}
                </option>
              ))}
            </select>
            {duplicado ? (
              <span role="alert" className="mt-1 block rounded border border-rose-300 bg-rose-50 px-2 py-1.5 text-xs font-semibold text-rose-800">
                {duplicado}
              </span>
            ) : null}
            {agentes.length === 0 ? (
              <span className="mt-0.5 block text-[11px] text-amber-800">
                No se cargó el listado (permiso users o sin roles AGENTE_CC/CORREO_CC).
              </span>
            ) : null}
          </label>
        </div>

        <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <label className="text-sm">
            <span className="siac-field-label">Canal de contacto</span>
            <select id="panelmonitoreocc-canalcontacto" name="panelmonitoreocc-canalcontacto"
              className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5"
              value={canalContacto}
              onChange={(e) => setCanalContacto(e.target.value as CanalContactoQa | '')}
            >
              {CANALES_CONTACTO_QA.map((c) => (
                <option key={c} value={c}>
                  {LABEL_CANAL_CONTACTO[c]}
                </option>
              ))}
            </select>
          </label>
          {canalContacto === 'telefono' ? (
            <label className="text-sm sm:col-span-2">
              <span className="siac-field-label">Referencia de gestión · Nº teléfono</span>
              <input id="panelmonitoreocc-telefono" name="panelmonitoreocc-telefono"
                className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5 font-mono"
                value={telefono}
                onChange={(e) => setTelefono(e.target.value)}
                placeholder="Ej. 2222-0000 / 7000-0000"
                inputMode="tel"
              />
            </label>
          ) : (
            <>
              <label className="text-sm sm:col-span-2">
                <span className="siac-field-label">Referencia de gestión · Correo</span>
                <input id="panelmonitoreocc-correocontacto" name="panelmonitoreocc-correocontacto"
                  type="email"
                  className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5"
                  value={correoContacto}
                  onChange={(e) => setCorreoContacto(e.target.value)}
                  placeholder="ciudadano@example.com"
                />
              </label>
              <label className="text-sm">
                <span className="siac-field-label">Fecha del correo (original / enviado)</span>
                <input id="panelmonitoreocc-fechacorreo" name="panelmonitoreocc-fechacorreo"
                  type="date"
                  className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5"
                  value={fechaCorreo}
                  max={hoy}
                  onChange={(e) => setFechaCorreo(e.target.value)}
                />
              </label>
              <label className="text-sm sm:col-span-2">
                <span className="siac-field-label">Asunto del correo</span>
                <input id="panelmonitoreocc-asuntocorreo" name="panelmonitoreocc-asuntocorreo"
                  className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5"
                  value={asuntoCorreo}
                  onChange={(e) => setAsuntoCorreo(e.target.value)}
                />
              </label>
            </>
          )}
        </div>

        <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className="text-sm">
            <span className="siac-field-label">Tipo de interacción</span>
            <select id="panelmonitoreocc-tipoix" name="panelmonitoreocc-tipoix"
              className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5"
              value={tipoIx}
              onChange={(e) => setTipoIx(e.target.value as TipoInteraccionQa | '')}
            >
              <option value="">—</option>
              {TIPOS_INTERACCION_QA.map((t) => (
                <option key={t} value={t}>
                  {LABEL_TIPO_INTERACCION[t]}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm">
            <span className="siac-field-label">Resultado</span>
            <select id="panelmonitoreocc-resultadoix" name="panelmonitoreocc-resultadoix"
              className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5"
              value={resultadoIx}
              onChange={(e) => setResultadoIx(e.target.value as ResultadoInteraccionQa | '')}
            >
              <option value="">—</option>
              {RESULTADOS_INTERACCION_QA.map((t) => (
                <option key={t} value={t}>
                  {LABEL_RESULTADO_INTERACCION[t]}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm">
            <span className="siac-field-label">Medio</span>
            <select id="panelmonitoreocc-medio" name="panelmonitoreocc-medio"
              className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5"
              value={medio}
              onChange={(e) => setMedio(e.target.value as MedioEvaluacionQa | '')}
            >
              <option value="">—</option>
              {MEDIOS_EVALUACION_QA.map((m) => (
                <option key={m} value={m}>
                  {LABEL_MEDIO_EVALUACION[m]}
                </option>
              ))}
            </select>
          </label>
          {medio === 'queja_agente' ? (
            <label className="text-sm">
              <span className="siac-field-label">Origen de la queja</span>
              <input id="panelmonitoreocc-origenqueja" name="panelmonitoreocc-origenqueja"
                className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5"
                value={origenQueja}
                onChange={(e) => setOrigenQueja(e.target.value)}
                placeholder="Canal, folio, quien reporta…"
              />
            </label>
          ) : (
            <div className="hidden lg:block" />
          )}
        </div>

        <div className="mt-4 space-y-3">
          <p className="text-xs font-semibold uppercase text-mtps-navy">
            Criterios (0 = sin evaluar · sin sesgo)
          </p>
          {ITEMS_MONITOREO_CC.map((it) => (
            <div key={it.id} className="rounded border border-slate-200 p-2">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-mtps-navy">
                    {it.label}{' '}
                    <span className="text-xs font-normal text-slate-500">({it.peso}%)</span>
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    5: {it.rubrica5} · 3: {it.rubrica3} · 1: {it.rubrica1}
                  </p>
                </div>
                <select id={`panelmonitoreocc-itemmonitoreoid-${it.id}`} name={`panelmonitoreocc-itemmonitoreoid-${it.id}`}
                  className={`rounded border px-2 py-1 text-sm ${
                    (items[it.id as ItemMonitoreoId] || 0) === 0
                      ? 'border-amber-400 bg-amber-50'
                      : 'border-slate-300'
                  }`}
                  value={items[it.id as ItemMonitoreoId]}
                  onChange={(e) =>
                    setItems((prev) => ({
                      ...prev,
                      [it.id]: Number(e.target.value),
                    }))
                  }
                >
                  {ESCALA_CONDUCTUAL_QA.map((e) => (
                    <option key={e.nivel} value={e.nivel}>
                      {e.nivel} — {e.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          ))}
        </div>

        <div className="mt-4 rounded border border-amber-200 bg-amber-50/40 p-3">
          <label className="flex items-center gap-2 text-sm font-semibold text-amber-950">
            <input id="panelmonitoreocc-0" name="panelmonitoreocc-0"
              type="checkbox"
              checked={critico || errores.length > 0}
              onChange={(e) => setCritico(e.target.checked)}
            />
            Incumplimiento crítico (anula aprobación aunque el puntaje sea alto)
          </label>
          <div className="mt-2 flex flex-wrap gap-2">
            {ERRORES_CRITICOS_QA.map((b) => (
              <label
                key={b}
                className={`cursor-pointer rounded border px-2 py-1 text-xs font-medium ${
                  errores.includes(b)
                    ? 'border-amber-500 bg-amber-100 text-amber-950'
                    : 'border-slate-200 bg-white text-slate-700'
                }`}
              >
                <input id={`panelmonitoreocc-b-${b}`} name={`panelmonitoreocc-b-${b}`}
                  type="checkbox"
                  className="mr-1.5"
                  checked={errores.includes(b)}
                  onChange={() => toggleErr(b)}
                />
                {LABEL_ERROR[b]}
              </label>
            ))}
          </div>
        </div>

        <div className="mt-3">
          <p className="siac-field-label mb-1">Alertas de integridad / datos</p>
          <div className="flex flex-wrap gap-2">
            {BANDERAS_ROJAS_CC.map((b) => (
              <label
                key={b}
                className={`cursor-pointer rounded border px-2 py-1 text-xs font-medium ${
                  banderas.includes(b)
                    ? 'border-red-300 bg-red-50 text-red-900'
                    : 'border-slate-200 bg-white text-slate-700'
                }`}
              >
                <input id={`panelmonitoreocc-b-2-${b}`} name={`panelmonitoreocc-b-2-${b}`}
                  type="checkbox"
                  className="mr-1.5"
                  checked={banderas.includes(b)}
                  onChange={() => toggleBandera(b)}
                />
                {LABEL_BANDERA[b]}
              </label>
            ))}
          </div>
        </div>

        <div className="mt-3 grid gap-2 sm:grid-cols-3">
          <label className="text-sm">
            <span className="siac-field-label">Hecho observado</span>
            <textarea id="panelmonitoreocc-hecho" name="panelmonitoreocc-hecho"
              className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5"
              rows={3}
              value={hecho}
              onChange={(e) => setHecho(e.target.value)}
            />
          </label>
          <label className="text-sm">
            <span className="siac-field-label">Evidencia</span>
            <textarea id="panelmonitoreocc-evidencia" name="panelmonitoreocc-evidencia"
              className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5"
              rows={3}
              value={evidencia}
              onChange={(e) => setEvidencia(e.target.value)}
            />
          </label>
          <label className="text-sm">
            <span className="siac-field-label">Impacto</span>
            <textarea id="panelmonitoreocc-impacto" name="panelmonitoreocc-impacto"
              className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5"
              rows={3}
              value={impacto}
              onChange={(e) => setImpacto(e.target.value)}
            />
          </label>
        </div>

        <label className="mt-2 block text-sm">
          <span className="siac-field-label">Observación / recomendación</span>
          <textarea id="panelmonitoreocc-comentario" name="panelmonitoreocc-comentario"
            className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5"
            rows={2}
            value={comentario}
            onChange={(e) => setComentario(e.target.value)}
          />
        </label>

        <label className="mt-3 flex items-start gap-2 rounded border border-amber-300 bg-amber-50/60 px-3 py-2 text-sm text-amber-950">
          <input
            id="panelmonitoreocc-confirmoescucha"
            name="panelmonitoreocc-confirmoescucha"
            type="checkbox"
            className="mt-0.5"
            checked={confirmoEscucha}
            onChange={(e) => setConfirmoEscucha(e.target.checked)}
          />
          <span>Confirmo que escuché la llamada completa, de inicio a fin</span>
        </label>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={
              busy ||
              !agenteEmail.trim() ||
              !completo ||
              !medio ||
              !confirmoEscucha ||
              Boolean(duplicado) ||
              Boolean(vinculo && ultimo)
            }
            className="rounded bg-mtps-navy px-3 py-1.5 text-sm font-semibold text-white disabled:opacity-50"
            onClick={() => void guardar()}
          >
            {busy ? 'Guardando…' : 'Guardar evaluación'}
          </button>
          {!completo ? (
            <span className="text-xs text-amber-800">Evalúe todos los criterios (1–5).</span>
          ) : null}
          {msg ? <span className="text-sm text-emerald-800">{msg}</span> : null}
        </div>
      </section>

      {embebido ? null : (
      <section className="border border-mtps-line bg-white">
        <div className="flex flex-wrap items-end justify-between gap-2 border-b border-mtps-line bg-mtps-mist/50 px-3 py-2">
          <span className="text-xs font-semibold uppercase tracking-wide text-mtps-navy">
            Registros
          </span>
          <div className="flex flex-wrap items-end gap-2">
            <label className="text-xs">
              Desde
              <input id="panelmonitoreocc-filtrodesde" name="panelmonitoreocc-filtrodesde"
                type="date"
                className="ml-1 rounded border border-slate-300 px-1.5 py-1"
                value={filtroDesde}
                onChange={(e) => setFiltroDesde(e.target.value || hoy)}
              />
            </label>
            <label className="text-xs">
              Hasta
              <input id="panelmonitoreocc-filtrohasta" name="panelmonitoreocc-filtrohasta"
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
          <p className="px-3 py-4 text-sm text-slate-500">Sin registros en el rango.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-[11px] font-semibold uppercase tracking-wide text-mtps-navy/65">
                <tr className="border-b border-mtps-line">
                  <th className="px-3 py-2">Folio</th>
                  <th className="px-3 py-2">Eval.</th>
                  <th className="px-3 py-2">Evento</th>
                  <th className="px-3 py-2">Agente</th>
                  <th className="px-3 py-2">Origen</th>
                  <th className="px-3 py-2">Ref.</th>
                  <th className="px-3 py-2 text-right">Score</th>
                  <th className="px-3 py-2">Medio</th>
                </tr>
              </thead>
              <tbody>
                {lista.map((r) => (
                  <tr
                    key={r.id}
                    className={`border-b border-mtps-line/60 ${puedeAbrirRegistro ? 'cursor-pointer hover:bg-mtps-mist/40' : ''}`}
                    onClick={puedeAbrirRegistro ? () => setRegistroAbierto(r.id) : undefined}
                  >
                    <td className="px-3 py-2 font-mono text-xs">
                      {puedeAbrirRegistro ? (
                        <button
                          type="button"
                          className="font-mono text-mtps-navy underline"
                          title="Ver la evaluación completa"
                          onClick={(e) => {
                            e.stopPropagation()
                            setRegistroAbierto(r.id)
                          }}
                        >
                          {r.folio || r.id.slice(0, 12)}
                        </button>
                      ) : (
                        r.folio || r.id.slice(0, 12)
                      )}
                    </td>
                    <td className="px-3 py-2 tabular-nums text-xs">{r.fecha}</td>
                    <td className="px-3 py-2 tabular-nums text-xs">{r.fechaEvento || '—'}</td>
                    <td className="px-3 py-2 text-xs" title={r.agenteEmail}>
                      {nombreColaborador({ email: r.agenteEmail })}
                    </td>
                    <td className="px-3 py-2 text-xs">{LABEL_ORIGEN_EVALUACION_QA[origenEvaluacionQa(r)]}</td>
                    <td className="max-w-[10rem] truncate px-3 py-2 font-mono text-xs" title={r.gestionTicket || undefined}>
                      {r.gestionTicket || r.telefono || r.correoContacto || r.llamadaRef || '—'}
                    </td>
                    <td className="px-3 py-2 text-right font-bold tabular-nums">{r.score}</td>
                    <td className="px-3 py-2 text-xs">
                      {r.medio ? LABEL_MEDIO_EVALUACION[r.medio as MedioEvaluacionQa] || r.medio : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      )}
      {registroAbierto ? (
        <ModalRegistroMonitoreoCc
          id={registroAbierto}
          onCerrar={() => setRegistroAbierto(null)}
          onEditado={() => void cargarLista()}
        />
      ) : null}
    </div>
  )
}
