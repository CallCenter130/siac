import { useEffect, useMemo, useState } from 'react'
import type { ListaMaestraDoc } from '@/types/siac'
import { padreSugeridoParaListTram } from '../lib/moverListTramAMotivoCc'

type Props = {
  origen: ListaMaestraDoc
  paraguas: ListaMaestraDoc[]
  servicioIdKb?: string
  busy?: boolean
  onCancel: () => void
  onConfirm: (padreCod: string) => void | Promise<void>
}

/**
 * Confirma mover un LIST_TRAM suelto a LIST_MOTIV bajo un paraguas.
 */
export function ModalMoverTramiteAMotivoCc({
  origen,
  paraguas,
  servicioIdKb,
  busy,
  onCancel,
  onConfirm,
}: Props) {
  const sugerido = useMemo(
    () => padreSugeridoParaListTram(origen.codLista) || '',
    [origen.codLista]
  )
  const [padreCod, setPadreCod] = useState(sugerido)
  const [err, setErr] = useState('')

  useEffect(() => {
    setPadreCod(sugerido || (paraguas[0] ? paraguas[0].codLista : ''))
    setErr('')
  }, [origen.codLista, sugerido, paraguas])

  async function confirmar() {
    if (!padreCod.trim()) {
      setErr('Seleccione el trámite padre (paraguas)')
      return
    }
    setErr('')
    try {
      await onConfirm(padreCod.trim().toUpperCase())
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : String(e))
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="mover-tram-motivo-title"
    >
      <div className="w-full max-w-md rounded-lg border border-slate-200 bg-white p-4 shadow-lg">
        <h3 id="mover-tram-motivo-title" className="text-sm font-bold text-mtps-navy">
          Mover LIST_TRAM → LIST_MOTIV
        </h3>
        <p className="mt-2 text-xs text-slate-600">
          Se creará un motivo bajo el paraguas elegido y se{' '}
          <strong>desactivará</strong> el trámite origen (no se borra).
        </p>
        <div className="mt-3 rounded border border-slate-100 bg-slate-50 px-3 py-2 text-xs">
          <div>
            Origen:{' '}
            <span className="font-mono font-semibold">{origen.codLista}</span>
          </div>
          <div className="font-medium text-slate-800">{origen.lista}</div>
          {servicioIdKb ? (
            <div className="mt-1 font-mono text-[10px] text-slate-500">
              KB: {servicioIdKb}
            </div>
          ) : null}
        </div>
        <label className="mt-3 block text-xs">
          <span className="siac-field-label">Trámite padre (paraguas)</span>
          <select id="modalmovertramiteamotivocc-padrecod" name="modalmovertramiteamotivocc-padrecod"
            className="mt-1 w-full rounded border border-slate-300 bg-white px-2 py-1.5 text-sm"
            value={padreCod}
            disabled={busy || !paraguas.length}
            onChange={(e) => setPadreCod(e.target.value)}
          >
            {!paraguas.length ? <option value="">Sin paraguas</option> : null}
            {paraguas.map((p) => (
              <option key={p.codLista} value={p.codLista}>
                {p.codLista} — {p.lista}
              </option>
            ))}
          </select>
        </label>
        {err ? (
          <p className="mt-2 rounded border border-rose-200 bg-rose-50 px-2 py-1.5 text-[11px] text-rose-900">
            {err}
          </p>
        ) : null}
        <div className="mt-4 flex justify-end gap-2">
          <button
            type="button"
            className="rounded border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            disabled={busy}
            onClick={onCancel}
          >
            Cancelar
          </button>
          <button
            type="button"
            className="rounded bg-mtps-navy px-3 py-1.5 text-xs font-semibold text-white hover:bg-mtps-navy-mid disabled:opacity-50"
            disabled={busy || !padreCod}
            onClick={() => void confirmar()}
          >
            {busy ? 'Moviendo…' : 'Crear motivo y desactivar trámite'}
          </button>
        </div>
      </div>
    </div>
  )
}
