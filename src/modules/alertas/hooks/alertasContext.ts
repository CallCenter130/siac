import { createContext } from 'react'
import type { PausaRegistroCc } from '@/modules/callcenter/lib/pausasCc'
import type { SiacAlertaVista } from '../types'

export type DecisionSolicitudPausaCampanita = 'AUTORIZAR' | 'RECHAZAR'

export type AlertasContextValue = {
  alertas: SiacAlertaVista[]
  cintillo: SiacAlertaVista[]
  noVistas: number
  ready: boolean
  /** Mensajes CC que exigen confirmar lectura (bloqueantes). */
  pendientesAck: SiacAlertaVista[]
  /** Id de vista forzada en el modal de acuse (campana/cintillo). */
  ackFocusId: string | null
  /** Solicitudes de pausa (p. ej. Descanso) visibles en la campanita del supervisor/jefe. */
  solicitudesPausaPendientes: PausaRegistroCc[]
  solicitudPausaBusy: boolean
  solicitudPausaError: string | null
  resolverSolicitudPausa: (
    pausa: PausaRegistroCc,
    decision: DecisionSolicitudPausaCampanita,
    motivo?: string
  ) => Promise<void>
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
  solicitudesPausaPendientes: [],
  solicitudPausaBusy: false,
  solicitudPausaError: null,
  resolverSolicitudPausa: async () => undefined,
  refreshVistas: () => undefined,
  markAllVistas: () => undefined,
  markVista: () => undefined,
  markAtendida: () => undefined,
  confirmLectura: async () => undefined,
  solicitarConfirmacion: () => undefined,
})
