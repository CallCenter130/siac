import { RespaldoSheetsPanel } from '@/modules/mantenimiento/components/RespaldoSheetsPanel'
import { useDirectorioNombresColaboradores } from '@/core/colaboradores/useDirectorioNombresColaboradores'
import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  useAuth,
  filtrarSedesPorAlcance,
  mensajeSinSedesAlcance,
  canAccessTableroCc,
  hasAnyRole,
} from '@/core'
import { MaintenanceGate } from '@/modules/shared-ui'
import { PanelTableroHibridoCc } from '@/modules/callcenter'
import { useDesempenoSnapshotSchedulerCc } from '@/modules/callcenter/hooks/useDesempenoSnapshotSchedulerCc'
import {
  SIAC_OPERATIVO_DEFAULTS,
  loadSiacOperativo,
} from '@/modules/mantenimiento/api/siacOperativo'
import { PanelAgentesActivosCc } from '../components/PanelAgentesActivosCc'
import { PanelProductividadCc } from '../components/PanelProductividadCc'
import { PanelInformeSemanalCc } from '../components/PanelInformeSemanalCc'
import { PanelInformeEstadisticoCc } from '../components/PanelInformeEstadisticoCc'
import { PanelSolicitudInspeccionCc } from '../components/PanelSolicitudInspeccionCc'
import { PanelConsultaGestionesCc } from '../components/PanelConsultaGestionesCc'
import { PanelLlamadasSinFormularioSupCc } from '../components/PanelLlamadasSinFormularioSupCc'
import { PanelEficienciaSupCc } from '../components/PanelEficienciaSupCc'
import { BannerPendientesSupCc, PanelPendientesSupCc } from '../components/PanelPendientesSupCc'
import { usePendientesSupervisorCc } from '../hooks/usePendientesSupervisorCc'
import { PanelKpiSemanalCc } from '../components/PanelKpiSemanalCc'
import { PanelAtencionUsuario } from '../components/PanelAtencionUsuario'
import { PanelMonitoreoCc } from '../components/PanelMonitoreoCc'
import { PanelRevisionQuejasCc } from '../components/PanelRevisionQuejasCc'
import { PanelResumenCalidadCc } from '../components/PanelResumenCalidadCc'
import { PanelCoachingCc } from '../components/PanelCoachingCc'
import { PanelPisoSupervisorCc } from '../components/PanelPisoSupervisorCc'
import { PanelIncidentesCc } from '../components/PanelIncidentesCc'
import { PanelPipCc } from '../components/PanelPipCc'
import { PanelEvalSupervisorCc } from '../components/PanelEvalSupervisorCc'
import { PanelCumplimientoCc } from '../components/PanelCumplimientoCc'
import { PanelReportePausasCc } from '../components/PanelReportePausasCc'
import { PanelGestionSupervisionCc } from '../components/PanelGestionSupervisionCc'
import { AyudaPestanaSupCc } from '../components/AyudaPestanaSupCc'
import { ID_MANUAL_SUPERVISOR_CC } from '../lib/ayudaSupervisionCc'
import { manualsHref } from '@/modules/mantenimiento/lib/manualesCatalog'
import { PanelAdminPausas } from '@/modules/pausas/components/PanelAdminPausas'
import { areasVisiblesPausas } from '@/modules/pausas/lib/configPausas'
import {
  imponerPausaPresencial,
  reactivarAgentePresencial,
} from '@/modules/pausas/api/pausasPresencial'
import { areaPausaPresencial } from '@/modules/pausas/lib/pausasPresencial'
import {
  useDireccionesSede,
  useSedesActivas,
  useSeleccionRecordada,
} from '@/modules/presencial/hooks/useCatalogoPresencial'
import { useColasState, useFechaOperativa } from '@/modules/presencial/hooks/useColaState'
import {
  formatDuracionMs,
  promedioMs,
  tiemposEnVivo,
} from '@/modules/presencial/lib/tiemposTurno'
import { pdfProductividadVentanilla } from '@/modules/presencial/lib/pdfInformes'
import type { AgentPresence, ColaState, MetricsDaily, Turno, TurnoEstado } from '@/types/turnos'
import { subscribeMetricsDaily } from '../api/metrics'
import {
  asignarPuestoAgente,
  estaEnLinea,
  liberarPuestoAgente,
  setDisponibilidadAgente,
  subscribeAssignmentsSede,
  subscribePresenceSede,
} from '../api/presence'
import { fetchTurnosDelDia, finalizarAtencion } from '@/modules/presencial/api/turnos'
import { ProductividadPanel } from '../components/ProductividadPanel'
import {
  DEMANDA_UMBRAL_AWT_MS,
  DEMANDA_UMBRAL_ESPERA,
  evaluarDemandaCola,
  resumenDemandaAlta,
} from '../lib/demandaAlta'

type AreaId = 'toma-turno' | 'call-center'
type TabTt = 'dashboard' | 'agentes' | 'productividad' | 'atencion-usuario' | 'admin-pausas'
type TabCc =
  | 'pendientes'
  | 'eficiencia-sup'
  | 'tablero'
  | 'agentes'
  | 'pausas'
  | 'admin-pausas'
  | 'productividad'
  | 'informe-semanal'
  | 'informe-da'
  | 'solicitud-inspeccion'
  | 'consulta-gestiones'
  | 'llamadas-sin-formulario'
  | 'kpi'
  | 'monitoreo'
  | 'quejas-revision'
  | 'calidad-resumen'
  | 'coaching'
  | 'piso'
  | 'incidentes'
  | 'pip'
  | 'eva-sup'
  | 'cumplimiento'
  | 'gestion-sup'
  | 'respaldos-sheets'

const TABS_TOMA_TURNO: { id: TabTt; label: string }[] = [
  { id: 'dashboard', label: 'Dashboard' },
  { id: 'agentes', label: 'Agentes activos' },
  { id: 'productividad', label: 'Productividad' },
  { id: 'atencion-usuario', label: 'Atención al Usuario' },
  { id: 'admin-pausas', label: 'Admin. de pausas' },
]

