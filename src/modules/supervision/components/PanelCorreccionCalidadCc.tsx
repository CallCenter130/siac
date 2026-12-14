/**
 * Corrección de una gestión que NO es queja, a partir de su evaluación de calidad (QA). La supervisión pide la
 * corrección al colaborador (le aparece en sus Pendientes), registra una que ya hizo, la cancela o la reabre.
 * Todo queda en un historial inmutable: qué se corrigió, quién y cuándo.
 */
import { useCallback, useEffect, useMemo, useState } from 'react'
import { hasAnyRole, useAuth } from '@/core'
import { useDirectorioNombresColaboradores } from '@/core/colaboradores/useDirectorioNombresColaboradores'
import { fechaSvHoy } from '@/modules/callcenter/api/llamadasDiaCc'
import type { MonitoreoCalidadCc } from '@/modules/callcenter/api/monitoreoCalidadCc'
import {
  leerCorreccionDeGestionCc,
  listarHistorialCorreccionCc,
  registrarAccionCorreccionCc,
} from '@/modules/callcenter/api/correccionesCalidadCc'
import {
  CAMPOS_CORRECCION_CALIDAD,
  CLASE_ESTADO_CORRECCION,
  LABEL_ACCION_CORRECCION,
  LABEL_CAMPO_CORRECCION,
  LABEL_ESTADO_CORRECCION,
  MAX_CAMPOS_CORRECCION,
  MAX_TEXTO_CORRECCION,
  PLAZO_CORRECCION_DIAS_DEFAULT,
  PLAZO_CORRECCION_DIAS_MAX,
  PLAZO_CORRECCION_DIAS_MIN,
  correccionVencida,
  evaluacionPermiteCorreccion,
  textoCamposCorreccion,
  type AccionCorreccionCalidad,
  type CampoCorreccionCalidad,
  type CorreccionCalidad,
  type HistorialCorreccionCalidad,
} from '@/modules/callcenter/lib/correccionesCalidadCc'
import { fechaHoraSvLegible } from '@/modules/callcenter/lib/quejasRevisionCc'

const BTN = 'rounded-lg px-3 py-1.5 text-xs font-semibold disabled:opacity-50'
const CAMPO = 'mt-1 block w-full rounded-lg border border-slate-300 px-2 py-1.5 text-sm'

type Modo = '' | 'SOLICITAR' | 'REGISTRAR' | 'CANCELAR' | 'REABRIR'

