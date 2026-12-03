import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useAuth, useFichaPersonalConfig, useSystemStatus } from '@/core'
import {
  ACCION_CONFIRMAR_LECTURA,
  fetchAcusesLecturaDelUsuario,
  registrarAlertaEvento,
  subscribeAlertasManualesActivas,
} from '../api/alertasSiac'
import {
  alertasParaCintillo,
  alertasPendientesAck,
  buildAlertasAutomaticas,
  countAlertasNoVistas,
  loadAcusesLocales,
  loadAlertasVistas,
  manualesAVista,
  markAcuseLocal,
  markAlertasVistas,
  mergeAlertas,
  saveAcusesLocales,
} from '../lib/alertasLogic'
import { resolverSolicitudPausaCc, subscribePausasAbiertasEquipoCc } from '@/modules/callcenter/api/pausasCc'
import { puedeAutorizarPausaCc, type PausaRegistroCc } from '@/modules/callcenter/lib/pausasCc'
import { solicitudesPausaParaCampanita } from '../lib/solicitudesPausaCampanita'
import type { SiacAlertaManual } from '../types'
import {
  AlertasContext,
  type AlertasContextValue,
  type DecisionSolicitudPausaCampanita,
} from './alertasContext'
import { MensajeCcAckModal } from '../components/MensajeCcAckModal'

