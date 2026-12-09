/**
 * Documentar la evaluación semanal de un supervisor (solo jefatura). Se guarda en
 * `ccEvaluacionesJefeSup/{periodo}_{supervisor}` con el correo del jefe y la hora.
 */
import { useEffect, useState } from 'react'
import {
  ACCIONES_EVAL_JEFE_SUP,
  MAX_TEXTO_EVAL_JEFE,
  guardarEvaluacionJefeSup,
  type AccionEvalJefeSup,
  type EvaluacionJefeSup,
} from '../api/evaluacionesJefeSupCc'

export function FormularioEvaluacionJefeSup({
  periodo,
  supervisorEmail,
  supervisorNombre,
  jefeEmail,
  existente,
  onGuardado,
}: {
  periodo: string
  supervisorEmail: string
  supervisorNombre: string
  jefeEmail: string
  existente: EvaluacionJefeSup | null
  onGuardado: (e: EvaluacionJefeSup) => void
}) {
  const [abierto, setAbierto] = useState(false)
  const [accion, setAccion] = useState<AccionEvalJefeSup>(existente?.accion ?? 'retroalimentacion')
  const [comentario, setComentario] = useState(existente?.comentario ?? '')
  const [compromiso, setCompromiso] = useState(existente?.compromiso ?? '')
  const [comunicado, setComunicado] = useState(existente?.comunicado ?? false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  useEffect(() => {
    setAccion(existente?.accion ?? 'retroalimentacion')
    setComentario(existente?.comentario ?? '')
    setCompromiso(existente?.compromiso ?? '')
    setComunicado(existente?.comunicado ?? false)
  }, [existente])

  const guardar = async () => {
    if (busy) return
    setBusy(true)
    setErr(null)
    try {
      const r = await guardarEvaluacionJefeSup({ periodo, supervisorEmail, jefeEmail, accion, comentario, compromiso, comunicado })
      onGuardado(r)
      setAbierto(false)
    } catch (e) {
      setErr(`No se pudo guardar: ${e instanceof Error ? e.message : 'error'}`)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mt-2 rounded border border-mtps-line bg-white p-2 text-xs">
      <div className="flex flex-wrap items-center gap-2">
        <strong className="text-mtps-navy">Evaluación del ciclo que inicia el {periodo}</strong>
        {existente ? (
          <span className="rounded-full bg-emerald-100 px-2 py-0.5 font-semibold text-emerald-900">
            Documentada: {ACCIONES_EVAL_JEFE_SUP.find((a) => a.id === existente.accion)?.label}
            {existente.comunicado ? ' · comunicada' : ' · sin comunicar'}
          </span>
        ) : (
          <span className="rounded-full bg-slate-200 px-2 py-0.5 text-slate-800">Sin documentar</span>
        )}
        <button type="button" onClick={() => setAbierto((v) => !v)} className="ml-auto rounded border border-mtps-navy px-2 py-0.5 font-semibold text-mtps-navy hover:bg-mtps-mist">
          {abierto ? 'Cerrar' : existente ? 'Editar evaluación' : 'Documentar evaluación'}
        </button>
      </div>
      {abierto ? (
        <div className="mt-2 space-y-2">
          <p className="text-slate-600">
            Supervisor: <strong>{supervisorNombre}</strong>. La evaluación es confidencial: solo la jefatura la ve en SIAC.
          </p>
          <label className="block font-semibold text-mtps-navy">
            Acción
            <select className="mt-1 block rounded border border-mtps-line px-2 py-1 font-normal" value={accion} onChange={(e) => setAccion(e.target.value as AccionEvalJefeSup)}>
              {ACCIONES_EVAL_JEFE_SUP.map((a) => (
                <option key={a.id} value={a.id}>{a.label}</option>
              ))}
            </select>
          </label>
          <label className="block font-semibold text-mtps-navy">
            Comentario (hechos y contexto: ausencias, fallas de planta, carga)
            <textarea className="mt-1 block w-full rounded border border-mtps-line px-2 py-1 font-normal" rows={3} maxLength={MAX_TEXTO_EVAL_JEFE} value={comentario} onChange={(e) => setComentario(e.target.value)} />
          </label>
          <label className="block font-semibold text-mtps-navy">
            Compromiso acordado
            <textarea className="mt-1 block w-full rounded border border-mtps-line px-2 py-1 font-normal" rows={2} maxLength={MAX_TEXTO_EVAL_JEFE} value={compromiso} onChange={(e) => setCompromiso(e.target.value)} />
          </label>
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={comunicado} onChange={(e) => setComunicado(e.target.checked)} />
            Se lo comuniqué al supervisor
          </label>
          {err ? <p className="text-red-800">{err}</p> : null}
          <button type="button" onClick={() => void guardar()} disabled={busy} className="rounded bg-mtps-navy px-3 py-1 font-semibold text-white disabled:opacity-50">
            {busy ? 'Guardando…' : 'Guardar evaluación'}
          </button>
        </div>
      ) : null}
    </div>
  )
}
