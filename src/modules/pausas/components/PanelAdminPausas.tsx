/**
 * Supervisión → Admin. de pausas (Call Center, Ventanilla y Toma Turno).
 *
 * - En vivo: quién está en pausa ahora, exceso en rojo, autorizar/rechazar y cierre forzado con motivo.
 * - Catálogo: tipos de pausa por área (nombre, minutos, cupo diario, autorización, detalle, activo).
 * - Quién autoriza: roles que autorizan y tolerancia de la alerta de exceso.
 * - Auditoría: bitácora `pausasAuditoria` (cambios, cierres forzados, pausas impuestas).
 *
 * Editan catálogo y reglas: JEFE_CC (Call Center), ADMIN y ROOT. Supervisores: solo En vivo y Auditoría.
 */
import { useEffect, useMemo, useState } from 'react'
import { SIAC_ROLE_LABELS, useAuth, veTodasLasSedes, type SiacRole } from '@/core'
import { useDirectorioNombresColaboradores } from '@/core/colaboradores/useDirectorioNombresColaboradores'
import { useSedesActivas } from '@/modules/presencial/hooks/useCatalogoPresencial'
import {
  finalizarPausaCc,
  resolverSolicitudPausaCc,
  subscribePausasAbiertasEquipoCc,
} from '../../callcenter/api/pausasCc'
import {
  calcularExcedidoSeg,
  fmtLimiteMinMmSs,
  duracionPausaSeg,
  fmtDuracionSeg,
  fmtHoraSv,
  nombreColaboradorPausaCc,
  type PausaRegistroCc,
} from '../../callcenter/lib/pausasCc'
import {
  ACCION_AUDITORIA_LABEL,
  fetchEventosPausa,
  registrarEventoPausa,
  type EventoPausa,
} from '../api/auditoriaPausas'
import { guardarConfigPausas } from '../api/configPausas'
import {
  finalizarPausaPresencial,
  resolverSolicitudPausaPresencial,
  subscribePausasAbiertasPresencial,
} from '../api/pausasPresencial'
import { useCatalogoPausasCc, useConfigPausas } from '../hooks/useConfigPausas'
import {
  AREA_PAUSA_LABEL,
  ROLES_AUTORIZA_ELEGIBLES,
  areasVisiblesPausas,
  defaultsConfigPausas,
  enAlertaExceso,
  modoLimitePausa,
  nuevoTipoPausa,
  puedeEditarPausas,
  puedeSupervisarPausas,
  tiposConAutorizacion,
  validarConfigPausas,
  type AreaPausa,
  type ConfigPausasArea,
  type TipoPausaConfig,
} from '../lib/configPausas'
import type { PausaPresencial } from '../lib/pausasPresencial'

type Vista = 'vivo' | 'catalogo' | 'autoriza' | 'auditoria'

const VISTAS: { id: Vista; label: string }[] = [
  { id: 'vivo', label: 'En vivo' },
  { id: 'catalogo', label: 'Catálogo' },
  { id: 'autoriza', label: 'Quién autoriza' },
  { id: 'auditoria', label: 'Auditoría' },
]

type FilaVivo = {
  id: string
  agenteEmail: string
  label: string
  startedAt: string
  solicitadoEn?: string
  limiteMin: number | null
  /** Bolsa diaria (min) si la pausa se registró con bolsa; `limiteMin` = lo que quedaba al iniciar. */
  bolsaDiariaMin?: number | null
  minutosSolicitados?: number | null
  /** Superó la cantidad diaria del tipo y el tipo marca exceso. */
  excedeCantidad?: boolean
  numeroDelDia?: number
  maxPorDia?: number | null
  estado: 'PENDIENTE' | 'VIGENTE' | 'IMPUESTA'
  detalle?: string
  lugar?: string
  sedeId?: string
  calificacion: boolean
}

function filaDesdeCc(p: PausaRegistroCc): FilaVivo {
  return {
    id: p.id,
    agenteEmail: p.agenteEmail,
    label: p.label,
    startedAt: p.startedAt,
    solicitadoEn: p.solicitadoEn,
    limiteMin: p.limiteMin,
    bolsaDiariaMin: p.bolsaDiariaMin,
    minutosSolicitados: p.minutosSolicitados,
    excedeCantidad: p.excedeCantidad,
    numeroDelDia: p.numeroDelDia,
    maxPorDia: p.maxPorDia,
    estado: p.authEstado === 'PENDIENTE' ? 'PENDIENTE' : 'VIGENTE',
    detalle: p.detalle,
    calificacion: p.categoria === 'CALIFICACION',
  }
}

function filaDesdePresencial(p: PausaPresencial): FilaVivo {
  return {
    id: p.id,
    agenteEmail: p.email,
    label: p.label,
    startedAt: p.startedAt,
    solicitadoEn: p.solicitadoEn,
    limiteMin: p.limiteMin,
    bolsaDiariaMin: p.bolsaDiariaMin,
    minutosSolicitados: p.minutosSolicitados,
    excedeCantidad: p.excedeCantidad,
    numeroDelDia: p.numeroDelDia,
    maxPorDia: p.maxPorDia,
    estado: p.impuesta ? 'IMPUESTA' : p.authEstado === 'PENDIENTE' ? 'PENDIENTE' : 'VIGENTE',
    detalle: p.detalle,
    lugar: [p.puestoEtiqueta, p.colaId].filter(Boolean).join(' · '),
    sedeId: p.sedeId,
    calificacion: false,
  }
}