export function AlertasProvider({ children }: { children: ReactNode }) {
  const auth = useAuth()
  const { status } = useSystemStatus()
  const { config: fichaConfig } = useFichaPersonalConfig()
  const [manuales, setManuales] = useState<SiacAlertaManual[]>([])
  const [acksConfirmados, setAcksConfirmados] = useState<Set<string>>(() => new Set())
  /** Evita mostrar/ocultar el modal antes de saber si ya hay acuse en Firestore. */
  const [acksHydrated, setAcksHydrated] = useState(false)
  const [ackFocusId, setAckFocusId] = useState<string | null>(null)
  const [vistasTick, setVistasTick] = useState(0)
  const [ready, setReady] = useState(false)
  const [ackBusy, setAckBusy] = useState(false)
  const [solicitudesPausaPendientes, setSolicitudesPausaPendientes] = useState<PausaRegistroCc[]>(
    []
  )
  const [solicitudPausaBusy, setSolicitudPausaBusy] = useState(false)
  const [solicitudPausaError, setSolicitudPausaError] = useState<string | null>(null)
  const ackFetchGen = useRef(0)
  const rolesKey = (auth.profile?.roles || []).join('|')
  const puedeVerSolicitudesPausa = puedeAutorizarPausaCc(auth.profile?.roles)

  useEffect(() => {
    if (!auth.isStaffRegistered) {
      setManuales([])
      setReady(true)
      setAcksHydrated(true)
      setAcksConfirmados(new Set())
      return
    }
    const unsub = subscribeAlertasManualesActivas(
      (rows) => {
        setManuales(rows)
        setReady(true)
      },
      () => {
        setManuales([])
        setReady(true)
      }
    )
    return () => unsub()
  }, [auth.isStaffRegistered])

  useEffect(() => {
    if (!auth.isStaffRegistered || !puedeVerSolicitudesPausa) {
      setSolicitudesPausaPendientes([])
      setSolicitudPausaError(null)
      return
    }
    const roles = rolesKey ? rolesKey.split('|').filter(Boolean) : []
    return subscribePausasAbiertasEquipoCc(
      (rows) => {
        setSolicitudesPausaPendientes(solicitudesPausaParaCampanita(rows, roles))
      },
      () => setSolicitudesPausaPendientes([]),
      undefined,
      { incluirPendientes: true }
    )
  }, [auth.isStaffRegistered, puedeVerSolicitudesPausa, rolesKey])

  const actor = useMemo(
    () => ({
      uid: auth.profile?.uid || auth.user?.uid || '',
      email: auth.user?.email || auth.profile?.email || '',
    }),
    [auth.profile?.uid, auth.profile?.email, auth.user?.uid, auth.user?.email]
  )

  // Clave estable: solo ids requireAck (evita refetch en cada snapshot de objeto nuevo).
  const requireAckKey = useMemo(
    () =>
      manuales
        .filter((m) => m.requireAck && m.activa)
        .map((m) => m.alertaId)
        .sort()
        .join('|'),
    [manuales]
  )

  useEffect(() => {
    if (!auth.isStaffRegistered || !actor.uid) {
      setAcksConfirmados(new Set())
      setAcksHydrated(true)
      return
    }
    const requireKeys = requireAckKey ? requireAckKey.split('|').filter(Boolean) : []
    if (!requireKeys.length) {
      setAcksConfirmados(new Set())
      setAcksHydrated(true)
      return
    }

    const gen = ++ackFetchGen.current
    const locales = loadAcusesLocales(actor.uid)
    setAcksConfirmados((prev) => {
      const next = new Set(prev)
      for (const key of locales) next.add(key)
      return next
    })
    setAcksHydrated(false)
    let cancelled = false
    void (async () => {
      try {
        const server = await fetchAcusesLecturaDelUsuario(actor.uid)
        if (cancelled || gen !== ackFetchGen.current) return
        setAcksConfirmados((prev) => {
          const merged = new Set<string>([
            ...prev,
            ...loadAcusesLocales(actor.uid),
            ...server,
          ])
          saveAcusesLocales(actor.uid, merged)
          return merged
        })
      } catch {
        if (!cancelled && gen === ackFetchGen.current) {
          setAcksConfirmados((prev) => {
            const next = new Set(prev)
            for (const key of loadAcusesLocales(actor.uid)) next.add(key)
            return next
          })
        }
      } finally {
        if (!cancelled && gen === ackFetchGen.current) setAcksHydrated(true)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [auth.isStaffRegistered, actor.uid, requireAckKey])

  const alertas = useMemo(() => {
    const auto = buildAlertasAutomaticas({
      profile: auth.profile,
      systemStatus: status,
      fichaConfigEnabled: fichaConfig.enabled,
    })
    const man = manualesAVista(manuales, auth.profile)
    return mergeAlertas(auto, man)
  }, [auth.profile, status, fichaConfig.enabled, manuales])

  const cintillo = useMemo(() => {
    void vistasTick
    return alertasParaCintillo(alertas, {
      acksConfirmados,
      acksHydrated,
      vistas: loadAlertasVistas(),
    })
  }, [alertas, acksConfirmados, acksHydrated, vistasTick])

  const pendientesAck = useMemo(
    () => (acksHydrated ? alertasPendientesAck(alertas, acksConfirmados) : []),
    [alertas, acksConfirmados, acksHydrated]
  )

  const noVistas = useMemo(() => {
    void vistasTick
    if (!acksHydrated) {
      const vistasLs = loadAlertasVistas()
      return (
        alertas.filter((a) => a.requireAck).length +
        alertas.filter((a) => !a.requireAck && !vistasLs.has(a.id)).length
      )
    }
    return countAlertasNoVistas(alertas, acksConfirmados)
  }, [alertas, acksConfirmados, acksHydrated, vistasTick])

  const confirmLectura = useCallback(
    async (vistaId: string) => {
      const a = alertas.find((x) => x.id === vistaId)
      const alertaKey = a?.alertaId || vistaId.replace(/^manual:/, '')
      if (!alertaKey || !actor.uid) return
      await registrarAlertaEvento({
        alertaKey,
        tipo: 'atendido',
        uid: actor.uid,
        email: actor.email,
        accion: ACCION_CONFIRMAR_LECTURA,
        detalle: 'Confirmó lectura del mensaje Call Center',
      })
      markAcuseLocal(actor.uid, alertaKey)
      setAcksConfirmados((prev) => new Set(prev).add(alertaKey))
      markAlertasVistas([vistaId.startsWith('manual:') ? vistaId : `manual:${alertaKey}`])
      setAckFocusId((cur) => (cur === vistaId || cur === `manual:${alertaKey}` ? null : cur))
      setVistasTick((n) => n + 1)
    },
    [alertas, actor]
  )

  const solicitarConfirmacion = useCallback((vistaId: string) => {
    const id = vistaId.startsWith('manual:') ? vistaId : `manual:${vistaId}`
    setAckFocusId(id)
  }, [])

  const resolverSolicitudPausa = useCallback(
    async (
      pausa: PausaRegistroCc,
      decision: DecisionSolicitudPausaCampanita,
      motivo?: string
    ) => {
      const supervisorEmail = actor.email
      if (!supervisorEmail) {
        setSolicitudPausaError('Falta el correo del supervisor para resolver la solicitud.')
        throw new Error('Falta el correo del supervisor.')
      }
      setSolicitudPausaBusy(true)
      setSolicitudPausaError(null)
      try {
        await resolverSolicitudPausaCc({
          pausaId: pausa.id,
          decision,
          supervisorEmail,
          motivo,
        })
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e)
        setSolicitudPausaError(msg)
        throw e
      } finally {
        setSolicitudPausaBusy(false)
      }
    },
    [actor.email]
  )

  const value = useMemo<AlertasContextValue>(
    () => ({
      alertas,
      cintillo,
      noVistas,
      ready,
      pendientesAck,
      ackFocusId,
      solicitudesPausaPendientes,
      solicitudPausaBusy,
      solicitudPausaError,
      resolverSolicitudPausa,
      refreshVistas: () => setVistasTick((n) => n + 1),
      markAllVistas: () => {
        const ids = alertas.filter((a) => !a.requireAck).map((a) => a.id)
        markAlertasVistas(ids)
        setVistasTick((n) => n + 1)
        if (actor.uid) {
          for (const a of alertas) {
            if (a.requireAck) continue
            void registrarAlertaEvento({
              alertaKey: a.alertaId || a.id,
              tipo: 'visto',
              uid: actor.uid,
              email: actor.email,
              accion: 'marcar_leidas',
            })
          }
        }
      },
      markVista: (id: string) => {
        const a = alertas.find((x) => x.id === id)
        if (a?.requireAck) {
          solicitarConfirmacion(id)
          return
        }
        markAlertasVistas([id])
        setVistasTick((n) => n + 1)
        if (actor.uid) {
          void registrarAlertaEvento({
            alertaKey: a?.alertaId || id,
            tipo: 'visto',
            uid: actor.uid,
            email: actor.email,
            accion: 'abrir',
          })
        }
      },
      markAtendida: (id: string, detalle?: string) => {
        const a = alertas.find((x) => x.id === id)
        if (a?.requireAck) {
          solicitarConfirmacion(id)
          return
        }
        markAlertasVistas([id])
        setVistasTick((n) => n + 1)
        if (actor.uid) {
          void registrarAlertaEvento({
            alertaKey: a?.alertaId || id,
            tipo: 'atendido',
            uid: actor.uid,
            email: actor.email,
            accion: 'atender',
            detalle,
          })
        }
      },
      confirmLectura,
      solicitarConfirmacion,
    }),
    [
      alertas,
      cintillo,
      noVistas,
      ready,
      pendientesAck,
      ackFocusId,
      solicitudesPausaPendientes,
      solicitudPausaBusy,
      solicitudPausaError,
      resolverSolicitudPausa,
      actor,
      confirmLectura,
      solicitarConfirmacion,
    ]
  )

  const pendienteActual = useMemo(() => {
    if (ackFocusId) {
      const focused =
        alertas.find((a) => a.id === ackFocusId && a.requireAck) ||
        pendientesAck.find((a) => a.id === ackFocusId)
      if (focused) {
        const key = focused.alertaId
        if (key && acksConfirmados.has(key)) return null
        return focused
      }
    }
    if (!acksHydrated) return null
    return pendientesAck[0] || null
  }, [ackFocusId, alertas, pendientesAck, acksConfirmados, acksHydrated])

  async function onConfirmAck() {
    if (!pendienteActual || ackBusy) return
    setAckBusy(true)
    try {
      await confirmLectura(pendienteActual.id)
    } finally {
      setAckBusy(false)
    }
  }

  return (
    <AlertasContext.Provider value={value}>
      {children}
      {pendienteActual ? (
        <MensajeCcAckModal
          alerta={pendienteActual}
          pendientesCount={Math.max(pendientesAck.length, 1)}
          busy={ackBusy}
          onConfirm={() => void onConfirmAck()}
        />
      ) : null}
    </AlertasContext.Provider>
  )
}
