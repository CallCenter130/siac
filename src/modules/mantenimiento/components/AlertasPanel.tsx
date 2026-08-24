import { useEffect, useMemo, useState } from 'react'
import { useConfirm } from '@/modules/shared-ui'
import {
  deleteAlertaManual,
  fetchAlertasEventos,
  fetchAlertasManuales,
  upsertAlertaManual,
} from '@/modules/alertas/api/alertasSiac'
import { ALERTA_SECCIONES, type SiacAlertaEvento, type SiacAlertaManual } from '@/modules/alertas/types'
import { fetchOrgUnidades, fetchSedes } from '../api/catalog'
import { aliasDirecciones, direccionesUnicas, idsEquivalentesDireccion } from '@/modules/conocimiento/lib/orgKb'
import type { OrgUnidad, Sede } from '@/types/siac'

type Props = {
  canWrite: boolean
  currentEmail?: string
}

const emptyForm = {
  titulo: '',
  mensaje: '',
  seccion: 'SISTEMA',
  linkTo: '',
  activa: true,
  mostrarCintillo: false,
  prioridad: 100,
  sedeIds: [] as string[],
  direccionIds: [] as string[],
  jefaturaIds: [] as string[],
}

function toggleId(list: string[], id: string): string[] {
  return list.includes(id) ? list.filter((x) => x !== id) : [...list, id]
}

