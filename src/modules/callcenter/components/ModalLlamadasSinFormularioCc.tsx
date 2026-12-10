import type { LlamadaDiaCc } from '../api/llamadasDiaCc'
import {
  fmtDuracionLlamadaCc,
  fmtFechaHoraLlamadaCc,
} from '../lib/llamadasSinFormularioCc'

type Props = {
  llamadas: LlamadaDiaCc[]
  /** Hay una llamada en curso: no se carga otra en el formulario hasta que termine. */
  bloqueadoPorLlamadaActiva?: boolean
  onRegistrar: (llamada: LlamadaDiaCc) => void
  onCerrar: () => void
}

/**
 * Llamadas contestadas de hoy que aún no tienen formulario. Cada una trae sus datos y el botón
 * «Registrar en formulario», que las carga en el formulario de captura para completarlas.
 */
export function ModalLlamadasSinFormularioCc({
  llamadas,
  bloqueadoPorLlamadaActiva = false,
  onRegistrar,
  onCerrar,
}: Props) {
  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/45 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="cc-llamadas-sin-form-title"
    >
      <div className="flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-lg border border-mtps-line bg-white shadow-xl">
        <div className="border-b border-mtps-line px-4 py-3">
          <h2 id="cc-llamadas-sin-form-title" className="text-sm font-semibold text-mtps-navy">
            Llamadas sin formulario ({llamadas.length})
          </h2>
          <p className="mt-1 text-[11px] leading-snug text-slate-600">
            Son llamadas contestadas hoy que no tienen su formulario. Pulse «Registrar en
            formulario»: los datos de la llamada se cargan en la captura y usted completa el resto.
          </p>
        </div>

        {bloqueadoPorLlamadaActiva ? (
          <p className="border-b border-amber-200 bg-amber-50 px-4 py-2 text-[11px] text-amber-950">
            Hay una llamada en curso. Termine de atenderla y registre su formulario; después podrá
            registrar las pendientes.
          </p>
        ) : null}

        <div className="min-h-0 flex-1 overflow-y-auto">
          {llamadas.length === 0 ? (
            <p className="px-4 py-6 text-center text-sm text-slate-600">
              No quedan llamadas pendientes de formulario.
            </p>
          ) : (
            <ul className="divide-y divide-mtps-line">
              {llamadas.map((l) => (
                <li
                  key={l.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                >
                  <dl className="grid min-w-0 flex-1 grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-xs">
                    <dt className="text-slate-500">Teléfono</dt>
                    <dd className="font-mono font-semibold text-mtps-ink">
                      {l.telefono || '—'}
                    </dd>
                    <dt className="text-slate-500">Inicio</dt>
                    <dd className="tabular-nums">{fmtFechaHoraLlamadaCc(l.startedAt)}</dd>
                    <dt className="text-slate-500">Duración</dt>
                    <dd className="tabular-nums">{fmtDuracionLlamadaCc(l.duracionSeg)}</dd>
                    {l.callId ? (
                      <>
                        <dt className="text-slate-500">Id de llamada</dt>
                        <dd className="truncate font-mono text-[11px]">{l.callId}</dd>
                      </>
                    ) : null}
                    {l.extension ? (
                      <>
                        <dt className="text-slate-500">Extensión</dt>
                        <dd className="font-mono">{l.extension}</dd>
                      </>
                    ) : null}
                  </dl>
                  <button
                    type="button"
                    disabled={bloqueadoPorLlamadaActiva}
                    onClick={() => onRegistrar(l)}
                    className="shrink-0 rounded-lg bg-mtps-navy px-3 py-2 text-xs font-semibold uppercase tracking-wide text-white hover:bg-mtps-navy-mid disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    Registrar en formulario
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="flex justify-end border-t border-mtps-line bg-mtps-mist/20 px-4 py-3">
          <button
            type="button"
            onClick={onCerrar}
            className="rounded-lg border border-mtps-line bg-white px-3 py-2 text-xs font-semibold uppercase tracking-wide text-slate-700 hover:bg-slate-50"
          >
            Cerrar
          </button>
        </div>
      </div>
    </div>
  )
}
