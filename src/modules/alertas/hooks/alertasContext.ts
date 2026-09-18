import { createContext } from 'react'
import type { SiacAlertaVista } from '../types'

export type AlertasContextValue = {
  alertas: SiacAlertaVista[]
  cintillo: SiacAlertaVista[]
  noVistas: number
  ready: boolean
  /** Mensajes CC que exigen confirmar lectura (bloqueantes). */
  pendientesAck: SiacAlertaVista[]
  refreshVistas: () => void
  markAllVistas: () => void
  markVista: (id: string) => void
  /** Marca vista + registra atención (qué hizo) en Firestore. */
  markAtendida: (id: string, detalle?: string) => void
  /** Acuse formal de mensaje Call Center. */
  confirmLectura: (vistaId: string) => Promise<void>
}

export const AlertasContext = createContext<AlertasContextValue>({
  alertas: [],
  cintillo: [],
  noVistas: 0,
  ready: false,
  pendientesAck: [],
  refreshVistas: () => undefined,
  markAllVistas: () => undefined,
  markVista: () => undefined,
  markAtendida: () => undefined,
  confirmLectura: async () => undefined,
})
