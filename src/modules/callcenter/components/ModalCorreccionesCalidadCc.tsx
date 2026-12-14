import { useState } from 'react'
import { useDirectorioNombresColaboradores } from '@/core/colaboradores/useDirectorioNombresColaboradores'
import { registrarAccionCorreccionCc } from '../api/correccionesCalidadCc'
import {
  MAX_TEXTO_CORRECCION,
  MIN_TEXTO_CORRECCION,
  correccionVencida,
  textoCamposCorreccion,
  type CorreccionCalidad,
} from '../lib/correccionesCalidadCc'
import { fechaHoraSvLegible } from '../lib/quejasRevisionCc'

type Props = {
  correcciones: CorreccionCalidad[]
  hoy: string
  actorEmail: string
  actorNombre: string
  onCambio: () => void
  onCerrar: () => void
}

/**
 * Correcciones que la supervisión pidió al colaborador a partir de la evaluación de calidad de una gestión.
 * El colaborador escribe qué corrigió y la marca como corregida: queda con su nombre, fecha y hora.
 */
export function ModalCorreccionesCalidadCc({ correcciones, hoy, actorEmail, actorNombre, onCambio, onCerrar }: Props) {
  const { nombreColaborador } = useDirectorioNombresColaboradores()
  const [textos, setTextos] = useState<Record<string, string>>({})
  const [busyId, setBusyId] = useState<string | null>(null)
  const [err, setErr] = useState<string | null>(null)

  const marcar = async (c: CorreccionCalidad) => {
    if (busyId) return
    setBusyId(c.id)
    setErr(null)
    try {
      await registrarAccionCorreccionCc({
        ctx: { gestionId: c.gestionId, ticket: c.ticket, fechaSv: c.fechaSv, agenteEmail: c.agenteEmail },
        entrada: { accion: 'MARCAR_CORREGIDA', resolucion: textos[c.id] || '' },
        actorEmail,
        actorNombre,
      })
      onCambio()
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/45 p-4" role="dialog" aria-modal="true" aria-labelledby="cc-correcciones-title">
      <div className="flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-lg border border-mtps-line bg-white shadow-xl">
        <div className="border-b border-mtps-line px-4 py-3">
          <h2 id="cc-correcciones-title" className="text-sm font-semibold text-mtps-navy">
            Correcciones pedidas por calidad ({correcciones.length})
          </h2>
          <p className="mt-1 text-[11px] leading-snug text-slate-600">
            La evaluación de calidad encontró errores en estas gestiones. Corríjalas, escriba qué corrigió y pulse «Ya la corregí». Queda
            registrado con su nombre, fecha y hora.
          </p>
        </div>
        {err ? <p className="border-b border-red-200 bg-red-50 px-4 py-2 text-xs text-red-800">{err}</p> : null}
        <div className="min-h-0 flex-1 overflow-y-auto">
          {correcciones.length === 0 ? (
            <p className="px-4 py-6 text-center text-sm text-slate-600">No tiene correcciones pendientes.</p>
          ) : (
            <ul className="divide-y divide-mtps-line">
              {correcciones.map((c) => {
                const texto = textos[c.id] || ''
                const vencida = correccionVencida(c, hoy)
                return (
                  <li key={c.id} className="space-y-2 px-4 py-3 text-xs">
                    <p className="flex flex-wrap items-center gap-2">
                      <span className="font-mono font-semibold text-mtps-ink">{c.ticket}</span>
                      <span className="text-slate-500">gestión del {c.fechaSv}</span>
                      {c.fechaLimite ? (
                        <span className={`rounded-full px-2 py-0.5 font-semibold ${vencida ? 'bg-rose-100 text-rose-900' : 'bg-amber-100 text-amber-900'}`}>
                          {vencida ? 'Vencida' : 'Plazo'}: {c.fechaLimite}
                        </span>
                      ) : null}
                    </p>
                    <p>
                      <strong>Qué se corrige:</strong> {textoCamposCorreccion(c.campos) || '—'}
                    </p>
                    <p className="whitespace-pre-wrap break-words">
                      <strong>Detalle:</strong> {c.detalle}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      Pedida por {nombreColaborador({ email: c.solicitadoPorEmail })} · {fechaHoraSvLegible(c.solicitadoEn)}
                      {c.comentario ? ` · Nota al reabrir: ${c.comentario}` : ''}
                    </p>
                    <label className="block">
                      <span className="font-semibold text-mtps-navy">Qué corrigió</span>
                      <textarea
                        className="mt-1 block w-full rounded border border-slate-300 px-2 py-1.5 text-sm"
                        rows={2}
                        maxLength={MAX_TEXTO_CORRECCION}
                        value={texto}
                        onChange={(e) => setTextos((p) => ({ ...p, [c.id]: e.target.value }))}
                        placeholder="Ej.: corregí el teléfono del usuario en la gestión"
                      />
                    </label>
                    <button
                      type="button"
                      disabled={busyId !== null || texto.trim().length < MIN_TEXTO_CORRECCION}
                      onClick={() => void marcar(c)}
                      className="rounded border border-emerald-600 bg-emerald-700 px-3 py-1 text-xs font-semibold text-white disabled:opacity-50"
                    >
                      {busyId === c.id ? 'Guardando…' : 'Ya la corregí'}
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </div>
        <div className="flex justify-end border-t border-mtps-line px-4 py-2">
          <button type="button" onClick={onCerrar} className="rounded border border-mtps-line px-3 py-1.5 text-xs font-semibold text-mtps-navy hover:bg-mtps-mist">
            Cerrar
          </button>
        </div>
      </div>
    </div>
  )
}