const TABS_CALL_CENTER_BASE: { id: TabCc; label: string }[] = [
  { id: 'pendientes', label: 'Pendientes' },
  { id: 'agentes', label: 'Agente activo' },
  { id: 'pausas', label: 'Reporte de pausas' },
  { id: 'admin-pausas', label: 'Admin. de pausas' },
  { id: 'productividad', label: 'Productividad' },
  { id: 'informe-semanal', label: 'Informe Semanal' },
  { id: 'informe-da', label: 'Informe estadístico DA' },
  { id: 'solicitud-inspeccion', label: 'Solicitudes de inspección' },
  { id: 'consulta-gestiones', label: 'Consulta de gestiones' },
  { id: 'llamadas-sin-formulario', label: 'Llamadas sin formulario' },
  { id: 'kpi', label: 'KPI semanal' },
  { id: 'monitoreo', label: 'QA / Monitoreo' },
  { id: 'quejas-revision', label: 'Quejas (revisión)' },
  { id: 'calidad-resumen', label: 'Calidad (resumen)' },
  { id: 'coaching', label: 'Coaching' },
  { id: 'cumplimiento', label: 'Cumplimiento' },
  { id: 'pip', label: 'PIP' },
  { id: 'piso', label: 'Piso' },
  { id: 'incidentes', label: 'Incidentes' },
  { id: 'eficiencia-sup', label: 'Eficiencia supervisores' },
  { id: 'eva-sup', label: 'Eval. supervisor' },
  { id: 'gestion-sup', label: 'Gestión de supervisión' },
  { id: 'tablero', label: 'Tablero' },
  { id: 'respaldos-sheets', label: 'Respaldos Sheets' },
]

function mensajePermiso(err: Error): string {
  const m = err.message || ''
  if (/permission|insufficient|Missing/i.test(m)) {
    return 'Firestore rechazó la lectura. Desplegá las reglas actuales (workflow «Deploy SIAC — Firestore rules/indexes») e iniciá sesión de nuevo.'
  }
  return m
}

/** Reloj local 1 s — solo UI; no escribe a Firestore. */
function useTickMs(activo: boolean): number {
  const [ahora, setAhora] = useState(() => Date.now())
  useEffect(() => {
    if (!activo) return
    const id = window.setInterval(() => setAhora(Date.now()), 1000)
    return () => window.clearInterval(id)
  }, [activo])
  return ahora
}

function filaEnVivo(estados: ColaState[], nombreCola: (id: string) => string, ahoraMs: number) {
  return estados
    .filter((e) => e.llamando)
    .map((e) => {
      const L = e.llamando!
      const t = tiemposEnVivo(
        {
          llamadoAt: L.primerLlamadoAt || L.ts,
          inicioAtencionAt: L.inicioAtencionAt,
        },
        ahoraMs,
        L.atendiendo === true
      )
      return {
        colaId: e.colaId,
        colaNombre: nombreCola(e.colaId),
        codigo: L.codigo,
        puesto: L.puestoEtiqueta || '—',
        agente: L.agenteEmail || L.agenteUid || '—',
        fase: L.atendiendo ? 'Atendiendo' : 'Llamado',
        esperaMs: t.esperaTrasLlamadoMs,
        atencionMs: t.atencionMs,
        turnoId: L.turnoId,
      }
    })
    .sort((a, b) => a.colaNombre.localeCompare(b.colaNombre, 'es'))
}

