import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { useAuth, useFichaPersonalConfig, useSystemStatus } from '@/core'
import {
  ACCION_CONFIRMAR_LECTURA,
  fetchAlertasEventos,
  registrarAlertaEvento,
  subscribeAlertasManualesActivas,
  uidsConAcuseLectura,
} from '../api/alertasSiac'
import {
  alertasPendientesAck,
  buildAlertasAutomaticas,
  countAlertasNoVistas,
  manualesAVista,
  markAlertasVistas,
  mergeAlertas,
} from '../lib/alertasLogic'
import type { SiacAlertaManual } from '../types'
import { AlertasContext, type AlertasContextValue } from './alertasContext'
import { MensajeCcAckModal } from '../components/MensajeCcAckModal'

export function AlertasProvider({ children }: { children: ReactNode }) {
  const auth = useAuth()
  const { status } = useSystemStatus()
  const { config: fichaConfig } = useFichaPersonalConfig()
  const [manuales, setManuales] = useState<SiacAlertaManual[]>([])
  const [acksConfirmados, setAcksConfirmados] = useState<Set<string>>(() => new Set())
  const [vistasTick, setVistasTick] = useState(0)
  const [ready, setReady] = useState(false)
  const [ackBusy, setAckBusy] = useState(false)

  useEffect(() => {
    if (!auth.isStaffRegistered) {
      setManuales([])
      setReady(true)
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

  const actor = useMemo(
    () => ({
      uid: auth.profile?.uid || auth.user?.uid || '',
      email: auth.user?.email || auth.profile?.email || '',
    }),
    [auth.profile?.uid, auth.profile?.email, auth.user?.uid, auth.user?.email]
  )

  // Cargar acuses de lectura del usuario para mensajes requireAck activos.
  useEffect(() => {
    if (!auth.isStaffRegistered || !actor.uid) {
      setAcksConfirmados(new Set())
      return
    }
    const requireKeys = manuales.filter((m) => m.requireAck && m.activa).map((m) => m.alertaId)
    if (!requireKeys.length) {
      setAcksConfirmados(new Set())
      return
    }
    let cancelled = false
    void (async () => {
      try {
        const eventos = await fetchAlertasEventos({ max: 500 })
        if (cancelled) return
        const byAlerta = uidsConAcuseLectura(eventos, requireKeys)
        const mine = new Set<string>()
        for (const key of requireKeys) {
          if (byAlerta.get(key)?.has(actor.uid)) mine.add(key)
        }
        setAcksConfirmados(mine)
      } catch {
        if (!cancelled) setAcksConfirmados(new Set())
      }
    })()
    return () => {
      cancelled = true
    }
  }, [auth.isStaffRegistered, actor.uid, manuales])

  const alertas = useMemo(() => {
    const auto = buildAlertasAutomaticas({
      profile: auth.profile,
      systemStatus: status,
      fichaConfigEnabled: fichaConfig.enabled,
    })
    const man = manualesAVista(manuales, auth.profile)
    return mergeAlertas(auto, man)
  }, [auth.profile, status, fichaConfig.enabled, manuales])

  const cintillo = useMemo(() => alertas.filter((a) => a.mostrarCintillo), [alertas])

  const pendientesAck = useMemo(
    () => alertasPendientesAck(alertas, acksConfirmados),
    [alertas, acksConfirmados]
  )

  const noVistas = useMemo(() => {
    void vistasTick
    return countAlertasNoVistas(alertas, acksConfirmados)
  }, [alertas, acksConfirmados, vistasTick])

  const value = useMemo<AlertasContextValue>(
    () => ({
      alertas,
      cintillo,
      noVistas,
      ready,
      pendientesAck,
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
        if (a?.requireAck) return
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
        if (a?.requireAck) return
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
      confirmLectura: async (vistaId: string) => {
        const a = alertas.find((x) => x.id === vistaId)
        const alertaKey = a?.alertaId
        if (!alertaKey || !actor.uid) return
        await registrarAlertaEvento({
          alertaKey,
          tipo: 'atendido',
          uid: actor.uid,
          email: actor.email,
          accion: ACCION_CONFIRMAR_LECTURA,
          detalle: 'Confirmó lectura del mensaje Call Center',
        })
        setAcksConfirmados((prev) => new Set(prev).add(alertaKey))
        markAlertasVistas([vistaId])
        setVistasTick((n) => n + 1)
      },
    }),
    [alertas, cintillo, noVistas, ready, pendientesAck, actor]
  )

  const pendienteActual = pendientesAck[0] || null

  async function onConfirmAck() {
    if (!pendienteActual || ackBusy) return
    setAckBusy(true)
    try {
      await value.confirmLectura(pendienteActual.id)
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
          pendientesCount={pendientesAck.length}
          busy={ackBusy}
          onConfirm={() => void onConfirmAck()}
        />
      ) : null}
    </AlertasContext.Provider>
  )
}
