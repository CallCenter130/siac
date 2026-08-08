import { useEffect, useMemo, useState } from 'react'
import { useAuth, filtrarSedesPorAlcance, mensajeSinSedesAlcance } from '@/core'
import { MaintenanceGate } from '@/modules/shared-ui'
import {
  useDireccionesSede,
  useSedesActivas,
  useSeleccionRecordada,
} from '@/modules/presencial/hooks/useCatalogoPresencial'
import { useColasState, useFechaOperativa } from '@/modules/presencial/hooks/useColaState'
import { pdfProductividadVentanilla } from '@/modules/presencial/lib/pdfInformes'
import type { AgentPresence, MetricsDaily } from '@/types/turnos'
import { subscribeMetricsDaily } from '../api/metrics'
import {
  asignarPuestoAgente,
  estaEnLinea,
  liberarPuestoAgente,
  subscribePresenceSede,
} from '../api/presence'

type TabId = 'dashboard' | 'agentes'

const TABS: { id: TabId; label: string }[] = [
  { id: 'dashboard', label: 'Dashboard' },
  { id: 'agentes', label: 'Agentes activos' },
]

function mensajePermiso(err: Error): string {
  const m = err.message || ''
  if (/permission|insufficient|Missing/i.test(m)) {
    return 'Firestore rechazó la lectura. Desplegá las reglas actuales (workflow «Deploy SIAC — Firestore rules/indexes») e iniciá sesión de nuevo.'
  }
  return m
}

export function SupervisionPage() {
  const auth = useAuth()
  const [tab, setTab] = useState<TabId>('dashboard')
  const [sedeId, setSedeId] = useSeleccionRecordada(
    'supervision.sede',
    auth.profile?.sedeIds?.[0] || ''
  )

  const { sedes } = useSedesActivas()
  const sedesVisibles = filtrarSedesPorAlcance(
    sedes,
    auth.profile?.roles,
    auth.profile?.sedeIds
  )
  const avisoSinSede = mensajeSinSedesAlcance(
    auth.profile?.roles,
    auth.profile?.sedeIds,
    sedes.length,
    sedesVisibles.length
  )

  return (
    <MaintenanceGate bypassRoot>
      <div className="space-y-4">
        <header className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="font-display text-xl font-bold uppercase tracking-wide text-mtps-navy">
              Supervisión SIAC
            </h1>
            <p className="text-sm text-slate-500">
              Métricas del día, agentes en línea y asignación de ventanillas
            </p>
          </div>
          <label className="min-w-[16rem] text-sm">
            <span className="siac-field-label">Sede</span>
            <select
              className="w-full rounded border border-slate-300 bg-white px-2 py-1.5"
              value={sedeId}
              onChange={(e) => setSedeId(e.target.value)}
            >
              <option value="">Selecciona una sede</option>
              {sedesVisibles.map((s) => (
                <option key={s.sedeId} value={s.sedeId}>
                  {s.nombre}
                </option>
              ))}
            </select>
          </label>
        </header>

        {avisoSinSede ? (
          <p className="rounded border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
            {avisoSinSede}
          </p>
        ) : null}

        <nav className="siac-sticky-subnav flex flex-wrap gap-1 border-b border-mtps-line pb-1">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              className={`rounded px-3 py-1.5 text-sm font-medium ${
                tab === t.id
                  ? 'bg-mtps-navy text-white'
                  : 'text-mtps-navy hover:bg-mtps-mist'
              }`}
              onClick={() => setTab(t.id)}
            >
              {t.label}
            </button>
          ))}
        </nav>

        {!sedeId ? (
          <p className="rounded border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
            Selecciona una sede para ver el dashboard y los agentes activos.
          </p>
        ) : tab === 'dashboard' ? (
          <DashboardTab
            sedeId={sedeId}
            sedeNombre={sedesVisibles.find((s) => s.sedeId === sedeId)?.nombre || sedeId}
          />
        ) : (
          <AgentesTab
            sedeId={sedeId}
            actorUid={auth.user?.uid || ''}
            actorEmail={auth.user?.email || undefined}
          />
        )}
      </div>
    </MaintenanceGate>
  )
}

