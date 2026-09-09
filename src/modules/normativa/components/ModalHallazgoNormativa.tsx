import type { ReactNode } from 'react'
import { tituloFuente } from '../lib/catalogoNormativa'
import { etiquetaFuente, type HallazgoNormativa } from '../lib/parseCodigoTrabajo'

function resaltar(texto: string, query: string): ReactNode {
  const q = query.trim()
  if (!q) return texto
  const esc = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+')
  const re = new RegExp(`(${esc})`, 'gi')
  const parts = texto.split(re)
  if (parts.length === 1) return texto
  return parts.map((p, i) =>
    i % 2 === 1 ? (
      <mark key={i} className="rounded-sm bg-amber-200 px-0.5 text-inherit">
        {p}
      </mark>
    ) : (
      p
    ),
  )
}

type Props = {
  hallazgo: HallazgoNormativa
  query: string
  indice: number
  total: number
  onAnterior: () => void
  onSiguiente: () => void
  onCerrar: () => void
}

/** Lectura completa reutilizable desde Buscador de Normativa y Call Center. */
export function ModalHallazgoNormativa({
  hallazgo,
  query,
  indice,
  total,
  onAnterior,
  onSiguiente,
  onCerrar,
}: Props) {
  const paras = (hallazgo.body ?? '').split('\n').filter(Boolean)
  return (
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center bg-black/45 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-label={`Resultado ${indice + 1} de ${total}: ${hallazgo.titulo}`}
      onClick={(e) => {
        e.stopPropagation()
        onCerrar()
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') onCerrar()
        if (e.key === 'ArrowLeft' && indice > 0) onAnterior()
        if (e.key === 'ArrowRight' && indice < total - 1) onSiguiente()
      }}
    >
      <article
        className="flex max-h-[88vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-black/25 bg-white text-black shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="flex shrink-0 items-start justify-between gap-4 border-b border-mtps-line bg-mtps-paper px-5 py-4">
          <div className="min-w-0">
            <p className="text-[12.5px] font-semibold uppercase tracking-wide text-black">
              {etiquetaFuente(hallazgo.fuente)}
              {tituloFuente(hallazgo.fuente) ? ` · ${tituloFuente(hallazgo.fuente)}` : null}
            </p>
            <h3 className="mt-1 font-display text-[19.5px] font-bold text-black">
              {hallazgo.titulo}
            </h3>
          </div>
          <button
            type="button"
            onClick={onCerrar}
            autoFocus
            className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-mtps-line bg-white text-xl font-bold text-black hover:bg-mtps-mist"
            aria-label="Cerrar lectura"
            title="Cerrar"
          >
            ×
          </button>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
          <div className="space-y-2 text-[15.5px] leading-relaxed text-black">
            {paras.map((p, i) => (
              <p key={i} className={p.startsWith('- ') ? 'pl-4' : undefined}>
                {resaltar(p.replace(/^-\s*/, ''), query)}
              </p>
            ))}
          </div>
        </div>

        <footer className="flex shrink-0 items-center justify-between gap-3 border-t border-mtps-line bg-white px-5 py-3">
          <button
            type="button"
            onClick={onAnterior}
            disabled={indice === 0}
            className="rounded-lg border border-mtps-navy px-4 py-2 text-sm font-semibold text-mtps-navy hover:bg-mtps-mist disabled:cursor-not-allowed disabled:opacity-30"
          >
            ← Anterior
          </button>
          <span className="text-sm font-semibold text-mtps-navy">
            Resultado {indice + 1} de {total}
          </span>
          <button
            type="button"
            onClick={onSiguiente}
            disabled={indice === total - 1}
            className="rounded-lg bg-mtps-navy px-4 py-2 text-sm font-semibold text-white hover:bg-mtps-navy/90 disabled:cursor-not-allowed disabled:opacity-30"
          >
            Siguiente →
          </button>
        </footer>
      </article>
    </div>
  )
}