export function AlertasPanel({ canWrite, currentEmail }: Props) {
  const confirm = useConfirm()
  const [rows, setRows] = useState<SiacAlertaManual[]>([])
  const [eventos, setEventos] = useState<SiacAlertaEvento[]>([])
  const [sedes, setSedes] = useState<Sede[]>([])
  const [org, setOrg] = useState<OrgUnidad[]>([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [form, setForm] = useState({ ...emptyForm })
  const [histFilter, setHistFilter] = useState('')

  const aliasDir = useMemo(() => aliasDirecciones(org), [org])
  const direcciones = useMemo(() => direccionesUnicas(org), [org])

  const jefaturas = useMemo(() => {
    const dirs = new Set(
      (form.direccionIds.length ? form.direccionIds : direcciones.map((d) => d.unidadId)).flatMap(
        (id) => idsEquivalentesDireccion(aliasDir, id)
      )
    )
    const deptoIds = new Set(
      org
        .filter((u) => u.tipo === 'DEPARTAMENTO' && u.parentId && dirs.has(u.parentId))
        .map((u) => u.unidadId)
    )
    return org
      .filter(
        (u) =>
          (u.tipo === 'JEFATURA' || u.tipo === 'OFICINA') &&
          u.parentId &&
          (dirs.has(u.parentId) || deptoIds.has(u.parentId))
      )
      .sort((a, b) => a.nombre.localeCompare(b.nombre))
  }, [org, form.direccionIds, direcciones, aliasDir])

  async function reload() {
    setLoading(true)
    try {
      const [a, e, s, o] = await Promise.all([
        fetchAlertasManuales(),
        fetchAlertasEventos({ max: 100 }).catch(() => [] as SiacAlertaEvento[]),
        fetchSedes(),
        fetchOrgUnidades(),
      ])
      setRows(a)
      setEventos(e)
      setSedes(s.filter((x) => x.activo !== false).sort((x, y) => x.nombre.localeCompare(y.nombre)))
      setOrg(o.filter((u) => u.activo !== false))
    } catch (err: unknown) {
      setMsg(err instanceof Error ? err.message : 'Error al cargar')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void reload()
  }, [])

  function startCreate() {
    setEditingId(null)
    setForm({ ...emptyForm })
    setMsg(null)
  }

  function startEdit(a: SiacAlertaManual) {
    setEditingId(a.alertaId)
    setForm({
      titulo: a.titulo,
      mensaje: a.mensaje,
      seccion: a.seccion,
      linkTo: a.linkTo,
      activa: a.activa,
      mostrarCintillo: a.mostrarCintillo,
      prioridad: a.prioridad,
      sedeIds: a.sedeIds || [],
      direccionIds: a.direccionIds || [],
      jefaturaIds: a.jefaturaIds || [],
    })
    setMsg(null)
  }

  async function save() {
    if (!form.titulo.trim() || !form.mensaje.trim()) {
      setMsg('Título y mensaje son obligatorios.')
      return
    }
    setBusy(true)
    setMsg(null)
    try {
      await upsertAlertaManual(
        {
          alertaId: editingId || undefined,
          ...form,
        },
        currentEmail
      )
      setMsg(editingId ? 'Alerta actualizada' : 'Alerta creada')
      startCreate()
      await reload()
    } catch (err: unknown) {
      const raw = err instanceof Error ? err.message : 'Error al guardar'
      setMsg(
        /permission|insufficient/i.test(raw)
          ? 'Sin permiso para guardar alertas. Hace falta desplegar las reglas Firestore actualizadas (colección alertasSiac / alertaEventos) o completar ficha con nivel Director–Supervisor.'
          : raw
      )
    } finally {
      setBusy(false)
    }
  }

  async function remove(id: string) {
    const ok = await confirm('¿Eliminar esta alerta manual?', {
      title: 'Eliminar alerta',
      confirmLabel: 'Eliminar',
      danger: true,
    })
    if (!ok) return
    setBusy(true)
    try {
      await deleteAlertaManual(id, currentEmail)
      await reload()
    } finally {
      setBusy(false)
    }
  }

  const eventosFiltrados = useMemo(() => {
    const f = histFilter.trim().toLowerCase()
    if (!f) return eventos
    return eventos.filter(
      (e) =>
        e.alertaKey.toLowerCase().includes(f) ||
        e.email.toLowerCase().includes(f) ||
        (e.detalle || '').toLowerCase().includes(f)
    )
  }, [eventos, histFilter])

  function scopeLabel(a: SiacAlertaManual): string {
    const parts: string[] = []
    if (a.sedeIds?.length) parts.push(`${a.sedeIds.length} sede(s)`)
    if (a.direccionIds?.length) parts.push(`${a.direccionIds.length} dir.`)
    if (a.jefaturaIds?.length) parts.push(`${a.jefaturaIds.length} jef.`)
    return parts.length ? parts.join(' · ') : 'Todas'
  }

  return (
    <div className="space-y-4">
      {msg ? (
        <p
          className={`border px-3 py-2 text-sm ${
            /permission|permiso|insufficient/i.test(msg)
              ? 'border-amber-200 bg-amber-50 text-amber-950'
              : 'border-emerald-200 bg-emerald-50 text-emerald-950'
          }`}
        >
          {msg}
        </p>
      ) : null}

      {canWrite ? (
        <section className="space-y-3 border border-mtps-line bg-white p-4">
          <p className="text-sm font-semibold text-mtps-navy">
            {editingId ? 'Editar alerta' : 'Nueva alerta manual'}
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-xs font-semibold uppercase text-mtps-navy/70 sm:col-span-2">
              Título
              <input
                className="mt-1 w-full border border-mtps-line px-3 py-2 text-sm"
                value={form.titulo}
                onChange={(e) => setForm((f) => ({ ...f, titulo: e.target.value }))}
              />
            </label>
            <label className="block text-xs font-semibold uppercase text-mtps-navy/70 sm:col-span-2">
              Mensaje
              <textarea
                className="mt-1 w-full border border-mtps-line px-3 py-2 text-sm"
                rows={3}
                value={form.mensaje}
                onChange={(e) => setForm((f) => ({ ...f, mensaje: e.target.value }))}
              />
            </label>
            <label className="block text-xs font-semibold uppercase text-mtps-navy/70">
              Sección
              <select
                className="mt-1 w-full border border-mtps-line px-3 py-2 text-sm"
                value={form.seccion}
                onChange={(e) => setForm((f) => ({ ...f, seccion: e.target.value }))}
              >
                {ALERTA_SECCIONES.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-xs font-semibold uppercase text-mtps-navy/70">
              Link (ruta)
              <input
                className="mt-1 w-full border border-mtps-line px-3 py-2 text-sm"
                value={form.linkTo}
                onChange={(e) => setForm((f) => ({ ...f, linkTo: e.target.value }))}
                placeholder="/callcenter"
              />
            </label>
            <label className="block text-xs font-semibold uppercase text-mtps-navy/70">
              Prioridad (menor = primero)
              <input
                type="number"
                className="mt-1 w-full border border-mtps-line px-3 py-2 text-sm"
                value={form.prioridad}
                onChange={(e) =>
                  setForm((f) => ({ ...f, prioridad: Number(e.target.value) || 100 }))
                }
              />
            </label>
            <div className="flex flex-wrap items-end gap-4 pb-1">
              <label className="inline-flex items-center gap-2 text-sm text-mtps-ink">
                <input
                  type="checkbox"
                  checked={form.activa}
                  onChange={(e) => setForm((f) => ({ ...f, activa: e.target.checked }))}
                />
                Activa
              </label>
              <label className="inline-flex items-center gap-2 text-sm text-mtps-ink">
                <input
                  type="checkbox"
                  checked={form.mostrarCintillo}
                  onChange={(e) => setForm((f) => ({ ...f, mostrarCintillo: e.target.checked }))}
                />
                Ver en cintillo
              </label>
            </div>

            <fieldset className="sm:col-span-2 border border-mtps-line/80 p-3">
              <legend className="px-1 text-xs font-semibold uppercase text-mtps-navy/70">
                Alcance · Sedes (vacío = todas)
              </legend>
              <div className="mt-1 flex max-h-28 flex-wrap gap-2 overflow-y-auto">
                {sedes.map((s) => (
                  <label key={s.sedeId} className="inline-flex items-center gap-1.5 text-xs">
                    <input
                      type="checkbox"
                      checked={form.sedeIds.includes(s.sedeId)}
                      onChange={() =>
                        setForm((f) => ({ ...f, sedeIds: toggleId(f.sedeIds, s.sedeId) }))
                      }
                    />
                    {s.nombre}
                  </label>
                ))}
              </div>
            </fieldset>

            <fieldset className="sm:col-span-2 border border-mtps-line/80 p-3">
              <legend className="px-1 text-xs font-semibold uppercase text-mtps-navy/70">
                Alcance · Direcciones (vacío = todas)
              </legend>
              <div className="mt-1 flex max-h-28 flex-wrap gap-2 overflow-y-auto">
                {direcciones.map((d) => (
                  <label key={d.unidadId} className="inline-flex items-center gap-1.5 text-xs">
                    <input
                      type="checkbox"
                      checked={form.direccionIds.includes(d.unidadId)}
                      onChange={() =>
                        setForm((f) => ({
                          ...f,
                          direccionIds: toggleId(f.direccionIds, d.unidadId),
                        }))
                      }
                    />
                    {d.nombre}
                  </label>
                ))}
              </div>
            </fieldset>

            <fieldset className="sm:col-span-2 border border-mtps-line/80 p-3">
              <legend className="px-1 text-xs font-semibold uppercase text-mtps-navy/70">
                Alcance · Jefaturas / oficinas (vacío = todas)
              </legend>
              <div className="mt-1 flex max-h-28 flex-wrap gap-2 overflow-y-auto">
                {jefaturas.length === 0 ? (
                  <p className="text-xs text-slate-500">Sin jefaturas en el árbol seleccionado.</p>
                ) : (
                  jefaturas.map((j) => (
                    <label key={j.unidadId} className="inline-flex items-center gap-1.5 text-xs">
                      <input
                        type="checkbox"
                        checked={form.jefaturaIds.includes(j.unidadId)}
                        onChange={() =>
                          setForm((f) => ({
                            ...f,
                            jefaturaIds: toggleId(f.jefaturaIds, j.unidadId),
                          }))
                        }
                      />
                      {j.nombre}
                    </label>
                  ))
                )}
              </div>
            </fieldset>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => void save()}
              className="bg-mtps-navy px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
            >
              Guardar
            </button>
            {editingId ? (
              <button type="button" className="text-sm text-slate-600 underline" onClick={startCreate}>
                Cancelar edición
              </button>
            ) : null}
          </div>
        </section>
      ) : (
        <p className="text-sm text-slate-600">
          Solo lectura. Publican alertas: Director, Sub Director, Jefe, Supervisor (nivel de ficha) o
          roles admin/supervisor.
        </p>
      )}

      <section className="border border-mtps-line bg-white">
        {loading ? (
          <p className="p-4 text-sm text-slate-500">Cargando…</p>
        ) : rows.length === 0 ? (
          <p className="p-4 text-sm text-slate-500">No hay alertas manuales.</p>
        ) : (
          <table className="w-full text-left text-sm">
            <thead className="border-b border-mtps-line bg-mtps-mist/50 text-[10px] uppercase tracking-wide text-mtps-navy/70">
              <tr>
                <th className="px-3 py-2">Título</th>
                <th className="px-3 py-2">Sección</th>
                <th className="px-3 py-2">Alcance</th>
                <th className="px-3 py-2">Cintillo</th>
                <th className="px-3 py-2">Estado</th>
                {canWrite ? <th className="px-3 py-2" /> : null}
              </tr>
            </thead>
            <tbody>
              {rows.map((a) => (
                <tr key={a.alertaId} className="border-b border-mtps-line/60">
                  <td className="px-3 py-2 font-medium text-mtps-navy">{a.titulo}</td>
                  <td className="px-3 py-2 text-slate-600">{a.seccion}</td>
                  <td className="px-3 py-2 text-xs text-slate-600">{scopeLabel(a)}</td>
                  <td className="px-3 py-2">{a.mostrarCintillo ? 'Sí' : 'No'}</td>
                  <td className="px-3 py-2">{a.activa ? 'Activa' : 'Inactiva'}</td>
                  {canWrite ? (
                    <td className="px-3 py-2 text-right">
                      <button
                        type="button"
                        className="mr-2 text-xs font-semibold text-mtps-navy underline"
                        onClick={() => startEdit(a)}
                      >
                        Editar
                      </button>
                      <button
                        type="button"
                        className="text-xs font-semibold text-rose-700 underline"
                        onClick={() => void remove(a.alertaId)}
                      >
                        Eliminar
                      </button>
                    </td>
                  ) : null}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section className="border border-mtps-line bg-white p-4">
        <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-mtps-navy">Historial (visto / atendido)</h3>
            <p className="text-xs text-slate-500">
              Persistente en Firebase. Incluye timestamp, quién y qué hizo.
            </p>
          </div>
          <input
            className="border border-mtps-line px-2 py-1 text-xs"
            placeholder="Filtrar por alerta, correo…"
            value={histFilter}
            onChange={(e) => setHistFilter(e.target.value)}
          />
        </div>
        {eventosFiltrados.length === 0 ? (
          <p className="text-sm text-slate-500">Sin eventos aún.</p>
        ) : (
          <div className="max-h-72 overflow-y-auto">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 bg-mtps-mist/80 text-[10px] uppercase text-mtps-navy/70">
                <tr>
                  <th className="px-2 py-1">Cuándo</th>
                  <th className="px-2 py-1">Tipo</th>
                  <th className="px-2 py-1">Quién</th>
                  <th className="px-2 py-1">Alerta</th>
                  <th className="px-2 py-1">Detalle</th>
                </tr>
              </thead>
              <tbody>
                {eventosFiltrados.map((e) => (
                  <tr key={e.eventoId} className="border-t border-mtps-line/50">
                    <td className="px-2 py-1.5 whitespace-nowrap">
                      {e.at ? new Date(e.at).toLocaleString('es-SV') : '—'}
                    </td>
                    <td className="px-2 py-1.5 font-medium capitalize">{e.tipo}</td>
                    <td className="px-2 py-1.5">{e.email || e.uid}</td>
                    <td className="px-2 py-1.5 font-mono text-[10px]">{e.alertaKey}</td>
                    <td className="px-2 py-1.5 text-slate-600">{e.detalle || e.accion || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}
