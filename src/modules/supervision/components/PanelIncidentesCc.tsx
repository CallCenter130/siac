/**
 * Incidentes operativos y Comentarios de Supervisión CC — SUP-LOG-004 / SUP-LOG-005 + formulario semanal (?page=comentarios).
 * Alimenta directamente la sección «Comentarios del Informe» del Informe Semanal (ciclo Jueves → Miércoles).
 */
import { formatearNombreRegistroCc, nombreDesdeUsuarioColaborador } from '@/core/colaboradores/nombreColaboradorRegistrado'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useAuth, hasAnyRole } from '@/core'
import { fechaSvHoy } from '@/modules/callcenter/api/llamadasDiaCc'
import { fetchUsers } from '@/modules/mantenimiento/api/usersDevices'
import { mensajePermisoFirestore } from '@/modules/callcenter/api/calidadCcConfig'
import {
  AFECTACIONES_INCIDENTE,
  ALCANCES_INCIDENTE,
  CATEGORIAS_COMENTARIO_CC,
  ESTADOS_INCIDENTE_CC,
  KPIS_AFECTADOS_CC,
  LABEL_SEVERIDAD,
  LABEL_TIPO_INCIDENTE,
  ROLES_SUPERVISION_INC_CC,
  SERVICIOS_INCIDENTE_UI,
  TURNOS_EXTENDIDOS_CC,
  actualizarEstadoIncidenteCc,
  guardarIncidenteCc,
  listarIncidentesCc,
  numeroSemanaIso,
  type AlcanceIncidente,
  type EstadoIncidenteCc,
  type IncidenteCc,
  type SeveridadIncidenteCc,
  type TipoIncidenteCc,
} from '@/modules/callcenter/api/incidentesCc'
import { rangoSemanaJueMieActual } from '@/modules/callcenter/lib/informeSemanalCc'

type AgenteOpt = { email: string; label: string }

