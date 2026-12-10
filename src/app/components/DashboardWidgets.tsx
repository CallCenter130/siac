import { useEffect, useMemo, useState } from 'react'
import { useDirectorioNombresColaboradores } from '@/core/colaboradores/useDirectorioNombresColaboradores'
import { Link } from 'react-router-dom'
import {
  filtrarSedesPorAlcance,
  hasFirebaseConfig,
  useAuth,
  useFichaPersonalConfig,
  useSystemStatus,
} from '@/core'
import { useAlertasSiac } from '@/modules/alertas'
import { fetchBuzonDiaCc, type BuzonDiaCc } from '@/modules/callcenter/api/buzonDiaCc'
import { subscribeGestionesDiaCc } from '@/modules/callcenter/api/gestionesDiaCc'
import {
  fechaSvHoy,
  subscribeLlamadasAbiertasEquipoCc,
  type LlamadaDiaCc,
} from '@/modules/callcenter/api/llamadasDiaCc'
import { subscribePausasAbiertasEquipoCc } from '@/modules/callcenter/api/pausasCc'
import {
  fetchMetaKpiColaboradorCc,
  type MetaKpiColaboradorLiveCc,
} from '@/modules/callcenter/api/metaKpiDiaCc'
import {
  gestionesDiaVacio,
  rankingGestionesDia,
  type GestionesDiaCc,
} from '@/modules/callcenter/lib/gestionesDiaCc'
import {
  clasesBadgePausaCc,
  fmtHoraSv,
  type PausaRegistroCc,
} from '@/modules/callcenter/lib/pausasCc'
import {
  useColasState,
  useDireccionesSede,
  useSedesActivas,
} from '@/modules/presencial'
import { subscribeMetricsDaily } from '@/modules/supervision/api/metrics'
import type { MetricsDaily } from '@/types/turnos'
import {
  construirResumenColasDashboard,
  resolverAmbitoDashboard,
  resolverColasVisiblesDashboard,
} from '@/app/lib/dashboardScope'

function fmtFechaHoraSv(iso?: string): string {
  if (!iso) return '—'
  const ms = Date.parse(iso)
  if (!Number.isFinite(ms)) return '—'
  return new Intl.DateTimeFormat('es-SV', {
    timeZone: 'America/El_Salvador',
    dateStyle: 'short',
    timeStyle: 'short',
    hour12: false,
  }).format(new Date(ms))
}

/**
 * Widgets de resumen para HomePage estrictamente filtrados según el ámbito del usuario:
 * - Call Center (y dentro de él: equipo completo vs agente, buzones Gmail solo roles autorizados)
 * - Ventanilla ATUS (solo si tiene permiso ATUS y la cola ATUS está en su alcance)
 * - Ventanilla según Cola / Dirección / Integral / Sede
 */
