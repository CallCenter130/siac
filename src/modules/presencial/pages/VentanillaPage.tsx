import { useEffect, useMemo, useState } from 'react'
import {
  useAuth,
  useUiCopy,
  colasOperacionDesdeDirecciones,
  etiquetaModoAtencionCola,
  filtrarColasDireccionPorAlcance,
  filtrarDireccionesPorAlcance,
  filtrarSedesPorAlcance,
  canModificarFichaAtus,
  mensajeSinSedesAlcance,
  modoAlcanceAgente,
  veTodasLasSedes,
} from '@/core'
import type { Turno } from '@/types/turnos'
import type { Cola } from '@/types/siac'
import { FormularioAtusSiac } from '@/modules/atus'
import { useDevices } from '@/modules/mantenimiento/hooks/useUsersDevices'
import { colaTieneTvAnuncio, esTvRecepcion } from '@/modules/mantenimiento/lib/tvAnuncio'
import { useAgentAssignment } from '@/modules/supervision/hooks/useAgentAssignment'
import { ControlPausasPresencial } from '@/modules/pausas/components/ControlPausasPresencial'
import { usePausasPresencialAgente } from '@/modules/pausas/hooks/usePausasPresencialAgente'
import { areaPausaPresencial } from '@/modules/pausas/lib/pausasPresencial'
import { usePresenceHeartbeat } from '@/modules/supervision/hooks/usePresenceHeartbeat'
import { subscribeMetricsDaily } from '@/modules/supervision/api/metrics'
import { MaintenanceGate } from '@/modules/shared-ui'
import { HistorialLectura } from '@/modules/shared-ui/HistorialLectura'
import { GeoSedeBloqueo } from '../components/GeoSedeBloqueo'
import { useVerificacionGeoSede } from '../hooks/useVerificacionGeoSede'
import {
  fetchTurno,
  finalizarAtencion,
  iniciarAtencion,
  llamarSiguiente,
  llamarSiguienteEnColas,
  marcarNoPresentado,
  reencolarTurno,
  reencolarTurnosLote,
  rellamarTurno,
  fetchTurnosDelDia,
  fechaOperativa,
  type ReencolarOpciones,
} from '../api/turnos'
import { useColaState, useColasState, useFechaOperativa } from '../hooks/useColaState'
import { esColaRegistro } from '../lib/colaRegistro'
import { pdfCierreDiarioCola, pdfReimpresionTicket } from '../lib/pdfInformes'
import {
  useDireccionesSede,
  usePuestosCola,
  useSedesActivas,
  useSeleccionRecordada,
} from '../hooks/useCatalogoPresencial'

const MAX_FILA_VISIBLE = 12
/** Valor especial del selector de cola: el agente atiende todas las de la dirección. */
const COLA_MIXTO = '__MIXTO__'
/** Dirección sintética: todas las direcciones visibles (alcance integral / ROOT). */
const DIR_SEDE = '__SEDE__'

function formatDuracion(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000))
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

/** Reloj de 1 s para los cronómetros de espera/atención. */
function useTick(activo: boolean): number {
  const [ahora, setAhora] = useState(() => Date.now())
  useEffect(() => {
    if (!activo) return
    const id = window.setInterval(() => setAhora(Date.now()), 1000)
    return () => window.clearInterval(id)
  }, [activo])
  return ahora
}