export function PanelCorreccionCalidadCc({
  ev,
  ticket,
  fechaSv,
}: {
  ev: MonitoreoCalidadCc
  ticket: string
  fechaSv: string
}) {
  const auth = useAuth()
  const { nombreColaborador } = useDirectorioNombresColaboradores()
  const yo = (auth.user?.email || auth.profile?.email || '').trim().toLowerCase()
  const yoNombre =
    [auth.profile?.nombres, auth.profile?.apellidos].filter(Boolean).join(' ').trim().toUpperCase() ||
    yo.split('@')[0].toUpperCase()
  const puedeActuar = hasAnyRole(auth.profile?.roles, ['ROOT', 'ADMIN', 'JEFE_CC', 'SUPERVISOR_CC']) && yo !== ev.agenteEmail.toLowerCase()
  const hoy = fechaSvHoy()
  const gestionId = ev.gestionId || ''
  const permite = useMemo(() => evaluacionPermiteCorreccion(ev), [ev])

  const [corr, setCorr] = useState<CorreccionCalidad | null>(null)
  const [hist, setHist] = useState<HistorialCorreccionCalidad[]>([])
  const [cargando, setCargando] = useState(true)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [modo, setModo] = useState<Modo>('')
  const [campos, setCampos] = useState<CampoCorreccionCalidad[]>([])
  const [detalle, setDetalle] = useState('')
  const [resolucion, setResolucion] = useState('')
  const [comentario, setComentario] = useState('')
  const [plazo, setPlazo] = useState(PLAZO_CORRECCION_DIAS_DEFAULT)

  const cargar = useCallback(async () => {
    if (!gestionId) return
    setCargando(true)
    setErr(null)
    try {
      const c = await leerCorreccionDeGestionCc(gestionId)
      setCorr(c)
      setHist(c ? await listarHistorialCorreccionCc(gestionId) : [])
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
    } finally {
      setCargando(false)
    }
  }, [gestionId])

  useEffect(() => {
    void cargar()
  }, [cargar])

  const limpiar = () => {
    setModo('')
    setCampos([])
    setDetalle('')
    setResolucion('')
    setComentario('')
    setPlazo(PLAZO_CORRECCION_DIAS_DEFAULT)
  }

  const abrir = (m: Modo) => {
    setErr(null)
    setModo(m)
    if ((m === 'SOLICITAR' || m === 'REGISTRAR') && corr) setCampos(corr.campos)
  }

  const alternarCampo = (c: CampoCorreccionCalidad) =>
    setCampos((prev) => (prev.includes(c) ? prev.filter((x) => x !== c) : prev.length >= MAX_CAMPOS_CORRECCION ? prev : [...prev, c]))

  const guardar = async () => {
    if (!modo || busy) return
    setBusy(true)
    setErr(null)
    try {
      await registrarAccionCorreccionCc({
        ctx: { gestionId, ticket, fechaSv, agenteEmail: ev.agenteEmail },
        entrada: { accion: modo as AccionCorreccionCalidad, campos, detalle, resolucion, comentario, plazoDias: plazo },
        actorEmail: yo,
        actorNombre: yoNombre,
      })
      limpiar()
      await cargar()
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  if (!gestionId) return null

  const selectorCampos = (
    <fieldset className="space-y-1">
      <legend className="siac-field-label">Qué se corrige (máx. {MAX_CAMPOS_CORRECCION})</legend>
      {CAMPOS_CORRECCION_CALIDAD.map((c) => (
        <label key={c} className="flex items-center gap-2 text-xs">
          <input type="checkbox" checked={campos.includes(c)} onChange={() => alternarCampo(c)} />
          {LABEL_CAMPO_CORRECCION[c]}
        </label>
      ))}
    </fieldset>
  )

  const vencida = corr ? correccionVencida(corr, hoy) : false

  return (
    <section className="space-y-2 rounded-lg border border-mtps-line bg-white p-3 text-sm" aria-label="Corrección de la gestión">
      <div className="flex flex-wrap items-center gap-2">
        <h4 className="font-display text-xs font-bold uppercase tracking-wide text-mtps-navy">Corrección de la gestión</h4>
        {corr ? (
          <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ${CLASE_ESTADO_CORRECCION[corr.estado]}`}>
            {LABEL_ESTADO_CORRECCION[corr.estado]}
            {vencida ? ' · vencida' : ''}
          </span>
        ) : null}
      </div>
      {cargando ? <p className="text-xs text-slate-500">Cargando…</p> : null}
      {err ? <p className="rounded border border-red-200 bg-red-50 p-2 text-xs text-red-800">{err}</p> : null}

      {corr ? (
        <div className="space-y-1 text-xs">
          <p>
            <strong>Qué se corrige:</strong> {textoCamposCorreccion(corr.campos) || '—'}
          </p>
          {corr.detalle ? <p className="whitespace-pre-wrap break-words"><strong>Detalle:</strong> {corr.detalle}</p> : null}
          <p>
            Pedida por {nombreColaborador({ email: corr.solicitadoPorEmail })} el {fechaHoraSvLegible(corr.solicitadoEn)}
            {corr.fechaLimite ? ` · plazo hasta el ${corr.fechaLimite}` : ''}
          </p>
          {corr.estado === 'CORREGIDA' ? (
            <p className="whitespace-pre-wrap break-words rounded border border-emerald-200 bg-emerald-50 p-2">
              <strong>Qué se corrigió:</strong> {corr.resolucion}
              <span className="block text-[11px] text-slate-600">
                {corr.corregidoPorRol === 'COLABORADOR' ? 'Lo corrigió el colaborador' : 'Lo corrigió la supervisión'}:{' '}
                {nombreColaborador({ email: corr.corregidoPorEmail })} · {fechaHoraSvLegible(corr.corregidoEn)}
              </span>
            </p>
          ) : null}
          {corr.estado === 'CANCELADA' && corr.comentario ? (
            <p className="whitespace-pre-wrap break-words"><strong>Motivo de la cancelación:</strong> {corr.comentario}</p>
          ) : null}
        </div>
      ) : !cargando && !permite.ok ? (
        <p className="text-xs text-slate-600">{permite.motivo}</p>
      ) : !cargando ? (
        <p className="text-xs text-slate-600">
          La evaluación encontró errores. Puede pedir al colaborador que corrija la gestión o registrar una corrección que ya hizo la supervisión.
        </p>
      ) : null}

      {puedeActuar && !cargando && (corr || permite.ok) ? (
        <div className="space-y-2">
          {modo === '' ? (
            <div className="flex flex-wrap gap-2">
              {!corr || corr.estado === 'CANCELADA' ? (
                <button type="button" className={`${BTN} bg-mtps-navy text-white`} onClick={() => abrir('SOLICITAR')}>
                  {corr ? 'Volver a pedir la corrección' : 'Pedir corrección al colaborador'}
                </button>
              ) : null}
              {!corr || corr.estado !== 'CORREGIDA' ? (
                <button type="button" className={`${BTN} border border-mtps-navy text-mtps-navy`} onClick={() => abrir('REGISTRAR')}>
                  Registrar corrección hecha por supervisión
                </button>
              ) : null}
              {corr?.estado === 'SOLICITADA' ? (
                <button type="button" className={`${BTN} border border-slate-300 text-slate-700`} onClick={() => abrir('CANCELAR')}>
                  Cancelar la solicitud
                </button>
              ) : null}
              {corr?.estado === 'CORREGIDA' ? (
                <button type="button" className={`${BTN} border border-amber-500 text-amber-900`} onClick={() => abrir('REABRIR')}>
                  Reabrir (no quedó bien)
                </button>
              ) : null}
            </div>
          ) : (
            <div className="space-y-2 rounded border border-mtps-line bg-mtps-mist/30 p-2">
              {modo === 'SOLICITAR' ? (
                <>
                  {selectorCampos}
                  <label className="block text-xs">
                    <span className="siac-field-label">Qué debe corregir el colaborador</span>
                    <textarea className={CAMPO} rows={3} maxLength={MAX_TEXTO_CORRECCION} value={detalle} onChange={(e) => setDetalle(e.target.value)} placeholder="Ej.: el teléfono del usuario quedó con un dígito de menos" />
                  </label>
                </>
              ) : null}
              {modo === 'REGISTRAR' ? (
                <>
                  {selectorCampos}
                  <label className="block text-xs">
                    <span className="siac-field-label">Qué se corrigió</span>
                    <textarea className={CAMPO} rows={3} maxLength={MAX_TEXTO_CORRECCION} value={resolucion} onChange={(e) => setResolucion(e.target.value)} placeholder="Ej.: teléfono 7000-0000 → 7000-0001" />
                  </label>
                </>
              ) : null}
              {modo === 'CANCELAR' || modo === 'REABRIR' ? (
                <label className="block text-xs">
                  <span className="siac-field-label">{modo === 'CANCELAR' ? 'Motivo de la cancelación' : 'Qué falta corregir'}</span>
                  <textarea className={CAMPO} rows={2} maxLength={MAX_TEXTO_CORRECCION} value={comentario} onChange={(e) => setComentario(e.target.value)} />
                </label>
              ) : null}
              {modo === 'SOLICITAR' || modo === 'REABRIR' ? (
                <label className="block text-xs">
                  <span className="siac-field-label">Plazo (días)</span>
                  <input type="number" className={`${CAMPO} max-w-[6rem]`} min={PLAZO_CORRECCION_DIAS_MIN} max={PLAZO_CORRECCION_DIAS_MAX} value={plazo} onChange={(e) => setPlazo(Number(e.target.value))} />
                </label>
              ) : null}
              <div className="flex gap-2">
                <button type="button" className={`${BTN} bg-emerald-700 text-white`} disabled={busy} onClick={() => void guardar()}>
                  {busy ? 'Guardando…' : 'Guardar'}
                </button>
                <button type="button" className={`${BTN} border border-slate-300`} disabled={busy} onClick={limpiar}>
                  Cancelar
                </button>
              </div>
            </div>
          )}
        </div>
      ) : null}

      {hist.length ? (
        <details className="text-xs">
          <summary className="cursor-pointer font-semibold text-mtps-navy">Historial ({hist.length})</summary>
          <ul className="mt-1 space-y-1">
            {hist.map((h) => (
              <li key={h.version} className="rounded border border-mtps-line/70 p-1.5">
                <span className="font-semibold">{LABEL_ACCION_CORRECCION[h.accion]}</span> · {nombreColaborador({ email: h.actorEmail })} · {fechaHoraSvLegible(h.actualizadoEn)}
                {h.accion === 'MARCAR_CORREGIDA' || h.accion === 'REGISTRAR' ? <span className="block whitespace-pre-wrap break-words">{h.resolucion}</span> : null}
                {h.accion === 'SOLICITAR' ? <span className="block whitespace-pre-wrap break-words">{h.detalle}</span> : null}
                {h.accion === 'CANCELAR' || h.accion === 'REABRIR' ? <span className="block whitespace-pre-wrap break-words">{h.comentario}</span> : null}
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </section>
  )
}