export function DashboardWidgets() {
  const { nombreColaborador } = useDirectorioNombresColaboradores()
  const auth = useAuth()
  const { status: systemStatus, loading: loadingStatus } = useSystemStatus()
  const { config: fichaConfig } = useFichaPersonalConfig()
  const {
    alertas,
    noVistas,
    pendientesAck,
    solicitarConfirmacion,
    markVista,
    markAllVistas,
  } = useAlertasSiac()

  const hoy = fechaSvHoy()
  const miEmail = (auth.user?.email || auth.profile?.email || '').trim().toLowerCase()
  const ambito = useMemo(
    () => resolverAmbitoDashboard(auth.profile),
    [auth.profile]
  )

  // --- Ámbito Presencial (Sede → Direcciones → Colas permitidas + ATUS) ---
  const { sedes } = useSedesActivas()
  const sedesPermitidas = useMemo(
    () =>
      ambito.verVentanilla
        ? filtrarSedesPorAlcance(sedes, auth.profile?.roles, auth.profile?.sedeIds)
        : [],
    [ambito.verVentanilla, sedes, auth.profile?.roles, auth.profile?.sedeIds]
  )
  const [sedeSelId, setSedeSelId] = useState('')
  const sedeActivaId = useMemo(() => {
    if (!ambito.verVentanilla || !sedesPermitidas.length) return ''
    if (sedeSelId && sedesPermitidas.some((s) => s.sedeId === sedeSelId)) {
      return sedeSelId
    }
    return sedesPermitidas[0].sedeId
  }, [ambito.verVentanilla, sedesPermitidas, sedeSelId])

  const sedeNombreActiva =
    sedesPermitidas.find((s) => s.sedeId === sedeActivaId)?.nombre || sedeActivaId

  const { direcciones: direccionesSede, colas: colasSede } =
    useDireccionesSede(sedeActivaId)

  const colasVisibles = useMemo(
    () =>
      resolverColasVisiblesDashboard({
        colasSede,
        direccionesSede,
        profile: auth.profile,
      }),
    [colasSede, direccionesSede, auth.profile]
  )

  const colaIdsPermitidas = useMemo(
    () => colasVisibles.map((c) => c.colaId),
    [colasVisibles]
  )

  const { estados: estadosCola } = useColasState(
    ambito.verVentanilla && sedeActivaId ? sedeActivaId : '',
    colaIdsPermitidas
  )

  // --- Estado Call Center (solo si verCallCenter) ---
  const [gestionesCc, setGestionesCc] = useState<GestionesDiaCc>(() =>
    gestionesDiaVacio(hoy)
  )
  const [llamadasAbiertas, setLlamadasAbiertas] = useState<LlamadaDiaCc[]>([])
  const [pausasAbiertas, setPausasAbiertas] = useState<PausaRegistroCc[]>([])
  const [buzonDia, setBuzonDia] = useState<BuzonDiaCc | null>(null)
  const [metaKpiCc, setMetaKpiCc] = useState<MetaKpiColaboradorLiveCc | null>(null)
  const [metricsSede, setMetricsSede] = useState<MetricsDaily | null>(null)

  useEffect(() => {
    if (!hasFirebaseConfig() || !ambito.verCallCenter) {
      setGestionesCc(gestionesDiaVacio(hoy))
      setLlamadasAbiertas([])
      setPausasAbiertas([])
      setBuzonDia(null)
      setMetaKpiCc(null)
      return
    }
    const unsubGest = subscribeGestionesDiaCc(
      (doc) => setGestionesCc(doc),
      () => undefined,
      hoy
    )
    const unsubLlam = subscribeLlamadasAbiertasEquipoCc(
      (rows) => setLlamadasAbiertas(rows),
      () => undefined,
      hoy
    )
    const unsubPausas = subscribePausasAbiertasEquipoCc(
      (rows) => setPausasAbiertas(rows),
      () => undefined,
      hoy
    )
    if (ambito.verBuzonesCc) {
      void fetchBuzonDiaCc(hoy)
        .then((d) => setBuzonDia(d))
        .catch(() => undefined)
    } else {
      setBuzonDia(null)
    }

    return () => {
      unsubGest()
      unsubLlam()
      unsubPausas()
    }
  }, [ambito.verCallCenter, ambito.verBuzonesCc, hoy])

  useEffect(() => {
    if (!hasFirebaseConfig() || !ambito.verCallCenter) return
    let cancelled = false
    void fetchMetaKpiColaboradorCc({ hoy, gestionesHoy: gestionesCc })
      .then((res) => {
        if (!cancelled) setMetaKpiCc(res)
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [ambito.verCallCenter, hoy, gestionesCc])

  useEffect(() => {
    if (!hasFirebaseConfig() || !ambito.verVentanilla || !sedeActivaId) {
      setMetricsSede(null)
      return
    }
    return subscribeMetricsDaily(
      sedeActivaId,
      (m) => setMetricsSede(m),
      () => undefined,
      hoy
    )
  }, [ambito.verVentanilla, sedeActivaId, hoy])

  // Recorte estricto CC: si no es supervisor/jefe CC/admin, solo ve sus propios registros.
  const llamadasScopeCc = useMemo(
    () =>
      ambito.verEquipoCcCompleto
        ? llamadasAbiertas
        : llamadasAbiertas.filter((l) => l.agenteEmail.trim().toLowerCase() === miEmail),
    [ambito.verEquipoCcCompleto, llamadasAbiertas, miEmail]
  )

  const pausasScopeCc = useMemo(
    () =>
      ambito.verEquipoCcCompleto
        ? pausasAbiertas
        : pausasAbiertas.filter((p) => p.agenteEmail.trim().toLowerCase() === miEmail),
    [ambito.verEquipoCcCompleto, pausasAbiertas, miEmail]
  )

  const gestionesScopeCc = useMemo(() => {
    const todas = rankingGestionesDia(gestionesCc.porAgente)
    if (ambito.verEquipoCcCompleto) {
      return { total: gestionesCc.total, filas: todas.slice(0, 4) }
    }
    const propias = todas.filter((r) => r.email === miEmail)
    return {
      total: propias.reduce((acc, r) => acc + r.count, 0),
      filas: propias,
    }
  }, [ambito.verEquipoCcCompleto, gestionesCc, miEmail])

  // Recorte estricto Presencial (Ventanilla ATUS + Ventanilla según Cola)
  const resumenPresencial = useMemo(
    () =>
      construirResumenColasDashboard({
        colasVisibles,
        metricsSede,
        estadosCola,
        permitirAtus: ambito.verAtus,
      }),
    [colasVisibles, metricsSede, estadosCola, ambito.verAtus]
  )

  const pendientesBuzon = ambito.verBuzonesCc ? buzonDia?.pendientes.total || 0 : 0
  const necesitaFichaAlerta = useMemo(
    () => alertas.filter((a) => a.accion.tipo === 'ficha'),
    [alertas]
  )

  const totalTareasPendientes =
    pendientesAck.length +
    noVistas +
    pendientesBuzon +
    (ambito.verVentanilla ? resumenPresencial.totales.pendientes : 0)

  const actividadHoyTotal =
    (ambito.verCallCenter ? gestionesScopeCc.total : 0) +
    (ambito.verVentanilla ? resumenPresencial.totales.finalizados : 0)

  const enCursoAhoraTotal =
    (ambito.verCallCenter ? llamadasScopeCc.length + pausasScopeCc.length : 0) +
    (ambito.verVentanilla ? resumenPresencial.totales.enEspera : 0)

  const etiquetasAmbito = useMemo(() => {
    const list: string[] = []
    if (ambito.verCallCenter) {
      list.push(ambito.verEquipoCcCompleto ? 'Call Center (equipo)' : 'Call Center (mi operación)')
    }
    if (ambito.verVentanilla) {
      list.push(
        sedeNombreActiva
          ? `Ventanilla · ${sedeNombreActiva} (${ambito.etiquetaPresencial})`
          : `Ventanilla (${ambito.etiquetaPresencial})`
      )
      if (ambito.verAtus && resumenPresencial.filasAtus.length > 0) {
        list.push('ATUS')
      }
    }
    if (!list.length) list.push('General del sistema')
    return list
  }, [
    ambito,
    sedeNombreActiva,
    resumenPresencial.filasAtus.length,
  ])

  const resumenActividad = useMemo(() => {
    const items: Array<{
      id: string
      titulo: string
      detalle: string
      badge: string
      badgeClass: string
      hora: string
    }> = []

    if (ambito.verCallCenter) {
      for (const p of pausasScopeCc.slice(0, 4)) {
        items.push({
          id: `pausa-${p.id}`,
          titulo: nombreColaborador({ email: p.agenteEmail }),
          detalle: p.detalle ? `${p.label} · ${p.detalle}` : p.label,
          badge: p.estadoAgenteActivo,
          badgeClass: clasesBadgePausaCc(p),
          hora: fmtHoraSv(p.startedAt),
        })
      }
      for (const l of llamadasScopeCc.slice(0, 3)) {
        items.push({
          id: `call-${l.id}`,
          titulo: nombreColaborador({ email: l.agenteEmail }),
          detalle: l.telefono ? `Llamada · ${l.telefono}` : 'Llamada en curso',
          badge: 'En llamada',
          badgeClass: 'bg-emerald-600 text-white',
          hora: fmtHoraSv(l.startedAt),
        })
      }
    }

    if (ambito.verVentanilla) {
      for (const f of [...resumenPresencial.filasAtus, ...resumenPresencial.filasVentanilla]
        .filter((r) => r.enEspera > 0 || r.finalizados > 0)
        .slice(0, 4)) {
        items.push({
          id: `cola-${f.colaId}`,
          titulo: f.nombre,
          detalle: `En espera: ${f.enEspera} · Finalizados hoy: ${f.finalizados}`,
          badge: f.esAtus ? 'Ventanilla ATUS' : 'Cola',
          badgeClass: f.esAtus
            ? 'bg-indigo-100 text-indigo-950 border border-indigo-300'
            : 'bg-slate-100 text-mtps-navy border border-mtps-line',
          hora: `${f.emitidos} emit.`,
        })
      }
    }

    for (const a of alertas.slice(0, 4)) {
      items.push({
        id: `alerta-${a.id}`,
        titulo: a.titulo,
        detalle: a.mensaje,
        badge: a.seccion || 'Alerta',
        badgeClass: a.requireAck
          ? 'border border-amber-300 bg-amber-50 text-amber-950'
          : 'border border-mtps-line bg-mtps-mist/60 text-mtps-navy',
        hora: a.updatedAt ? fmtFechaHoraSv(a.updatedAt) : 'Activa',
      })
    }

    return items.slice(0, 7)
  }, [
    ambito.verCallCenter,
    ambito.verVentanilla,
    pausasScopeCc,
    llamadasScopeCc,
    resumenPresencial,
    alertas,
    nombreColaborador,
  ])

  return (
    <section aria-label="Resumen operativo del sistema" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-display text-sm font-bold uppercase tracking-wider text-mtps-navy">
            Estado operativo y actividad
          </h2>
          <p className="text-xs text-slate-500">
            Ámbito asignado: {etiquetasAmbito.join(' · ')} · {hoy}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {ambito.verVentanilla && sedesPermitidas.length > 1 ? (
            <label className="flex items-center gap-1.5 text-xs text-slate-600">
              <span>Sede:</span>
              <select
                value={sedeActivaId}
                onChange={(e) => setSedeSelId(e.target.value)}
                className="border border-mtps-line bg-white px-2 py-1 text-xs font-medium text-mtps-navy"
              >
                {sedesPermitidas.map((s) => (
                  <option key={s.sedeId} value={s.sedeId}>
                    {s.nombre}
                  </option>
                ))}
              </select>
            </label>
          ) : null}

          {!loadingStatus ? (
            <span
              className={`inline-flex items-center gap-1.5 border px-2.5 py-1 text-xs font-semibold ${
                systemStatus.enabled
                  ? 'border-amber-300 bg-amber-50 text-amber-950'
                  : 'border-emerald-200 bg-emerald-50 text-emerald-900'
              }`}
            >
              {systemStatus.enabled ? 'Mantenimiento activo' : 'Sistema operativo'}
            </span>
          ) : null}
        </div>
      </div>

      {/* Tira de indicadores principales */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="border border-mtps-line bg-white p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            Estado del sistema
          </p>
          <p className="mt-1 font-display text-xl font-bold text-mtps-navy">
            {loadingStatus
              ? 'Verificando…'
              : systemStatus.enabled
                ? 'Mantenimiento'
                : 'Operativo'}
          </p>
          <p className="mt-1 truncate text-xs text-slate-500">
            {systemStatus.enabled
              ? systemStatus.mensaje || 'Acceso limitado por mantenimiento'
              : `Ficha personal obligatoria: ${fichaConfig.enabled ? 'Activa' : 'Opcional'}`}
          </p>
        </div>

        <div className="border border-mtps-line bg-white p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            Tareas pendientes
          </p>
          <p
            className={`mt-1 font-display text-2xl font-bold tabular-nums ${
              totalTareasPendientes > 0 ? 'text-amber-900' : 'text-mtps-navy'
            }`}
          >
            {totalTareasPendientes}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {pendientesAck.length > 0
              ? `${pendientesAck.length} acuse(s) obligatorio(s) · ${noVistas} sin leer`
              : `${noVistas} alerta(s) sin leer`}
          </p>
        </div>

        <div className="border border-mtps-line bg-white p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            Actividad de hoy
          </p>
          <p className="mt-1 font-display text-2xl font-bold tabular-nums text-mtps-navy">
            {ambito.verCallCenter || ambito.verVentanilla
              ? actividadHoyTotal
              : alertas.length}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {ambito.verCallCenter && ambito.verVentanilla
              ? `CC ${gestionesScopeCc.total} gestiones${metaKpiCc ? ` (KPI: ${metaKpiCc.metaPorAgenteDia}/día)` : ''} · Ventanilla ${resumenPresencial.totales.finalizados} fin.`
              : ambito.verCallCenter
                ? `${gestionesScopeCc.total} gestiones hoy${metaKpiCc ? ` · KPI exigido: ${metaKpiCc.metaPorAgenteDia}/día por colaborador` : ''}`
                : ambito.verVentanilla
                  ? `${resumenPresencial.totales.finalizados} de ${resumenPresencial.totales.emitidos} turnos en tus colas`
                  : `${alertas.length} aviso(s) vigente(s) del sistema`}
          </p>
        </div>

        <div className="border border-mtps-line bg-white p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            En curso ahora
          </p>
          <p className="mt-1 font-display text-2xl font-bold tabular-nums text-mtps-navy">
            {ambito.verCallCenter || ambito.verVentanilla
              ? enCursoAhoraTotal
              : noVistas}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {ambito.verCallCenter && ambito.verVentanilla
              ? `CC ${llamadasScopeCc.length} llam. / ${pausasScopeCc.length} pausas · ${resumenPresencial.totales.enEspera} en espera`
              : ambito.verCallCenter
                ? `${llamadasScopeCc.length} llamada(s) · ${pausasScopeCc.length} pausa/calif.`
                : ambito.verVentanilla
                  ? `${resumenPresencial.totales.enEspera} ciudadano(s) en espera`
                  : 'Notificaciones pendientes de revisar'}
          </p>
        </div>
      </div>

      {/* Desglose por ámbito presencial (Ventanilla ATUS + Ventanilla según Cola) */}
      {ambito.verVentanilla && sedeActivaId ? (
        <div className="grid gap-4 lg:grid-cols-2">
          {ambito.verAtus && resumenPresencial.filasAtus.length > 0 ? (
            <div className="border border-mtps-line bg-white">
              <div className="flex items-center justify-between gap-2 border-b border-mtps-line bg-mtps-paper px-4 py-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-mtps-navy">
                  Ventanilla ATUS · {sedeNombreActiva}
                </h3>
                <Link
                  to="/ventanilla"
                  className="text-[11px] font-semibold text-mtps-navy underline"
                >
                  Abrir Ventanilla
                </Link>
              </div>
              <div className="divide-y divide-mtps-line/60">
                {resumenPresencial.filasAtus.map((f) => (
                  <div
                    key={f.colaId}
                    className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-xs"
                  >
                    <div>
                      <p className="font-semibold text-mtps-navy">{f.nombre}</p>
                      <p className="text-[11px] text-slate-500">
                        Emitidos: {f.emitidos} · Finalizados: {f.finalizados}
                      </p>
                    </div>
                    <span className="border border-indigo-300 bg-indigo-50 px-2.5 py-1 font-mono text-xs font-bold tabular-nums text-indigo-950">
                      {f.enEspera} en espera
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          <div
            className={`border border-mtps-line bg-white ${
              !ambito.verAtus || resumenPresencial.filasAtus.length === 0
                ? 'lg:col-span-2'
                : ''
            }`}
          >
            <div className="flex items-center justify-between gap-2 border-b border-mtps-line bg-mtps-paper px-4 py-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-mtps-navy">
                Ventanilla según alcance ({ambito.etiquetaPresencial}) · {sedeNombreActiva}
              </h3>
              <Link
                to={auth.canAccess('VENTANILLA') ? '/ventanilla' : '/supervision'}
                className="text-[11px] font-semibold text-mtps-navy underline"
              >
                Ir a operación
              </Link>
            </div>
            {resumenPresencial.filasVentanilla.length === 0 ? (
              <p className="px-4 py-3 text-xs text-slate-500">
                No hay colas presenciales adicionales asignadas en tu alcance para esta sede.
              </p>
            ) : (
              <div className="grid gap-2 p-3 sm:grid-cols-2 lg:grid-cols-3">
                {resumenPresencial.filasVentanilla.map((f) => (
                  <div
                    key={f.colaId}
                    className="border border-mtps-line bg-mtps-mist/20 px-3 py-2 text-xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="font-semibold text-mtps-navy">{f.nombre}</p>
                      <span
                        className={`shrink-0 px-1.5 py-0.5 font-mono text-[11px] font-bold tabular-nums ${
                          f.enEspera > 0
                            ? 'bg-amber-100 text-amber-950'
                            : 'bg-white text-slate-600'
                        }`}
                      >
                        {f.enEspera} esp.
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-slate-500 tabular-nums">
                      Emitidos: {f.emitidos} · Atendidos: {f.finalizados}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : null}

      {/* Paneles de detalle: Tareas pendientes vs Actividad reciente */}
      <div className="grid gap-4 lg:grid-cols-2">
        {/* Tareas pendientes */}
        <div className="flex flex-col border border-mtps-line bg-white">
          <div className="flex items-center justify-between gap-2 border-b border-mtps-line bg-mtps-paper px-4 py-2.5">
            <h3 className="text-xs font-bold uppercase tracking-wider text-mtps-navy">
              Tareas pendientes
            </h3>
            {noVistas > 0 ? (
              <button
                type="button"
                onClick={markAllVistas}
                className="text-[11px] font-semibold text-mtps-navy underline hover:text-mtps-navy-mid"
              >
                Marcar avisos como vistos
              </button>
            ) : null}
          </div>

          <div className="flex-1 divide-y divide-mtps-line/60">
            {systemStatus.enabled ? (
              <div className="flex flex-wrap items-center justify-between gap-2 bg-amber-50/70 px-4 py-3 text-xs text-amber-950">
                <div>
                  <p className="font-semibold">Modo mantenimiento activo</p>
                  <p className="text-[11px] opacity-90">
                    {systemStatus.mensaje || 'Revisar estado operativo antes de habilitar turnos.'}
                  </p>
                </div>
                {auth.canAccess('MANTENIMIENTO') ? (
                  <Link
                    to="/mantenimiento"
                    className="border border-amber-700 bg-white px-2.5 py-1 text-[11px] font-semibold text-amber-950 hover:bg-amber-100"
                  >
                    Administrar
                  </Link>
                ) : null}
              </div>
            ) : null}

            {pendientesAck.map((a) => (
              <div
                key={`ack-${a.id}`}
                className="flex flex-wrap items-center justify-between gap-2 bg-amber-50/50 px-4 py-3 text-xs"
              >
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-amber-950">
                    Acuse obligatorio · {a.titulo}
                  </p>
                  <p className="mt-0.5 truncate text-slate-600">{a.mensaje}</p>
                </div>
                <button
                  type="button"
                  onClick={() => solicitarConfirmacion(a.id)}
                  className="shrink-0 bg-mtps-navy px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-mtps-navy-mid"
                >
                  Confirmar lectura
                </button>
              </div>
            ))}

            {necesitaFichaAlerta.map((a) => (
              <div
                key={`ficha-${a.id}`}
                className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-xs"
              >
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-mtps-navy">{a.titulo}</p>
                  <p className="mt-0.5 text-slate-600">{a.mensaje}</p>
                </div>
                <button
                  type="button"
                  onClick={() => markVista(a.id)}
                  className="shrink-0 border border-mtps-line px-2 py-1 text-[11px] font-medium text-mtps-navy hover:bg-mtps-mist"
                >
                  Entendido
                </button>
              </div>
            ))}

            {ambito.verBuzonesCc && pendientesBuzon > 0 ? (
              <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-xs">
                <div>
                  <p className="font-semibold text-mtps-navy">
                    Buzón de correos institucionales ({pendientesBuzon} pendientes)
                  </p>
                  <p className="mt-0.5 text-slate-600">
                    Asesoría laboral: {buzonDia?.pendientes.asesoria || 0} · Sugerencias y
                    quejas: {buzonDia?.pendientes.buzon || 0}
                  </p>
                </div>
                <Link
                  to="/callcenter"
                  className="shrink-0 border border-mtps-navy px-2.5 py-1 text-[11px] font-semibold text-mtps-navy hover:bg-mtps-mist"
                >
                  Ir a Call Center
                </Link>
              </div>
            ) : null}

            {ambito.verVentanilla && resumenPresencial.totales.pendientes > 0 ? (
              <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-xs">
                <div>
                  <p className="font-semibold text-mtps-navy">
                    Turnos por atender en tus colas ({resumenPresencial.totales.pendientes})
                  </p>
                  <p className="mt-0.5 text-slate-600">
                    En espera: {resumenPresencial.totales.enEspera} · Finalizados:{' '}
                    {resumenPresencial.totales.finalizados}
                  </p>
                </div>
                <Link
                  to={auth.canAccess('VENTANILLA') ? '/ventanilla' : '/supervision'}
                  className="shrink-0 border border-mtps-navy px-2.5 py-1 text-[11px] font-semibold text-mtps-navy hover:bg-mtps-mist"
                >
                  Ver atención
                </Link>
              </div>
            ) : null}

            {!systemStatus.enabled &&
            pendientesAck.length === 0 &&
            necesitaFichaAlerta.length === 0 &&
            pendientesBuzon === 0 &&
            (!ambito.verVentanilla || resumenPresencial.totales.pendientes === 0) ? (
              <div className="px-4 py-6 text-xs text-slate-500">
                Sin tareas críticas pendientes en este momento.
                {noVistas > 0
                  ? ` Tiene ${noVistas} aviso(s) informativo(s) pendiente(s) de lectura.`
                  : ' Todo al día.'}
              </div>
            ) : null}
          </div>
        </div>

        {/* Actividad reciente */}
        <div className="flex flex-col border border-mtps-line bg-white">
          <div className="flex items-center justify-between gap-2 border-b border-mtps-line bg-mtps-paper px-4 py-2.5">
            <h3 className="text-xs font-bold uppercase tracking-wider text-mtps-navy">
              Actividad reciente
            </h3>
            {(ambito.verEquipoCcCompleto || ambito.esSupervisorSede) &&
            auth.canAccess('SUPERVISION') ? (
              <Link
                to="/supervision"
                className="text-[11px] font-semibold text-mtps-navy underline hover:text-mtps-navy-mid"
              >
                Abrir supervisión
              </Link>
            ) : null}
          </div>

          <div className="flex-1 divide-y divide-mtps-line/60">
            {resumenActividad.length === 0 ? (
              <div className="px-4 py-6 text-xs text-slate-500">
                Sin eventos recientes registrados en esta jornada.
              </div>
            ) : (
              resumenActividad.map((item) => (
                <div
                  key={item.id}
                  className="flex items-start justify-between gap-3 px-4 py-2.5 text-xs"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-semibold text-mtps-navy">{item.titulo}</span>
                      <span
                        className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${item.badgeClass}`}
                      >
                        {item.badge}
                      </span>
                    </div>
                    <p className="mt-0.5 truncate text-slate-600">{item.detalle}</p>
                  </div>
                  <span className="shrink-0 font-mono text-[11px] tabular-nums text-slate-500">
                    {item.hora}
                  </span>
                </div>
              ))
            )}

            {ambito.verCallCenter && gestionesScopeCc.filas.length > 0 ? (
              <div className="bg-mtps-mist/25 px-4 py-3">
                <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-mtps-navy/75">
                    {ambito.verEquipoCcCompleto
                      ? `Gestiones CC del día (${gestionesScopeCc.total})`
                      : `Mis gestiones CC hoy (${gestionesScopeCc.total})`}
                  </p>
                  {metaKpiCc ? (
                    <span className="text-[10px] font-bold uppercase tracking-wide text-mtps-navy tabular-nums">
                      KPI exigido: {metaKpiCc.metaPorAgenteDia}/día
                    </span>
                  ) : null}
                </div>
                <div className="grid gap-1 sm:grid-cols-2">
                  {gestionesScopeCc.filas.map((ag) => (
                    <div
                      key={ag.email}
                      className="flex items-center justify-between border border-mtps-line bg-white px-2.5 py-1.5 text-xs"
                    >
                      <span className="truncate font-medium text-mtps-navy" title={nombreColaborador({ email: ag.email, nombreGuardado: ag.nombre })}>{nombreColaborador({ email: ag.email, nombreGuardado: ag.nombre })}</span>
                      <span className="ml-2 font-mono font-bold tabular-nums text-mtps-navy">
                        {ag.count}
                        {metaKpiCc ? (
                          <span className="ml-1 text-[10px] font-normal text-slate-500">
                            /{metaKpiCc.metaPorAgenteDia}
                          </span>
                        ) : null}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </section>
  )
}