function DashboardTab({ sedeId, sedeNombre }: { sedeId: string; sedeNombre: string }) {
  const { colas } = useDireccionesSede(sedeId)
  const colaIds = useMemo(() => colas.map((c) => c.colaId), [colas])
  // Emitidos: fuente de verdad = colaState (incluye emisión anónima del kiosco).
  const { estados } = useColasState(sedeId, colaIds)
  const [metrics, setMetrics] = useState<MetricsDaily | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [reencoladosAbiertos, setReencoladosAbiertos] = useState<'cola' | 'agente' | null>(null)
  const [detalleClave, setDetalleClave] = useState<string | null>(null)
  // Un tablero abierto toda la noche debe pasar al día nuevo sin recargar.
  const fechaHoy = useFechaOperativa()

  useEffect(() => {
    setError(null)
    return subscribeMetricsDaily(
      sedeId,
      (m) => setMetrics(m),
      (err) => setError(mensajePermiso(err)),
      fechaHoy
    )
  }, [sedeId, fechaHoy])

  const nombreCola = useMemo(() => {
    const map = new Map(colas.map((c) => [c.colaId, c.nombre]))
    return (id: string) => map.get(id) || id
  }, [colas])

  const emitidosPorCola = useMemo(() => {
    const map = new Map<string, number>()
    for (const e of estados) map.set(e.colaId, e.totalEmitidos || 0)
    return map
  }, [estados])

  const filasCola = useMemo(() => {
    const ids = new Set<string>([
      ...colas.map((c) => c.colaId),
      ...Object.keys(metrics?.porCola || {}),
      ...estados.map((e) => e.colaId),
    ])
    return Array.from(ids)
      .map((colaId) => {
        const m = metrics?.porCola[colaId]
        return {
          colaId,
          emitidos: emitidosPorCola.get(colaId) ?? m?.emitidos ?? 0,
          iniciados: m?.iniciados || 0,
          finalizados: m?.finalizados || 0,
          reencolados: m?.reencolados || 0,
          noPresentados: m?.noPresentados || 0,
        }
      })
      .filter(
        (r) =>
          r.emitidos || r.iniciados || r.finalizados || r.reencolados || r.noPresentados
      )
      .sort((a, b) => nombreCola(a.colaId).localeCompare(nombreCola(b.colaId), 'es'))
  }, [colas, metrics, estados, emitidosPorCola, nombreCola])

  const filasAgente = useMemo(() => {
    if (!metrics) return []
    return Object.entries(metrics.porAgente)
      .map(([uid, m]) => ({ uid, ...m }))
      .sort((a, b) => (a.email || a.uid).localeCompare(b.email || b.uid, 'es'))
  }, [metrics])

  const destinos = useMemo(() => {
    if (!metrics) return []
    return Object.entries(metrics.reencoladosA)
      .map(([colaId, n]) => ({ colaId, n }))
      .sort((a, b) => b.n - a.n)
  }, [metrics])

  if (error) {
    return (
      <p className="rounded border border-red-200 bg-red-50 p-3 text-sm text-red-900">{error}</p>
    )
  }

  return (
    <div className="space-y-6">
      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <Kpi
          label="Emitidos"
          value={filasCola.reduce((n, r) => n + r.emitidos, 0)}
        />
        <Kpi
          label="Atendidos / finalizados"
          value={filasCola.reduce((n, r) => n + r.finalizados, 0)}
        />
        <Kpi
          label="Iniciados"
          value={filasCola.reduce((n, r) => n + r.iniciados, 0)}
        />
        <button
          type="button"
          className="text-left"
          onClick={() => {
            setReencoladosAbiertos((v) => (v === 'cola' ? null : 'cola'))
            setDetalleClave(null)
          }}
        >
          <Kpi
            label="Reencolados"
            value={filasCola.reduce((n, r) => n + r.reencolados, 0)}
            accent
          />
        </button>
        <Kpi
          label="No presentados"
          value={filasCola.reduce((n, r) => n + r.noPresentados, 0)}
        />
      </section>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className="rounded border border-mtps-line bg-white px-3 py-1.5 text-xs font-semibold text-mtps-navy hover:bg-mtps-mist"
          onClick={() =>
            pdfProductividadVentanilla({
              fecha: fechaHoy,
              sedeNombre: sedeNombre || sedeId,
              filas: filasAgente.map((r) => ({
                agenteEmail: r.email || r.uid,
                finalizados: r.finalizados,
                iniciados: r.iniciados,
                reencolados: r.reencolados,
                noPresentados: r.noPresentados,
              })),
            })
          }
        >
          PDF productividad
        </button>
      </div>

      {reencoladosAbiertos ? (
        <section className="rounded border border-mtps-warning/40 bg-amber-50 p-3">
          <div className="mb-2 flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-amber-950">Reencolados → destino</h2>
            <button
              type="button"
              className="text-xs text-amber-900 underline"
              onClick={() => setReencoladosAbiertos(null)}
            >
              Cerrar
            </button>
          </div>
          {destinos.length === 0 ? (
            <p className="text-sm text-amber-900/80">Sin reencolados registrados hoy.</p>
          ) : (
            <ul className="space-y-1 text-sm">
              {destinos.map((d) => (
                <li key={d.colaId} className="flex justify-between gap-4 border-b border-amber-200/60 py-1">
                  <span>{nombreCola(d.colaId)}</span>
                  <strong>{d.n}</strong>
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : null}

      <section className="overflow-x-auto rounded border border-mtps-line bg-white">
        <h2 className="border-b border-mtps-line px-3 py-2 text-sm font-bold text-mtps-navy">
          Por cola
        </h2>
        <table className="min-w-full text-left text-sm">
          <thead className="bg-mtps-mist/60 text-xs uppercase text-slate-500">
            <tr>
              <th className="px-3 py-2">Cola</th>
              <th className="px-3 py-2">Emitidos</th>
              <th className="px-3 py-2">Iniciados</th>
              <th className="px-3 py-2">Finalizados</th>
              <th className="px-3 py-2">Reencolados</th>
              <th className="px-3 py-2">No presentados</th>
            </tr>
          </thead>
          <tbody>
            {filasCola.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-3 py-4 text-slate-500">
                  Sin actividad registrada hoy en esta sede.
                </td>
              </tr>
            ) : (
              filasCola.map((r) => (
                <tr key={r.colaId} className="border-t border-mtps-line/70">
                  <td className="px-3 py-2 font-medium text-mtps-navy">{nombreCola(r.colaId)}</td>
                  <td className="px-3 py-2">{r.emitidos}</td>
                  <td className="px-3 py-2">{r.iniciados}</td>
                  <td className="px-3 py-2">{r.finalizados}</td>
                  <td className="px-3 py-2">
                    <button
                      type="button"
                      className="font-semibold text-mtps-warning underline decoration-dotted"
                      disabled={!r.reencolados}
                      onClick={() => {
                        setReencoladosAbiertos('cola')
                        setDetalleClave(r.colaId)
                      }}
                    >
                      {r.reencolados}
                    </button>
                  </td>
                  <td className="px-3 py-2">{r.noPresentados}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
        {detalleClave && reencoladosAbiertos === 'cola' ? (
          <p className="border-t border-mtps-line px-3 py-2 text-xs text-slate-500">
            Detalle global de destinos del día (arriba). Cola origen: {nombreCola(detalleClave)}.
          </p>
        ) : null}
      </section>

      <section className="overflow-x-auto rounded border border-mtps-line bg-white">
        <h2 className="border-b border-mtps-line px-3 py-2 text-sm font-bold text-mtps-navy">
          Por agente
        </h2>
        <p className="border-b border-mtps-line px-3 py-1.5 text-xs text-slate-500">
          Los emitidos son de la cola (kiosco). Aquí se muestran llamados/asignados y cierres del
          agente.
        </p>
        <table className="min-w-full text-left text-sm">
          <thead className="bg-mtps-mist/60 text-xs uppercase text-slate-500">
            <tr>
              <th className="px-3 py-2">Agente</th>
              <th className="px-3 py-2">Llamados</th>
              <th className="px-3 py-2">Iniciados</th>
              <th className="px-3 py-2">Finalizados</th>
              <th className="px-3 py-2">Reencolados</th>
              <th className="px-3 py-2">No presentados</th>
            </tr>
          </thead>
          <tbody>
            {filasAgente.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-3 py-4 text-slate-500">
                  Ningún agente ha operado turnos hoy.
                </td>
              </tr>
            ) : (
              filasAgente.map((r) => (
                <tr key={r.uid} className="border-t border-mtps-line/70">
                  <td className="px-3 py-2 font-medium text-mtps-navy">
                    {r.email || r.uid}
                  </td>
                  <td className="px-3 py-2">{r.llamados}</td>
                  <td className="px-3 py-2">{r.iniciados}</td>
                  <td className="px-3 py-2">{r.finalizados}</td>
                  <td className="px-3 py-2">
                    <button
                      type="button"
                      className="font-semibold text-mtps-warning underline decoration-dotted"
                      disabled={!r.reencolados}
                      onClick={() => setReencoladosAbiertos('agente')}
                    >
                      {r.reencolados}
                    </button>
                  </td>
                  <td className="px-3 py-2">{r.noPresentados}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </section>
    </div>
  )
}

function Kpi({
  label,
  value,
  accent,
}: {
  label: string
  value: number
  accent?: boolean
}) {
  return (
    <div
      className={`rounded border px-3 py-3 ${
        accent
          ? 'border-mtps-warning/50 bg-amber-50'
          : 'border-mtps-line bg-white'
      }`}
    >
      <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">{label}</p>
      <p className="mt-1 font-display text-2xl font-bold text-mtps-navy">{value}</p>
    </div>
  )
}

function AgentesTab({
  sedeId,
  actorUid,
  actorEmail,
}: {
  sedeId: string
  actorUid: string
  actorEmail?: string
}) {
  const { direcciones, colas } = useDireccionesSede(sedeId)
  const [presencias, setPresencias] = useState<AgentPresence[]>([])
  const [error, setError] = useState<string | null>(null)
  const [tick, setTick] = useState(0)
  const [seleccionado, setSeleccionado] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)

  const agente = presencias.find((p) => p.uid === seleccionado) || null
  const [editCola, setEditCola] = useState('')
  const [editPuesto, setEditPuesto] = useState('')
  const [editDir, setEditDir] = useState('')

  useEffect(() => {
    return subscribePresenceSede(
      sedeId,
      (rows) => setPresencias(rows),
      (err) => setError(mensajePermiso(err))
    )
  }, [sedeId])

  useEffect(() => {
    const id = window.setInterval(() => setTick((n) => n + 1), 30_000)
    return () => window.clearInterval(id)
  }, [])

  useEffect(() => {
    if (!agente) return
    setEditCola(agente.colaIds[0] || '')
    setEditPuesto(agente.puestoEtiqueta || '')
    setEditDir(agente.direccionId || '')
  }, [agente])

  const online = useMemo(() => {
    void tick
    return presencias
      .map((p) => ({ ...p, online: estaEnLinea(p) }))
      .sort((a, b) => Number(b.online) - Number(a.online) || a.email.localeCompare(b.email))
  }, [presencias, tick])

  async function guardarAsignacion() {
    if (!agente || !editPuesto.trim()) {
      setMsg('Selecciona un agente y una ventanilla')
      return
    }
    setBusy(true)
    setMsg(null)
    try {
      await asignarPuestoAgente({
        uid: agente.uid,
        sedeId,
        direccionId: editDir || undefined,
        colaId: editCola || agente.colaIds[0] || '',
        puestoEtiqueta: editPuesto.trim(),
        assignedByUid: actorUid,
        assignedByEmail: actorEmail,
      })
      setMsg('Ventanilla asignada. El agente la verá al instante.')
    } catch (err: unknown) {
      setMsg(err instanceof Error ? err.message : 'No se pudo asignar')
    } finally {
      setBusy(false)
    }
  }

  async function liberar() {
    if (!agente) return
    setBusy(true)
    setMsg(null)
    try {
      await liberarPuestoAgente(agente.uid)
      setMsg('Asignación liberada. El agente puede elegir puesto temporalmente.')
    } catch (err: unknown) {
      setMsg(err instanceof Error ? err.message : 'No se pudo liberar')
    } finally {
      setBusy(false)
    }
  }

  if (error) {
    return (
      <p className="rounded border border-red-200 bg-red-50 p-3 text-sm text-red-900">{error}</p>
    )
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_20rem]">
      <section className="overflow-x-auto rounded border border-mtps-line bg-white">
        <h2 className="border-b border-mtps-line px-3 py-2 text-sm font-bold text-mtps-navy">
          Agentes con Ventanilla abierta
        </h2>
        <table className="min-w-full text-left text-sm">
          <thead className="bg-mtps-mist/60 text-xs uppercase text-slate-500">
            <tr>
              <th className="px-3 py-2">Estado</th>
              <th className="px-3 py-2">Agente</th>
              <th className="px-3 py-2">Cola(s)</th>
              <th className="px-3 py-2">Puesto</th>
              <th className="px-3 py-2">Última señal</th>
            </tr>
          </thead>
          <tbody>
            {online.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-3 py-4 text-slate-500">
                  Nadie tiene Ventanilla abierta en esta sede.
                </td>
              </tr>
            ) : (
              online.map((p) => (
                <tr
                  key={p.uid}
                  className={`cursor-pointer border-t border-mtps-line/70 ${
                    seleccionado === p.uid ? 'bg-mtps-mist/50' : 'hover:bg-slate-50'
                  }`}
                  onClick={() => setSeleccionado(p.uid)}
                >
                  <td className="px-3 py-2">
                    <span
                      className={`inline-block rounded px-1.5 py-0.5 text-[11px] font-semibold ${
                        p.online
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-slate-100 text-slate-500'
                      }`}
                    >
                      {p.online ? 'En línea' : 'Ausente'}
                    </span>
                  </td>
                  <td className="px-3 py-2 font-medium text-mtps-navy">{p.email || p.uid}</td>
                  <td className="px-3 py-2 text-xs">
                    {p.colaIds.length
                      ? p.colaIds
                          .map((id) => colas.find((c) => c.colaId === id)?.nombre || id)
                          .join(', ')
                      : '—'}
                  </td>
                  <td className="px-3 py-2">{p.puestoEtiqueta || '—'}</td>
                  <td className="px-3 py-2 text-xs text-slate-500">
                    {p.lastSeenAt
                      ? new Date(p.lastSeenAt).toLocaleTimeString('es-SV', {
                          hour: '2-digit',
                          minute: '2-digit',
                        })
                      : '—'}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </section>

      <aside className="space-y-3 rounded border border-mtps-line bg-mtps-paper p-3">
        <h2 className="text-sm font-bold text-mtps-navy">Asignar ventanilla</h2>
        {!agente ? (
          <p className="text-xs text-slate-500">Selecciona un agente de la lista.</p>
        ) : (
          <>
            <p className="truncate text-xs text-slate-600">{agente.email}</p>
            <label className="block text-xs">
              <span className="siac-field-label">Dirección</span>
              <select
                className="w-full rounded border border-slate-300 bg-white px-2 py-1.5 text-sm"
                value={editDir}
                onChange={(e) => {
                  setEditDir(e.target.value)
                  setEditCola('')
                  setEditPuesto('')
                }}
              >
                <option value="">—</option>
                {direcciones.map((d) => (
                  <option key={d.unidadId} value={d.unidadId}>
                    {d.nombre}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-xs">
              <span className="siac-field-label">Cola</span>
              <select
                className="w-full rounded border border-slate-300 bg-white px-2 py-1.5 text-sm"
                value={editCola}
                onChange={(e) => {
                  setEditCola(e.target.value)
                  setEditPuesto('')
                }}
              >
                <option value="">—</option>
                {(editDir
                  ? direcciones.find((d) => d.unidadId === editDir)?.colas || []
                  : colas
                ).map((c) => (
                  <option key={c.colaId} value={c.colaId}>
                    {c.nombre}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-xs">
              <span className="siac-field-label">Puesto / ventanilla</span>
              {/* Texto libre: la etiqueta la ve el ciudadano en la TV y no todas las sedes
                  tienen el catálogo de puestos cargado. */}
              <input
                className="w-full rounded border border-slate-300 bg-white px-2 py-1.5 text-sm"
                value={editPuesto}
                placeholder="Ventanilla 2"
                maxLength={80}
                onChange={(e) => setEditPuesto(e.target.value)}
              />
            </label>
            <div className="flex flex-col gap-2">
              <button
                type="button"
                disabled={busy || !editPuesto.trim()}
                onClick={() => void guardarAsignacion()}
                className="rounded bg-mtps-navy px-3 py-2 text-sm font-semibold text-white disabled:opacity-40"
              >
                Guardar asignación
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void liberar()}
                className="rounded border border-slate-300 px-3 py-2 text-sm text-slate-700 hover:bg-white"
              >
                Liberar (modo temporal)
              </button>
            </div>
            {msg ? <p className="text-xs text-mtps-navy">{msg}</p> : null}
          </>
        )}
      </aside>
    </div>
  )
}
