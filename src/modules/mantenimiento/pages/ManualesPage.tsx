import { ManualesPanel } from '../components/ManualesPanel'

export function ManualesPage() {
  return (
    <div className="space-y-6">
      <header className="border-b border-mtps-line pb-3">
        <h1 className="font-display text-2xl font-bold uppercase tracking-wide text-mtps-navy">
          Manuales
        </h1>
        <p className="mt-1 text-sm text-slate-600">Guías de operación de cada módulo.</p>
      </header>
      <ManualesPanel syncUrl />
    </div>
  )
}
