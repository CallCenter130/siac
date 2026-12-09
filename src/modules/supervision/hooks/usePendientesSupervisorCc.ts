/**
 * Estado de «Pendientes del supervisor»: carga acotada cada 10 min (y al volver a la pestaña
 * si pasaron ≥ 2 min), listener de solicitudes de pausa pendientes, reloj local de 30 s
 * (sin lecturas) y marcas manuales guardadas en el navegador.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { loadSiacOperativo } from '@/modules/mantenimiento/api/siacOperativo'
import { subscribePausasAbiertasEquipoCc } from '@/modules/callcenter/api/pausasCc'
import { esPausaPendienteCc } from '@/modules/callcenter/lib/pausasCc'
import { cargarPendientesSupervisorCc, type CargaPendientesSup } from '../api/pendientesSupervisorCc'
import { METAS_SUPERVISION_DEFAULTS, type MetasSupervisionCc } from '../lib/gestionSupervisionCc'
import {
  agruparGestionesLargasSup,
  calcularPendientesSup,
  claveMarcaSup,
  leerMarcasSup,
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
  /** Slots de corte guardados hoy ('06', '09', …): salen del scheduler que ya corre en la página. */
  cortesHechos: string[]
}) {
  const { enabled, email, esSupervisorOperativo, cortesHechos } = opts
  const [ahoraMs, setAhoraMs] = useState(() => Date.now())
  const [carga, setCarga] = useState<(CargaPendientesSup & { hoy: string }) | null>(null)
  const [cargando, setCargando] = useState(false)
  const [ultimaCargaMs, setUltimaCargaMs] = useState(0)
  const [metas, setMetas] = useState<MetasSupervisionCc>(METAS_SUPERVISION_DEFAULTS)
  const [pausas, setPausas] = useState<PausaPendienteSup[]>([])
  const [marcas, setMarcas] = useState<Record<string, number>>({})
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

  useEffect(() => {
    if (typeof window === 'undefined' || !email) return
    try {
      setMarcas(leerMarcasSup(window.localStorage.getItem(claveMarcaSup(email, hoy))))
    } catch {
      setMarcas({})
    }
  }, [email, hoy])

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
    })
  }, [enabled, datosDelDia, hoy, ahoraMs, email, esSupervisorOperativo, metas, cortesHechos, pausas, marcas])

  const resumen = useMemo(() => resumirPendientesSup(tareas), [tareas])
  const gruposLargos = useMemo(
    () => agruparGestionesLargasSup(datosDelDia?.gestionesLargas ?? []),
    [datosDelDia]
  )
  const totalLargas = gruposLargos.reduce((a, g) => a + g.cantidad, 0)

  const marcar = useCallback(
    (id: string, valor: number | null) => {
      setMarcas((prev) => {
        const next = { ...prev }
        if (valor == null) delete next[id]
        else next[id] = valor
        try {
          window.localStorage.setItem(claveMarcaSup(email, hoy), JSON.stringify(next))
        } catch {
          /* sin almacenamiento: la marca vale solo mientras la página está abierta */
        }
        return next
      })
    },
    [email, hoy]
  )

  return {
    tareas,
    resumen,
    gruposLargos,
    totalLargas,
    avisos: datosDelDia?.avisos ?? [],
    cargando,
    cargada: datosDelDia != null,
    ultimaCargaMs,
    ahoraMs,
    recargar,
    marcar,
    marcas,
  }
}

export type EstadoPendientesSup = ReturnType<typeof usePendientesSupervisorCc>
