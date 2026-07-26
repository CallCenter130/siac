/** Etiqueta homologada Estado = Activo | Inactivo */
export function EstadoLabel({ activo }: { activo: boolean }) {
  return activo ? (
    <span className="text-emerald-700">Activo</span>
  ) : (
    <span className="text-slate-400">Inactivo</span>
  )
}