export function PanelIncidentesCc() {
  const auth = useAuth()
  const yo = (auth.user?.email || auth.profile?.email || '').trim().toLowerCase()
  const nombreYo =
    [auth.profile?.nombres, auth.profile?.apellidos]
      .filter(Boolean)
      .join(' ')
      .trim() || yo
  const rolSugerido = hasAnyRole(auth.profile?.roles, ['ROOT', 'ADMIN', 'JEFE_CC'])
    ? 'Gerente'
    : 'Supervisor'

  const hoy = fechaSvHoy()
  const rangoSemActual = useMemo(() => rangoSemanaJueMieActual(hoy), [hoy])

  const [fechaInc, setFechaInc] = useState(hoy)
  const [rolUsuario, setRolUsuario] = useState<string>(rolSugerido)
  const [categoriaCodigo, setCategoriaCodigo] = useState<string>('c1')
  const [servicio, setServicio] = useState<TipoIncidenteCc>('TEL')
  const [severidad, setSeveridad] = useState<SeveridadIncidenteCc>(2)
  const [kpiAfectado, setKpiAfectado] = useState<string>('kpi6')
  const [usuariosAf, setUsuariosAf] = useState('0-5')
  const [alcance, setAlcance] = useState<AlcanceIncidente>('agente')
  const [turno, setTurno] = useState<string>('t4')
  const [requiereEscalamiento, setRequiereEscalamiento] = useState<'Si' | 'No'>('No')
  const [escaladoA, setEscaladoA] = useState('')
  const [agentes, setAgentes] = useState<AgenteOpt[]>([])
  const [agentesTodos, setAgentesTodos] = useState(true)
  const [agentesSel, setAgentesSel] = useState<string[]>([])
  const [descripcion, setDescripcion] = useState('')
  const [afectacion, setAfectacion] = useState<string>(AFECTACIONES_INCIDENTE[5])
  const [afectacionOtro, setAfectacionOtro] = useState('')
  const [accion, setAccion] = useState('')
  const [impactoMetricas, setImpactoMetricas] = useState('')
  const [incluirEnInformeSemanal, setIncluirEnInformeSemanal] = useState(true)

  const [desdeLista, setDesdeLista] = useState(rangoSemActual.desde)
  const [hastaLista, setHastaLista] = useState(rangoSemActual.hasta)
  const [lista, setLista] = useState<IncidenteCc[]>([])
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [msg, setMsg] = useState<string | null>(null)

  const semanaCalculada = useMemo(() => numeroSemanaIso(fechaInc), [fechaInc])

  const cargar = useCallback(async () => {
    try {
      const d = desdeLista <= hastaLista ? desdeLista : hastaLista
      const h = desdeLista <= hastaLista ? hastaLista : desdeLista
      setLista(await listarIncidentesCc({ desde: d, hasta: h, max: 120 }))
      setErr(null)
    } catch (e) {
      setErr(mensajePermisoFirestore(e, 'consultar incidentes'))
    }
  }, [desdeLista, hastaLista])

  useEffect(() => {
    void cargar()
  }, [cargar])

  useEffect(() => {
    let cancelled = false
    void fetchUsers()
      .then((users) => {
        if (cancelled) return
        setAgentes(
          users
            .filter(
              (u) =>
                u.activo !== false &&
                u.email &&
                hasAnyRole(u.roles, ['AGENTE_CC', 'CORREO_CC', 'SUPERVISOR_CC'])
            )
            .map((u) => {
              const email = u.email.trim().toLowerCase()
              return {
                email,
                label: `${formatearNombreRegistroCc(u.nombres, u.apellidos) || nombreDesdeUsuarioColaborador(email)} · ${email}`,
              }
            })
            .sort((a, b) => a.label.localeCompare(b.label, 'es'))
        )
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [])

  const toggleAgente = (email: string) => {
    setAgentesSel((p) =>
      p.includes(email) ? p.filter((x) => x !== email) : [...p, email]
    )
  }

  const aplicarPlantillaComentarioSemanal = () => {
    setCategoriaCodigo('c1')
    setServicio('OPS')
    setSeveridad(2)
    setTurno('t4')
    setKpiAfectado('kpi6')
    setAlcance('agente')
    setAgentesTodos(true)
    setAgentesSel([])
    setRequiereEscalamiento('No')
    setIncluirEnInformeSemanal(true)
  }

  const aplicarPlantillaIncidentePuntual = () => {
    setCategoriaCodigo('c1')
    setServicio('TEL')
    setSeveridad(2)
    setTurno('matutino')
    setKpiAfectado('kpi2')
    setAlcance('institucional')
    setAgentesTodos(false)
    setRequiereEscalamiento('Si')
    setEscaladoA('DTIC / JEFE_CC')
    setIncluirEnInformeSemanal(true)
  }

  const onChangeCategoria = (cod: string) => {
    setCategoriaCodigo(cod)
    const found = CATEGORIAS_COMENTARIO_CC.find((c) => c.codigo === cod)
    if (found) setServicio(found.tipoDefault)
  }

  const guardar = async () => {
    if (!yo) return
    if (alcance === 'agente' && !agentesTodos && agentesSel.length === 0) {
      setErr('Seleccione agentes o marque «Todos los agentes CC».')
      return
    }
    setBusy(true)
    setErr(null)
    setMsg(null)
    try {
      const afectacionFinal =
        afectacion === 'Otro'
          ? afectacionOtro.trim() || 'Otro'
          : afectacion
      const row = await guardarIncidenteCc({
        fecha: fechaInc || hoy,
        semanaNum: semanaCalculada,
        supervisorNombre: nombreYo,
        rolUsuario,
        categoriaCodigo,
        kpiAfectado,
        impactoMetricas,
        requiereEscalamiento,
        incluirEnInformeSemanal,
        tipo: servicio,
        severidad,
        descripcion,
        afectacion: afectacionFinal,
        accionInmediata: accion,
        escaladoA:
          requiereEscalamiento === 'Si' ? escaladoA || 'JEFE_CC' : escaladoA,
        alcance,
        turno: turno || undefined,
        agentesTodos: alcance === 'agente' ? agentesTodos : false,
        agentesAfectados:
          alcance === 'agente' && !agentesTodos ? agentesSel : [],
        usuariosAfectados: usuariosAf,
        serviciosAfectados: [LABEL_TIPO_INCIDENTE[servicio]],
        registradoPor: yo,
      })
      setMsg(`${row.folio} registrado (Semana ${row.semanaNum}) · estado ${row.estado}`)
      setDescripcion('')
      setAccion('')
      setImpactoMetricas('')
      setAfectacionOtro('')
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
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-bold uppercase tracking-wide text-mtps-navy">
            Incidentes operativos y Comentarios semanales
          </h2>
          <p className="text-sm text-slate-500">
            SUP-LOG-004 / 005 integrado con el formulario de supervisión semanal (?page=comentarios).
            Los registros en ventana <strong>Jueves → Miércoles</strong> alimentan automáticamente
            el <strong>Informe Semanal</strong> del jueves.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={aplicarPlantillaComentarioSemanal}
            className="whitespace-nowrap rounded-lg border border-mtps-line bg-white px-3 py-1.5 text-xs font-semibold text-mtps-navy hover:bg-mtps-mist"
          >
            Plantilla: Comentario semanal (t4)
          </button>
          <button
            type="button"
            onClick={aplicarPlantillaIncidentePuntual}
            className="whitespace-nowrap rounded-lg border border-mtps-line bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Plantilla: Incidente técnico / falla
          </button>
        </div>
      </header>

      <section className="rounded-xl border border-mtps-line bg-white p-4 shadow-sm">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded bg-mtps-mist/50 px-3 py-1.5 text-xs text-slate-700">
          <span>
            Supervisor / Reporta: <strong>{nombreYo || '—'}</strong> ({yo || '—'})
          </span>
          <span className="tabular-nums font-semibold text-mtps-navy">
            Semana operativa #{semanaCalculada || '—'} · Folio automático INC-…
          </span>
        </div>

        {/* Línea 1: Fecha, Rol, Categoría comentario, Servicio, Prioridad */}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <label className="text-sm">
            <span className="siac-field-label">Fecha incidencia / reporte</span>
            <input
              id="panelincidentescc-fecha"
              name="panelincidentescc-fecha"
              type="date"
              max={hoy}
              className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5"
              value={fechaInc}
              onChange={(e) => setFechaInc(e.target.value || hoy)}
            />
          </label>
          <label className="text-sm">
            <span className="siac-field-label">Rol usuario</span>
            <select
              id="panelincidentescc-rol"
              name="panelincidentescc-rol"
              className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5"
              value={rolUsuario}
              onChange={(e) => setRolUsuario(e.target.value)}
            >
              {ROLES_SUPERVISION_INC_CC.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm">
            <span className="siac-field-label">Categoría (supervisión)</span>
            <select
              id="panelincidentescc-categoria"
              name="panelincidentescc-categoria"
              className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5"
              value={categoriaCodigo}
              onChange={(e) => onChangeCategoria(e.target.value)}
            >
              {CATEGORIAS_COMENTARIO_CC.map((c) => (
                <option key={c.codigo} value={c.codigo}>
                  {c.label}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm">
            <span className="siac-field-label">Servicios afectados</span>
            <select
              id="panelincidentescc-servicio"
              name="panelincidentescc-servicio"
              className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5"
              value={servicio}
              onChange={(e) => setServicio(e.target.value as TipoIncidenteCc)}
            >
              {SERVICIOS_INCIDENTE_UI.map((t) => (
                <option key={t} value={t}>
                  {LABEL_TIPO_INCIDENTE[t]}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm">
            <span className="siac-field-label">Prioridad / Severidad</span>
            <select
              id="panelincidentescc-severidad"
              name="panelincidentescc-severidad"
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
        </div>

        {/* Línea 2: KPI afectado, Turno, Usuarios afectados, Alcance / Agentes */}
        <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className="text-sm">
            <span className="siac-field-label">KPI afectado</span>
            <select
              id="panelincidentescc-kpi"
              name="panelincidentescc-kpi"
              className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5"
              value={kpiAfectado}
              onChange={(e) => setKpiAfectado(e.target.value)}
            >
              {KPIS_AFECTADOS_CC.map((k) => (
                <option key={k.codigo} value={k.codigo}>
                  {k.label}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm">
            <span className="siac-field-label">Turno</span>
            <select
              id="panelincidentescc-turno"
              name="panelincidentescc-turno"
              className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5"
              value={turno}
              onChange={(e) => setTurno(e.target.value)}
            >
              {TURNOS_EXTENDIDOS_CC.map((t) => (
                <option key={t.codigo} value={t.codigo}>
                  {t.label}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm">
            <span className="siac-field-label">Usuarios afectados</span>
            <select
              id="panelincidentescc-usuariosaf"
              name="panelincidentescc-usuariosaf"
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
            <span className="siac-field-label">Alcance / Agente involucrado</span>
            <select
              id="panelincidentescc-alcance"
              name="panelincidentescc-alcance"
              className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5"
              value={alcance}
              onChange={(e) => {
                const v = e.target.value as AlcanceIncidente
                setAlcance(v)
                if (v !== 'agente') {
                  setAgentesSel([])
                  setAgentesTodos(false)
                }
              }}
            >
              {ALCANCES_INCIDENTE.map((a) => (
                <option key={a} value={a}>
                  {a === 'agente' ? 'Agente(s) / Todos los agentes' : 'Institucional / Sistema CC'}
                </option>
              ))}
            </select>
          </label>
        </div>

        {alcance === 'agente' ? (
          <div className="mt-3 rounded border border-slate-200 bg-slate-50/60 p-2.5 text-sm">
            <span className="siac-field-label">Agentes involucrados</span>
            <label className="mt-1 flex items-center gap-2 text-xs font-semibold text-mtps-navy">
              <input
                id="panelincidentescc-agentestodos"
                name="panelincidentescc-agentestodos"
                type="checkbox"
                checked={agentesTodos}
                onChange={(e) => {
                  setAgentesTodos(e.target.checked)
                  if (e.target.checked) setAgentesSel([])
                }}
              />
              TODOS LOS AGENTES
            </label>
            {!agentesTodos ? (
              <div className="mt-1.5 grid max-h-32 grid-cols-1 gap-1 overflow-y-auto rounded border border-slate-300 bg-white p-2 text-xs sm:grid-cols-2 lg:grid-cols-3">
                {agentes.length === 0 ? (
                  <p className="px-1 text-slate-500">Sin listado de agentes.</p>
                ) : (
                  agentes.map((a) => (
                    <label key={a.email} className="flex items-center gap-1.5 py-0.5">
                      <input
                        id={`panelincidentescc-email-${a.email}`}
                        name={`panelincidentescc-email-${a.email}`}
                        type="checkbox"
                        checked={agentesSel.includes(a.email)}
                        onChange={() => toggleAgente(a.email)}
                      />
                      <span className="truncate">{a.label}</span>
                    </label>
                  ))
                )}
              </div>
            ) : null}
          </div>
        ) : null}

        {/* Línea 3: Descripción, Acción inmediata, Impacto en métricas, Afectación y Escalamiento */}
        <div className="mt-3 grid gap-3 lg:grid-cols-2">
          <label className="text-sm">
            <span className="siac-field-label">Descripción / Comentario semanal u operativo</span>
            <textarea
              id="panelincidentescc-descripcion"
              name="panelincidentescc-descripcion"
              className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5"
              rows={4}
              value={descripcion}
              onChange={(e) => setDescripcion(e.target.value)}
              placeholder="Qué ocurrió o resumen semanal de atenciones, ausencias, incapacidades, capacitaciones o fallas de telefonía/SIAC"
            />
          </label>
          <label className="text-sm">
            <span className="siac-field-label">Acción inmediata / Seguimiento</span>
            <textarea
              id="panelincidentescc-accion"
              name="panelincidentescc-accion"
              className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5"
              rows={4}
              value={accion}
              onChange={(e) => setAccion(e.target.value)}
              placeholder="Contención aplicada, coordinaciones con DTIC, RR.HH. o jefaturas"
            />
          </label>
        </div>

        <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className="text-sm">
            <span className="siac-field-label">Afectación</span>
            <select
              id="panelincidentescc-afectacion"
              name="panelincidentescc-afectacion"
              className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5"
              value={afectacion}
              onChange={(e) => setAfectacion(e.target.value)}
            >
              {AFECTACIONES_INCIDENTE.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>
            {afectacion === 'Otro' ? (
              <input
                id="panelincidentescc-afectacionotro"
                name="panelincidentescc-afectacionotro"
                className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5"
                value={afectacionOtro}
                onChange={(e) => setAfectacionOtro(e.target.value)}
                placeholder="Describa la afectación"
              />
            ) : null}
          </label>
          <label className="text-sm">
            <span className="siac-field-label">Impacto en métricas</span>
            <input
              id="panelincidentescc-impacto"
              name="panelincidentescc-impacto"
              className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5"
              value={impactoMetricas}
              onChange={(e) => setImpactoMetricas(e.target.value)}
              placeholder="Alto / Medio / Asesorías brindadas..."
            />
          </label>
          <label className="text-sm">
            <span className="siac-field-label">¿Requiere escalamiento?</span>
            <select
              id="panelincidentescc-reqesc"
              name="panelincidentescc-reqesc"
              className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5"
              value={requiereEscalamiento}
              onChange={(e) => setRequiereEscalamiento(e.target.value as 'Si' | 'No')}
            >
              <option value="No">No</option>
              <option value="Si">Sí</option>
            </select>
          </label>
          <label className="text-sm">
            <span className="siac-field-label">Escalado a (si aplica)</span>
            <input
              id="panelincidentescc-escaladoa"
              name="panelincidentescc-escaladoa"
              className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5"
              value={escaladoA}
              onChange={(e) => setEscaladoA(e.target.value)}
              placeholder="JEFE_CC / DTIC / RR.HH."
            />
          </label>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3">
          <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
            <input
              type="checkbox"
              checked={incluirEnInformeSemanal}
              onChange={(e) => setIncluirEnInformeSemanal(e.target.checked)}
            />
            Incluir en la sección «Comentarios del Informe» del Informe Semanal
          </label>
          <div className="flex items-center gap-2">
            {msg ? <span className="text-xs font-medium text-emerald-800">{msg}</span> : null}
            <button
              type="button"
              disabled={busy || !yo || !descripcion.trim()}
              className="whitespace-nowrap rounded-lg bg-mtps-navy px-4 py-1.5 text-sm font-semibold text-white hover:bg-blue-900 disabled:opacity-50"
              onClick={() => void guardar()}
            >
              Registrar incidente / comentario
            </button>
          </div>
        </div>
      </section>

      {err ? (
        <p className="rounded border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-900">
          {err}
        </p>
      ) : null}

      <section className="rounded-xl border border-mtps-line bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-mtps-line bg-mtps-mist/50 px-4 py-2.5">
          <span className="text-xs font-bold uppercase tracking-wide text-mtps-navy">
            Registros del período ({lista.length})
          </span>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <input
              type="date"
              value={desdeLista}
              max={hoy}
              onChange={(e) => setDesdeLista(e.target.value)}
              className="rounded border border-slate-300 bg-white px-2 py-1"
            />
            <span className="text-slate-400">a</span>
            <input
              type="date"
              value={hastaLista}
              max={hoy}
              onChange={(e) => setHastaLista(e.target.value)}
              className="rounded border border-slate-300 bg-white px-2 py-1"
            />
            <button
              type="button"
              onClick={() => {
                setDesdeLista(hoy)
                setHastaLista(hoy)
              }}
              className="rounded border border-slate-300 bg-white px-2 py-1 font-medium text-slate-700 hover:bg-slate-50"
            >
              Hoy
            </button>
            <button
              type="button"
              onClick={() => {
                setDesdeLista(rangoSemActual.desde)
                setHastaLista(rangoSemActual.hasta)
              }}
              className="rounded border border-slate-300 bg-white px-2 py-1 font-medium text-mtps-navy hover:bg-mtps-mist"
            >
              Semana Jue–Mié actual
            </button>
          </div>
        </div>

        {lista.length === 0 ? (
          <p className="px-4 py-5 text-sm text-slate-500">
            Sin incidentes ni comentarios en el rango seleccionado.
          </p>
        ) : (
          <ul className="divide-y divide-mtps-line/60 text-sm">
            {lista.map((r) => (
              <li key={r.id} className="space-y-2 px-4 py-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-mono font-semibold text-mtps-navy">
                        {r.folio}
                      </span>
                      <span className="tabular-nums text-slate-600">{r.fecha}</span>
                      {r.semanaNum ? (
                        <span className="font-semibold text-slate-700">
                          · Sem {r.semanaNum}
                        </span>
                      ) : null}
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold uppercase text-slate-800">
                        P{r.severidad}
                      </span>
                      {r.categoriaCodigo ? (
                        <span className="font-semibold uppercase text-slate-600">
                          {r.categoriaCodigo}
                        </span>
                      ) : null}
                      {r.kpiAfectado ? (
                        <span className="font-semibold uppercase text-blue-800">
                          {r.kpiAfectado}
                        </span>
                      ) : null}
                      <span className="uppercase text-slate-500">· {r.estado}</span>
                    </div>
                    <p className="text-slate-800">{r.descripcion}</p>
                    {r.accionInmediata ? (
                      <p className="text-xs text-slate-600">
                        <strong>Acción:</strong> {r.accionInmediata}
                      </p>
                    ) : null}
                    <p className="text-xs text-slate-500">
                      {LABEL_TIPO_INCIDENTE[r.tipo] || r.tipo}
                      {r.turno ? ` · turno ${r.turno}` : ''}
                      {r.agentesTodos
                        ? ' · TODOS LOS AGENTES'
                        : r.agentesAfectados?.length
                          ? ` · ${r.agentesAfectados.join(', ')}`
                          : ''}
                      {r.impactoMetricas ? ` · Impacto: ${r.impactoMetricas}` : ''}
                      {r.requiereEscalamiento === 'Si' ? ' · Escalado' : ''} ·{' '}
                      {r.supervisorNombre || r.registradoPor}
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
                            className="rounded border border-slate-300 px-1.5 py-0.5 text-[10px] font-semibold uppercase hover:bg-slate-50"
                            onClick={() => void avanzar(r.id, e)}
                          >
                            {e}
                          </button>
                        ))}
                    </div>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
