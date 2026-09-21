/**
 * Incidentes CC V2 — ciclo de vida + severidad P1–P4 + mensajes de permiso claros.
 */
import { useCallback, useEffect, useState } from 'react'
import { useAuth } from '@/core'
import { fechaSvHoy } from '@/modules/callcenter/api/llamadasDiaCc'
import { mensajePermisoFirestore } from '@/modules/callcenter/api/calidadCcConfig'
import {
  ALCANCES_INCIDENTE,
  ESTADOS_INCIDENTE_CC,
  LABEL_SEVERIDAD,
  LABEL_TIPO_INCIDENTE,
  TIPOS_INCIDENTE_CC,
  actualizarEstadoIncidenteCc,
  guardarIncidenteCc,
  listarIncidentesCc,
  type AlcanceIncidente,
  type EstadoIncidenteCc,
  type IncidenteCc,
  type SeveridadIncidenteCc,
  type TipoIncidenteCc,
} from '@/modules/callcenter/api/incidentesCc'

const SERVICIOS = ['Telefonía', 'SIAC', 'Grabación', 'Internet/LAN', 'Correo', 'Atención'] as const

export function PanelIncidentesCc() {
  const auth = useAuth()
  const yo = (auth.user?.email || auth.profile?.email || '').trim().toLowerCase()
  const hoy = fechaSvHoy()
  const [tipo, setTipo] = useState<TipoIncidenteCc>('SIAC')
  const [severidad, setSeveridad] = useState<SeveridadIncidenteCc>(3)
  const [descripcion, setDescripcion] = useState('')
  const [afectacion, setAfectacion] = useState('')
  const [accion, setAccion] = useState('')
  const [escaladoA, setEscaladoA] = useState('JEFE_CC')
  const [alcance, setAlcance] = useState<AlcanceIncidente | ''>('turno')
  const [usuariosAf, setUsuariosAf] = useState('0-5')
  const [servicios, setServicios] = useState<string[]>(['SIAC'])
  const [lista, setLista] = useState<IncidenteCc[]>([])
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [msg, setMsg] = useState<string | null>(null)

  const cargar = useCallback(async () => {
    try {
      setLista(await listarIncidentesCc({ desde: hoy, hasta: hoy }))
      setErr(null)
    } catch (e) {
      setErr(mensajePermisoFirestore(e, 'consultar incidentes'))
    }
  }, [hoy])

  useEffect(() => {
    void cargar()
  }, [cargar])

  const toggleServ = (s: string) => {
    setServicios((p) => (p.includes(s) ? p.filter((x) => x !== s) : [...p, s]))
  }

  const guardar = async () => {
    if (!yo) return
    setBusy(true)
    setErr(null)
    setMsg(null)
    try {
      const row = await guardarIncidenteCc({
        tipo,
        severidad,
        descripcion,
        afectacion,
        accionInmediata: accion,
        escaladoA: severidad <= 2 ? escaladoA || 'JEFE_CC' : escaladoA,
        alcance,
        usuariosAfectados: usuariosAf,
        serviciosAfectados: servicios,
        registradoPor: yo,
      })
      setMsg(`${row.folio} registrado · estado ${row.estado}`)
      setDescripcion('')
      setAfectacion('')
      setAccion('')
      await cargar()
    } catch (e) {
      setErr(mensajePermisoFirestore(e, 'registrar incidentes'))
    } finally {
      setBusy(false)
    }
  }

  const avanzar = async (id: string, estado: EstadoIncidenteCc) => {
    if (!yo) return
    setBusy(true)
    try {
      await actualizarEstadoIncidenteCc({ id, estado, por: yo })
      await cargar()
    } catch (e) {
      setErr(mensajePermisoFirestore(e, 'actualizar incidentes'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-4">
      <header>
        <h2 className="font-display text-lg font-bold uppercase tracking-wide text-mtps-navy">
          Incidentes operativos · ciclo de vida
        </h2>
        <p className="text-sm text-slate-500">
          SUP-LOG-004 / 005. P1–P2: escalar de inmediato. Protección de datos / amenazas legales:
          documentar y escalar — no debatir. Hecho objetivo, sin especulación.
        </p>
      </header>

      <section className="border border-mtps-line bg-white p-3">
        <div className="mb-2 rounded bg-mtps-mist/40 px-2 py-1 text-xs text-slate-600">
          Reportado por: <strong>{yo || '—'}</strong> · Folio automático INC-…
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <label className="text-sm sm:col-span-2">
            <span className="siac-field-label">Tipo</span>
            <select
              className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5"
              value={tipo}
              onChange={(e) => setTipo(e.target.value as TipoIncidenteCc)}
            >
              {TIPOS_INCIDENTE_CC.map((t) => (
                <option key={t} value={t}>
                  {LABEL_TIPO_INCIDENTE[t]}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm">
            <span className="siac-field-label">Severidad</span>
            <select
              className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5"
              value={severidad}
              onChange={(e) => setSeveridad(Number(e.target.value) as SeveridadIncidenteCc)}
            >
              {([1, 2, 3, 4] as const).map((s) => (
                <option key={s} value={s}>
                  {LABEL_SEVERIDAD[s]}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm">
            <span className="siac-field-label">Alcance</span>
            <select
              className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5"
              value={alcance}
              onChange={(e) => setAlcance(e.target.value as AlcanceIncidente | '')}
            >
              {ALCANCES_INCIDENTE.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm">
            <span className="siac-field-label">Usuarios afectados</span>
            <select
              className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5"
              value={usuariosAf}
              onChange={(e) => setUsuariosAf(e.target.value)}
            >
              {['0-5', '6-20', '21-50', '51-100', '>100', 'desconocido'].map((u) => (
                <option key={u} value={u}>
                  {u}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm">
            <span className="siac-field-label">Escalado a</span>
            <input
              className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5"
              value={escaladoA}
              onChange={(e) => setEscaladoA(e.target.value)}
              placeholder="JEFE_CC / TI / Protección datos"
            />
          </label>
        </div>
        <div className="mt-2">
          <p className="siac-field-label mb-1">Servicios afectados</p>
          <div className="flex flex-wrap gap-2">
            {SERVICIOS.map((s) => (
              <label key={s} className="flex items-center gap-1 text-xs">
                <input
                  type="checkbox"
                  checked={servicios.includes(s)}
                  onChange={() => toggleServ(s)}
                />
                {s}
              </label>
            ))}
          </div>
        </div>
        <label className="mt-3 block text-sm">
          <span className="siac-field-label">Descripción (hecho objetivo)</span>
          <textarea
            className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5"
            rows={3}
            value={descripcion}
            onChange={(e) => setDescripcion(e.target.value)}
            placeholder="Qué ocurrió, cuándo, dónde — sin especulación"
          />
        </label>
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          <label className="text-sm">
            <span className="siac-field-label">Afectación operativa</span>
            <input
              className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5"
              value={afectacion}
              onChange={(e) => setAfectacion(e.target.value)}
            />
          </label>
          <label className="text-sm">
            <span className="siac-field-label">Acción inmediata (contención)</span>
            <input
              className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5"
              value={accion}
              onChange={(e) => setAccion(e.target.value)}
            />
          </label>
        </div>
        <button
          type="button"
          disabled={busy || !yo || !descripcion.trim()}
          className="mt-3 rounded bg-mtps-navy px-3 py-1.5 text-sm font-semibold text-white disabled:opacity-50"
          onClick={() => void guardar()}
        >
          Registrar incidente
        </button>
        {msg ? <span className="ml-2 text-sm text-emerald-800">{msg}</span> : null}
      </section>

      {err ? (
        <p className="rounded border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-900">
          {err}
        </p>
      ) : null}

      <section className="border border-mtps-line bg-white">
        <div className="border-b border-mtps-line bg-mtps-mist/50 px-3 py-2 text-xs font-semibold uppercase text-mtps-navy">
          Hoy · incidentes ({lista.length})
        </div>
        {lista.length === 0 ? (
          <p className="px-3 py-4 text-sm text-slate-500">Sin incidentes hoy.</p>
        ) : (
          <ul className="divide-y divide-mtps-line/60 text-sm">
            {lista.map((r) => (
              <li key={r.id} className="space-y-2 px-3 py-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <span className="font-mono text-xs font-semibold text-mtps-navy">
                      {r.folio}
                    </span>{' '}
                    <span className="rounded bg-slate-100 px-1 text-[10px] font-bold uppercase">
                      P{r.severidad}
                    </span>{' '}
                    <span className="text-xs uppercase text-slate-500">{r.estado}</span>
                    <p className="mt-0.5">{r.descripcion.slice(0, 160)}</p>
                    <p className="text-xs text-slate-500">
                      {LABEL_TIPO_INCIDENTE[r.tipo] || r.tipo} · {r.horaDetectado} ·{' '}
                      {r.registradoPor}
                    </p>
                  </div>
                  {r.estado !== 'cerrado' && r.estado !== 'validado' ? (
                    <div className="flex flex-wrap gap-1">
                      {ESTADOS_INCIDENTE_CC.filter(
                        (e) => e !== r.estado && e !== 'detectado'
                      )
                        .slice(0, 5)
                        .map((e) => (
                          <button
                            key={e}
                            type="button"
                            className="rounded border border-slate-300 px-1.5 py-0.5 text-[10px] font-semibold uppercase"
                            onClick={() => void avanzar(r.id, e)}
                          >
                            {e}
                          </button>
                        ))}
                    </div>
                  ) : null}
                </div>
                {r.timeline?.length ? (
                  <ol className="border-l-2 border-mtps-line pl-3 text-[11px] text-slate-600">
                    {r.timeline.slice(-4).map((t, i) => (
                      <li key={i}>
                        {t.ts.slice(11, 16)} — {t.evento}
                      </li>
                    ))}
                  </ol>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
