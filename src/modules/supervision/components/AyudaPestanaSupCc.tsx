import { Link } from 'react-router-dom'
import { manualsHref } from '@/modules/mantenimiento/lib/manualesCatalog'
import {
  AYUDA_PESTANAS_SUP_CC,
  ID_MANUAL_SUPERVISOR_CC,
  slugTituloManual,
} from '../lib/ayudaSupervisionCc'

/** «¿Qué hago aquí?»: ayuda breve plegable + enlace a la sección del Manual del Supervisor. */
export function AyudaPestanaSupCc({ tab }: { tab: string }) {
  const a = AYUDA_PESTANAS_SUP_CC[tab]
  if (!a) return null
  return (
    <details className="rounded border border-sky-200 bg-sky-50/70 px-3 py-2 text-sm text-slate-700">
      <summary className="cursor-pointer select-none font-semibold text-mtps-navy">
        ¿Qué hago aquí?
      </summary>
      <p className="mt-2">{a.queEs}</p>
      {tab === 'monitoreo' ? (
        <p className="mt-2 rounded border-2 border-amber-400 bg-amber-50 px-3 py-2 text-[13px] font-medium text-amber-950">
          Importante: el monitoreo debe realizarse escuchando la llamada completa, desde que inicia hasta
          que finaliza. No evalúe llamadas incompletas o escuchadas parcialmente; la evaluación debe
          reflejar toda la atención brindada al usuario. Meta diaria: 3 monitoreos en la mañana y 3 en la
          tarde, cubriendo a cada colaborador una vez al día.
        </p>
      ) : null}
      <ol className="mt-2 list-decimal space-y-1 pl-5 text-[13px]">
        {a.pasos.map((p) => (
          <li key={p}>{p}</li>
        ))}
      </ol>
      <Link
        to={manualsHref(ID_MANUAL_SUPERVISOR_CC, slugTituloManual(a.seccionManual))}
        className="mt-2 inline-block text-xs font-semibold text-mtps-navy underline"
      >
        Ver paso a paso en el Manual del supervisor →
      </Link>
    </details>
  )
}
