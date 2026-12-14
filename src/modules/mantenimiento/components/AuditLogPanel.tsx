import { useDirectorioNombresColaboradores } from '@/core/colaboradores/useDirectorioNombresColaboradores'
import { useMemo, useState } from 'react'
import type { AuditLogEntry } from '@/types/ops'

const ACCION_LABEL: Record<string, string> = {
  crear: 'Crear',
  actualizar: 'Actualizar',
  eliminar: 'Eliminar',
  publicar: 'Publicar',
  restaurar: 'Restaurar',
  descartar: 'Descartar',
  importar: 'Importar',
}

const ACCION_CLASS: Record<string, string> = {
  crear: 'bg-emerald-100 text-emerald-800',
  actualizar: 'bg-sky-100 text-sky-800',
  eliminar: 'bg-red-100 text-red-800',
  publicar: 'bg-mtps-navy/10 text-mtps-navy',
  restaurar: 'bg-amber-100 text-amber-800',
  descartar: 'bg-slate-100 text-slate-700',
  importar: 'bg-purple-100 text-purple-800',
}

function formatTs(ts: string): string {
  const d = new Date(ts)
  if (Number.isNaN(d.getTime())) return ts || '—'
  return d.toLocaleString('es-SV', { dateStyle: 'short', timeStyle: 'medium' })
}

type AuditLogPanelProps = {
  canView: boolean
  entries: AuditLogEntry[]
  loading: boolean
  error: string | null
  onReload: () => void
}

export function AuditLogPanel({ canView, entries, loading, error, onReload }: AuditLogPanelProps) {
  // «Quién» con el nombre según registro (respaldo: usuario del correo).
  const { nombreColaborador } = useDirectorioNombresColaboradores()
  const [modulo, setModulo] = useState('')
  const [accion, setAccion] = useState('')
  const [actor, setActor] = useState('')

  const modulos = useMemo(
    () => Array.from(new Set(entries.map((e) => e.modulo))).sort(),
    [entries]
  )

  const filtered = useMemo(
    () =>
      entries.filter(
        (e) =>
          (!modulo || e.modulo === modulo) &&
          (!accion || e.accion === accion) &&
          (!actor || e.actorEmail.toLowerCase().includes(actor.trim().toLowerCase()))
      ),
    [entries, modulo, accion, actor]
  )

  if (!canView) {
    return (
      <div className="rounded border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
        No tiene permiso para ver el historial de auditoría.
      </div>
    )
  }

  if (loading) {
    return <p className="text-sm text-slate-500">Cargando auditoría…</p>
  }
  if (error) {
    return (
      <div className="rounded border border-red-200 bg-red-50 p-4 text-sm text-red-800">
        <p>{error}</p>
        <button type="button" className="mt-2 underline" onClick={onReload}>
          Reintentar
        </button>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="siac-section-title">Auditoría de cambios admin</h2>
          <p className="text-sm font-medium text-slate-600">
            {filtered.length} de {entries.length} registros · últimos 200 · solo lectura
          </p>
        </div>
        <button type="button" onClick={onReload} className="text-sm font-semibold text-mtps-navy hover:underline">
          Actualizar
        </button>
      </div>

      <div className="flex flex-wrap items-end gap-3 rounded border border-slate-200 bg-white p-3">
        <label className="text-sm">
          <span className="siac-field-label">Módulo</span>
          <select id="auditlogpanel-modulo" name="auditlogpanel-modulo"
            className="rounded border border-slate-300 bg-white px-2 py-1.5"
            value={modulo}
            onChange={(e) => setModulo(e.target.value)}
          >
            <option value="">Todos</option>
            {modulos.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          <span className="siac-field-label">Acción</span>
          <select id="auditlogpanel-accion" name="auditlogpanel-accion"
            className="rounded border border-slate-300 bg-white px-2 py-1.5"
            value={accion}
            onChange={(e) => setAccion(e.target.value)}
          >
            <option value="">Todas</option>
            {Object.keys(ACCION_LABEL).map((a) => (
              <option key={a} value={a}>
                {ACCION_LABEL[a]}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          <span className="siac-field-label">Correo</span>
          <input id="auditlogpanel-actor" name="auditlogpanel-actor"
            className="rounded border border-slate-300 bg-white px-2 py-1.5"
            placeholder="buscar…"
            value={actor}
            onChange={(e) => setActor(e.target.value)}
          />
        </label>
      </div>

      <div className="overflow-x-auto rounded border border-slate-200 bg-white">
        <table className="min-w-full text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-3 py-2 font-medium">Fecha</th>
              <th className="px-3 py-2 font-medium">Usuario</th>
              <th className="px-3 py-2 font-medium">Módulo</th>
              <th className="px-3 py-2 font-medium">Acción</th>
              <th className="px-3 py-2 font-medium">Entidad</th>
              <th className="px-3 py-2 font-medium">Detalle</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((e) => (
              <tr key={e.id} className="border-t border-slate-100 align-top">
                <td className="whitespace-nowrap px-3 py-2 text-xs text-slate-600">{formatTs(e.ts)}</td>
                <td className="px-3 py-2 text-xs" title={e.actorEmail}>{e.actorEmail ? nombreColaborador({ email: e.actorEmail }) : '—'}</td>
                <td className="px-3 py-2 text-xs">{e.modulo}</td>
                <td className="px-3 py-2">
                  <span
                    className={`inline-block rounded px-2 py-0.5 text-xs font-medium ${
                      ACCION_CLASS[e.accion] || 'bg-slate-100 text-slate-700'
                    }`}
                  >
                    {ACCION_LABEL[e.accion] || e.accion}
                  </span>
                </td>
                <td className="px-3 py-2 font-mono text-xs text-slate-600">
                  {e.entidad}
                  <div className="text-[11px] text-slate-400">{e.entidadId}</div>
                </td>
                <td className="px-3 py-2 text-xs text-slate-600">{e.detalle || '—'}</td>
              </tr>
            ))}
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-3 py-3 text-slate-500">
                  Sin registros de auditoría todavía.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </div>
  )
}
