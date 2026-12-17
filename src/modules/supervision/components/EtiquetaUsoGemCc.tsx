import { etiquetaUsoGemCc } from '@/modules/callcenter/lib/gemCalidadCc'

/** Etiqueta de uso del Gem de calidad. Gestiones anteriores a la mejora: no muestra nada. */
export function EtiquetaUsoGemCc(props: {
  usoGemCalidad?: boolean
  usoGemCalidadAt?: string
  usoGemCalidadVeces?: number
  editoTrasGem?: boolean
}) {
  const e = etiquetaUsoGemCc(props)
  if (!e) return null
  const clase =
    e.tono === 'ok'
      ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
      : e.tono === 'aviso'
        ? 'border-amber-300 bg-amber-50 text-amber-900'
        : 'border-sky-300 bg-sky-50 text-sky-900'
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${clase}`}
      title={e.detalle || undefined}
    >
      {e.texto}
      {e.detalle ? <span className="font-normal">· {e.detalle}</span> : null}
    </span>
  )
}
