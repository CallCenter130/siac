import { createContext } from 'react'
import type { SiacAlertaVista } from '../types'

export type AlertasContextValue = {
  alertas: SiacAlertaVista[]
  cintillo: SiacAlertaVista[]
  noVistas: number
  ready: boolean
  /** Mensajes CC que exigen confirmar lectura (bloqueantes). */
  pendientesAck: SiacAlertaVista[]
  /** Id de vista forzada en el modal de acuse (campana/cintillo). */
  ackFocusId: string | null
  refreshVistas: () => void
  markAllVistas: () => void
  markVista: (id: string) => void
  /** Marca vista + registra atención (qué hizo) en Firestore. */
  markAtendida: (id: string, detalle?: string) => void
  /** Acuse formal de mensaje Call Center. */
  confirmLectura: (vistaId: string) => Promise<void>
  /** Abre el modal bloqueante para un mensaje CC concreto. */
  solicitarConfirmacion: (vistaId: string) => void
}

export const AlertasContext = createContext<AlertasContextValue>({
  alertas: [],
  cintillo: [],
  noVistas: 0,
  ready: false,
  pendientesAck: [],
  ackFocusId: null,
  refreshVistas: () => undefined,
  markAllVistas: () => undefined,
  markVista: () => undefined,
  markAtendida: () => undefined,
  confirmLectura: async () => undefined,
  solicitarConfirmacion: () => undefined,
})