export function VentanillaPage() {
  const auth = useAuth()
  const { t } = useUiCopy()

  const [sedeId, setSedeId] = useSeleccionRecordada('ventanilla.sede', auth.profile?.sedeIds?.[0] || '')
  const [direccionId, setDireccionId] = useSeleccionRecordada('ventanilla.direccion')
  const [colaSel, setColaSel] = useSeleccionRecordada('ventanilla.cola', auth.profile?.colaIds?.[0] || '')
  // Por usuario: en un equipo compartido el puesto de una cuenta no debe quedar en la otra.
  const [puestoManual, setPuestoManual] = useSeleccionRecordada(
    auth.user?.uid ? `ventanilla.puesto.${auth.user.uid}` : 'ventanilla.puesto'
  )
  const [editandoPuesto, setEditandoPuesto] = useState(false)
  const {
    assignment: asignacionRemota,
    remota: tieneAsignacionRemota,
    pausadoPorOtro: pausadoPorSupervisorAsig,
  } = useAgentAssignment(auth.user?.uid)
  // Pausas tipificadas del agente (Administrador de pausas). La impuesta por Supervisión también bloquea.
  const pausasAgente = usePausasPresencialAgente(auth.user?.uid)
  const pausadoPorSupervisor = pausadoPorSupervisorAsig || Boolean(pausasAgente.impuesta)
  const enPausaPropia = Boolean(pausasAgente.propia)
  const [reencolarAbierto, setReencolarAbierto] = useState(false)
  const [dirDestino, setDirDestino] = useState('')
  const [colaDestino, setColaDestino] = useState('')
  const [motivoReencolado, setMotivoReencolado] =
    useState<NonNullable<ReencolarOpciones['motivo']>>('OTRO_TRAMITE')
  const [grupoIds, setGrupoIds] = useState<string[]>([])
  const [grupoAbierto, setGrupoAbierto] = useState(false)
  const [grupoColaDestino, setGrupoColaDestino] = useState('')
  /** Columnas laterales: '1' visible, '0' oculta. El formulario ocupa el espacio liberado. */
  const [colAtencion, setColAtencion] = useSeleccionRecordada('ventanilla.col.atencion', '1')
  const [colEspera, setColEspera] = useSeleccionRecordada('ventanilla.col.espera', '1')
  const verColAtencion = colAtencion !== '0'
  const verColEspera = colEspera !== '0'

  const { sedes } = useSedesActivas()
  const geo = useVerificacionGeoSede(sedeId, sedes, {
    enabled: Boolean(sedeId),
    modulo: 'VENTANILLA',
    actorEmail: auth.user?.email || undefined,
  })
  const { data: devicesList } = useDevices(Boolean(sedeId))
  const { direcciones: direccionesSede, colas: colasSede, loading: dirLoading, error: dirError } =
    useDireccionesSede(sedeId)

  const roles = auth.profile?.roles
  const perfilUnidadIds = auth.profile?.unidadIds
  const perfilColaIds = auth.profile?.colaIds
  const alcanceModo = modoAlcanceAgente(perfilUnidadIds, perfilColaIds)
  const puedeMixtoSede = veTodasLasSedes(roles) || alcanceModo === 'INTEGRAL'

  const direcciones = useMemo(
    () => filtrarDireccionesPorAlcance(direccionesSede, roles, perfilUnidadIds, perfilColaIds),
    [direccionesSede, roles, perfilUnidadIds, perfilColaIds]
  )

  const mixtoSede = direccionId === DIR_SEDE
  const direccion = mixtoSede
    ? undefined
    : direcciones.find(
        (d) =>
          d.unidadId === direccionId ||
          d.aliasUnidadIds?.includes(direccionId)
      )
  const colasDireccion = useMemo(() => {
    if (mixtoSede || !direccion) return []
    return filtrarColasDireccionPorAlcance(
      direccion.colas,
      roles,
      perfilColaIds,
      alcanceModo
    )
  }, [mixtoSede, direccion, roles, perfilColaIds, alcanceModo])

  // Si quedó guardado un alias (LIST_DIREC vs árbol), normaliza al id canónico.
  useEffect(() => {
    if (!direccionId || mixtoSede || !direccion) return
    if (direccion.unidadId !== direccionId) setDireccionId(direccion.unidadId)
  }, [direccionId, mixtoSede, direccion, setDireccionId])

  const colaIdsSedeIntegral = useMemo(
    () => colasOperacionDesdeDirecciones(direcciones, roles, perfilColaIds, alcanceModo),
    [direcciones, roles, perfilColaIds, alcanceModo]
  )

  /**
   * Una dirección puede quedarse sin colas por dos motivos distintos, y el agente no
   * tiene por qué adivinar cuál: falta la disposición servicio→cola en esa sede, o su
   * perfil está limitado a `colaIds` de otra dirección.
   */
  const avisoSinColas = useMemo(() => {
    if (mixtoSede) {
      if (!dirLoading && direcciones.length && colaIdsSedeIntegral.length === 0) {
        if (alcanceModo === 'INTEGRAL') {
          return (
            'No hay colas en modo integral o mixto en esta sede. Las de personal directo ' +
            'las atiende la ventanilla asignada. Pedí al encargado que ajuste el modo en ' +
            'Mantenimiento → Organización → Colas.'
          )
        }
        return (
          'Tu alcance no incluye colas en esta sede. Pedí a un administrador que ajuste ' +
          'direcciones o colas en Mantenimiento → Usuarios.'
        )
      }
      return null
    }
    if (!direccionId || dirLoading || !direccion) return null
    if (direccion.colaIds.length === 0) {
      return (
        `«${direccion.nombre}» no tiene colas vinculadas en esta sede. Revisá en Mantenimiento → ` +
        'Disposición que el servicio cuelgue de esta dirección (o una unidad hija) y esté activo. ' +
        'Ej.: CALCULO está bajo Inspección de Trabajo, no bajo Dirección Administrativa.'
      )
    }
    if (colasDireccion.length === 0) {
      if (alcanceModo === 'INTEGRAL') {
        return (
          `«${direccion.nombre}» solo tiene colas de personal directo. El agente integral no las ` +
          'atiende. Elegí otra dirección o pedí modo Mixto / Solo integral en esa cola.'
        )
      }
      return (
        `Tu perfil está limitado a colas que no pertenecen a «${direccion.nombre}». Pedí a un ` +
        'administrador que ajuste tus colas en Mantenimiento → Usuarios.'
      )
    }
    return null
  }, [
    mixtoSede,
    direccion,
    direccionId,
    dirLoading,
    colasDireccion,
    direcciones,
    roles,
    perfilColaIds,
    alcanceModo,
    colaIdsSedeIntegral.length,
  ])

  const mixtoDir = colaSel === COLA_MIXTO
  const mixto = mixtoSede || mixtoDir
  const colaIdsOperacion = mixtoSede
    ? colaIdsSedeIntegral
    : mixtoDir
      ? colasDireccion.map((c) => c.colaId)
      : colaSel
        ? [colaSel]
        : []

  /** RU/ATUS: ve la espera de toda la sede para reencolar individual o en grupo. */
  const colaRuMeta = useMemo(() => {
    if (mixto || !colaSel) return undefined
    return colasSede.find((c) => c.colaId === colaSel)
  }, [mixto, colaSel, colasSede])
  const esRuOperando = Boolean(colaRuMeta && esColaRegistro(colaRuMeta))
  const colaIdsSedeTodas = useMemo(
    () =>
      colasSede
        .filter((c) => c.activo !== false)
        .map((c) => c.colaId)
        .filter(Boolean),
    [colasSede]
  )
  /** Suscripción de filas para el panel «En espera» (RU = todas las colas de la sede). */
  const colaIdsVistaEspera = esRuOperando
    ? colaIdsSedeTodas
    : mixto
      ? colaIdsOperacion
      : []
  const nombreColaEspera = useMemo(() => {
    const m = new Map(colasSede.map((c) => [c.colaId, c.nombre || c.colaId]))
    return (colaId: string) => m.get(colaId) || colaId
  }, [colasSede])

  /** Indica si alguna TV recibirá el llamado de la(s) cola(s) operativa(s). */
  const avisoTvAnuncio = useMemo(() => {
    if (!sedeId || !colaIdsOperacion.length) return null
    const colasOp = colaIdsOperacion
      .map((id) => colasSede.find((c) => c.colaId === id))
      .filter((c): c is Cola => Boolean(c))
    if (!colasOp.length) return null

    const sinTv = colasOp.filter((c) => !colaTieneTvAnuncio(c, devicesList))
    const hayRecepcion = devicesList.some(
      (d) => d.tipo === 'TV' && d.activo !== false && d.sedeId === sedeId && esTvRecepcion(d)
    )

    if (sinTv.length === 0) {
      return {
        ok: true as const,
        texto: hayRecepcion
          ? 'TV recepción activa — anunciará turnos de todas las colas de la sede.'
          : 'Anuncio TV configurado para la(s) cola(s) seleccionada(s).',
      }
    }
    const nombres = sinTv.map((c) => c.nombre).join(', ')
    return {
      ok: false as const,
      texto:
        sinTv.length === colasOp.length
          ? `Sin TV de anuncio para: ${nombres}. Registre una TV en Dispositivos o vincule respaldo en Organización → Colas.`
          : `Sin TV para: ${nombres}. Las demás colas sí tienen pantalla de anuncio.`,
    }
  }, [sedeId, colaIdsOperacion, colasSede, devicesList])
  const colaIdUnica = mixto ? '' : colaSel

  const { puestos } = usePuestosCola(sedeId, colaIdUnica || colasDireccion[0]?.colaId || '')

  // ROOT/ADMIN operan a nivel nacional: Supervisión no les fija sede ni puesto.
  // La asignación remota solo aplica a agentes / supervisores de sede.
  const respetaAsignacionRemota =
    tieneAsignacionRemota && !auth.hasRole('ROOT', 'ADMIN')

  // Se aplica solo cuando Supervisión la crea/cambia (por revisión), no en cada
  // cambio local de sede — si no, el selector “rebota” a la sede asignada.
  const revisionAsignada = asignacionRemota?.revision ?? 0
  useEffect(() => {
    if (!respetaAsignacionRemota || !asignacionRemota) return
    if (asignacionRemota.sedeId) setSedeId(asignacionRemota.sedeId)
    if (asignacionRemota.direccionId) setDireccionId(asignacionRemota.direccionId)
    if (asignacionRemota.colaId) setColaSel(asignacionRemota.colaId)
    if (asignacionRemota.puestoEtiqueta) setPuestoManual(asignacionRemota.puestoEtiqueta)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- solo reaccionar a la asignación remota
  }, [respetaAsignacionRemota, asignacionRemota?.uid, revisionAsignada])

  const contextoBloqueadoPorSupervisor = Boolean(
    respetaAsignacionRemota && asignacionRemota?.sedeId
  )

  useEffect(() => {
    if (contextoBloqueadoPorSupervisor || mixtoSede) return
    if (!colaSel || colaSel === COLA_MIXTO) return
    if (!colasDireccion.length) return
    if (!colasDireccion.some((c) => c.colaId === colaSel)) setColaSel('')
  }, [colasDireccion, colaSel, mixtoSede, contextoBloqueadoPorSupervisor, setColaSel])

  /**
   * Temporal: puesto elegido por el agente hasta contar con mantenimiento/asignación de supervisor.
   *
   * Sin elección explícita solo se autoasigna cuando la cola tiene un único puesto. Con varios no
   * se puede adivinar: si todos cayeran en el primero, dos agentes anunciarían la misma ventanilla.
   */
  const puestoEtiqueta = useMemo(() => {
    if (respetaAsignacionRemota && asignacionRemota?.puestoEtiqueta?.trim()) {
      return asignacionRemota.puestoEtiqueta.trim()
    }
    if (puestoManual.trim()) return puestoManual.trim()
    if (puestos.length === 1) return puestos[0].etiqueta
    return ''
  }, [respetaAsignacionRemota, asignacionRemota, puestoManual, puestos])
  const puestoBloqueadoPorSupervisor = Boolean(
    respetaAsignacionRemota && asignacionRemota?.puestoEtiqueta
  )

  const una = useColaState(sedeId, colaIdUnica)
  const varias = useColasState(sedeId, colaIdsVistaEspera)
  const estados = useMemo(() => {
    if (esRuOperando || mixto) return varias.estados
    return una.estado ? [una.estado] : []
  }, [esRuOperando, mixto, varias.estados, una.estado])
  const loading = esRuOperando || mixto ? varias.loading : una.loading
  const error = esRuOperando || mixto ? varias.error : una.error

  const enEspera = useMemo(() => {
    return estados
      .flatMap((e) => e.espera.map((item) => ({ ...item, colaId: e.colaId })))
      .sort((a, b) => {
        if (a.prioridad !== b.prioridad) return a.prioridad ? -1 : 1
        return (a.desdeTs || '').localeCompare(b.desdeTs || '')
      })
  }, [estados])

  const maxFilaVisible = esRuOperando ? 40 : MAX_FILA_VISIBLE

  const [turno, setTurno] = useState<Turno | null>(null)
  /** Mantiene el formulario ATUS montado mientras el comprobante sigue en pantalla. */
  const [atusComprobanteAbierto, setAtusComprobanteAbierto] = useState(false)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)
  const tick = useTick(Boolean(turno))

  const tiempos = useMemo(() => {
    if (!turno) return null
    const llamadoMs = turno.llamadoAt ? Date.parse(turno.llamadoAt) : NaN
    const inicioMs = turno.inicioAtencionAt ? Date.parse(turno.inicioAtencionAt) : NaN
    const yaInicio = !Number.isNaN(inicioMs)

    const esperaTrasLlamadoMs = !Number.isNaN(llamadoMs)
      ? (yaInicio ? inicioMs : tick) - llamadoMs
      : null

    const atencionMs =
      yaInicio && (turno.estado === 'ATENDIENDO' || turno.estado === 'LLAMADO')
        ? tick - inicioMs
        : null

    return { esperaTrasLlamadoMs, atencionMs, yaInicio }
  }, [turno, tick])

  const agente = {
    uid: auth.user?.uid,
    email: auth.user?.email || undefined,
    puestoId:
      (respetaAsignacionRemota ? asignacionRemota?.puestoId : undefined) ||
      puestos.find((p) => p.etiqueta === puestoEtiqueta)?.puestoId,
    puestoEtiqueta: puestoEtiqueta || undefined,
  }

  usePresenceHeartbeat({
    uid: auth.user?.uid,
    email: auth.user?.email || undefined,
    sedeId,
    direccionId,
    colaIds: colaIdsOperacion,
    puestoId: agente.puestoId,
    puestoEtiqueta: puestoEtiqueta || undefined,
    enabled: Boolean(sedeId && auth.user?.uid),
  })

  const [atendidosPorMi, setAtendidosPorMi] = useState(0)
  const miUid = auth.user?.uid || ''
  // Resuscribe al cruzar medianoche: el contador propio arranca en 0 sin recargar.
  const fechaHoy = useFechaOperativa()
  useEffect(() => {
    if (!sedeId || !miUid) {
      setAtendidosPorMi(0)
      return
    }
    return subscribeMetricsDaily(
      sedeId,
      (m) => {
        setAtendidosPorMi(m.porAgente[miUid]?.finalizados || 0)
      },
      undefined,
      fechaHoy
    )
  }, [sedeId, miUid, fechaHoy])

  // Recupera el turno en anuncio de cualquiera de las colas que atiende el agente.
  const llamandoId =
    estados.find((e) => e.llamando && !e.llamando.atendiendo)?.llamando?.turnoId ||
    estados.find((e) => e.llamando)?.llamando?.turnoId ||
    ''
  useEffect(() => {
    // Con turno en mano no se adopta otro: evita que un llamado ajeno pise el que se está atendiendo.
    if (!llamandoId || turno) return
    let cancelled = false
    fetchTurno(llamandoId)
      .then((next) => {
        if (cancelled || !next) return
        // Varias ventanillas comparten cola y `colaState.llamando` es un único campo: sin este
        // filtro una ventanilla adoptaría el turno que está atendiendo otra.
        const esDeOtroAgente = Boolean(
          next.atendidoPorUid && next.atendidoPorUid !== auth.user?.uid
        )
        if (!esDeOtroAgente) setTurno(next)
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [llamandoId, turno, auth.user?.uid])

  function mensajeAccion(err: unknown): string {
    const raw = err instanceof Error ? err.message : String(err || '')
    if (/permission-denied|Missing or insufficient permissions/i.test(raw)) {
      const roles = auth.profile?.roles?.join(', ') || 'sin roles'
      return (
        `Firestore rechazó la operación principal. Perfil actual: ${roles}. ` +
        'Verifique que las reglas operativas de turnos y colaState estén desplegadas.'
      )
    }
    return raw || 'No se pudo completar la acción'
  }

  async function ejecutar(
    accion: () => Promise<Turno | null>,
    exito: string,
    vacioMsg?: string
  ): Promise<boolean> {
    if (busy) return false
    setBusy(true)
    setMsg(null)
    try {
      const resultado = await accion()
      setTurno(resultado)
      setMsg(
        resultado
          ? exito
          : vacioMsg || t('ventanilla.filaVacia', 'No hay turnos en espera')
      )
      return true
    } catch (err: unknown) {
      setMsg(mensajeAccion(err))
      return false
    } finally {
      setBusy(false)
    }
  }

  const puedeOperar = Boolean(sedeId && direccionId && colaIdsOperacion.length)

  /** Cola real del turno en mano (en mixto puede diferir de la seleccionada). */
  const colaDelTurno = useMemo(
    () => (turno ? colasSede.find((c) => c.colaId === turno.colaId) : undefined),
    [turno, colasSede]
  )

  /** Cola seleccionada en el header (no mixto). */
  const colaSeleccionada = !mixto && colaSel ? colasSede.find((c) => c.colaId === colaSel) : undefined

  /** Mostrar ATUS-SIAC: por turno REG en mano, o por cola RU/Atención seleccionada. */
  const mostrarFormularioAtus = Boolean(
    puedeOperar &&
      auth.canAccess('ATUS') &&
      (atusComprobanteAbierto ||
        Boolean(
          turno &&
            (turno.requiereRegistro ||
              esColaRegistro(colaDelTurno) ||
              esColaRegistro({ colaId: turno.colaId, nombre: '', codigo: '' }))
        ) ||
        (!turno && esColaRegistro(colaSeleccionada)))
  )

  const turnoEsAtusSinPermiso = Boolean(
    turno &&
      !auth.canAccess('ATUS') &&
      (turno.requiereRegistro ||
        esColaRegistro(colaDelTurno) ||
        esColaRegistro({ colaId: turno.colaId, nombre: '', codigo: '' }))
  )

  /**
   * El formulario ATUS-SIAC solo vive en cola RU / Atención al Usuario.
   * En el resto de colas se oculta el panel (no un placeholder vacío).
   * En mixto aparece solo si el turno en mano es de registro.
   */
  const mostrarEspacioFormulario = Boolean(
    esRuOperando ||
      esColaRegistro(colaSeleccionada) ||
      mostrarFormularioAtus ||
      turnoEsAtusSinPermiso
  )

  /** Bloqueado mientras hay turno en mano; se libera al finalizar / reencolar / no presentado. */
  const turnoEnMano = Boolean(turno)
  const turnoLlamado = turno?.estado === 'LLAMADO'
  const turnoAtendiendo = turno?.estado === 'ATENDIENDO'
  const turnoOperable = turnoLlamado || turnoAtendiendo
  const botonBase = 'w-full rounded px-4 py-2 text-sm font-semibold transition disabled:opacity-40'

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

  function abrirReencolar() {
    const sugerida = turno?.colaDestinoId || ''
    const dirDeSugerida =
      direcciones.find((d) => d.colaIds.includes(sugerida))?.unidadId ||
      direccionId ||
      ''
    setDirDestino(dirDeSugerida)
    setColaDestino(sugerida)
    setReencolarAbierto(true)
  }

  const colasDestino = useMemo(() => {
    const dir = direcciones.find((d) => d.unidadId === dirDestino)
    if (!dir) return colasSede
    return dir.colas
  }, [direcciones, dirDestino, colasSede])

  if (sedeId && (geo.status === 'loading' || geo.bloqueado)) {
    return <GeoSedeBloqueo geo={geo} titulo="Ventanilla" />
  }

  return (
    <MaintenanceGate bypassRoot>
      <div className="space-y-2">
        {pausadoPorSupervisor ? (
          <p className="rounded border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-950">
            Supervisión pausó su atención. No puede llamar siguientes hasta que lo reactiven
            (Iniciar atención).
          </p>
        ) : null}
        <header className="flex flex-wrap items-end gap-x-4 gap-y-2">
          <div className="shrink-0 pb-0.5">
            <h1 className="font-display text-lg font-bold uppercase leading-tight tracking-wide text-mtps-navy">
              Ventanilla
            </h1>
            <p className="text-xs text-slate-500">Turnos en vivo de la cola seleccionada</p>
            <div className="mt-1 text-xs">
              {editandoPuesto && !puestoBloqueadoPorSupervisor ? (
                <>
                  {/* Texto libre con sugerencias: no todas las colas tienen puestos en catálogo
                      y el agente no puede quedar sin poder identificar su ventanilla. */}
                  <input id="ventanillapage-puestomanual" name="ventanillapage-puestomanual"
                    className="w-44 rounded border border-slate-300 bg-white px-2 py-1"
                    autoFocus
                    list="ventanilla-puestos"
                    value={puestoManual}
                    disabled={turnoEnMano}
                    placeholder="Ventanilla 1"
                    maxLength={80}
                    onChange={(e) => setPuestoManual(e.target.value)}
                    onBlur={() => setEditandoPuesto(false)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') setEditandoPuesto(false)
                    }}
                  />
                  <datalist id="ventanilla-puestos">
                    {puestos.map((p) => (
                      <option key={p.puestoId} value={p.etiqueta} />
                    ))}
                  </datalist>
                </>
              ) : (
                <button
                  type="button"
                  className={`text-left underline decoration-dotted ${
                    puestoEtiqueta ? 'text-mtps-navy' : 'text-amber-700'
                  }`}
                  disabled={turnoEnMano || puestoBloqueadoPorSupervisor}
                  onClick={() => setEditandoPuesto(true)}
                  title={
                    puestoBloqueadoPorSupervisor
                      ? 'Asignado por Supervisión — solo el supervisor puede cambiarlo'
                      : turnoEnMano
                        ? 'Cierre el turno actual antes de cambiar el puesto'
                        : 'Cada agente elige su propia ventanilla (asignación temporal)'
                  }
                >
                  Puesto: <strong>{puestoEtiqueta || 'Elegir ventanilla'}</strong>
                  {puestoBloqueadoPorSupervisor ? (
                    <span className="ml-1 text-[10px] font-normal text-slate-500">(supervisor)</span>
                  ) : null}
                </button>
              )}
            </div>
          </div>

          <section className="min-w-0 flex-1 rounded-md border border-mtps-line bg-mtps-paper/90 px-3 py-1.5 shadow-sm">
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              <label className="min-w-0 text-sm">
                <span className="siac-field-label">
                  Sede
                  {contextoBloqueadoPorSupervisor ? (
                    <span className="ml-1 font-normal normal-case text-slate-500">(supervisor)</span>
                  ) : null}
                </span>
                <select id="ventanillapage-sedeid" name="ventanillapage-sedeid"
                  className="w-full rounded border border-slate-300 bg-white px-2 py-1.5 text-sm"
                  value={sedeId}
                  disabled={turnoEnMano || contextoBloqueadoPorSupervisor}
                  title={
                    contextoBloqueadoPorSupervisor
                      ? 'Asignado por Supervisión — liberá la ventanilla en Supervisión → Agentes activos'
                      : turnoEnMano
                        ? 'Cierre el turno actual antes de cambiar de sede'
                        : undefined
                  }
                  onChange={(e) => {
                    setSedeId(e.target.value)
                    setDireccionId('')
                    setColaSel('')
                  }}
                >
                  <option value="">Selecciona una sede</option>
                  {sedesVisibles.map((s) => (
                    <option key={s.sedeId} value={s.sedeId}>
                      {s.nombre}
                    </option>
                  ))}
                </select>
              </label>

              <label className="min-w-0 text-sm">
                <span className="siac-field-label">Dirección</span>
                <select id="ventanillapage-direccionid" name="ventanillapage-direccionid"
                  className="w-full rounded border border-slate-300 bg-white px-2 py-1.5 text-sm"
                  value={direccionId}
                  disabled={!sedeId || dirLoading || turnoEnMano || contextoBloqueadoPorSupervisor}
                  title={
                    contextoBloqueadoPorSupervisor
                      ? 'Asignado por Supervisión — liberá la ventanilla en Supervisión → Agentes activos'
                      : turnoEnMano
                        ? 'Cierre el turno actual antes de cambiar de dirección'
                        : undefined
                  }
                  onChange={(e) => {
                    const v = e.target.value
                    setDireccionId(v)
                    setColaSel(v === DIR_SEDE ? COLA_MIXTO : '')
                  }}
                >
                  <option value="">{dirLoading ? 'Cargando…' : 'Selecciona una dirección'}</option>
                  {puedeMixtoSede && colaIdsSedeIntegral.length > 0 && direcciones.length > 1 ? (
                    <option value={DIR_SEDE}>Todas las direcciones (integral)</option>
                  ) : null}
                  {direcciones.map((d) => {
                    const nVisibles = filtrarColasDireccionPorAlcance(
                      d.colas,
                      roles,
                      perfilColaIds,
                      alcanceModo
                    ).length
                    return (
                      <option key={d.unidadId} value={d.unidadId}>
                        {d.nombre}
                        {nVisibles ? ` (${nVisibles})` : ''}
                      </option>
                    )
                  })}
                </select>
              </label>

              <label className="min-w-0 text-sm">
                <span className="siac-field-label">Cola</span>
                <select id="ventanillapage-colasel" name="ventanillapage-colasel"
                  className="w-full rounded border border-slate-300 bg-white px-2 py-1.5 text-sm"
                  value={mixtoSede ? COLA_MIXTO : colaSel}
                  disabled={!direccionId || mixtoSede || turnoEnMano || contextoBloqueadoPorSupervisor}
                  title={
                    mixtoSede
                      ? 'Integral de sede: atiende colas en modo integral o mixto (no personal directo)'
                      : contextoBloqueadoPorSupervisor
                        ? 'Asignado por Supervisión — liberá la ventanilla en Supervisión → Agentes activos'
                        : turnoEnMano
                          ? 'Cierre el turno actual antes de cambiar de cola'
                          : undefined
                  }
                  onChange={(e) => setColaSel(e.target.value)}
                >
                  {mixtoSede ? (
                    <option value={COLA_MIXTO}>Mixto — colas integral/mixto de la sede</option>
                  ) : (
                    <>
                      <option value="">
                        {colasDireccion.length ? 'Selecciona una cola' : 'Sin colas disponibles'}
                      </option>
                      {colasDireccion.length > 1 ? (
                        <option value={COLA_MIXTO}>
                          {alcanceModo === 'INTEGRAL'
                            ? 'Mixto — colas integral/mixto de la dirección'
                            : 'Mixto — todas las colas de la dirección'}
                        </option>
                      ) : null}
                      {colasDireccion.map((c) => (
                        <option key={c.colaId} value={c.colaId}>
                          {c.nombre} ({c.prefijoTicket}) · {etiquetaModoAtencionCola(c.modoAtencion)}
                        </option>
                      ))}
                    </>
                  )}
                </select>
              </label>
            </div>
            {dirError ? <p className="mt-1 text-xs text-red-700">{dirError}</p> : null}
            {avisoSinColas ? (
              <p className="mt-1 text-xs text-amber-800">{avisoSinColas}</p>
            ) : null}
            {avisoTvAnuncio ? (
              <p
                className={`mt-1 text-xs ${avisoTvAnuncio.ok ? 'text-emerald-800' : 'text-amber-800'}`}
              >
                {avisoTvAnuncio.ok ? '✓ ' : '⚠ '}
                {avisoTvAnuncio.texto}
              </p>
            ) : null}
            {contextoBloqueadoPorSupervisor ? (
              <p className="mt-1 text-xs text-slate-600">
                Sede, dirección, cola y puesto están fijados por Supervisión. Para cambiar de
                oficina, en <strong>Supervisión → Agentes activos</strong> seleccioná tu usuario y
                pulsá <strong>Liberar</strong>.
              </p>
            ) : null}
          </section>
        </header>

        {!puedeOperar ? (
          <p className="rounded border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
            {avisoSinSede ||
              avisoSinColas ||
              'Selecciona sede, dirección y cola (o mixto) para comenzar a atender.'}
          </p>
        ) : (
          <>
          <div
            className="flex flex-wrap items-center gap-2"
            role="toolbar"
            aria-label="Mostrar u ocultar columnas de ventanilla"
          >
            <button
              type="button"
              onClick={() => setColAtencion(verColAtencion ? '0' : '1')}
              className={`rounded border px-3 py-1.5 text-xs font-semibold transition ${
                verColAtencion
                  ? 'border-mtps-navy bg-mtps-navy text-white'
                  : 'border-mtps-line bg-white text-mtps-navy hover:bg-mtps-mist'
              }`}
              aria-pressed={verColAtencion}
            >
              Turno en atención
            </button>
            <button
              type="button"
              onClick={() => setColEspera(verColEspera ? '0' : '1')}
              className={`rounded border px-3 py-1.5 text-xs font-semibold transition ${
                verColEspera
                  ? 'border-mtps-navy bg-mtps-navy text-white'
                  : 'border-mtps-line bg-white text-mtps-navy hover:bg-mtps-mist'
              }`}
              aria-pressed={verColEspera}
            >
              En espera
            </button>
            <span className="text-[11px] text-slate-500">
              Pulse para ocultar o mostrar. El formulario se amplía al liberar espacio.
            </span>
          </div>
          <div className="flex flex-col gap-2 lg:flex-row lg:items-start">
            {verColAtencion ? (
            <section
              className={`siac-form-panel w-full space-y-2 p-3 ${
                !mostrarEspacioFormulario && !verColEspera
                  ? 'lg:min-w-0 lg:flex-1'
                  : 'lg:w-64 lg:shrink-0 xl:w-72'
              }`}
            >
              <p className="siac-field-label">Turno en atención</p>
              {turno ? (
                <div className="rounded border border-mtps-line bg-white p-4 text-center">
                  <p className="font-display text-5xl font-bold text-mtps-navy">{turno.codigo}</p>
                  {/* Solo en la pantalla del agente: la TV nunca expone datos personales. */}
                  {turno.ciudadanoNombre ? (
                    <p className="mt-2 text-sm font-semibold uppercase leading-tight text-mtps-navy">
                      {turno.ciudadanoNombre}
                    </p>
                  ) : null}
                  <p className="mt-2 text-xs text-slate-600">
                    {turno.estado}
                    {turno.prioridad ? ' · preferencial' : ''}
                    {turno.requiereRegistro ? ' · requiere registro' : ''}
                    {turno.vecesLlamado > 1 ? ` · ${turno.vecesLlamado} llamados` : ''}
                  </p>
                  {turno.ciudadanoKeyAtus ? (
                    <p className="text-xs text-slate-500">Doc. {turno.ciudadanoKeyAtus}</p>
                  ) : turno.ciudadanoDui ? (
                    <p className="text-xs text-slate-500">DUI {turno.ciudadanoDui}</p>
                  ) : null}
                  {turno.requiereRegistro && turno.colaDestinoId ? (
                    <p className="mt-1 text-xs font-medium text-amber-800">
                      Tras registro → reencolar a cola {turno.colaDestinoId}
                      {turno.servicioDestinoId ? ` · ${turno.servicioDestinoId}` : ''}
                    </p>
                  ) : null}

                  {tiempos ? (
                    <div className="mt-3 space-y-1 border-t border-mtps-line pt-2 text-left text-xs">
                      {tiempos.esperaTrasLlamadoMs !== null ? (
                        <p className="flex justify-between gap-2 tabular-nums">
                          <span className="text-slate-500">
                            {tiempos.yaInicio ? 'Respondió al llamado' : 'Espera tras llamado'}
                          </span>
                          <span
                            className={`font-semibold ${
                              tiempos.yaInicio ? 'text-mtps-navy' : 'text-mtps-warning'
                            }`}
                          >
                            {formatDuracion(tiempos.esperaTrasLlamadoMs)}
                          </span>
                        </p>
                      ) : null}
                      {tiempos.atencionMs !== null ? (
                        <p className="flex justify-between gap-2 tabular-nums">
                          <span className="text-slate-500">Tiempo de atención</span>
                          <span className="font-semibold text-mtps-success">
                            {formatDuracion(tiempos.atencionMs)}
                          </span>
                        </p>
                      ) : (
                        <p className="text-slate-400">Atención aún no iniciada</p>
                      )}
                    </div>
                  ) : null}
                </div>
              ) : (
                <p className="rounded border border-dashed border-mtps-line p-4 text-center text-xs text-slate-500">
                  {t('ventanilla.sinTurnoActivo', 'Sin turno en atención — llama al siguiente para comenzar.')}
                </p>
              )}

              {sedeId && auth.user?.uid ? (
                <ControlPausasPresencial
                  uid={auth.user.uid}
                  email={auth.user.email || ''}
                  roles={auth.profile?.roles}
                  area={areaPausaPresencial({
                    multiCola: mixto,
                    modoAtencion: colaRuMeta ? colaRuMeta.modoAtencion || '' : null,
                  })}
                  sedeId={sedeId}
                  colaId={colaIdUnica || colaSel || ''}
                  puestoEtiqueta={puestoEtiqueta || ''}
                  assignment={asignacionRemota}
                  pausas={pausasAgente}
                  turnoEnMano={turnoEnMano}
                />
              ) : null}

              <div className="flex flex-col gap-2">
                <button
                  type="button"
                  disabled={busy || turnoEnMano || pausadoPorSupervisor || enPausaPropia}
                  title={
                    pausadoPorSupervisor
                      ? 'Supervisión pausó su atención. Espere a que lo reactiven.'
                      : enPausaPropia
                        ? 'Está en pausa. Finalícela para llamar al siguiente.'
                        : turnoEnMano
                        ? 'Finaliza, reencola o marca no presentado antes de llamar al siguiente'
                        : undefined
                  }
                  onClick={() =>
                    void ejecutar(
                      () =>
                        mixto
                          ? llamarSiguienteEnColas(sedeId, colaIdsOperacion, agente, varias.estados)
                          : llamarSiguiente(sedeId, colaIdUnica, agente),
                      'Turno llamado'
                    )
                  }
                  className={`${botonBase} bg-mtps-navy text-white hover:bg-mtps-navy-mid`}
                >
                  {t('ventanilla.llamarSiguiente', 'Llamar siguiente')}
                </button>
                <button
                  type="button"
                  disabled={busy || !turnoOperable}
                  onClick={() => void ejecutar(() => rellamarTurno(turno!.turnoId), 'Anuncio repetido')}
                  className={`${botonBase} border border-mtps-navy text-mtps-navy hover:bg-mtps-navy/5`}
                >
                  {t('ventanilla.rellamar', 'Rellamar')}
                </button>
                <button
                  type="button"
                  disabled={busy || !turnoLlamado}
                  onClick={() =>
                    void ejecutar(() => iniciarAtencion(turno!.turnoId, agente), 'Atención iniciada')
                  }
                  className={`${botonBase} border border-mtps-navy text-mtps-navy hover:bg-mtps-navy/5`}
                >
                  {t('ventanilla.iniciar', 'Iniciar atención')}
                </button>
                <button
                  type="button"
                  disabled={busy || !turnoOperable}
                  onClick={() =>
                    void ejecutar(
                      async () => {
                        await finalizarAtencion(turno!.turnoId, agente)
                        return null
                      },
                      'Atención finalizada',
                      'Atención finalizada — puedes llamar al siguiente'
                    )
                  }
                  className={`${botonBase} bg-mtps-success text-white hover:opacity-90`}
                >
                  {t('ventanilla.finalizar', 'Finalizar atención')}
                </button>
                <button
                  type="button"
                  disabled={busy || !turnoOperable}
                  onClick={abrirReencolar}
                  className={`${botonBase} border border-mtps-warning text-mtps-warning hover:bg-mtps-warning/5`}
                >
                  {t('ventanilla.reencolar', 'Reencolar')}
                </button>
                <button
                  type="button"
                  disabled={busy || !turnoLlamado}
                  onClick={() =>
                    void ejecutar(
                      async () => {
                        await marcarNoPresentado(turno!.turnoId, agente)
                        return null
                      },
                      'Marcado como no presentado',
                      'No se presentó — puedes llamar al siguiente'
                    )
                  }
                  className={`${botonBase} border border-mtps-danger text-mtps-danger hover:bg-mtps-danger/5`}
                >
                  {t('ventanilla.noPresentado', 'No se presentó')}
                </button>
                <button
                  type="button"
                  disabled={!turno}
                  title="Comprobante PDF (no es impresión térmica ESC/POS)"
                  onClick={() => {
                    if (!turno) return
                    const sedeNom = sedesVisibles.find((s) => s.sedeId === sedeId)?.nombre || sedeId
                    pdfReimpresionTicket(turno, {
                      sedeNombre: sedeNom,
                      colaNombre: direccion?.colas.find((c) => c.colaId === turno.colaId)?.nombre,
                    })
                  }}
                  className={`${botonBase} border border-slate-300 text-slate-700 hover:bg-slate-50`}
                >
                  PDF ticket
                </button>
                {turno ? (
                  <HistorialLectura coleccion="turnos" docId={turno.turnoId} roles={auth.profile?.roles || []} />
                ) : null}
                <button
                  type="button"
                  disabled={busy || !sedeId || !colaIdUnica || mixto}
                  title="Acta PDF del día para esta cola"
                  onClick={() =>
                    void (async () => {
                      if (!sedeId || !colaIdUnica) return
                      setBusy(true)
                      try {
                        const fecha = fechaOperativa()
                        const lista = await fetchTurnosDelDia(sedeId, colaIdUnica, fecha)
                        const sedeNom =
                          sedesVisibles.find((s) => s.sedeId === sedeId)?.nombre || sedeId
                        const cola = colasDireccion.find((c) => c.colaId === colaIdUnica)
                        pdfCierreDiarioCola({
                          fecha,
                          sedeNombre: sedeNom,
                          colaNombre: cola?.nombre || colaIdUnica,
                          prefijo: cola?.prefijoTicket || cola?.codigo || '',
                          estado: una.estado,
                          turnos: lista.map((t) => ({
                            codigo: t.codigo,
                            estado: t.estado,
                            tomadoAt: t.tomadoAt,
                            finAtencionAt: t.finAtencionAt,
                            ciudadanoNombre: t.ciudadanoNombre,
                          })),
                        })
                      } catch (err: unknown) {
                        setMsg(err instanceof Error ? err.message : 'No se pudo generar el PDF')
                      } finally {
                        setBusy(false)
                      }
                    })()
                  }
                  className={`${botonBase} border border-slate-300 text-slate-700 hover:bg-slate-50`}
                >
                  PDF cierre diario
                </button>
              </div>

              {reencolarAbierto && turno ? (
                <div className="space-y-2 rounded border border-mtps-warning/40 bg-amber-50 p-2">
                  <p className="text-xs font-medium text-amber-900">
                    ¿A dónde enviar el turno {turno.codigo}? Al confirmar, esta ventanilla queda libre
                    para el siguiente.
                  </p>
                  <label className="block text-xs">
                    <span className="mb-0.5 block font-medium text-amber-900">Dirección</span>
                    <select id="ventanillapage-dirdestino" name="ventanillapage-dirdestino"
                      className="w-full rounded border border-slate-300 bg-white px-2 py-1.5 text-sm"
                      value={dirDestino}
                      onChange={(e) => {
                        setDirDestino(e.target.value)
                        setColaDestino('')
                      }}
                    >
                      <option value="">Toda la sede</option>
                      {direcciones.map((d) => (
                        <option key={d.unidadId} value={d.unidadId}>
                          {d.nombre}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="block text-xs">
                    <span className="mb-0.5 block font-medium text-amber-900">Cola destino</span>
                    <select id="ventanillapage-coladestino" name="ventanillapage-coladestino"
                      className="w-full rounded border border-slate-300 bg-white px-2 py-1.5 text-sm"
                      value={colaDestino}
                      onChange={(e) => setColaDestino(e.target.value)}
                    >
                      {/* Un turno de registro no vuelve a la fila de RU: su destino es el trámite. */}
                      <option value="">
                        {turno.requiereRegistro && turno.colaDestinoId
                          ? `Cola sugerida del trámite (${turno.colaDestinoId})`
                          : 'Misma cola (vuelve al final)'}
                      </option>
                      {colasDestino
                        .filter((c) => c.colaId !== turno.colaId)
                        .map((c) => (
                          <option key={c.colaId} value={c.colaId}>
                            {c.nombre} ({c.prefijoTicket})
                            {turno.colaDestinoId === c.colaId ? ' — sugerida' : ''}
                          </option>
                        ))}
                    </select>
                  </label>
                  <label className="block text-xs">
                    <span className="mb-0.5 block font-medium text-amber-900">Motivo</span>
                    <select id="ventanillapage-motivoreencolado" name="ventanillapage-motivoreencolado"
                      className="w-full rounded border border-slate-300 bg-white px-2 py-1.5 text-sm"
                      value={motivoReencolado}
                      onChange={(e) =>
                        setMotivoReencolado(
                          e.target.value as NonNullable<ReencolarOpciones['motivo']>
                        )
                      }
                    >
                      <option value="OTRO_TRAMITE">Otro trámite (fila normal)</option>
                      <option value="CORRECCION">
                        Corrección / error (prioridad + mismo agente)
                      </option>
                      <option value="GRUPO">Grupo / fase en otra área (prioridad)</option>
                    </select>
                  </label>
                  {motivoReencolado === 'CORRECCION' ? (
                    <p className="text-[11px] text-amber-800">
                      El turno vuelve al frente con prioridad y se preferirá a este agente al
                      llamar. Si es otro trámite distinto, use «Otro trámite».
                    </p>
                  ) : null}
                  <div className="flex gap-2">
                    <button
                      type="button"
                      className="flex-1 rounded bg-mtps-warning px-2 py-1.5 text-xs font-semibold text-white"
                      disabled={busy}
                      onClick={() => {
                        const destinoEfectivo =
                          colaDestino.trim() ||
                          (turno.requiereRegistro && turno.colaDestinoId
                            ? turno.colaDestinoId
                            : '')
                        if (turno.requiereRegistro && turno.colaDestinoId && !destinoEfectivo) {
                          setMsg(
                            'Este turno debe reencolarse a la cola destino del trámite. Elija la cola sugerida.'
                          )
                          return
                        }
                        if (
                          turno.requiereRegistro &&
                          turno.colaDestinoId &&
                          destinoEfectivo === turno.colaId
                        ) {
                          setMsg(
                            'Elija la cola destino del trámite (marcada «sugerida»), no la de Registro.'
                          )
                          return
                        }
                        void ejecutar(
                          async () => {
                            await reencolarTurno(
                              turno.turnoId,
                              destinoEfectivo || undefined,
                              undefined,
                              agente,
                              { motivo: motivoReencolado }
                            )
                            return null
                          },
                          'Turno reencolado',
                          motivoReencolado === 'CORRECCION'
                            ? 'Corrección: prioridad al frente — puedes llamar al siguiente'
                            : destinoEfectivo && destinoEfectivo !== turno.colaId
                              ? 'Turno enviado a la cola destino — puedes llamar al siguiente'
                              : 'Turno devuelto a la fila — puedes llamar al siguiente'
                        ).then((ok) => {
                          if (ok) {
                            setReencolarAbierto(false)
                            setMotivoReencolado('OTRO_TRAMITE')
                          }
                        })
                      }}
                    >
                      Confirmar
                    </button>
                    <button
                      type="button"
                      className="rounded border border-slate-300 px-2 py-1.5 text-xs disabled:opacity-40"
                      disabled={busy}
                      onClick={() => setReencolarAbierto(false)}
                    >
                      Cancelar
                    </button>
                  </div>
                </div>
              ) : null}

              {msg ? <p className="text-xs text-slate-600">{msg}</p> : null}
              {error ? <p className="text-xs text-red-700">{error}</p> : null}
            </section>
            ) : null}

            {mostrarEspacioFormulario ? (
              <section className="siac-form-panel min-w-0 flex-1 space-y-2 p-3">
                <p className="siac-field-label">Formulario de atención</p>
                {mostrarFormularioAtus ? (
                  <FormularioAtusSiac
                    turno={turno}
                    sedeIdInicial={sedeId}
                    currentEmail={auth.user?.email || undefined}
                    currentUid={auth.user?.uid || undefined}
                    canWrite
                    integradoEnVentanilla
                    puedeModificarFicha={canModificarFichaAtus(auth.profile?.roles)}
                    onComprobanteVisible={setAtusComprobanteAbierto}
                    onResuelto={(info) => {
                      setReencolarAbierto(false)
                      if (info.tipo === 'gestion') {
                        setMsg('Gestión registrada')
                        return
                      }
                      setTurno(null)
                      setMsg('Registro ATUS completado — turno reencolado')
                    }}
                  />
                ) : turnoEsAtusSinPermiso ||
                  (esColaRegistro(colaSeleccionada) && !auth.canAccess('ATUS')) ? (
                  <div className="flex min-h-[20rem] items-center justify-center rounded border border-dashed border-amber-300 bg-amber-50 p-4 text-center text-sm text-amber-900">
                    {turnoEsAtusSinPermiso
                      ? 'Este turno es de Atención al Usuario y su cuenta no tiene el módulo ATUS habilitado. Solicite el permiso en Mantenimiento → Usuarios.'
                      : 'Cola de Atención al Usuario seleccionada, pero su cuenta no tiene el módulo ATUS habilitado.'}
                  </div>
                ) : null}
              </section>
            ) : null}

            {verColEspera ? (
            <aside
              className={`siac-form-panel w-full shrink-0 space-y-2 p-3 ${
                mostrarEspacioFormulario ? 'lg:w-56 xl:w-64' : 'lg:min-w-0 lg:flex-1'
              }`}
            >
              <p className="siac-field-label">
                En espera {enEspera.length ? `(${enEspera.length})` : ''}
                {esRuOperando ? ' · sede completa (RU)' : mixto ? ' · mixto' : ''}
              </p>
              {loading ? (
                <p className="text-sm text-slate-500">Conectando…</p>
              ) : enEspera.length === 0 ? (
                <p className="text-sm text-slate-500">
                  {t('ventanilla.filaVacia', 'No hay turnos en espera')}
                </p>
              ) : (
                <>
                  <ul className="max-h-[28rem] space-y-1 overflow-y-auto">
                    {enEspera.slice(0, maxFilaVisible).map((e) => {
                      const marcado = grupoIds.includes(e.turnoId)
                      return (
                        <li
                          key={e.turnoId}
                          className={`flex items-start gap-2 rounded px-2 py-1 ${
                            e.prioridad
                              ? 'bg-mtps-priority/10 text-mtps-priority'
                              : 'text-mtps-navy'
                          }`}
                        >
                          <input id={`ventanillapage-marcado-${e.turnoId}`} name={`ventanillapage-marcado-${e.turnoId}`}
                            type="checkbox"
                            className="mt-1 accent-mtps-navy"
                            checked={marcado}
                            onChange={() => {
                              setGrupoIds((prev) =>
                                marcado
                                  ? prev.filter((id) => id !== e.turnoId)
                                  : [...prev, e.turnoId]
                              )
                            }}
                            aria-label={`Seleccionar ${e.codigo} para reencolar`}
                          />
                          <span className="min-w-0 flex-1">
                            <span className="font-display text-lg font-bold leading-tight">
                              {e.codigo}
                              {e.prioridad ? (
                                <span className="ml-2 text-xs font-medium">preferencial</span>
                              ) : null}
                            </span>
                            {esRuOperando || mixto ? (
                              <span className="block text-[10px] font-normal text-slate-500">
                                <span className="truncate">{nombreColaEspera(e.colaId)}</span>
                                {e.grupoId ? (
                                  <span className="mt-0.5 block font-mono text-sky-700">
                                    grupo {e.grupoId}
                                    {e.grupoEsRepresentante ? ' · REP' : ''}
                                  </span>
                                ) : null}
                              </span>
                            ) : e.grupoId ? (
                              <span className="block font-mono text-[10px] font-normal text-sky-700">
                                {e.grupoId}
                                {e.grupoEsRepresentante ? ' · REP' : ''}
                              </span>
                            ) : null}
                          </span>
                          {e.grupoId ? (
                            <button
                              type="button"
                              className="shrink-0 rounded border border-sky-300 bg-white px-1.5 py-0.5 text-[10px] font-semibold text-sky-800"
                              title="Seleccionar todo el grupo empresa"
                              onClick={() => {
                                const gid = e.grupoId
                                const ids = enEspera
                                  .filter((x) => x.grupoId && x.grupoId === gid)
                                  .map((x) => x.turnoId)
                                setGrupoIds(ids)
                                setGrupoAbierto(true)
                              }}
                            >
                              Grupo
                            </button>
                          ) : null}
                        </li>
                      )
                    })}
                  </ul>
                  {enEspera.length > maxFilaVisible ? (
                    <p className="text-[10px] text-slate-500">
                      Mostrando {maxFilaVisible} de {enEspera.length}
                    </p>
                  ) : null}
                  {grupoIds.length > 0 ? (
                    <div className="space-y-2 rounded border border-sky-200 bg-sky-50 p-2">
                      <p className="text-[11px] font-medium text-sky-950">
                        {grupoIds.length === 1
                          ? '1 turno seleccionado — reencolar individual'
                          : `Grupo: ${grupoIds.length} turnos — enviar a otra área`}
                      </p>
                      {!grupoAbierto ? (
                        <button
                          type="button"
                          className="w-full rounded bg-sky-700 px-2 py-1 text-xs font-semibold text-white"
                          onClick={() => setGrupoAbierto(true)}
                        >
                          {grupoIds.length === 1 ? 'Reencolar turno…' : 'Reencolar grupo…'}
                        </button>
                      ) : (
                        <>
                          <select id="ventanillapage-grupocoladestino" name="ventanillapage-grupocoladestino"
                            className="w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs"
                            value={grupoColaDestino}
                            onChange={(e) => setGrupoColaDestino(e.target.value)}
                          >
                            <option value="">Cola destino…</option>
                            {colasSede
                              .filter((c) => c.activo !== false)
                              .map((c) => (
                                <option key={c.colaId} value={c.colaId}>
                                  {c.nombre} ({c.prefijoTicket})
                                </option>
                              ))}
                          </select>
                          {grupoIds.length === 1 ? (
                            <select id="ventanillapage-motivoreencolado-2" name="ventanillapage-motivoreencolado-2"
                              className="w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs"
                              value={motivoReencolado}
                              onChange={(e) =>
                                setMotivoReencolado(
                                  e.target.value as NonNullable<ReencolarOpciones['motivo']>
                                )
                              }
                            >
                              <option value="OTRO_TRAMITE">Otro trámite (fila normal)</option>
                              <option value="CORRECCION">
                                Corrección / error (prioridad + mismo agente)
                              </option>
                              <option value="GRUPO">Grupo / fase (prioridad)</option>
                            </select>
                          ) : null}
                          <div className="flex gap-1">
                            <button
                              type="button"
                              className="flex-1 rounded bg-sky-700 px-2 py-1 text-xs font-semibold text-white disabled:opacity-40"
                              disabled={busy || !grupoColaDestino}
                              onClick={() => {
                                const ids = [...grupoIds]
                                const dest = grupoColaDestino
                                const motivo =
                                  ids.length === 1 ? motivoReencolado : ('GRUPO' as const)
                                void ejecutar(
                                  async () => {
                                    if (ids.length === 1) {
                                      await reencolarTurno(
                                        ids[0],
                                        dest,
                                        undefined,
                                        agente,
                                        { motivo }
                                      )
                                      return null
                                    }
                                    const r = await reencolarTurnosLote(
                                      ids,
                                      dest,
                                      agente,
                                      { motivo: 'GRUPO', prioridad: true }
                                    )
                                    if (r.errores.length) {
                                      throw new Error(
                                        `${r.ok.length} ok, ${r.errores.length} error(es): ${r.errores[0]?.message}`
                                      )
                                    }
                                    return null
                                  },
                                  ids.length === 1 ? 'Turno reencolado' : 'Grupo reencolado',
                                  ids.length === 1
                                    ? 'Turno enviado a la cola destino'
                                    : `${ids.length} turnos enviados con prioridad`
                                ).then((ok) => {
                                  if (ok) {
                                    setGrupoIds([])
                                    setGrupoAbierto(false)
                                    setGrupoColaDestino('')
                                    setMotivoReencolado('OTRO_TRAMITE')
                                  }
                                })
                              }}
                            >
                              Confirmar
                            </button>
                            <button
                              type="button"
                              className="rounded border border-slate-300 px-2 py-1 text-xs"
                              onClick={() => {
                                setGrupoAbierto(false)
                                setGrupoIds([])
                                setGrupoColaDestino('')
                              }}
                            >
                              Cancelar
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  ) : null}
                </>
              )}

              <div className="border-t border-mtps-line pt-2 text-xs text-slate-500">
                <p>
                  Emitidos hoy en la cola:{' '}
                  <strong className="text-mtps-navy">
                    {estados.reduce((n, e) => n + (e.totalEmitidos || 0), 0)}
                  </strong>
                  {esRuOperando ? (
                    <span className="text-slate-400"> (suma sede)</span>
                  ) : null}                </p>
                <p>
                  Atendidos por mí hoy:{' '}
                  <strong className="text-mtps-navy">{atendidosPorMi}</strong>
                </p>
                <p className="mt-1 text-[10px] leading-snug text-slate-400">
                  {esRuOperando
                    ? 'RU ve todas las colas de la sede. Marque turnos en espera para reencolar individual o en grupo (sin llamar).'
                    : 'DUI incompleto: use cola Registro (ATUS). Corrección/error: Reencolar → Corrección. Grupo: marque turnos en espera.'}
                </p>
              </div>
            </aside>
            ) : null}
          </div>
          </>
        )}
      </div>
    </MaintenanceGate>
  )
}
