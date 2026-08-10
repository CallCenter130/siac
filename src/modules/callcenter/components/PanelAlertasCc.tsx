/**
 * Columna derecha — alertas de plazos.
 * Implementación SLA: docs/manuales/tecnicos/07-INTEGRACIONES.md (F2.4).
 */
export function PanelAlertasCc() {
  return (
    <div className="flex h-full flex-col border border-mtps-line bg-white">
      <div className="border-b border-mtps-line px-3 py-2">
        <p className="text-xs font-semibold uppercase tracking-wide text-mtps-navy/70">Alertas</p>
      </div>
      <div className="flex flex-1 flex-col justify-center gap-2 px-3 py-6 text-center text-xs text-slate-500">
        <p className="font-medium text-slate-600">Sin alertas por ahora</p>
        <p>
          Cuando una gestión vaya vencida o requiera seguimiento, aparecerá aquí. Las derivaciones
          a presencial se marcan como urgentes al finalizar.
        </p>
      </div>
    </div>
  )
}