function useTick(): number {
  const [ahora, setAhora] = useState(() => Date.now())
  useEffect(() => {
    const id = window.setInterval(() => setAhora(Date.now()), 1000)
    return () => window.clearInterval(id)
  }, [])
  return ahora
}

function rolLabel(r: string): string {
  return SIAC_ROLE_LABELS[r as SiacRole] || r
}

/**
 * Oficinas (sedes) que el usuario ve en Ventanilla / Toma Turno.
 * - ROOT/ADMIN: pueden elegir una sede o «todas» (null).
 * - Resto: solo las de su perfil, sin selector. Sin sede asignada = no ve nada.
 */
function useAlcanceSedePausas() {
  const auth = useAuth()
  const roles = auth.profile?.roles
  const propias = useMemo(() => (auth.profile?.sedeIds || []).filter(Boolean), [auth.profile?.sedeIds])
  const nacional = veTodasLasSedes(roles)
  const { sedes } = useSedesActivas()
  const [elegida, setElegida] = useState<string | null>(null) // null = por defecto
  const seleccion = nacional ? (elegida === null ? (propias[0] ?? '*') : elegida) : ''
  const sedeIds: readonly string[] | null = nacional
    ? seleccion === '*'
      ? null
      : [seleccion]
    : propias
  return { nacional, sedes, seleccion, setElegida, sedeIds, sinSede: !nacional && propias.length === 0 }
}

