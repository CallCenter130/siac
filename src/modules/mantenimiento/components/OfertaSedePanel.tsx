/**
 * F8.6 — oferta regional y un enlace por Dirección. No crea colas ni sedeServicios.
 */
import { useEffect, useMemo, useState } from 'react'
import { emptyEnlaceSedeDir, fetchEnlacesBySede, upsertEnlaceSedeDir } from '@/modules/conocimiento/api/enlaceSedeDir'
import { fetchOfertasBySede, upsertOfertaSede } from '@/modules/conocimiento/api/ofertaSede'
import { serviciosAgrupadosPorDireccion } from '@/modules/conocimiento/lib/orgKb'
import { tituloNombreUnidad } from '../lib/ids'
import type { KbEnlaceSedeDir, KbOfertaSede } from '@/types/conocimiento'
import type { OrgUnidad, Servicio } from '@/types/siac'

type Props = {
  unidades: OrgUnidad[]
  servicios: Servicio[]
  sedeId: string
  sedeNombre: string
  canWrite: boolean
  currentEmail?: string
  busy: boolean
  onBusy: (v: boolean) => void
  onMsg: (msg: string | null) => void
  onReload: () => void
}

type EnlaceDraft = {
  enlaceNombre: string
  telefono: string
  celular: string
  correo: string
  extension: string
  activo: boolean
}

function draftFrom(row: KbEnlaceSedeDir): EnlaceDraft {
  return {
    enlaceNombre: row.enlaceNombre,
    telefono: row.telefono,
    celular: row.celular,
    correo: row.correo,
    extension: row.extension,
    activo: row.activo !== false,
  }
}

