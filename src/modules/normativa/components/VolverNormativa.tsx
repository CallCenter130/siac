import { useNavigate } from 'react-router-dom'
import { normativaMenuPath } from '../lib/normativaNav'

function resetScrollNormativa() {
  const root = document.querySelector<HTMLElement>('[data-normativa-scroll]')
  if (root) root.scrollTop = 0
  window.scrollTo(0, 0)
}

/** Botón y miga de pan para volver al menú de Normativa. */
export function VolverNormativa({
  crumbs = [],
}: {
  crumbs?: string[]
}) {
  const navigate = useNavigate()

  function irAlMenu() {
    navigate(normativaMenuPath(), { replace: true })
    requestAnimationFrame(resetScrollNormativa)
  }

  return (
    <div className="shrink-0 space-y-1">
      <button
        type="button"
        onClick={irAlMenu}
        className="text-[15.5px] font-semibold text-mtps-navy underline-offset-2 hover:underline"
        aria-label="Volver al menú de Normativa"
      >
        ← Volver a Normativa
      </button>
      <nav aria-label="Ruta de Normativa">
        <ol className="flex flex-wrap items-center gap-1 text-[13.5px] text-slate-600">
          <li>
            <button
              type="button"
              onClick={irAlMenu}
              className="font-medium text-mtps-navy underline-offset-2 hover:underline"
            >
              Normativa
            </button>
          </li>
          {crumbs.map((crumb) => (
            <li key={crumb} className="flex items-center gap-1">
              <span aria-hidden="true">/</span>
              <span className="font-medium text-black">{crumb}</span>
            </li>
          ))}
        </ol>
      </nav>
    </div>
  )
}
