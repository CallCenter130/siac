import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { useAuth, useFichaPersonalConfig, useSystemStatus } from '@/core'
import { registrarAlertaEvento, subscribeAlertasManualesActivas } from '../api/alertasSiac'
import {
  buildAlertasAutomaticas,
  countAlertasNoVistas,
  manualesAVista,
  markAlertasVistas,
  mergeAlertas,
} from '../lib/alertasLogic'
import type { SiacAlertaManual } from '../types'
import { AlertasContext, type AlertasContextValue } from './alertasContext'

export function AlertasProvider({ children }: { children: ReactNode }) {
  const auth = useAuth()
  const { status } = useSystemStatus()
  const { config: fichaConfig } = useFichaPersonalConfig()
  const [manuales, setManuales] = useState<SiacAlertaManual[]>([])
  const [vistasTick, setVistasTick] = useState(0)
  const [ready, setReady] = useState(false)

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

  const noVistas = useMemo(() => {
    void vistasTick
    return countAlertasNoVistas(alertas)
  }, [alertas, vistasTick])

  const actor = useMemo(
    () => ({
      uid: auth.profile?.uid || auth.user?.uid || '',
      email: auth.user?.email || auth.profile?.email || '',
    }),
    [auth.profile?.uid, auth.profile?.email, auth.user?.uid, auth.user?.email]
  )

  const value = useMemo<AlertasContextValue>(
    () => ({
      alertas,
      cintillo,
      noVistas,
      ready,
      refreshVistas: () => setVistasTick((n) => n + 1),
      markAllVistas: () => {
        const ids = alertas.map((a) => a.id)
        markAlertasVistas(ids)
        setVistasTick((n) => n + 1)
        if (actor.uid) {
          for (const id of ids) {
            void registrarAlertaEvento({
              alertaKey: id,
              tipo: 'visto',
              uid: actor.uid,
              email: actor.email,
              accion: 'marcar_leidas',
            })
          }
        }
      },
      markVista: (id: string) => {
        markAlertasVistas([id])
        setVistasTick((n) => n + 1)
        if (actor.uid) {
          void registrarAlertaEvento({
            alertaKey: id,
            tipo: 'visto',
            uid: actor.uid,
            email: actor.email,
            accion: 'abrir',
          })
        }
      },
      markAtendida: (id: string, detalle?: string) => {
        markAlertasVistas([id])
        setVistasTick((n) => n + 1)
        if (actor.uid) {
          void registrarAlertaEvento({
            alertaKey: id,
            tipo: 'atendido',
            uid: actor.uid,
            email: actor.email,
            accion: 'atender',
            detalle,
          })
        }
      },
    }),
    [alertas, cintillo, noVistas, ready, actor]
  )

  return <AlertasContext.Provider value={value}>{children}</AlertasContext.Provider>
}
