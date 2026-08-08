/**
 * Columna 3 — alertas SLA (stub F2.4).
 * El CRM GAS usaba hoja Seguimiento; en SIAC será colección `alertas`.
 */
export function PanelAlertasCc() {
  return (
    <div className="flex h-full flex-col border border-mtps-line bg-white">
      <div className="border-b border-mtps-line px-3 py-2">
        <p className="text-xs font-semibold uppercase tracking-wide text-mtps-navy/70">Alertas</p>
      </div>
      <div className="flex flex-1 flex-col justify-center gap-2 px-3 py-6 text-center text-xs text-slate-500">
        <p className="font-medium text-slate-600">SLA nativo en F2.4</p>
        <p>
          PRESENCIAL 48 h · QUEJA / INSPECCIÓN 72 h · CORREO 24 h. Hoy la derivación presencial
          marca prioridad URGENTE en la gestión.
        </p>
      </div>
    </div>
  )
}