export function OfertaSedePanel({
  unidades,
  servicios,
  sedeId,
  sedeNombre,
  canWrite,
  currentEmail,
  busy,
  onBusy,
  onMsg,
  onReload,
}: Props) {
  const [ofertas, setOfertas] = useState<KbOfertaSede[]>([])
  const [enlaces, setEnlaces] = useState<KbEnlaceSedeDir[]>([])
  const [drafts, setDrafts] = useState<Record<string, EnlaceDraft>>({})
  const [loading, setLoading] = useState(false)
  const [ok, setOk] = useState<string | null>(null)

  const grupos = useMemo(
    () => serviciosAgrupadosPorDireccion(unidades, servicios),
    [unidades, servicios]
  )

  useEffect(() => {
    let cancel = false
    if (!sedeId.trim()) {
      setOfertas([])
      setEnlaces([])
      setDrafts({})
      return
    }
    setLoading(true)
    Promise.all([fetchOfertasBySede(sedeId), fetchEnlacesBySede(sedeId)])
      .then(([o, e]) => {
        if (cancel) return
        setOfertas(o)
        setEnlaces(e)
        const next: Record<string, EnlaceDraft> = {}
        for (const row of e) next[row.direccionId] = draftFrom(row)
        setDrafts(next)
      })
      .catch((err: unknown) => {
        if (!cancel) onMsg(err instanceof Error ? err.message : 'No se pudo cargar la oferta')
      })
      .finally(() => {
        if (!cancel) setLoading(false)
      })
    return () => {
      cancel = true
    }
  }, [sedeId, onMsg])

  const activos = useMemo(() => {
    const m = new Map<string, boolean>()
    for (const o of ofertas) m.set(o.servicioId, o.activo !== false)
    return m
  }, [ofertas])

  function patchDraft(direccionId: string, patch: Partial<EnlaceDraft>) {
    setDrafts((prev) => {
      const base = prev[direccionId] || draftFrom(emptyEnlaceSedeDir(sedeId, direccionId))
      return { ...prev, [direccionId]: { ...base, ...patch } }
    })
  }

  async function toggleServicio(servicioId: string, direccionId: string, activo: boolean) {
    if (!canWrite || busy) return
    onBusy(true)
    onMsg(null)
    setOk(null)
    try {
      await upsertOfertaSede({
        sedeId,
        servicioId,
        direccionId,
        activo,
        actorEmail: currentEmail,
      })
      setOfertas((prev) => {
        const i = prev.findIndex((o) => o.servicioId === servicioId)
        if (i < 0) {
          return [
            ...prev,
            {
              sedeId,
              servicioId,
              direccionId,
              activo,
              kiosco: false,
              unidadLocalId: '',
              notas: '',
              updatedAt: new Date().toISOString(),
              updatedBy: currentEmail || '',
            },
          ]
        }
        const next = [...prev]
        next[i] = { ...next[i], activo, direccionId, kiosco: false }
        return next
      })
      setOk(activo ? 'Servicio marcado en esta sede.' : 'Servicio quitado de esta sede.')
      onReload()
    } catch (err: unknown) {
      onMsg(err instanceof Error ? err.message : 'No se pudo guardar la oferta')
    } finally {
      onBusy(false)
    }
  }

  async function guardarEnlace(direccionId: string) {
    if (!canWrite || busy) return
    const draft = drafts[direccionId] || draftFrom(emptyEnlaceSedeDir(sedeId, direccionId))
    onBusy(true)
    onMsg(null)
    setOk(null)
    try {
      await upsertEnlaceSedeDir(
        {
          ...emptyEnlaceSedeDir(sedeId, direccionId),
          ...draft,
        },
        currentEmail
      )
      setOk('Enlace de Dirección guardado.')
      const rows = await fetchEnlacesBySede(sedeId)
      setEnlaces(rows)
    } catch (err: unknown) {
      onMsg(err instanceof Error ? err.message : 'No se pudo guardar el enlace')
    } finally {
      onBusy(false)
    }
  }

  if (!sedeId.trim()) {
    return (
      <p className="rounded border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950">
        Elegí una sede. El encargado marca qué servicios se brindan <strong>aquí</strong> y carga un
        enlace de escalamiento por Dirección. Eso no abre kiosco: la cola sigue en{' '}
        <strong>Colas</strong> y <strong>Disposición</strong>.
      </p>
    )
  }

  return (
    <div className="space-y-4">
      <p className="rounded border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-700">
        Oferta de <strong className="text-mtps-navy">{sedeNombre}</strong>. Tildar un servicio =
        «se brinda aquí» (Call Center / correo). El kiosco solo lista lo que tenga cola en
        Disposición.
      </p>
      {ok ? <p className="text-sm font-medium text-emerald-800">{ok}</p> : null}
      {loading ? <p className="text-sm text-slate-500">Cargando oferta…</p> : null}

      {grupos.map(({ direccion, servicios: list }) => {
        const dirId = direccion.unidadId
        const draft = drafts[dirId] || draftFrom(enlaces.find((e) => e.direccionId === dirId) || emptyEnlaceSedeDir(sedeId, dirId))
        const nActivos = list.filter((s) => activos.get(s.servicioId)).length
        return (
          <section key={dirId} className="rounded border border-slate-200 bg-white p-4">
            <header className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
              <h3 className="font-display text-base font-bold uppercase tracking-wide text-mtps-navy">
                {tituloNombreUnidad(direccion.nombre)}
              </h3>
              <p className="text-xs text-slate-500">
                {nActivos} de {list.length} servicio{list.length === 1 ? '' : 's'} en esta sede
              </p>
            </header>

            <div className="mb-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              <label className="text-sm sm:col-span-2">
                <span className="siac-field-label">Enlace (nombre)</span>
                <input id="ofertasedepanel-enlacenombre" name="ofertasedepanel-enlacenombre"
                  className="w-full rounded border border-slate-300 px-2 py-1.5"
                  value={draft.enlaceNombre}
                  disabled={!canWrite || busy}
                  onChange={(e) => patchDraft(dirId, { enlaceNombre: e.target.value })}
                />
              </label>
              <label className="text-sm">
                <span className="siac-field-label">Teléfono</span>
                <input id="ofertasedepanel-telefono" name="ofertasedepanel-telefono"
                  className="w-full rounded border border-slate-300 px-2 py-1.5"
                  value={draft.telefono}
                  disabled={!canWrite || busy}
                  onChange={(e) => patchDraft(dirId, { telefono: e.target.value })}
                />
              </label>
              <label className="text-sm">
                <span className="siac-field-label">Celular</span>
                <input id="ofertasedepanel-celular" name="ofertasedepanel-celular"
                  className="w-full rounded border border-slate-300 px-2 py-1.5"
                  value={draft.celular}
                  disabled={!canWrite || busy}
                  onChange={(e) => patchDraft(dirId, { celular: e.target.value })}
                />
              </label>
              <label className="text-sm">
                <span className="siac-field-label">Extensión</span>
                <input id="ofertasedepanel-extension" name="ofertasedepanel-extension"
                  className="w-full rounded border border-slate-300 px-2 py-1.5"
                  value={draft.extension}
                  disabled={!canWrite || busy}
                  onChange={(e) => patchDraft(dirId, { extension: e.target.value })}
                />
              </label>
              <label className="text-sm">
                <span className="siac-field-label">Correo</span>
                <input id="ofertasedepanel-correo" name="ofertasedepanel-correo"
                  type="email"
                  className="w-full rounded border border-slate-300 px-2 py-1.5"
                  value={draft.correo}
                  disabled={!canWrite || busy}
                  onChange={(e) => patchDraft(dirId, { correo: e.target.value })}
                />
              </label>
              <label className="flex items-center gap-2 text-sm sm:col-span-2">
                <input id="ofertasedepanel-activo" name="ofertasedepanel-activo"
                  type="checkbox"
                  className="accent-[rgb(var(--mtps-navy))]"
                  checked={draft.activo}
                  disabled={!canWrite || busy}
                  onChange={(e) => patchDraft(dirId, { activo: e.target.checked })}
                />
                Enlace activo
              </label>
              <div className="sm:col-span-2 lg:col-span-3">
                <button
                  type="button"
                  className="rounded-lg bg-mtps-navy px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
                  disabled={!canWrite || busy}
                  onClick={() => void guardarEnlace(dirId)}
                >
                  Guardar enlace
                </button>
              </div>
            </div>

            {list.length === 0 ? (
              <p className="text-sm text-slate-500">Esta Dirección aún no tiene servicios en el catálogo.</p>
            ) : (
              <ul className="grid gap-1 sm:grid-cols-2">
                {list.map((s) => {
                  const on = Boolean(activos.get(s.servicioId))
                  return (
                    <li key={s.servicioId}>
                      <label
                        className={`flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-sm ${
                          on ? 'bg-mtps-navy/10 font-semibold text-mtps-navy' : 'hover:bg-slate-50'
                        }`}
                      >
                        <input id={`ofertasedepanel-on-${s.servicioId}`} name={`ofertasedepanel-on-${s.servicioId}`}
                          type="checkbox"
                          className="accent-[rgb(var(--mtps-navy))]"
                          checked={on}
                          disabled={!canWrite || busy}
                          onChange={(e) => void toggleServicio(s.servicioId, dirId, e.target.checked)}
                        />
                        <span>{s.nombre}</span>
                      </label>
                    </li>
                  )
                })}
              </ul>
            )}
          </section>
        )
      })}

      {grupos.length === 0 && !loading ? (
        <p className="text-sm text-slate-500">No hay direcciones en el organigrama.</p>
      ) : null}
    </div>
  )
}
