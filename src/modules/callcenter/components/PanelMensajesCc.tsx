import { useEffect, useMemo, useState } from 'react'
import { useAuth } from '@/core'
import { resolverNombreColaborador } from '@/core/colaboradores/nombreColaboradorRegistrado'
import { useAlertasSiac } from '@/modules/alertas/hooks/useAlertasSiac'
import {
  ACCION_CONFIRMAR_LECTURA,
  fetchAcusesLecturaDelUsuario,
  subscribeAlertasManualesActivas,
} from '@/modules/alertas/api/alertasSiac'
import { loadAcusesLocales, mensajeCcAudienceOk } from '@/modules/alertas/lib/alertasLogic'
import type { SiacAlertaManual } from '@/modules/alertas/types'

type Props = {
  agenteEmail: string
}

/**
 * Pestaña Call Center: mensajes dirigidos a todos los roles CC o al usuario actual.
 */
export function PanelMensajesCc({ agenteEmail }: Props) {
  const auth = useAuth()
  // Nombre propio según registro (perfil); respaldo: usuario del correo.
  const nombrePropio = agenteEmail
    ? resolverNombreColaborador({
        email: agenteEmail,
        nombreGuardado: [auth.profile?.nombres, auth.profile?.apellidos].filter(Boolean).join(' '),
      })
    : ''
  const { confirmLectura, pendientesAck } = useAlertasSiac()
  const [rows, setRows] = useState<SiacAlertaManual[]>([])
  const [acks, setAcks] = useState<Set<string>>(() => new Set())
  const [busyId, setBusyId] = useState<string | null>(null)
  const [filtro, setFiltro] = useState<'todos' | 'pendientes' | 'leidos'>('todos')
  const [msg, setMsg] = useState<string | null>(null)

  const uid = auth.profile?.uid || auth.user?.uid || ''

  useEffect(() => {
    const unsub = subscribeAlertasManualesActivas(
      (all) => {
        setRows(all.filter((a) => a.requireAck === true))
      },
      () => setRows([])
    )
    return () => unsub()
  }, [])

  useEffect(() => {
    if (!uid || !rows.length) {
      setAcks(new Set())
      return
    }
    let cancelled = false
    const locales = loadAcusesLocales(uid)
    if (locales.size) {
      setAcks((prev) => {
        const next = new Set(prev)
        for (const key of locales) next.add(key)
        return next
      })
    }
    void (async () => {
      try {
        const mine = await fetchAcusesLecturaDelUsuario(uid)
        if (cancelled) return
        setAcks((prev) => new Set([...prev, ...loadAcusesLocales(uid), ...mine]))
      } catch {
        if (!cancelled) {
          setAcks((prev) => new Set([...prev, ...loadAcusesLocales(uid)]))
        }
      }
    })()
    return () => {
      cancelled = true
    }
  }, [uid, rows, pendientesAck.length])

  const mios = useMemo(() => {
    return rows
      .filter((a) => mensajeCcAudienceOk(a, auth.profile))
      .sort((a, b) => {
        const ta = a.updatedAt || a.createdAt || ''
        const tb = b.updatedAt || b.createdAt || ''
        return tb.localeCompare(ta)
      })
  }, [rows, auth.profile])

  const visibles = useMemo(() => {
    return mios.filter((a) => {
      const leido = acks.has(a.alertaId)
      if (filtro === 'pendientes') return !leido
      if (filtro === 'leidos') return leido
      return true
    })
  }, [mios, acks, filtro])

  async function onConfirm(a: SiacAlertaManual) {
    setBusyId(a.alertaId)
    setMsg(null)
    try {
      await confirmLectura(`manual:${a.alertaId}`)
      setAcks((prev) => new Set(prev).add(a.alertaId))
      setMsg('Lectura confirmada')
    } catch (err: unknown) {
      setMsg(err instanceof Error ? err.message : 'No se pudo confirmar la lectura')
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div className="space-y-4 border border-mtps-line bg-white p-4">
      <header className="flex flex-wrap items-end justify-between gap-3 border-b border-mtps-line pb-3">
        <div>
          <h2 className="text-lg font-semibold text-mtps-navy">Mensajes Call Center</h2>
          <p className="mt-0.5 text-xs text-slate-600">
            Mensajes a todo el canal o dirigidos a {nombrePropio || 'su usuario'}. El acuse queda
            registrado ({ACCION_CONFIRMAR_LECTURA}).
          </p>
        </div>
        <div className="flex flex-wrap gap-1">
          {(
            [
              ['todos', 'Todos'],
              ['pendientes', 'Pendientes'],
              ['leidos', 'Leídos'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setFiltro(id)}
              className={`px-3 py-1.5 text-xs font-semibold ${
                filtro === id
                  ? 'bg-mtps-navy text-white'
                  : 'border border-mtps-line text-mtps-navy'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </header>

      {msg ? (
        <p className="border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-950">
          {msg}
        </p>
      ) : null}

      {visibles.length === 0 ? (
        <p className="py-8 text-center text-sm text-slate-500">
          {mios.length === 0
            ? 'No hay mensajes dirigidos a usted.'
            : 'No hay mensajes en este filtro.'}
        </p>
      ) : (
        <ul className="space-y-3">
          {visibles.map((a) => {
            const leido = acks.has(a.alertaId)
            const dest =
              a.audienceMode === 'uids'
                ? 'Dirigido a usted (selección)'
                : 'Dirigido a todos (roles CC)'
            return (
              <li key={a.alertaId} className="border border-mtps-line bg-mtps-paper/40 p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-mtps-navy">{a.titulo}</p>
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      {dest}
                      {a.createdBy ? ` · De ${a.createdBy}` : ''}
                      {a.updatedAt || a.createdAt
                        ? ` · ${new Date(a.updatedAt || a.createdAt || '').toLocaleString('es-SV')}`
                        : ''}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 text-[10px] font-semibold uppercase tracking-wide ${
                      leido ? 'text-emerald-700' : 'text-amber-700'
                    }`}
                  >
                    {leido ? 'Leído' : 'Pendiente'}
                  </span>
                </div>
                <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-slate-700">
                  {a.mensaje}
                </p>
                {!leido ? (
                  <div className="mt-3">
                    <button
                      type="button"
                      disabled={busyId === a.alertaId}
                      onClick={() => void onConfirm(a)}
                      className="bg-mtps-navy px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
                    >
                      {busyId === a.alertaId ? 'Registrando…' : 'Confirmar lectura'}
                    </button>
                  </div>
                ) : null}
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
