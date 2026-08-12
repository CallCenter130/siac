import { createContext } from 'react'
import type { SiacAlertaVista } from '../types'

export type AlertasContextValue = {
  alertas: SiacAlertaVista[]
  cintillo: SiacAlertaVista[]
  noVistas: number
  ready: boolean
  refreshVistas: () => void
  markAllVistas: () => void
  markVista: (id: string) => void
  /** Marca vista + registra atención (qué hizo) en Firestore. */
  markAtendida: (id: string, detalle?: string) => void
}

export const AlertasContext = createContext<AlertasContextValue>({
  alertas: [],
  cintillo: [],
  noVistas: 0,
  ready: false,
  refreshVistas: () => undefined,
  markAllVistas: () => undefined,
  markVista: () => undefined,
  markAtendida: () => undefined,
})
