/**
 * Estado de «Pendientes del supervisor»: carga acotada cada 10 min (y al volver a la pestaña
 * si pasaron ≥ 2 min), listener de solicitudes de pausa pendientes, reloj local de 30 s
 * (sin lecturas) y marcas manuales guardadas en Firestore (ccPendientesSupMarcas).
 */
import { useDirectorioNombresColaboradores } from '@/core/colaboradores/useDirectorioNombresColaboradores'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { loadSiacOperativo } from '@/modules/mantenimiento/api/siacOperativo'
import { subscribePausasAbiertasEquipoCc } from '@/modules/callcenter/api/pausasCc'
import { esPausaPendienteCc } from '@/modules/callcenter/lib/pausasCc'
import { cargarPendientesSupervisorCc, type CargaPendientesSup } from '../api/pendientesSupervisorCc'
import { METAS_SUPERVISION_DEFAULTS, type MetasSupervisionCc } from '../lib/gestionSupervisionCc'
import {
  detectarHallazgosRepetidosCc,
  periodosHallazgosEnCursoCc,
} from '@/modules/callcenter/lib/hallazgosCalidadCc'
import { guardarMarcasSupDia, guardarRevisionJefaturaSup, leerMarcasSupDia, type MarcasSupDia } from '../api/marcasPendientesSupCc'
import {
  listarAlertasQuitadasDeSupervisorSup,
  listarAlertasQuitadasSup,
} from '../api/alertasQuitadasSupCc'
import {
  buscarAlertaQuitadaSup,
  mapaAlertasQuitadasSup,
  type AlertaQuitadaSup,
} from '../lib/alertasQuitadasSupCc'
import { guardarAlertaQuitadaSup } from '../api/alertasQuitadasSupCc'
import type { MotivoQuitarAlertaSup, TipoAlertaQuitadaSup } from '../lib/alertasQuitadasSupCc'
import { cargarAlertasJefaturaSup, type CargaAlertasJefaturaSup } from '../api/alertasJefaturaSupCc'
import {
  calcularAlertasJefaturaSup,
  revisionesVerificadasSup,
  tareasRevisionJefaturaSup,
  type AlertasJefaturaSup,
} from '../lib/alertasJefaturaSupCc'
import { ordenarTareasSup } from '../lib/pendientesSupervisorCc'
import {
  agruparGestionesLargasSup,
  calcularPendientesSup,
  resumirPendientesSup,
  type PausaPendienteSup,
  type TareaSup,
} from '../lib/pendientesSupervisorCc'

const REFRESCO_MS = 10 * 60_000
const REFRESCO_MIN_AL_VOLVER_MS = 2 * 60_000

export function fechaSvDeMs(ms: number): string {
  return new Date(ms - 6 * 3600_000).toISOString().slice(0, 10)
}