export function SupervisionPage() {
  const auth = useAuth()
  const roles = auth.profile?.roles
  const puedeTomaTurno = hasAnyRole(roles, [
    'ROOT',
    'ADMIN',
    'ADMIN_SEDE',
    'SUPERVISOR',
  ])
  const puedeCallCenter = canAccessTableroCc(roles)
  const puedeEvalSupervisor = hasAnyRole(roles, ['ROOT', 'ADMIN', 'JEFE_CC'])

  const areas = useMemo(() => {
    const list: { id: AreaId; label: string }[] = []
    if (puedeTomaTurno) list.push({ id: 'toma-turno', label: 'Toma Turno' })
    if (puedeCallCenter) list.push({ id: 'call-center', label: 'Call Center' })
    return list
  }, [puedeTomaTurno, puedeCallCenter])

  const veAdminPausasCc = areasVisiblesPausas(roles).includes('CC')
  const veAdminPausasTt = areasVisiblesPausas(roles).some((a) => a !== 'CC')
  const tabsCallCenter = useMemo(
    () =>
      TABS_CALL_CENTER_BASE.filter(
        (t) =>
          (t.id !== 'eva-sup' || puedeEvalSupervisor) &&
          (t.id !== 'eficiencia-sup' || puedeEvalSupervisor) &&
          (t.id !== 'calidad-resumen' || puedeEvalSupervisor) &&
          (t.id !== 'admin-pausas' || veAdminPausasCc) &&
          (t.id !== 'respaldos-sheets' || puedeEvalSupervisor)
      ),
    [puedeEvalSupervisor, veAdminPausasCc],
  )
  const tabsTomaTurno = useMemo(
    () => TABS_TOMA_TURNO.filter((t) => t.id !== 'admin-pausas' || veAdminPausasTt),
    [veAdminPausasTt]
  )

  const [area, setArea] = useSeleccionRecordada(
    'supervision.area',
    puedeCallCenter && !puedeTomaTurno ? 'call-center' : 'toma-turno'
  )
  const [tabTt, setTabTt] = useSeleccionRecordada('supervision.tabTt', 'dashboard')
  const [tabCc, setTabCc] = useSeleccionRecordada('supervision.tabCc', 'pendientes')
  const [sedeId, setSedeId] = useSeleccionRecordada(
    'supervision.sede',
    auth.profile?.sedeIds?.[0] || ''
  )
  const [searchParams, setSearchParams] = useSearchParams()

  useEffect(() => {
    const areaParam = searchParams.get('area')
    const tabParam = searchParams.get('tab')
    if (!areaParam && !tabParam) return
    if (areaParam === 'call-center' || areaParam === 'toma-turno') {
      setArea(areaParam)
    }
    if (tabParam) {
      if (
        (areaParam === 'toma-turno' || (!areaParam && !puedeCallCenter)) &&
        TABS_TOMA_TURNO.some((x) => x.id === tabParam)
      ) {
        setTabTt(tabParam)
      } else if (TABS_CALL_CENTER_BASE.some((x) => x.id === tabParam)) {
        setTabCc(tabParam)
      }
    }
    const next = new URLSearchParams(searchParams)
    next.delete('area')
    next.delete('tab')
    setSearchParams(next, { replace: true })
  }, [searchParams, setArea, setTabCc, setTabTt, setSearchParams, puedeCallCenter])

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

  useEffect(() => {
    if (!areas.length) return
    if (!areas.some((a) => a.id === area)) {
      setArea(areas[0].id)
    }
  }, [areas, area, setArea])

  const areaActiva: AreaId = (
    areas.find((a) => a.id === area)?.id ||
    areas[0]?.id ||
    'toma-turno'
  ) as AreaId
  const esCallCenter = areaActiva === 'call-center'
  const subTabs = esCallCenter ? tabsCallCenter : tabsTomaTurno
  const subTab = esCallCenter ? (tabCc as TabCc) : (tabTt as TabTt)

  const setSubTab = (id: string) => {
    if (esCallCenter) setTabCc(id)
    else setTabTt(id)
  }

  useEffect(() => {
    if (esCallCenter && (tabCc === 'eva-sup' || tabCc === 'eficiencia-sup' || tabCc === 'calidad-resumen') && !puedeEvalSupervisor) {
      setTabCc(tabsCallCenter[0]?.id || 'agentes')
      return
    }
    if (!subTabs.some((t) => t.id === subTab)) {
      setSubTab(subTabs[0].id)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- sync when area or visible tabs change
  }, [areaActiva, tabsCallCenter, puedeEvalSupervisor, tabCc])

  const puedeCapturarSnapshots =
    esCallCenter &&
    puedeCallCenter &&
    hasAnyRole(roles, ['ROOT', 'ADMIN', 'JEFE_CC', 'SUPERVISOR_CC'])
  const [urlDesempenoLan, setUrlDesempenoLan] = useState(
    SIAC_OPERATIVO_DEFAULTS.tableroDesempenoUrl
  )
  const [cfgDesempenoCargada, setCfgDesempenoCargada] = useState(false)

  useEffect(() => {
    if (!puedeCapturarSnapshots) return
    let cancelled = false
    void loadSiacOperativo()
      .then((cfg) => {
        if (!cancelled) setUrlDesempenoLan(cfg.tableroDesempenoUrl)
      })
      .catch(() => undefined)
      .finally(() => {
        if (!cancelled) setCfgDesempenoCargada(true)
      })
    return () => {
      cancelled = true
    }
  }, [puedeCapturarSnapshots])

  const yoEmail = (auth.user?.email || auth.profile?.email || '').trim().toLowerCase()
  const snapshotScheduler = useDesempenoSnapshotSchedulerCc({
    enabled: puedeCapturarSnapshots && cfgDesempenoCargada,
    urlDesempeno: urlDesempenoLan,
    capturadoPor: yoEmail,
  })

  // Pendientes del supervisor (solo supervisor CC y superiores; el colaborador no llega aquí).
  const cortesHechos = useMemo(
    () => snapshotScheduler.hoySnaps.map((x) => String(x.slot)),
    [snapshotScheduler.hoySnaps]
  )
  const pendientes = usePendientesSupervisorCc({
    enabled: esCallCenter && puedeCallCenter,
    email: yoEmail,
    esSupervisorOperativo: hasAnyRole(roles, ['SUPERVISOR_CC', 'JEFE_CC']),
    esJefatura: hasAnyRole(roles, ['ROOT', 'ADMIN', 'JEFE_CC']),
    cortesHechos,
  })
  const esJefaturaCc = hasAnyRole(roles, ['ROOT', 'ADMIN', 'JEFE_CC'])
  const [focoEficiencia, setFocoEficiencia] = useState<{ supervisorEmail: string; desde: string; hasta: string; n: number } | null>(null)
  const verEficienciaSupervisor = (supervisorEmail: string, desde: string, hasta: string) => {
    setFocoEficiencia((prev) => ({ supervisorEmail, desde, hasta, n: (prev?.n ?? 0) + 1 }))
    setTabCc('eficiencia-sup')
  }
  const totalAlertasJefe = pendientes.alertasJefatura?.total ?? 0
  const badgePendientes = pendientes.resumen.accionables + totalAlertasJefe
  const [consultaInicial, setConsultaInicial] = useState<{ texto: string; n: number } | null>(null)
  const abrirColaboradorEnConsulta = (texto: string) => {
    setConsultaInicial((prev) => ({ texto, n: (prev?.n ?? 0) + 1 }))
    setTabCc('consulta-gestiones')
  }

  return (
    <MaintenanceGate bypassRoot>
      <div className="space-y-4">
        <header className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="font-display text-xl font-bold uppercase tracking-wide text-mtps-navy">
              Supervisión SIAC
            </h1>
            <p className="text-sm text-slate-500">
              {esCallCenter
                ? 'Call Center 130 · QA → Coaching → Cumplimiento → PIP · piso e incidentes'
                : 'Toma Turno · en vivo, agentes en línea y productividad por sede'}
            </p>
          </div>
          {esCallCenter && puedeCallCenter ? (
            <Link
              to={manualsHref(ID_MANUAL_SUPERVISOR_CC)}
              className="rounded-lg border border-mtps-navy px-3 py-1.5 text-sm font-semibold text-mtps-navy hover:bg-mtps-mist"
              title="Rutina diaria, semanal y mensual paso a paso, con la ubicación de cada función"
            >
              Manual del supervisor
            </Link>
          ) : null}
          {puedeTomaTurno && !esCallCenter ? (
            <label className="min-w-[16rem] text-sm">
              <span className="siac-field-label">Sede</span>
              <select id="supervisionpage-sedeid" name="supervisionpage-sedeid"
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
          ) : null}
        </header>

        {areas.length > 1 ? (
          <nav className="flex flex-wrap gap-2">
            {areas.map((a) => (
              <button
                key={a.id}
                type="button"
                className={`rounded-lg border px-4 py-2 text-sm font-semibold uppercase tracking-wide ${
                  areaActiva === a.id
                    ? 'border-mtps-navy bg-mtps-navy text-white'
                    : 'border-mtps-line bg-white text-mtps-navy hover:bg-mtps-mist'
                }`}
                onClick={() => setArea(a.id)}
              >
                {a.label}
              </button>
            ))}
          </nav>
        ) : areas.length === 1 ? (
          <p className="text-xs font-semibold uppercase tracking-wide text-mtps-navy/70">
            {areas[0].label}
          </p>
        ) : (
          <p className="rounded border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
            Su perfil no tiene acceso a Supervisión Toma Turno ni Call Center.
          </p>
        )}

        {avisoSinSede && puedeTomaTurno && !esCallCenter ? (
          <p className="rounded border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
            {avisoSinSede}
          </p>
        ) : null}

        {areas.length > 0 ? (
          <nav className="siac-sticky-subnav flex flex-wrap gap-1 border-b border-mtps-line pb-1">
            {subTabs.map((t) => (
              <button
                key={t.id}
                type="button"
                className={`rounded px-3 py-1.5 text-sm font-medium ${
                  subTab === t.id
                    ? 'bg-mtps-navy text-white'
                    : 'text-mtps-navy hover:bg-mtps-mist'
                }`}
                onClick={() => setSubTab(t.id)}
              >
                {t.label}
                {t.id === 'pendientes' && badgePendientes > 0 ? (
                  <span
                    className={`ml-1.5 inline-block min-w-[1.25rem] rounded-full px-1.5 text-center text-xs font-bold text-white ${
                      pendientes.resumen.vencidas > 0 || totalAlertasJefe > 0 ? 'bg-red-600' : 'bg-amber-500'
                    }`}
                    title={`${pendientes.resumen.vencidas} vencida(s), ${pendientes.resumen.proximas} próxima(s)`}
                  >
                    {badgePendientes}
                  </span>
                ) : null}
              </button>
            ))}
          </nav>
        ) : null}

        {esCallCenter && puedeCallCenter && subTab !== 'pendientes' ? (
          <BannerPendientesSupCc estado={pendientes} onVer={() => setTabCc('pendientes')} />
        ) : null}

        {esCallCenter && puedeCallCenter ? <AyudaPestanaSupCc tab={subTab} /> : null}

        {esCallCenter && puedeCallCenter ? (
          subTab === 'pendientes' ? (
            <PanelPendientesSupCc
              estado={pendientes}
              onIrPestana={(p) => {
                if (p !== 'pendientes') setTabCc(p)
              }}
              onAbrirColaborador={abrirColaboradorEnConsulta}
              onVerEficiencia={esJefaturaCc ? verEficienciaSupervisor : undefined}
            />
          ) : subTab === 'respaldos-sheets' && puedeEvalSupervisor ? (
            <RespaldoSheetsPanel
              puedeEditar
              actorEmail={auth.profile?.email || auth.user?.email || undefined}
              actorUid={auth.user?.uid || undefined}
            />
          ) : subTab === 'agentes' ? (
            <PanelAgentesActivosCc />
          ) : subTab === 'pausas' ? (
            <PanelReportePausasCc />
          ) : subTab === 'admin-pausas' && veAdminPausasCc ? (
            <PanelAdminPausas areas={['CC']} />
          ) : subTab === 'informe-semanal' ? (
            <PanelInformeSemanalCc />
          ) : subTab === 'informe-da' ? (
            <PanelInformeEstadisticoCc />
          ) : subTab === 'solicitud-inspeccion' ? (
            <PanelSolicitudInspeccionCc />
          ) : subTab === 'consulta-gestiones' ? (
            <PanelConsultaGestionesCc consultaInicial={consultaInicial} />
          ) : subTab === 'llamadas-sin-formulario' ? (
            <PanelLlamadasSinFormularioSupCc />
          ) : subTab === 'kpi' ? (
            <PanelKpiSemanalCc />
          ) : subTab === 'monitoreo' ? (
            <PanelMonitoreoCc />
          ) : subTab === 'quejas-revision' ? (
            <PanelRevisionQuejasCc />
          ) : subTab === 'calidad-resumen' && puedeEvalSupervisor ? (
            <PanelResumenCalidadCc />
          ) : subTab === 'coaching' ? (
            <PanelCoachingCc />
          ) : subTab === 'cumplimiento' ? (
            <PanelCumplimientoCc />
          ) : subTab === 'piso' ? (
            <PanelPisoSupervisorCc />
          ) : subTab === 'incidentes' ? (
            <PanelIncidentesCc />
          ) : subTab === 'pip' ? (
            <PanelPipCc />
          ) : subTab === 'gestion-sup' ? (
            <PanelGestionSupervisionCc />
          ) : subTab === 'eficiencia-sup' && puedeEvalSupervisor ? (
            <PanelEficienciaSupCc foco={focoEficiencia} />
          ) : subTab === 'eva-sup' && puedeEvalSupervisor ? (
            <PanelEvalSupervisorCc />
          ) : subTab === 'tablero' ? (
            <PanelTableroHibridoCc snapshotScheduler={snapshotScheduler} />
          ) : (
            <PanelProductividadCc />
          )
        ) : !esCallCenter && puedeTomaTurno ? (
          tabTt === 'admin-pausas' && veAdminPausasTt ? (
            <PanelAdminPausas areas={['VENTANILLA', 'TOMA_TURNO']} />
          ) : !sedeId ? (
            <p className="rounded border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
              Selecciona una sede para ver el dashboard y los agentes activos.
            </p>
          ) : tabTt === 'dashboard' ? (
            <DashboardTab
              sedeId={sedeId}
              sedeNombre={sedesVisibles.find((s) => s.sedeId === sedeId)?.nombre || sedeId}
              lugar={
                sedesVisibles.find((s) => s.sedeId === sedeId)?.departamentoGeo?.trim() ||
                'San Salvador'
              }
              emisorNombre={[auth.profile?.nombres, auth.profile?.apellidos]
                .filter(Boolean)
                .join(' ')
                .trim() || auth.user?.email || '—'}
              emisorDireccionId={auth.profile?.direccionId || auth.profile?.unidadIds?.[0]}
            />
          ) : tabTt === 'atencion-usuario' ? (
            <PanelAtencionUsuario
              sedeId={sedeId}
              sedeNombre={sedesVisibles.find((s) => s.sedeId === sedeId)?.nombre || sedeId}
            />
          ) : tabTt === 'productividad' ? (
            <ProductividadPanel
              sedeId={sedeId}
              sedeNombre={sedesVisibles.find((s) => s.sedeId === sedeId)?.nombre || sedeId}
              lugar={
                sedesVisibles.find((s) => s.sedeId === sedeId)?.departamentoGeo?.trim() ||
                'San Salvador'
              }
              emisorNombre={[auth.profile?.nombres, auth.profile?.apellidos]
                .filter(Boolean)
                .join(' ')
                .trim() || auth.user?.email || '—'}
              emisorDireccionId={auth.profile?.direccionId || auth.profile?.unidadIds?.[0]}
            />
          ) : (
            <AgentesTab
              sedeId={sedeId}
              actorUid={auth.user?.uid || ''}
              actorEmail={auth.user?.email || undefined}
            />
          )
        ) : null}
      </div>
    </MaintenanceGate>
  )
}

function DashboardTab({
  sedeId,
  sedeNombre,
  lugar,
  emisorNombre,
  emisorDireccionId,
}: {
  sedeId: string
  sedeNombre: string
  lugar: string
  emisorNombre: string
  emisorDireccionId?: string
}) {
  const { nombreColaborador } = useDirectorioNombresColaboradores()
  const { colas, direcciones } = useDireccionesSede(sedeId)
  const colaIds = useMemo(() => colas.map((c) => c.colaId), [colas])
  // Emitidos: fuente de verdad = colaState (incluye emisión anónima del kiosco).
  const { estados } = useColasState(sedeId, colaIds)
  const [metrics, setMetrics] = useState<MetricsDaily | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [reencoladosAbiertos, setReencoladosAbiertos] = useState<'cola' | 'agente' | null>(null)
  const [detalleClave, setDetalleClave] = useState<string | null>(null)
  const [pdfBusy, setPdfBusy] = useState(false)
  // Un tablero abierto toda la noche debe pasar al día nuevo sin recargar.
  const fechaHoy = useFechaOperativa()

  const direccionNombre = useMemo(() => {
    if (!emisorDireccionId) {
      return direcciones[0]?.nombre || '—'
    }
    const hit = direcciones.find(
      (d) =>
        d.unidadId === emisorDireccionId ||
        (d.aliasUnidadIds || []).includes(emisorDireccionId)
    )
    return hit?.nombre || direcciones[0]?.nombre || '—'
  }, [direcciones, emisorDireccionId])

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
    const esperaPorCola = new Map(estados.map((e) => [e.colaId, e.espera.length]))
    return Array.from(ids)
      .map((colaId) => {
        const m = metrics?.porCola[colaId]
        const awt = promedioMs(m?.esperaMsSuma, m?.esperaMsN)
        const enEspera = esperaPorCola.get(colaId) || 0
        const alerta = evaluarDemandaCola({
          colaId,
          enEspera,
          awtMs: awt,
          awtMuestras: m?.esperaMsN || 0,
        })
        return {
          colaId,
          emitidos: emitidosPorCola.get(colaId) ?? m?.emitidos ?? 0,
          iniciados: m?.iniciados || 0,
          finalizados: m?.finalizados || 0,
          reencolados: m?.reencolados || 0,
          noPresentados: m?.noPresentados || 0,
          awt,
          ast: promedioMs(m?.atencionMsSuma, m?.atencionMsN),
          esperaMsN: m?.esperaMsN || 0,
          atencionMsN: m?.atencionMsN || 0,
          enEspera,
          demandaAlta: alerta.porEspera || alerta.porAwt,
          alerta,
        }
      })
      .filter(
        (r) =>
          r.emitidos ||
          r.iniciados ||
          r.finalizados ||
          r.reencolados ||
          r.noPresentados ||
          r.enEspera > 0
      )
      .sort((a, b) => nombreCola(a.colaId).localeCompare(nombreCola(b.colaId), 'es'))
  }, [colas, metrics, estados, emitidosPorCola, nombreCola])

  const demanda = useMemo(
    () => resumenDemandaAlta(filasCola.map((r) => r.alerta)),
    [filasCola]
  )

  const filasAgente = useMemo(() => {
    if (!metrics) return []
    return Object.entries(metrics.porAgente)
      .map(([uid, m]) => ({
        uid,
        ...m,
        awt: promedioMs(m.esperaMsSuma, m.esperaMsN),
        ast: promedioMs(m.atencionMsSuma, m.atencionMsN),
        esperaMsN: m.esperaMsN || 0,
        atencionMsN: m.atencionMsN || 0,
      }))
      .sort((a, b) => (a.email || a.uid).localeCompare(b.email || b.uid, 'es'))
  }, [metrics])

  const tickMs = useTickMs(true)
  const enVivo = useMemo(
    () => filaEnVivo(estados, nombreCola, tickMs),
    [estados, nombreCola, tickMs]
  )

  const awtGlobal = useMemo(() => {
    if (!metrics) return null
    let suma = 0
    let n = 0
    for (const m of Object.values(metrics.porCola)) {
      suma += m.esperaMsSuma || 0
      n += m.esperaMsN || 0
    }
    return promedioMs(suma, n)
  }, [metrics])

  const astGlobal = useMemo(() => {
    if (!metrics) return null
    let suma = 0
    let n = 0
    for (const m of Object.values(metrics.porCola)) {
      suma += m.atencionMsSuma || 0
      n += m.atencionMsN || 0
    }
    return promedioMs(suma, n)
  }, [metrics])

  async function generarPdfProductividad() {
    setPdfBusy(true)
    setError(null)
    try {
      const colasConsulta = Array.from(
        new Set([
          ...colaIds,
          ...Object.keys(metrics?.porCola || {}),
        ])
      )
      const listas = await Promise.all(
        colasConsulta.map((colaId) => fetchTurnosDelDia(sedeId, colaId, fechaHoy))
      )

      const atenciones = listas
        .flat()
        .map((t: Turno) => {
          const agente =
            (t.atendidoPorEmail || '').trim() ||
            (t.atendidoPorUid || '').trim() ||
            [...(t.eventos || [])]
              .reverse()
              .find((e) => e.email || e.uid)?.email ||
            [...(t.eventos || [])].reverse().find((e) => e.email || e.uid)?.uid ||
            ''
          const fueLlamado =
            Boolean(t.llamadoAt) ||
            (t.vecesLlamado || 0) > 0 ||
            (t.eventos || []).some((e) =>
              ['LLAMADO', 'INICIADO', 'FINALIZADO', 'NO_PRESENTADO', 'REENCOLADO'].includes(e.tipo)
            )
          if (!agente || !fueLlamado) return null

          let estado: TurnoEstado | 'REENCOLADO' = t.estado
          if (estado === 'ESPERA') {
            const reenc = [...(t.eventos || [])].reverse().find((e) => e.tipo === 'REENCOLADO')
            if (reenc) estado = 'REENCOLADO'
          }

          const ultimoTs =
            t.finAtencionAt ||
            [...(t.eventos || [])].reverse().find((e) => e.ts)?.ts ||
            t.llamadoAt

          return {
            agenteEmail: agente,
            codigo: t.codigo,
            colaNombre: nombreCola(t.colaId),
            estado,
            puestoEtiqueta: t.puestoEtiqueta,
            awtMs: t.esperaTrasLlamadoMs ?? null,
            astMs: t.atencionMs ?? null,
            finAtencionAt: t.finAtencionAt || ultimoTs,
            llamadoAt: t.llamadoAt,
          }
        })
        .filter((row): row is NonNullable<typeof row> => row !== null)

      await pdfProductividadVentanilla({
        fecha: fechaHoy,
        sedeNombre: sedeNombre || sedeId,
        lugar,
        emisor: {
          agenteNombre: emisorNombre,
          sedeNombre: sedeNombre || sedeId,
          direccionNombre,
        },
        filas: filasAgente.map((r) => ({
          agenteEmail: r.email || r.uid,
          llamados: r.llamados,
          finalizados: r.finalizados,
          iniciados: r.iniciados,
          reencolados: r.reencolados,
          noPresentados: r.noPresentados,
          awtMs: r.awt,
          astMs: r.ast,
          awtN: r.esperaMsN,
          astN: r.atencionMsN,
        })),
        atenciones,
      })
    } catch (e) {
      setError(e instanceof Error ? mensajePermiso(e) : 'No se pudo generar el PDF')
    } finally {
      setPdfBusy(false)
    }
  }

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
      {demanda.activas.length > 0 ? (
        <div className="rounded border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-950">
          <p className="font-bold text-amber-900">Demanda alta</p>
          <p className="mt-0.5 text-xs">
            Umbral: ≥{DEMANDA_UMBRAL_ESPERA} en espera o AWT ≥{' '}
            {formatDuracionMs(DEMANDA_UMBRAL_AWT_MS)}. {demanda.activas.length} cola(s) ·{' '}
            {demanda.totalEspera} persona(s) en fila alerta.
          </p>
          <ul className="mt-1 list-inside list-disc text-xs">
            {demanda.activas.map((a) => (
              <li key={a.colaId}>
                <strong>{nombreCola(a.colaId)}</strong>
                {a.porEspera ? ` · espera ${a.enEspera}` : ''}
                {a.porAwt && a.awtMs != null ? ` · AWT ${formatDuracionMs(a.awtMs)}` : ''}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-7">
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
        <KpiTexto label="AWT promedio" value={formatDuracionMs(awtGlobal)} />
        <KpiTexto label="AST promedio" value={formatDuracionMs(astGlobal)} />
      </section>

      <section className="overflow-x-auto rounded border border-mtps-line bg-white">
        <h2 className="border-b border-mtps-line px-3 py-2 text-sm font-bold text-mtps-navy">
          En vivo — llamados / atención
        </h2>
        <p className="border-b border-mtps-line px-3 py-1.5 text-xs text-slate-500">
          Timers calculados en pantalla desde <code>colaState</code> (sin escrituras extra).
        </p>
        <table className="min-w-full text-left text-sm">
          <thead className="bg-mtps-mist/60 text-xs uppercase text-slate-500">
            <tr>
              <th className="px-3 py-2">Cola</th>
              <th className="px-3 py-2">Turno</th>
              <th className="px-3 py-2">Fase</th>
              <th className="px-3 py-2">Puesto</th>
              <th className="px-3 py-2">Agente</th>
              <th className="px-3 py-2">Espera tras llamado</th>
              <th className="px-3 py-2">Atención</th>
            </tr>
          </thead>
          <tbody>
            {enVivo.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-3 py-4 text-slate-500">
                  Ningún turno en anuncio o atención en esta sede.
                </td>
              </tr>
            ) : (
              enVivo.map((r) => (
                <tr key={r.turnoId} className="border-t border-mtps-line/70">
                  <td className="px-3 py-2 font-medium text-mtps-navy">{r.colaNombre}</td>
                  <td className="px-3 py-2 font-mono font-semibold">{r.codigo}</td>
                  <td className="px-3 py-2">
                    <span
                      className={`rounded px-1.5 py-0.5 text-[11px] font-semibold ${
                        r.fase === 'Atendiendo'
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-amber-100 text-amber-900'
                      }`}
                    >
                      {r.fase}
                    </span>
                  </td>
                  <td className="px-3 py-2">{r.puesto}</td>
                  <td className="px-3 py-2 text-xs">{r.agente}</td>
                  <td className="px-3 py-2 font-mono tabular-nums">
                    {formatDuracionMs(r.esperaMs)}
                  </td>
                  <td className="px-3 py-2 font-mono tabular-nums">
                    {formatDuracionMs(r.atencionMs)}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </section>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={pdfBusy}
          className="rounded border border-mtps-line bg-white px-3 py-1.5 text-xs font-semibold text-mtps-navy hover:bg-mtps-mist disabled:opacity-50"
          onClick={() => void generarPdfProductividad()}
        >
          {pdfBusy ? 'Generando PDF…' : 'PDF productividad'}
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
              <th className="px-3 py-2">En espera</th>
              <th className="px-3 py-2">Emitidos</th>
              <th className="px-3 py-2">Iniciados</th>
              <th className="px-3 py-2">Finalizados</th>
              <th className="px-3 py-2">Reencolados</th>
              <th className="px-3 py-2">No presentados</th>
              <th className="px-3 py-2">AWT</th>
              <th className="px-3 py-2">AST</th>
            </tr>
          </thead>
          <tbody>
            {filasCola.length === 0 ? (
              <tr>
                <td colSpan={9} className="px-3 py-4 text-slate-500">
                  Sin actividad registrada hoy en esta sede.
                </td>
              </tr>
            ) : (
              filasCola.map((r) => (
                <tr
                  key={r.colaId}
                  className={`border-t border-mtps-line/70 ${r.demandaAlta ? 'bg-amber-50' : ''}`}
                >
                  <td className="px-3 py-2 font-medium text-mtps-navy">
                    {nombreCola(r.colaId)}
                    {r.demandaAlta ? (
                      <span className="ml-2 rounded bg-amber-200 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-amber-950">
                        Demanda
                      </span>
                    ) : null}
                  </td>
                  <td
                    className={`px-3 py-2 font-mono tabular-nums ${
                      r.alerta.porEspera ? 'font-bold text-amber-900' : ''
                    }`}
                  >
                    {r.enEspera}
                  </td>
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
                  <td
                    className={`px-3 py-2 font-mono text-xs tabular-nums ${
                      r.alerta.porAwt ? 'font-bold text-amber-900' : ''
                    }`}
                  >
                    {formatDuracionMs(r.awt)}
                  </td>
                  <td className="px-3 py-2 font-mono text-xs tabular-nums">
                    {formatDuracionMs(r.ast)}
                  </td>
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
              <th className="px-3 py-2">AWT</th>
              <th className="px-3 py-2">AST</th>
            </tr>
          </thead>
          <tbody>
            {filasAgente.length === 0 ? (
              <tr>
                <td colSpan={8} className="px-3 py-4 text-slate-500">
                  Ningún agente ha operado turnos hoy.
                </td>
              </tr>
            ) : (
              filasAgente.map((r) => (
                <tr key={r.uid} className="border-t border-mtps-line/70">
                  <td className="px-3 py-2 font-medium text-mtps-navy">
                    {r.email ? nombreColaborador({ email: r.email }) : r.uid}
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
                  <td className="px-3 py-2 font-mono text-xs tabular-nums">
                    {formatDuracionMs(r.awt)}
                  </td>
                  <td className="px-3 py-2 font-mono text-xs tabular-nums">
                    {formatDuracionMs(r.ast)}
                  </td>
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

function KpiTexto({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded border border-mtps-line bg-white px-3 py-3">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">{label}</p>
      <p className="mt-1 font-display text-xl font-bold tabular-nums text-mtps-navy">{value}</p>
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
  const { nombreColaborador } = useDirectorioNombresColaboradores()
  const { direcciones, colas } = useDireccionesSede(sedeId)
  const colaIds = useMemo(() => colas.map((c) => c.colaId), [colas])
  const { estados } = useColasState(sedeId, colaIds)
  const tickMs = useTickMs(true)
  const [presencias, setPresencias] = useState<AgentPresence[]>([])
  const [asignaciones, setAsignaciones] = useState<Map<string, { disponibilidad?: string; revision: number }>>(
    () => new Map()
  )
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
    return subscribeAssignmentsSede(
      sedeId,
      (rows) => {
        const map = new Map<string, { disponibilidad?: string; revision: number }>()
        for (const a of rows) {
          map.set(a.uid, { disponibilidad: a.disponibilidad, revision: a.revision })
        }
        setAsignaciones(map)
      },
      () => undefined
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
      .map((p) => {
        const enLinea = estaEnLinea(p)
        const asig = asignaciones.get(p.uid)
        const pausado = asig?.disponibilidad === 'PAUSADO'
        const matchEstado = estados.find((e) => {
          const L = e.llamando
          if (!L) return false
          if (L.agenteUid && L.agenteUid === p.uid) return true
          if (L.agenteEmail && p.email && L.agenteEmail.toLowerCase() === p.email.toLowerCase()) {
            return true
          }
          if (
            L.puestoEtiqueta &&
            p.puestoEtiqueta &&
            L.puestoEtiqueta.trim().toLowerCase() === p.puestoEtiqueta.trim().toLowerCase()
          ) {
            return true
          }
          return false
        })
        const llamando = matchEstado?.llamando
        const tiempos = llamando
          ? tiemposEnVivo(
              {
                llamadoAt: llamando.primerLlamadoAt || llamando.ts,
                inicioAtencionAt: llamando.inicioAtencionAt,
              },
              tickMs,
              llamando.atendiendo === true
            )
          : null
        return {
          ...p,
          online: enLinea,
          pausado,
          turnoId: llamando?.turnoId,
          turnoCodigo: llamando?.codigo,
          fase: llamando ? (llamando.atendiendo ? 'Atendiendo' : 'Llamado') : null,
          esperaMs: tiempos?.esperaTrasLlamadoMs ?? null,
          atencionMs: tiempos?.atencionMs ?? null,
        }
      })
      .sort((a, b) => Number(b.online) - Number(a.online) || a.email.localeCompare(b.email))
  }, [presencias, tick, estados, tickMs, asignaciones])

  const seleccionadoFila = online.find((p) => p.uid === seleccionado) || null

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
        revisionPrev: asignaciones.get(agente.uid)?.revision,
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

  async function setDisponibilidad(disponibilidad: 'ACTIVO' | 'PAUSADO') {
    if (!agente) {
      setMsg('Selecciona un agente')
      return
    }
    setBusy(true)
    setMsg(null)
    try {
      await setDisponibilidadAgente({
        uid: agente.uid,
        sedeId,
        disponibilidad,
        assignedByUid: actorUid,
        assignedByEmail: actorEmail,
        colaId: editCola || agente.colaIds[0] || '',
        puestoEtiqueta: editPuesto || agente.puestoEtiqueta || 'Sin puesto',
        direccionId: editDir || agente.direccionId,
        revisionPrev: asignaciones.get(agente.uid)?.revision,
      })
      // Administrador de pausas: la pausa de Supervisión queda registrada como «impuesta» en el área
      // en la que el agente opera (por modo de su cola; varias colas = Toma Turno). La disponibilidad
      // (agentAssignments) sigue siendo una sola y compartida.
      const colaAgente = editCola || agente.colaIds[0] || ''
      const colaMeta = colas.find((c) => c.colaId === colaAgente)
      const areaPausa = areaPausaPresencial({
        multiCola: agente.colaIds.length > 1,
        modoAtencion: colaMeta ? colaMeta.modoAtencion || '' : null,
      })
      try {
        if (disponibilidad === 'PAUSADO') {
          await imponerPausaPresencial({
            uid: agente.uid,
            email: agente.email,
            area: areaPausa,
            sedeId,
            colaId: colaAgente,
            puestoEtiqueta: editPuesto || agente.puestoEtiqueta || 'Sin puesto',
            supervisorEmail: actorEmail || '',
          })
        } else {
          await reactivarAgentePresencial({
            uid: agente.uid,
            email: agente.email,
            supervisorEmail: actorEmail || '',
          })
        }
      } catch {
        /* Reglas de pausasPresencial aún sin desplegar: la disponibilidad ya quedó aplicada. */
      }
      setMsg(
        disponibilidad === 'PAUSADO'
          ? 'Agente pausado: no podrá llamar siguientes hasta reactivarlo.'
          : 'Agente reactivado: puede recibir usuarios.'
      )
    } catch (err: unknown) {
      setMsg(err instanceof Error ? err.message : 'No se pudo cambiar disponibilidad')
    } finally {
      setBusy(false)
    }
  }

  async function terminarAtencionRemota() {
    if (!seleccionadoFila?.turnoId) {
      setMsg('El agente no tiene turno en atención para cerrar.')
      return
    }
    setBusy(true)
    setMsg(null)
    try {
      await finalizarAtencion(seleccionadoFila.turnoId, {
        uid: actorUid,
        email: actorEmail,
        puestoEtiqueta: seleccionadoFila.puestoEtiqueta,
      })
      setMsg(`Turno ${seleccionadoFila.turnoCodigo || ''} finalizado por supervisión.`)
    } catch (err: unknown) {
      setMsg(err instanceof Error ? err.message : 'No se pudo terminar la atención')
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
    <div className="space-y-4">
      <section className="rounded border border-mtps-line bg-mtps-paper p-3">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-mtps-navy">Asignar ventanilla / control de atención</h2>
          {agente ? (
            <p className="truncate text-xs text-slate-600" title={agente.email}>{nombreColaborador({ email: agente.email })}</p>
          ) : (
            <p className="text-xs text-slate-500">Selecciona un agente en la tabla</p>
          )}
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <label className="min-w-[10rem] flex-1 text-xs">
            <span className="siac-field-label">Dirección</span>
            <select id="supervisionpage-editdir" name="supervisionpage-editdir"
              className="w-full rounded border border-slate-300 bg-white px-2 py-1.5 text-sm"
              value={editDir}
              disabled={!agente}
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
          <label className="min-w-[10rem] flex-1 text-xs">
            <span className="siac-field-label">Cola</span>
            <select id="supervisionpage-editcola" name="supervisionpage-editcola"
              className="w-full rounded border border-slate-300 bg-white px-2 py-1.5 text-sm"
              value={editCola}
              disabled={!agente}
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
          <label className="min-w-[9rem] flex-1 text-xs">
            <span className="siac-field-label">Puesto / ventanilla</span>
            <input id="supervisionpage-editpuesto" name="supervisionpage-editpuesto"
              className="w-full rounded border border-slate-300 bg-white px-2 py-1.5 text-sm"
              value={editPuesto}
              disabled={!agente}
              placeholder="Ventanilla 2"
              maxLength={80}
              onChange={(e) => setEditPuesto(e.target.value)}
            />
          </label>
          <button
            type="button"
            disabled={busy || !agente || !editPuesto.trim()}
            onClick={() => void guardarAsignacion()}
            className="rounded bg-mtps-navy px-3 py-2 text-xs font-semibold text-white disabled:opacity-40"
          >
            Guardar asignación
          </button>
          <button
            type="button"
            disabled={busy || !agente}
            onClick={() => void liberar()}
            className="rounded border border-slate-300 bg-white px-3 py-2 text-xs text-slate-700 hover:bg-slate-50 disabled:opacity-40"
          >
            Liberar
          </button>
        </div>
        <div className="mt-3 flex flex-wrap gap-2 border-t border-mtps-line/70 pt-3">
          <button
            type="button"
            disabled={busy || !agente || !seleccionadoFila?.turnoId}
            title="Cierra el turno en mano si el agente olvidó finalizar"
            onClick={() => void terminarAtencionRemota()}
            className="rounded bg-red-700 px-3 py-2 text-xs font-semibold uppercase tracking-wide text-white disabled:opacity-40"
          >
            Terminar atención
          </button>
          <button
            type="button"
            disabled={busy || !agente}
            title="Reactiva al agente para recibir usuarios"
            onClick={() => void setDisponibilidad('ACTIVO')}
            className="rounded bg-emerald-700 px-3 py-2 text-xs font-semibold uppercase tracking-wide text-white disabled:opacity-40"
          >
            Iniciar atención
          </button>
          <button
            type="button"
            disabled={busy || !agente}
            title="Pausa al agente: no podrá llamar siguientes"
            onClick={() => void setDisponibilidad('PAUSADO')}
            className="rounded bg-amber-600 px-3 py-2 text-xs font-semibold uppercase tracking-wide text-white disabled:opacity-40"
          >
            Pausar atención
          </button>
          {msg ? <p className="w-full text-xs text-mtps-navy">{msg}</p> : null}
        </div>
      </section>

      <section className="overflow-x-auto rounded border border-mtps-line bg-white">
        <h2 className="border-b border-mtps-line px-3 py-2 text-sm font-bold text-mtps-navy">
          Agentes con Ventanilla abierta
        </h2>
        <p className="border-b border-mtps-line px-3 py-1.5 text-xs text-slate-500">
          Estado y tiempos en vivo desde la cola (sin writes por segundo).
        </p>
        <table className="min-w-full text-left text-sm">
          <thead className="bg-mtps-mist/60 text-xs uppercase text-slate-500">
            <tr>
              <th className="px-3 py-2">Estado</th>
              <th className="px-3 py-2">Agente</th>
              <th className="px-3 py-2">Turno</th>
              <th className="px-3 py-2">Fase</th>
              <th className="px-3 py-2">Espera</th>
              <th className="px-3 py-2">Atención</th>
              <th className="px-3 py-2">Cola(s)</th>
              <th className="px-3 py-2">Puesto</th>
              <th className="px-3 py-2">Última señal</th>
            </tr>
          </thead>
          <tbody>
            {online.length === 0 ? (
              <tr>
                <td colSpan={9} className="px-3 py-4 text-slate-500">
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
                        p.pausado
                          ? 'bg-amber-100 text-amber-900'
                          : p.online
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-slate-100 text-slate-500'
                      }`}
                    >
                      {p.pausado ? 'Pausado' : p.online ? 'En línea' : 'Ausente'}
                    </span>
                  </td>
                  <td className="px-3 py-2 font-medium text-mtps-navy">{p.email ? nombreColaborador({ email: p.email }) : p.uid}</td>
                  <td className="px-3 py-2 font-mono font-semibold">{p.turnoCodigo || '—'}</td>
                  <td className="px-3 py-2 text-xs">{p.fase || '—'}</td>
                  <td className="px-3 py-2 font-mono text-xs tabular-nums">
                    {formatDuracionMs(p.esperaMs)}
                  </td>
                  <td className="px-3 py-2 font-mono text-xs tabular-nums">
                    {formatDuracionMs(p.atencionMs)}
                  </td>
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
    </div>
  )
}