export function PanelAdminPausas({
  areas: areasPermitidas,
  vistas = VISTAS.map((v) => v.id),
}: {
  areas: readonly AreaPausa[]
  /** Pestañas a mostrar (Mantenimiento solo muestra la configuración y la auditoría). */
  vistas?: readonly Vista[]
}) {
  const auth = useAuth()
  const roles = auth.profile?.roles
  const alcance = useAlcanceSedePausas()
  // Solo las áreas de la pestaña desde la que se abre (Call Center no mezcla con Ventanilla / Toma Turno).
  const areas = useMemo(
    () => areasVisiblesPausas(roles).filter((a) => areasPermitidas.includes(a)),
    [roles, areasPermitidas]
  )
  const [area, setArea] = useState<AreaPausa>(areasPermitidas[0])
  const vistasVisibles = VISTAS.filter((v) => vistas.includes(v.id))
  const [vista, setVista] = useState<Vista>(vistasVisibles[0]?.id ?? 'vivo')
  useCatalogoPausasCc()

  useEffect(() => {
    if (areas.length && !areas.includes(area)) setArea(areas[0])
  }, [areas, area])

  if (!areas.length) {
    return (
      <p className="rounded border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
        Su perfil no administra pausas.
      </p>
    )
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        {areas.map((a) => (
          <button
            key={a}
            type="button"
            className={`rounded-lg border px-3 py-1.5 text-xs font-semibold uppercase tracking-wide ${
              area === a ? 'border-mtps-navy bg-mtps-navy text-white' : 'border-mtps-line bg-white text-mtps-navy'
            }`}
            onClick={() => setArea(a)}
          >
            {AREA_PAUSA_LABEL[a]}
          </button>
        ))}
        <span className="mx-1 h-5 w-px bg-mtps-line" />
        {area !== 'CC' && alcance.nacional ? (
          <label className="flex items-center gap-1 text-xs">
            <span className="font-semibold text-mtps-navy">Sede</span>
            <select
              id="admin-pausas-sede"
              name="admin-pausas-sede"
              className="rounded border border-slate-300 bg-white px-2 py-1"
              value={alcance.seleccion}
              onChange={(e) => alcance.setElegida(e.target.value)}
            >
              <option value="*">Todas las sedes</option>
              {alcance.sedes.map((x) => (
                <option key={x.sedeId} value={x.sedeId}>
                  {x.nombre}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        {vistasVisibles.map((v) => (
          <button
            key={v.id}
            type="button"
            className={`rounded px-3 py-1.5 text-sm font-medium ${
              vista === v.id ? 'bg-mtps-mist text-mtps-navy ring-1 ring-mtps-navy' : 'text-mtps-navy hover:bg-mtps-mist'
            }`}
            onClick={() => setVista(v.id)}
          >
            {v.label}
          </button>
        ))}
      </div>
      {area !== 'CC' && alcance.sinSede && vista !== 'catalogo' && vista !== 'autoriza' ? (
        <p className="rounded border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
          Su perfil no tiene una sede asignada: no se muestran datos de {AREA_PAUSA_LABEL[area]}.
        </p>
      ) : vista === 'vivo' ? (
        <VistaEnVivo key={`${area}|${alcance.seleccion}`} area={area} sedeIds={area === 'CC' ? null : alcance.sedeIds} />
      ) : vista === 'auditoria' ? (
        <VistaAuditoria key={`${area}|${alcance.seleccion}`} area={area} sedeIds={area === 'CC' ? null : alcance.sedeIds} />
      ) : (
        <VistaConfig key={area} area={area} modo={vista} />
      )}
    </div>
  )
}

// ── En vivo ────────────────────────────────────────────────────────────────
function VistaEnVivo({ area, sedeIds }: { area: AreaPausa; sedeIds: readonly string[] | null }) {
  const auth = useAuth()
  // Nombres según registro (ficha en `users`); respaldo: usuario del correo.
  const { directorio: dirNombres } = useDirectorioNombresColaboradores()
  const nombreDe = (email: string | null | undefined) => nombreColaboradorPausaCc(email, dirNombres)
  const roles = auth.profile?.roles
  const yo = (auth.user?.email || auth.profile?.email || '').trim().toLowerCase()
  const { cfg } = useConfigPausas(area)
  const ahora = useTick()
  const [filas, setFilas] = useState<FilaVivo[]>([])
  const [err, setErr] = useState<string | null>(null)
  const [msg, setMsg] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [cerrando, setCerrando] = useState<FilaVivo | null>(null)
  const [motivo, setMotivo] = useState('')

  const puedeSupervisar = puedeSupervisarPausas(roles, area)
  const puedeAutorizar = !!roles?.some((r) => cfg.autorizanRoles.includes(r))

  useEffect(() => {
    if (!puedeSupervisar) return
    setErr(null)
    if (area === 'CC') {
      return subscribePausasAbiertasEquipoCc(
        (rows) => setFilas(rows.map(filaDesdeCc)),
        (e) => setErr(e.message),
        undefined,
        { incluirPendientes: true }
      )
    }
    return subscribePausasAbiertasPresencial(
      area,
      sedeIds,
      (rows) => setFilas(rows.map(filaDesdePresencial)),
      (e) => setErr(/permission|insufficient/i.test(e.message) ? 'Sin permiso para leer pausasPresencial (¿reglas desplegadas?).' : e.message)
    )
  // eslint-disable-next-line react-hooks/exhaustive-deps -- sedeIds se re-crea por render; la clave del panel ya cambia con la sede
  }, [area, puedeSupervisar])

  const visibles = filas

  const conExceso = useMemo(
    () =>
      visibles.map((f) => {
        const dur = f.estado === 'PENDIENTE' ? 0 : duracionPausaSeg(f, ahora)
        const exc = f.estado === 'VIGENTE' ? calcularExcedidoSeg(dur, f.limiteMin) : 0
        const porCantidad = f.estado === 'VIGENTE' && f.excedeCantidad === true
        // Exceso por cantidad: la pausa ya nació excedida, no hay tolerancia de minutos que esperar.
        return {
          f,
          dur,
          exc,
          porCantidad,
          alerta: f.estado === 'VIGENTE' && (porCantidad || enAlertaExceso(exc, cfg.alertaExcesoMin)),
        }
      }),
    [visibles, ahora, cfg.alertaExcesoMin]
  )
  const enAlerta = conExceso.filter((x) => x.alerta).length
  const pendientes = conExceso.filter((x) => x.f.estado === 'PENDIENTE').length

  if (!puedeSupervisar) {
    return <p className="text-sm text-slate-600">Su perfil no supervisa pausas de {AREA_PAUSA_LABEL[area]}.</p>
  }

  async function resolver(f: FilaVivo, decision: 'AUTORIZAR' | 'RECHAZAR') {
    setBusy(true)
    setErr(null)
    try {
      if (area === 'CC') {
        await resolverSolicitudPausaCc({ pausaId: f.id, decision, supervisorEmail: yo })
      } else {
        await resolverSolicitudPausaPresencial({ pausaId: f.id, decision, supervisorEmail: yo })
      }
      await registrarEventoPausa({
        area,
        accion: decision === 'AUTORIZAR' ? 'AUTORIZADA' : 'RECHAZADA',
        agenteEmail: f.agenteEmail,
        pausaId: f.id,
        tipo: f.label,
        sedeId: f.sedeId,
      }).catch(() => undefined)
      setMsg(`${f.label} ${decision === 'AUTORIZAR' ? 'autorizada' : 'rechazada'} para ${nombreDe(f.agenteEmail)}.`)
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  async function forzarCierre() {
    const f = cerrando
    const m = motivo.trim()
    if (!f) return
    if (m.length < 5) {
      setErr('Escriba el motivo del cierre (mínimo 5 caracteres).')
      return
    }
    setBusy(true)
    setErr(null)
    try {
      if (area === 'CC') {
        await finalizarPausaCc({ pausaId: f.id, cerradoPorEmail: yo, forzado: { motivo: m } })
      } else {
        await finalizarPausaPresencial({ pausaId: f.id, cerradoPorEmail: yo, forzado: { motivo: m } })
      }
      await registrarEventoPausa({
        area,
        accion: 'CIERRE_FORZADO',
        agenteEmail: f.agenteEmail,
        pausaId: f.id,
        tipo: f.label,
        sedeId: f.sedeId,
        motivo: m,
        detalle: `Duración al cerrar: ${fmtDuracionSeg(duracionPausaSeg(f, Date.now()))}`,
      }).catch(() => undefined)
      setMsg(`Pausa «${f.label}» de ${nombreDe(f.agenteEmail)} cerrada. Quedó en la auditoría.`)
      setCerrando(null)
      setMotivo('')
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="space-y-2">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="rounded bg-mtps-mist px-2 py-1 font-semibold text-mtps-navy">
          {visibles.length} en pausa o solicitud
        </span>
        {pendientes > 0 ? (
          <span className="rounded bg-sky-100 px-2 py-1 font-semibold text-sky-900">{pendientes} por autorizar</span>
        ) : null}
        {enAlerta > 0 ? (
          <span className="animate-pulse rounded bg-rose-600 px-2 py-1 font-semibold text-white" role="alert">
            {enAlerta} pausa(s) excedida(s)
          </span>
        ) : null}
      </div>
      {err ? <p className="rounded border border-rose-200 bg-rose-50 p-2 text-sm text-rose-800">{err}</p> : null}
      {msg ? <p className="text-sm text-mtps-navy">{msg}</p> : null}

      {cerrando ? (
        <div className="rounded border border-rose-300 bg-rose-50 p-2 text-sm">
          <p className="font-semibold text-rose-900">
            Forzar cierre de «{cerrando.label}» de {nombreDe(cerrando.agenteEmail)}
          </p>
          <div className="mt-1 flex flex-wrap gap-2">
            <input
              id="admin-pausas-motivo-cierre"
              name="admin-pausas-motivo-cierre"
              className="min-w-[16rem] flex-1 rounded border border-slate-300 px-2 py-1"
              placeholder="Motivo (obligatorio, queda en la auditoría)"
              maxLength={300}
              value={motivo}
              autoFocus
              onChange={(e) => setMotivo(e.target.value)}
            />
            <button
              type="button"
              disabled={busy || motivo.trim().length < 5}
              className="rounded bg-rose-700 px-3 py-1 font-semibold text-white disabled:opacity-40"
              onClick={() => void forzarCierre()}
            >
              Cerrar pausa
            </button>
            <button type="button" className="rounded border px-3 py-1" onClick={() => setCerrando(null)}>
              Cancelar
            </button>
          </div>
        </div>
      ) : null}

      <div className="overflow-x-auto rounded border border-mtps-line bg-white">
        <table className="min-w-full text-left text-sm">
          <thead className="bg-mtps-mist/60 text-xs uppercase text-slate-500">
            <tr>
              <th className="px-3 py-2">Colaborador</th>
              <th className="px-3 py-2">Pausa</th>
              {area !== 'CC' ? <th className="px-3 py-2">Puesto</th> : null}
              <th className="px-3 py-2">Inicio</th>
              <th className="px-3 py-2">Transcurrido</th>
              <th className="px-3 py-2">Límite</th>
              <th className="px-3 py-2">Exceso</th>
              <th className="px-3 py-2">Acciones</th>
            </tr>
          </thead>
          <tbody>
            {conExceso.length === 0 ? (
              <tr>
                <td colSpan={8} className="px-3 py-4 text-center text-slate-500">
                  Nadie en pausa en este momento.
                </td>
              </tr>
            ) : (
              conExceso.map(({ f, dur, exc, porCantidad, alerta }) => (
                <tr key={f.id} className={`border-t border-mtps-line ${alerta ? 'bg-rose-50' : ''}`}>
                  <td className="px-3 py-2">
                    <span className="font-semibold text-mtps-navy">{nombreDe(f.agenteEmail)}</span>
                    <span className="block text-xs text-slate-500">{f.agenteEmail}</span>
                  </td>
                  <td className="px-3 py-2">
                    {f.label}
                    {f.estado === 'PENDIENTE' ? (
                      <span className="ml-1 rounded bg-sky-100 px-1 text-xs text-sky-900">por autorizar</span>
                    ) : f.estado === 'IMPUESTA' ? (
                      <span className="ml-1 rounded bg-amber-100 px-1 text-xs text-amber-900">impuesta</span>
                    ) : null}
                    {f.detalle ? <span className="block text-xs text-slate-500">{f.detalle}</span> : null}
                  </td>
                  {area !== 'CC' ? <td className="px-3 py-2 text-xs">{f.lugar || '—'}</td> : null}
                  <td className="px-3 py-2 tabular-nums">
                    {fmtHoraSv(f.estado === 'PENDIENTE' ? f.solicitadoEn || f.startedAt : f.startedAt)}
                  </td>
                  <td className="px-3 py-2 tabular-nums">
                    {f.estado === 'PENDIENTE'
                      ? `espera ${fmtDuracionSeg(duracionPausaSeg({ startedAt: f.solicitadoEn || f.startedAt }, ahora))}`
                      : fmtDuracionSeg(dur)}
                  </td>
                  <td className="px-3 py-2">
                    {f.limiteMin != null
                      ? `${fmtLimiteMinMmSs(f.limiteMin)}${typeof f.minutosSolicitados === 'number' ? ' solicitados' : f.bolsaDiariaMin ? ' disponibles' : ''}`
                      : '—'}
                    {f.bolsaDiariaMin ? (
                      <span className="block text-[10px] text-slate-500">Bolsa de {f.bolsaDiariaMin} min/día</span>
                    ) : null}
                  </td>
                  <td className={`px-3 py-2 tabular-nums ${exc > 0 || porCantidad ? 'font-semibold text-rose-700' : 'text-slate-400'}`}>
                    {exc > 0 ? `+${fmtDuracionSeg(exc)}` : porCantidad ? '' : '—'}
                    {porCantidad ? (
                      <span className="block text-[11px]">
                        {f.numeroDelDia && f.maxPorDia ? `Cantidad (#${f.numeroDelDia} de ${f.maxPorDia})` : 'Supera la cantidad diaria'}
                      </span>
                    ) : null}
                  </td>
                  <td className="px-3 py-2">
                    <div className="flex flex-wrap gap-1">
                      {f.estado === 'PENDIENTE' && puedeAutorizar ? (
                        <>
                          <button
                            type="button"
                            disabled={busy}
                            className="rounded bg-emerald-700 px-2 py-1 text-xs font-semibold text-white disabled:opacity-40"
                            onClick={() => void resolver(f, 'AUTORIZAR')}
                          >
                            Autorizar
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            className="rounded border border-rose-400 px-2 py-1 text-xs font-semibold text-rose-800 disabled:opacity-40"
                            onClick={() => void resolver(f, 'RECHAZAR')}
                          >
                            Rechazar
                          </button>
                        </>
                      ) : null}
                      {f.estado !== 'PENDIENTE' ? (
                        <button
                          type="button"
                          disabled={busy || f.estado === 'IMPUESTA'}
                          title={
                            f.estado === 'IMPUESTA'
                              ? 'Use «Iniciar atención» en Agentes activos para reactivar al agente'
                              : 'Cierra la pausa con motivo; queda en la auditoría'
                          }
                          className="rounded bg-rose-700 px-2 py-1 text-xs font-semibold text-white disabled:opacity-40"
                          onClick={() => {
                            setCerrando(f)
                            setMotivo('')
                          }}
                        >
                          Forzar cierre
                        </button>
                      ) : null}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-slate-500">
        Alerta roja cuando una pausa supera su límite
        {cfg.alertaExcesoMin > 0 ? ` por más de ${cfg.alertaExcesoMin} min` : ''}. Se configura en «Quién autoriza».
      </p>
    </section>
  )
}

// ── Catálogo y Quién autoriza (mismo documento) ───────────────────────────
function VistaConfig({ area, modo }: { area: AreaPausa; modo: 'catalogo' | 'autoriza' }) {
  const auth = useAuth()
  const roles = auth.profile?.roles
  const { cfg, existe, cargado } = useConfigPausas(area)
  const editable = puedeEditarPausas(roles, area)
  const [draft, setDraft] = useState<ConfigPausasArea>(cfg)
  const [sucio, setSucio] = useState(false)
  const [motivo, setMotivo] = useState('')
  const [nuevoCodigo, setNuevoCodigo] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [msg, setMsg] = useState<string | null>(null)

  useEffect(() => {
    if (!sucio) setDraft(cfg)
  }, [cfg, sucio])

  const errores = useMemo(() => validarConfigPausas(draft), [draft])

  function cambiarTipo(codigo: string, patch: Partial<TipoPausaConfig>) {
    setDraft((d) => ({ ...d, tipos: d.tipos.map((t) => (t.codigo === codigo ? { ...t, ...patch } : t)) }))
    setSucio(true)
  }

  function mover(codigo: string, delta: number) {
    setDraft((d) => {
      const i = d.tipos.findIndex((t) => t.codigo === codigo)
      const j = i + delta
      if (i < 0 || j < 0 || j >= d.tipos.length) return d
      const tipos = d.tipos.slice()
      ;[tipos[i], tipos[j]] = [tipos[j], tipos[i]]
      return { ...d, tipos: tipos.map((t, k) => ({ ...t, orden: k + 1 })) }
    })
    setSucio(true)
  }

  function agregar() {
    const t = nuevoTipoPausa(nuevoCodigo, draft.tipos.length + 1)
    if (draft.tipos.some((x) => x.codigo === t.codigo)) {
      setErr(`Ya existe el código ${t.codigo}.`)
      return
    }
    setDraft((d) => ({ ...d, tipos: [...d.tipos, { ...t, label: nuevoCodigo.trim() }] }))
    setNuevoCodigo('')
    setSucio(true)
  }

  function quitar(codigo: string) {
    setDraft((d) => ({ ...d, tipos: d.tipos.filter((t) => t.codigo !== codigo) }))
    setSucio(true)
  }

  async function guardar() {
    setBusy(true)
    setErr(null)
    setMsg(null)
    try {
      const { rev } = await guardarConfigPausas({ antes: cfg, cfg: draft, motivo })
      setMsg(`Guardado (revisión ${rev}). Los colaboradores lo ven al instante.`)
      setSucio(false)
      setMotivo('')
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  const num = (v: string): number | null => {
    const n = Number(v)
    return v.trim() === '' || !Number.isFinite(n) || n <= 0 ? null : Math.round(n)
  }

  const estadoDoc = !cargado
    ? 'Cargando…'
    : existe
      ? `Revisión ${cfg.rev}${cfg.updatedBy ? ` · ${cfg.updatedBy}` : ''}${cfg.updatedAt ? ` · ${new Date(cfg.updatedAt).toLocaleString('es-SV', { timeZone: 'America/El_Salvador' })}` : ''}`
      : 'Sin cambios guardados: rigen los valores de fábrica.'

  return (
    <section className="space-y-3">
      <p className="text-xs text-slate-500">
        {AREA_PAUSA_LABEL[area]} · {estadoDoc}
        {!editable ? ' · Solo lectura para su perfil.' : ''}
      </p>

      {modo === 'catalogo' ? (
        <div className="space-y-2">
        <div className="rounded border border-sky-200 bg-sky-50 p-3 text-xs leading-relaxed text-sky-950">
          <p className="font-semibold">Cómo se deciden los excesos</p>
          <ul className="mt-1 list-disc space-y-0.5 pl-4">
            <li>
              <strong>Por pausa:</strong> cada pausa se compara con su <em>Tiempo</em> (p. ej. Baño: 7 min por pausa). Si
              se pasa, queda como excedida.
            </li>
            <li>
              <strong>Bolsa diaria:</strong> el <em>Tiempo</em> es la bolsa del día (p. ej. Descanso: 30 min) y se reparte
              en las fracciones que se necesiten; una fracción excede si dura más que lo que pidió o que lo que quedaba de la bolsa.
            </li>
            <li>
              <strong>Cantidad por día:</strong> vacío = sin límite de veces (como Baño). Si se llena, elija qué pasa al
              superarla: <em>No permitir</em> (no deja iniciarla) o <em>Permitir y marcar exceso</em> (la deja iniciar y
              cuenta como excedida).
            </li>
            <li>Sin tiempo y sin «marcar exceso», el tipo nunca genera excesos. Los cambios aplican a las pausas que se inicien desde que se guarda.</li>
          </ul>
        </div>
        <div className="overflow-x-auto rounded border border-mtps-line bg-white">
          <table className="min-w-full text-left text-sm">
            <thead className="bg-mtps-mist/60 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-2 py-2">Orden</th>
                <th className="px-2 py-2">Pausa</th>
                <th
                  className="px-2 py-2"
                  title="«Por pausa»: cada pausa tiene su tiempo. «Bolsa diaria»: minutos del día que se gastan en las fracciones que se necesiten (como Descanso)."
                >
                  Modo
                </th>
                <th className="px-2 py-2" title="Minutos de cada pausa (por pausa) o minutos de la bolsa del día (bolsa diaria). Vacío = sin límite de tiempo.">
                  Tiempo (min)
                </th>
                <th className="px-2 py-2" title="Cuántas veces al día se puede usar. Vacío = sin límite de cantidad.">
                  Cantidad por día
                </th>
                <th className="px-2 py-2" title="Qué pasa cuando alguien usa la pausa más veces que la cantidad.">
                  Al superar la cantidad
                </th>
                <th className="px-2 py-2">Autorización</th>
                <th className="px-2 py-2">Exige detalle</th>
                <th className="px-2 py-2">Productiva</th>
                <th className="px-2 py-2">Activa</th>
                <th className="px-2 py-2" />
              </tr>
            </thead>
            <tbody>
              {draft.tipos.map((t, i) => {
                const calif = t.categoria === 'CALIFICACION'
                return (
                  <tr key={t.codigo} className={`border-t border-mtps-line ${t.activo ? '' : 'opacity-60'}`}>
                    <td className="px-2 py-1 whitespace-nowrap">
                      <button type="button" disabled={!editable || i === 0} className="px-1 disabled:opacity-30" onClick={() => mover(t.codigo, -1)} aria-label="Subir">▲</button>
                      <button type="button" disabled={!editable || i === draft.tipos.length - 1} className="px-1 disabled:opacity-30" onClick={() => mover(t.codigo, 1)} aria-label="Bajar">▼</button>
                    </td>
                    <td className="px-2 py-1">
                      <input
                        id={`pausa-label-${t.codigo}`}
                        name={`pausa-label-${t.codigo}`}
                        className="w-44 rounded border border-slate-300 px-1 py-0.5"
                        value={t.label}
                        disabled={!editable}
                        maxLength={60}
                        onChange={(e) => cambiarTipo(t.codigo, { label: e.target.value, shortLabel: e.target.value })}
                      />
                      <span className="block text-[11px] text-slate-500">
                        {t.codigo}
                        {calif ? ' · calificación (no bloquea)' : ''}
                        {t.sistema ? '' : ' · nuevo'}
                      </span>
                    </td>
                    <td className="px-2 py-1">
                      <select
                        id={`pausa-modo-${t.codigo}`}
                        name={`pausa-modo-${t.codigo}`}
                        className="rounded border border-slate-300 bg-white px-1 py-0.5 text-xs"
                        value={modoLimitePausa(t)}
                        disabled={!editable || calif}
                        onChange={(e) =>
                          cambiarTipo(
                            t.codigo,
                            e.target.value === 'BOLSA_DIARIA'
                              ? { bolsaDiariaMin: t.duracionMaxMin ?? 30, duracionMaxMin: null }
                              : { duracionMaxMin: t.bolsaDiariaMin ?? 15, bolsaDiariaMin: null }
                          )
                        }
                      >
                        <option value="POR_PAUSA">Por pausa</option>
                        <option value="BOLSA_DIARIA">Bolsa diaria</option>
                      </select>
                    </td>
                    <td className="px-2 py-1">
                      <input
                        id={`pausa-min-${t.codigo}`}
                        name={`pausa-min-${t.codigo}`}
                        type="number"
                        min={1}
                        max={600}
                        className="w-20 rounded border border-slate-300 px-1 py-0.5"
                        placeholder="sin límite"
                        value={(t.bolsaDiariaMin ?? t.duracionMaxMin) ?? ''}
                        disabled={!editable}
                        onChange={(e) =>
                          cambiarTipo(
                            t.codigo,
                            t.bolsaDiariaMin != null
                              ? { bolsaDiariaMin: num(e.target.value) }
                              : { duracionMaxMin: num(e.target.value) }
                          )
                        }
                      />
                      <span className="block text-[10px] text-slate-500">
                        {t.bolsaDiariaMin != null ? 'al día, en fracciones libres' : 'cada pausa'}
                      </span>
                    </td>
                    <td className="px-2 py-1">
                      <input
                        id={`pausa-dia-${t.codigo}`}
                        name={`pausa-dia-${t.codigo}`}
                        type="number"
                        min={1}
                        max={50}
                        className="w-20 rounded border border-slate-300 px-1 py-0.5"
                        placeholder="sin límite"
                        value={t.maxPorDia ?? ''}
                        disabled={!editable}
                        onChange={(e) => cambiarTipo(t.codigo, { maxPorDia: num(e.target.value) })}
                      />
                    </td>
                    <td className="px-2 py-1">
                      <select
                        id={`pausa-superar-${t.codigo}`}
                        name={`pausa-superar-${t.codigo}`}
                        className="rounded border border-slate-300 bg-white px-1 py-0.5 text-xs disabled:opacity-50"
                        value={t.alSuperarCantidad}
                        disabled={!editable || t.maxPorDia == null}
                        onChange={(e) =>
                          cambiarTipo(t.codigo, {
                            alSuperarCantidad: e.target.value === 'EXCESO' ? 'EXCESO' : 'BLOQUEAR',
                          })
                        }
                      >
                        <option value="BLOQUEAR">No permitir</option>
                        <option value="EXCESO">Permitir y marcar exceso</option>
                      </select>
                    </td>
                    {(['requiereAutorizacion', 'requiereDetalle', 'cuentaComoProductiva', 'activo'] as const).map((k) => (
                      <td key={k} className="px-2 py-1 text-center">
                        <input
                          id={`pausa-${k}-${t.codigo}`}
                          name={`pausa-${k}-${t.codigo}`}
                          type="checkbox"
                          checked={t[k]}
                          disabled={!editable || (k === 'requiereAutorizacion' && calif)}
                          onChange={(e) =>
                            cambiarTipo(t.codigo, {
                              [k]: e.target.checked,
                              ...(k === 'requiereDetalle' && e.target.checked ? { permiteDetalleOpcional: true } : {}),
                            })
                          }
                        />
                      </td>
                    ))}
                    <td className="px-2 py-1">
                      {!t.sistema && editable ? (
                        <button type="button" className="text-xs text-rose-700 underline" onClick={() => quitar(t.codigo)}>
                          Quitar
                        </button>
                      ) : null}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
          {editable ? (
            <div className="flex flex-wrap items-center gap-2 border-t border-mtps-line p-2 text-sm">
              <input
                id="admin-pausas-nuevo-codigo"
                name="admin-pausas-nuevo-codigo"
                className="w-56 rounded border border-slate-300 px-2 py-1"
                placeholder="Nueva pausa (p. ej. Pausa activa)"
                maxLength={40}
                value={nuevoCodigo}
                onChange={(e) => setNuevoCodigo(e.target.value)}
              />
              <button
                type="button"
                disabled={nuevoCodigo.trim().length < 2}
                className="rounded border border-mtps-navy px-3 py-1 font-semibold text-mtps-navy disabled:opacity-40"
                onClick={agregar}
              >
                Agregar tipo
              </button>
              <span className="text-xs text-slate-500">
                Los tipos de fábrica no se borran: desactívelos. Desactivar no altera el historial.
              </span>
            </div>
          ) : null}
        </div>
        </div>
      ) : (
        <div className="space-y-3 rounded border border-mtps-line bg-white p-3 text-sm">
          <div>
            <p className="font-semibold text-mtps-navy">Roles que autorizan pausas en {AREA_PAUSA_LABEL[area]}</p>
            <div className="mt-1 flex flex-wrap gap-3">
              {ROLES_AUTORIZA_ELEGIBLES[area].map((r) => (
                <label key={r} className="flex items-center gap-1">
                  <input
                    id={`admin-pausas-rol-${r}`}
                    name={`admin-pausas-rol-${r}`}
                    type="checkbox"
                    checked={draft.autorizanRoles.includes(r)}
                    disabled={!editable || r === 'ROOT'}
                    onChange={(e) => {
                      setDraft((d) => ({
                        ...d,
                        autorizanRoles: ROLES_AUTORIZA_ELEGIBLES[area].filter((x) =>
                          x === r ? e.target.checked : d.autorizanRoles.includes(x)
                        ),
                      }))
                      setSucio(true)
                    }}
                  />
                  {rolLabel(r)}
                </label>
              ))}
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Quien autoriza también inicia sus propias pausas sin pedir permiso. Los supervisores siempre pueden
              ver «En vivo» y forzar cierres, aunque no autoricen.
            </p>
          </div>
          <div>
            <p className="font-semibold text-mtps-navy">Pausas que piden autorización</p>
            <p className="text-xs text-slate-600">
              {tiposConAutorizacion(draft).length
                ? draft.tipos.filter((t) => tiposConAutorizacion(draft).includes(t.codigo)).map((t) => t.label).join(', ')
                : 'Ninguna'}{' '}
              (se cambia en «Catálogo»).
            </p>
          </div>
          <label className="flex items-center gap-2">
            <span>Tolerancia antes de la alerta roja (min)</span>
            <input
              id="admin-pausas-alerta"
              name="admin-pausas-alerta"
              type="number"
              min={0}
              max={120}
              className="w-20 rounded border border-slate-300 px-1 py-0.5"
              value={draft.alertaExcesoMin}
              disabled={!editable}
              onChange={(e) => {
                const n = Math.max(0, Math.min(120, Math.round(Number(e.target.value) || 0)))
                setDraft((d) => ({ ...d, alertaExcesoMin: n }))
                setSucio(true)
              }}
            />
          </label>
        </div>
      )}

      {editable ? (
        <div className="flex flex-wrap items-center gap-2 rounded border border-mtps-line bg-mtps-mist/40 p-2 text-sm">
          <input
            id="admin-pausas-motivo"
            name="admin-pausas-motivo"
            className="min-w-[18rem] flex-1 rounded border border-slate-300 px-2 py-1"
            placeholder="Motivo del cambio (obligatorio, queda en la auditoría)"
            maxLength={150}
            value={motivo}
            onChange={(e) => setMotivo(e.target.value)}
          />
          <button
            type="button"
            disabled={busy || !sucio || errores.length > 0 || motivo.trim().length < 5}
            className="rounded bg-mtps-navy px-4 py-1.5 font-semibold text-white disabled:opacity-40"
            onClick={() => void guardar()}
          >
            Guardar
          </button>
          <button
            type="button"
            disabled={busy || !sucio}
            className="rounded border px-3 py-1.5 disabled:opacity-40"
            onClick={() => {
              setDraft(cfg)
              setSucio(false)
            }}
          >
            Descartar
          </button>
          <button
            type="button"
            disabled={busy}
            className="rounded border px-3 py-1.5"
            title="Carga los valores de fábrica en el formulario; se aplican al guardar"
            onClick={() => {
              setDraft({ ...defaultsConfigPausas(area), rev: cfg.rev })
              setSucio(true)
            }}
          >
            Valores de fábrica
          </button>
        </div>
      ) : null}
      {errores.length && sucio ? (
        <ul className="list-disc pl-5 text-sm text-rose-700">
          {errores.map((e) => (
            <li key={e}>{e}</li>
          ))}
        </ul>
      ) : null}
      {err ? <p className="rounded border border-rose-200 bg-rose-50 p-2 text-sm text-rose-800">{err}</p> : null}
      {msg ? <p className="text-sm text-emerald-800">{msg}</p> : null}
    </section>
  )
}

// ── Auditoría ──────────────────────────────────────────────────────────────
function VistaAuditoria({ area, sedeIds }: { area: AreaPausa; sedeIds: readonly string[] | null }) {
  const auth = useAuth()
  const { directorio: dirNombres } = useDirectorioNombresColaboradores()
  const nombreDe = (email: string | null | undefined) => nombreColaboradorPausaCc(email, dirNombres)
  const puede = puedeSupervisarPausas(auth.profile?.roles, area) || puedeEditarPausas(auth.profile?.roles, area)
  const [rows, setRows] = useState<EventoPausa[]>([])
  const [err, setErr] = useState<string | null>(null)
  const [cargando, setCargando] = useState(false)
  const [n, setN] = useState(0)

  useEffect(() => {
    if (!puede) return
    let cancel = false
    setCargando(true)
    setErr(null)
    fetchEventosPausa(area, sedeIds)
      .then((r) => {
        if (!cancel) setRows(r)
      })
      .catch((e: unknown) => {
        if (!cancel) setErr(e instanceof Error ? e.message : String(e))
      })
      .finally(() => {
        if (!cancel) setCargando(false)
      })
    return () => {
      cancel = true
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps -- la clave del panel cambia con la sede
  }, [area, puede, n])

  if (!puede) return <p className="text-sm text-slate-600">Sin acceso a la auditoría de {AREA_PAUSA_LABEL[area]}.</p>

  return (
    <section className="space-y-2">
      <div className="flex items-center gap-2">
        <button type="button" className="rounded border px-3 py-1 text-sm" disabled={cargando} onClick={() => setN((x) => x + 1)}>
          {cargando ? 'Cargando…' : 'Actualizar'}
        </button>
        <span className="text-xs text-slate-500">
          Últimos 150 eventos. El antes/después completo de cada cambio de catálogo queda además en auditLog (ROOT/AUDITOR).
        </span>
      </div>
      {err ? <p className="rounded border border-rose-200 bg-rose-50 p-2 text-sm text-rose-800">{err}</p> : null}
      <div className="overflow-x-auto rounded border border-mtps-line bg-white">
        <table className="min-w-full text-left text-sm">
          <thead className="bg-mtps-mist/60 text-xs uppercase text-slate-500">
            <tr>
              <th className="px-3 py-2">Fecha y hora</th>
              <th className="px-3 py-2">Acción</th>
              <th className="px-3 py-2">Quién</th>
              <th className="px-3 py-2">Colaborador / pausa</th>
              <th className="px-3 py-2">Motivo / detalle</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-3 py-4 text-center text-slate-500">
                  {cargando ? 'Cargando…' : 'Sin eventos registrados.'}
                </td>
              </tr>
            ) : (
              rows.map((r) => (
                <tr key={r.id} className="border-t border-mtps-line align-top">
                  <td className="px-3 py-2 whitespace-nowrap tabular-nums">
                    {r.tsIso ? new Date(r.tsIso).toLocaleString('es-SV', { timeZone: 'America/El_Salvador' }) : '—'}
                  </td>
                  <td className="px-3 py-2">{ACCION_AUDITORIA_LABEL[r.accion] || r.accion}</td>
                  <td className="px-3 py-2 text-xs" title={r.actorEmail}>{r.actorEmail ? nombreDe(r.actorEmail) : '—'}</td>
                  <td className="px-3 py-2 text-xs">
                    <span title={r.agenteEmail}>{r.agenteEmail ? nombreDe(r.agenteEmail) : '—'}</span>
                    {r.tipo ? <span className="block text-slate-500">{r.tipo}</span> : null}
                  </td>
                  <td className="px-3 py-2 text-xs">
                    {r.motivo ? <span className="block font-semibold">{r.motivo}</span> : null}
                    {r.detalle ? <span className="block text-slate-600">{r.detalle}</span> : null}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </section>
  )
}
