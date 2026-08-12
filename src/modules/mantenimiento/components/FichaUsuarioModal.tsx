import type { SiacUserProfile } from '@/types/siac'

type Props = {
  profile: SiacUserProfile
  sedeNombre?: (id: string) => string
  unidadNombre?: (id: string) => string
  onClose: () => void
}

/** Consulta de ficha HR guardada en Firestore `users/{uid}`. */
export function FichaUsuarioModal({ profile, sedeNombre, unidadNombre, onClose }: Props) {
  const nom = (id?: string) => (id ? (unidadNombre?.(id) || id) : '—')
  const sed = (id?: string) => (id ? (sedeNombre?.(id) || id) : '—')

  const rows: [string, string][] = [
    ['Correo', profile.email],
    ['Nombres', profile.nombres || '—'],
    ['Apellidos', profile.apellidos || '—'],
    ['NR', profile.nr || '—'],
    ['DUI', profile.dui || '—'],
    ['Sede', sed(profile.sedeFichaId)],
    ['Dirección', nom(profile.direccionId)],
    ['Jefatura', nom(profile.jefaturaId)],
    ['Nivel / puesto', profile.nivelPuesto || profile.puestoFuncional || '—'],
    ['Extensión', profile.extensionAsignada || '—'],
    ['Celular', profile.celularAsignado || '—'],
    [
      'Ficha completada',
      profile.fichaCompletadaAt
        ? new Date(profile.fichaCompletadaAt).toLocaleString('es-SV')
        : 'Pendiente',
    ],
  ]

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
      <div
        className="w-full max-w-md border border-mtps-line bg-white shadow-xl"
        role="dialog"
        aria-modal="true"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-mtps-line bg-mtps-paper px-4 py-3">
          <h3 className="font-display text-base font-bold text-mtps-navy">Ficha personal</h3>
          <button type="button" className="text-xs text-slate-500 underline" onClick={onClose}>
            Cerrar
          </button>
        </div>
        <dl className="divide-y divide-mtps-line/60 px-4 py-2 text-sm">
          {rows.map(([k, v]) => (
            <div key={k} className="flex justify-between gap-3 py-2">
              <dt className="text-xs font-semibold uppercase tracking-wide text-mtps-navy/60">{k}</dt>
              <dd className="text-right font-medium text-mtps-ink">{v}</dd>
            </div>
          ))}
        </dl>
        <p className="border-t border-mtps-line px-4 py-2 text-[11px] text-slate-500">
          Origen: Firestore colección <code>users</code> (no Google Sheet).
        </p>
      </div>
    </div>
  )
}
