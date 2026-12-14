/**
 * «Quitar alerta» — solo jefatura (ROOT, ADMIN, JEFE_CC). Pide un motivo obligatorio (lista + comentario)
 * y guarda el registro en `ccAlertasQuitadasSup`. Quitar la alerta no cambia el resultado de la tarea en
 * «Eficiencia supervisores» (sigue no cumplida / tarde). La jefatura puede reactivarla.
 */
import { useDirectorioNombresColaboradores } from '@/core/colaboradores/useDirectorioNombresColaboradores'
import { useState } from 'react'
import {
  MAX_COMENTARIO_QUITAR,
  MOTIVOS_QUITAR_ALERTA_SUP,
  textoAlertaQuitadaSup,
  type AlertaQuitadaSup,
  type MotivoQuitarAlertaSup,
  type TipoAlertaQuitadaSup,
} from '../lib/alertasQuitadasSupCc'

export type ObjetivoQuitarAlertaSup = {
  fecha: string
  tareaId: string
  /** '' = equipo. */
  supervisorEmail: string
  tipo: TipoAlertaQuitadaSup
  /** Texto que ve el jefe: qué alerta va a quitar. */
  descripcion: string
}

export type GuardarQuitadaSup = (a: {
  fecha: string
  tareaId: string
  supervisorEmail: string
  tipo: TipoAlertaQuitadaSup
  motivo: MotivoQuitarAlertaSup
  comentario: string
  activa: boolean
}) => Promise<void>

export function BotonQuitarAlertaSup({
  objetivo,
  onGuardar,
  className = '',
}: {
  objetivo: ObjetivoQuitarAlertaSup
  onGuardar: GuardarQuitadaSup
  className?: string
}) {
  const [abierto, setAbierto] = useState(false)
  return (
    <>
      <button
        type="button"
        onClick={() => setAbierto(true)}
        className={`whitespace-nowrap rounded border border-slate-500 px-2 py-0.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 ${className}`}
        title="Solo jefatura. Quita la alerta de Pendientes y de los contadores; en Eficiencia supervisores queda registrada."
      >
        Quitar alerta
      </button>
      {abierto ? (
        <DialogoQuitarAlertaSup objetivo={objetivo} onGuardar={onGuardar} onCerrar={() => setAbierto(false)} />
      ) : null}
    </>
  )
}

export function BotonReactivarAlertaSup({
  alerta,
  onGuardar,
}: {
  alerta: AlertaQuitadaSup
  onGuardar: GuardarQuitadaSup
}) {
  const [busy, setBusy] = useState(false)
  return (
    <button
      type="button"
      disabled={busy}
      onClick={() => {
        if (!window.confirm('¿Volver a mostrar esta alerta? Queda el registro de que fue quitada y reactivada.')) return
        setBusy(true)
        void onGuardar({
          fecha: alerta.fecha,
          tareaId: alerta.tareaId,
          supervisorEmail: alerta.supervisorEmail,
          tipo: alerta.tipo,
          motivo: alerta.motivo,
          comentario: alerta.comentario,
          activa: false,
        })
          .catch(() => undefined)
          .finally(() => setBusy(false))
      }}
      className="whitespace-nowrap rounded border border-mtps-navy px-2 py-0.5 text-xs font-semibold text-mtps-navy hover:bg-mtps-mist disabled:opacity-50"
    >
      {busy ? 'Guardando…' : 'Reactivar'}
    </button>
  )
}

function DialogoQuitarAlertaSup({
  objetivo,
  onGuardar,
  onCerrar,
}: {
  objetivo: ObjetivoQuitarAlertaSup
  onGuardar: GuardarQuitadaSup
  onCerrar: () => void
}) {
  const [motivo, setMotivo] = useState<MotivoQuitarAlertaSup | ''>('')
  const [comentario, setComentario] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const faltaComentario = motivo === 'otro' && !comentario.trim()
  const valido = motivo !== '' && !faltaComentario

  const guardar = async () => {
    if (!valido || busy) return
    setBusy(true)
    setErr(null)
    try {
      await onGuardar({
        fecha: objetivo.fecha,
        tareaId: objetivo.tareaId,
        supervisorEmail: objetivo.supervisorEmail,
        tipo: objetivo.tipo,
        motivo: motivo as MotivoQuitarAlertaSup,
        comentario,
        activa: true,
      })
      onCerrar()
    } catch (e) {
      setErr(`No se pudo guardar: ${e instanceof Error ? e.message : 'error'}`)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-3" role="dialog" aria-modal="true" aria-label="Quitar alerta">
      <div className="w-full max-w-md rounded bg-white p-4 shadow-lg">
        <h3 className="text-sm font-bold uppercase tracking-wide text-mtps-navy">Quitar alerta</h3>
        <p className="mt-1 text-xs text-slate-700">{objetivo.descripcion}</p>
        <p className="mt-1 text-[11px] text-slate-500">
          La alerta desaparece de «Pendientes», de la franja y de los contadores. En «Eficiencia supervisores» la tarea conserva su
          resultado (no cumplida / tarde) y se muestra quién la quitó, cuándo y por qué.
        </p>
        <fieldset className="mt-3 space-y-1">
          <legend className="text-xs font-semibold text-mtps-navy">Motivo (obligatorio)</legend>
          {MOTIVOS_QUITAR_ALERTA_SUP.map((m) => (
            <label key={m.id} className="flex items-start gap-2 text-xs text-slate-800">
              <input type="radio" name="motivo-quitar-alerta" value={m.id} checked={motivo === m.id} onChange={() => setMotivo(m.id)} />
              {m.label}
            </label>
          ))}
        </fieldset>
        <label className="mt-2 block text-xs font-semibold text-mtps-navy">
          Comentario {motivo === 'otro' ? '(obligatorio)' : '(opcional)'}
          <textarea
            className="mt-1 block w-full rounded border border-mtps-line px-2 py-1 text-xs font-normal"
            rows={3}
            maxLength={MAX_COMENTARIO_QUITAR}
            value={comentario}
            onChange={(e) => setComentario(e.target.value)}
          />
        </label>
        {err ? <p className="mt-1 text-xs text-red-700">{err}</p> : null}
        <div className="mt-3 flex justify-end gap-2">
          <button type="button" onClick={onCerrar} className="rounded border border-mtps-line px-3 py-1 text-xs text-slate-700">
            Cancelar
          </button>
          <button
            type="button"
            disabled={!valido || busy}
            onClick={() => void guardar()}
            className="rounded bg-mtps-navy px-3 py-1 text-xs font-semibold text-white disabled:opacity-50"
          >
            {busy ? 'Guardando…' : 'Quitar alerta'}
          </button>
        </div>
      </div>
    </div>
  )
}

export function NotaAlertaQuitadaSup({ alerta }: { alerta: AlertaQuitadaSup }) {
  const { nombreColaborador } = useDirectorioNombresColaboradores()
  const texto = textoAlertaQuitadaSup(alerta, (e) => nombreColaborador({ email: e }))
  return (
    <span className="inline-block rounded bg-slate-100 px-1.5 py-0.5 text-[11px] text-slate-700" title={texto}>
      {texto}
    </span>
  )
}