export function usePendientesSupervisorCc(opts: {
  enabled: boolean
  email: string
  esSupervisorOperativo: boolean
  /** ROOT, ADMIN o JEFE_CC: además carga «Supervisores que requieren atención». */
  esJefatura?: boolean
  /** Slots de corte guardados hoy ('06', '09', …): salen del scheduler que ya corre en la página. */
  cortesHechos: string[]
}) {
  const { enabled, email, esSupervisorOperativo, cortesHechos, esJefatura = false } = opts
  const [ahoraMs, setAhoraMs] = useState(() => Date.now())
  const [carga, setCarga] = useState<(CargaPendientesSup & { hoy: string }) | null>(null)
  const [cargando, setCargando] = useState(false)
  const [ultimaCargaMs, setUltimaCargaMs] = useState(0)
  const [metas, setMetas] = useState<MetasSupervisionCc>(METAS_SUPERVISION_DEFAULTS)
  const [pausas, setPausas] = useState<PausaPendienteSup[]>([])
  const [marcasDoc, setMarcasDoc] = useState<MarcasSupDia>({})
  const [errorMarca, setErrorMarca] = useState<string | null>(null)
  const ocupado = useRef(false)
  const ultimaRef = useRef(0)
  useEffect(() => {
    ultimaRef.current = ultimaCargaMs
  }, [ultimaCargaMs])
  const hoy = fechaSvDeMs(ahoraMs)

  useEffect(() => {
    if (!enabled) return
    const id = window.setInterval(() => setAhoraMs(Date.now()), 30_000)
    return () => window.clearInterval(id)
  }, [enabled])

  useEffect(() => {
    if (!enabled) return
    let off = false
    void loadSiacOperativo()
      .then((cfg) => {
        if (!off) setMetas(cfg.metasSupervisionCc)
      })
      .catch(() => undefined)
    return () => {
      off = true
    }
  }, [enabled])

  useEffect(() => {
    if (!enabled) return
    return subscribePausasAbiertasEquipoCc(
      (rows) =>
        setPausas(
          rows
            .filter((p) => esPausaPendienteCc(p) && p.solicitadoEn)
            .map((p) => ({ id: p.id, agenteEmail: p.agenteEmail, solicitadoEn: String(p.solicitadoEn) }))
        ),
      () => setPausas([]),
      hoy,
      { incluirPendientes: true }
    )
  }, [enabled, hoy])

  // Marcas propias del día (una lectura por día y por sesión; se guardan en Firestore).
  useEffect(() => {
    if (!enabled || !email) return
    let off = false
    void leerMarcasSupDia(hoy, email)
      .then((m) => {
        if (!off) setMarcasDoc(m)
      })
      .catch(() => {
        if (!off) setMarcasDoc({})
      })
    return () => {
      off = true
    }
  }, [enabled, email, hoy])

  const marcas = useMemo(
    () => Object.fromEntries(Object.entries(marcasDoc).map(([k, v]) => [k, v.revisadas ?? 1])),
    [marcasDoc]
  )


  const recargar = useCallback(async () => {
    if (!enabled || ocupado.current) return
    ocupado.current = true
    setCargando(true)
    try {
      const dia = fechaSvDeMs(Date.now())
      const r = await cargarPendientesSupervisorCc({ hoy: dia })
      setCarga({ ...r, hoy: dia })
      setUltimaCargaMs(Date.now())
    } finally {
      ocupado.current = false
      setCargando(false)
    }
  }, [enabled])

  useEffect(() => {
    if (!enabled) return
    void recargar()
    const id = window.setInterval(() => void recargar(), REFRESCO_MS)
    const alVolver = () => {
      if (document.visibilityState === 'visible' && Date.now() - ultimaRef.current > REFRESCO_MIN_AL_VOLVER_MS) {
        void recargar()
      }
    }
    document.addEventListener('visibilitychange', alVolver)
    return () => {
      window.clearInterval(id)
      document.removeEventListener('visibilitychange', alVolver)
    }
  }, [enabled, recargar])

  // Cambió el día con la página abierta: recargar los datos del nuevo día.
  useEffect(() => {
    if (enabled && carga && carga.hoy !== hoy) void recargar()
  }, [enabled, carga, hoy, recargar])

  const datosDelDia = carga && carga.hoy === hoy ? carga : null

  // Alertas de jefatura: se recalculan cuando cambia la carga de «Pendientes» (cada 10 min).
  const [revisionesLocales, setRevisionesLocales] = useState<Record<string, string | null>>({})
  const [cargaJef, setCargaJef] = useState<(CargaAlertasJefaturaSup & { para: number }) | null>(null)
  const [quitadas, setQuitadas] = useState<AlertaQuitadaSup[]>([])
  // Alertas quitadas por la jefatura: jefatura lee todas; el supervisor solo las suyas y las del equipo.
  const cargarQuitadas = useCallback(async () => {
    if (!enabled || !email) return
    const dia = fechaSvDeMs(Date.now())
    const desde = new Date(`${dia}T12:00:00Z`)
    desde.setUTCDate(desde.getUTCDate() - 70)
    const d0 = desde.toISOString().slice(0, 10)
    try {
      if (esJefatura) {
        setQuitadas(await listarAlertasQuitadasSup(d0, dia))
      } else {
        const [mias, equipo] = await Promise.all([
          listarAlertasQuitadasDeSupervisorSup(d0, dia, email),
          listarAlertasQuitadasDeSupervisorSup(d0, dia, ''),
        ])
        setQuitadas([...mias, ...equipo])
      }
    } catch {
      setQuitadas([])
    }
  }, [enabled, email, esJefatura])

  useEffect(() => {
    void cargarQuitadas()
  }, [cargarQuitadas, ultimaCargaMs])

  const mapaQuitadas = useMemo(() => mapaAlertasQuitadasSup(quitadas), [quitadas])
  useEffect(() => {
    if (!enabled || !esJefatura || !datosDelDia) return
    let off = false
    void cargarAlertasJefaturaSup({ hoy: datosDelDia.hoy, hoyDatos: datosDelDia })
      .then((r) => {
        if (!off) setCargaJef({ ...r, para: ultimaCargaMs })
      })
      .catch(() => undefined)
    return () => {
      off = true
    }
  }, [enabled, esJefatura, datosDelDia, ultimaCargaMs])

  const alertasJefatura: AlertasJefaturaSup | null = useMemo(() => {
    if (!esJefatura || !cargaJef || cargaJef.hoy !== hoy) return null
    return calcularAlertasJefaturaSup({ ...cargaJef, ahoraMs, metas, quitadas })
  }, [esJefatura, cargaJef, hoy, ahoraMs, metas, quitadas])

  const hallazgosRepetidos = useMemo(() => {
    if (!enabled || !carga) return []
    return detectarHallazgosRepetidosCc(
      carga.qaPeriodo ?? [],
      carga.coachingsPeriodo ?? [],
      periodosHallazgosEnCursoCc(carga.hoy, {
        umbralCiclo: metas.hallazgoRepetidoCiclo,
        umbralMes: metas.hallazgoRepetidoMes,
      })
    )
  }, [enabled, carga, metas])

  const tareas: TareaSup[] = useMemo(() => {
    if (!enabled || !datosDelDia) return []
    return calcularPendientesSup({
      hoy,
      ahoraMs,
      email,
      esSupervisorOperativo,
      metas,
      checklists: datosDelDia.checklists,
      huddles: datosDelDia.huddles,
      cortesHechos,
      qa: datosDelDia.qa,
      coachings: datosDelDia.coachings,
      agentes: datosDelDia.agentes,
      capturas: datosDelDia.capturas,
      flashes: datosDelDia.flashes,
      incidentes: datosDelDia.incidentes,
      pausasPendientes: pausas,
      gestionesLargas: datosDelDia.gestionesLargas,
      marcas,
      qaRetro: datosDelDia.qaRetro,
      hallazgosRepetidos,
      correccionesAbiertas: datosDelDia.correccionesAbiertas,
    })
  }, [enabled, datosDelDia, hoy, ahoraMs, email, esSupervisorOperativo, metas, cortesHechos, pausas, marcas, hallazgosRepetidos])

  // Alertas de hoy quitadas por la jefatura: salen de la lista, la franja y los contadores para todos.
  const tareasFiltradas: TareaSup[] = useMemo(
    () => tareas.filter((t) => !buscarAlertaQuitadaSup(mapaQuitadas, hoy, t.id, email)),
    [tareas, mapaQuitadas, hoy, email]
  )

  const tareasConJefatura: TareaSup[] = useMemo(() => {
    if (!esJefatura || !datosDelDia) return tareasFiltradas
    // Revisiones semanales: sin hora límite; se arrastran hasta que el jefe las verifica.
    const verificadas = revisionesVerificadasSup(cargaJef?.marcas ?? [], email)
    // Marcas de la sesión aún no reflejadas en la carga de jefatura (recién pulsadas hoy).
    for (const [jueves, en] of Object.entries(revisionesLocales)) {
      if (en) verificadas[jueves] = en
      else delete verificadas[jueves]
    }
    const ts = tareasRevisionJefaturaSup({ hoy, ahoraMs, verificadas }).filter(
      (t) => !buscarAlertaQuitadaSup(mapaQuitadas, t.id.slice(t.id.indexOf(':') + 1), t.id, '')
    )
    return ts.length ? ordenarTareasSup([...tareasFiltradas, ...ts]) : tareasFiltradas
  }, [esJefatura, datosDelDia, tareasFiltradas, hoy, ahoraMs, email, cargaJef, revisionesLocales, mapaQuitadas])

  const { directorio: directorioNombres } = useDirectorioNombresColaboradores()
  const gruposLargos = useMemo(
    () => agruparGestionesLargasSup(datosDelDia?.gestionesLargas ?? [], undefined, directorioNombres),
    [datosDelDia, directorioNombres]
  )
  const totalLargas = gruposLargos.reduce((a, g) => a + g.cantidad, 0)

  const marcar = useCallback(
    (id: string, valor: number | null) => {
      const next: MarcasSupDia = { ...marcasDoc }
      if (valor == null) delete next[id]
      else next[id] = { en: new Date().toISOString(), revisadas: valor }
      setMarcasDoc(next)
      setErrorMarca(null)
      void guardarMarcasSupDia(hoy, email, next).catch((e) => {
        setErrorMarca(`No se pudo guardar la marca: ${e instanceof Error ? e.message : 'error'}`)
      })
    },
    [marcasDoc, email, hoy]
  )

  /** Marca o desmarca una revisión semanal de la jefatura (se guarda en el doc del jueves). */
  const marcarRevision = useCallback(
    (id: string, verificada: boolean) => {
      const jueves = id.slice(id.indexOf(':') + 1)
      setRevisionesLocales((prev) => ({ ...prev, [jueves]: verificada ? new Date().toISOString() : null }))
      setErrorMarca(null)
      void guardarRevisionJefaturaSup(jueves, email, id, verificada).catch((e) => {
        setErrorMarca(`No se pudo guardar la marca: ${e instanceof Error ? e.message : 'error'}`)
      })
    },
    [email]
  )

  /** Jefatura: quita (activa = true) o reactiva (activa = false) una alerta, con motivo obligatorio. */
  const guardarQuitada = useCallback(
    async (a: {
      fecha: string
      tareaId: string
      supervisorEmail: string
      tipo: TipoAlertaQuitadaSup
      motivo: MotivoQuitarAlertaSup
      comentario: string
      activa: boolean
    }) => {
      if (!esJefatura || !email) return
      setErrorMarca(null)
      try {
        const row = await guardarAlertaQuitadaSup({ ...a, quitadaPorEmail: email })
        setQuitadas((prev) => [
          ...prev.filter(
            (x) => !(x.fecha === row.fecha && x.tareaId === row.tareaId && x.supervisorEmail === row.supervisorEmail)
          ),
          row,
        ])
      } catch (e) {
        setErrorMarca(`No se pudo guardar: ${e instanceof Error ? e.message : 'error'}`)
        throw e
      }
    },
    [esJefatura, email]
  )

  const resumenJef = useMemo(() => resumirPendientesSup(tareasConJefatura), [tareasConJefatura])

  return {
    tareas: tareasConJefatura,
    resumen: resumenJef,
    alertasJefatura,
    avisosJefatura: cargaJef?.avisos ?? [],
    gruposLargos,
    totalLargas,
    avisos: datosDelDia?.avisos ?? [],
    cargando,
    cargada: datosDelDia != null,
    ultimaCargaMs,
    ahoraMs,
    recargar,
    marcar,
    marcarRevision,
    hoy,
    marcas,
    errorMarca,
    esJefatura,
    yoEmail: email,
    quitadas,
    mapaQuitadas,
    guardarQuitada,
  }
}

export type EstadoPendientesSup = ReturnType<typeof usePendientesSupervisorCc>
