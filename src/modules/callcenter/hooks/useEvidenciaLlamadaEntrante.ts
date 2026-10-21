import { useCallback, useRef } from 'react'
import { useAuth } from '@/core'
import type { DmsCallPayload } from './useDmsBridge'
import type { EstadoLlamadaCc } from '../lib/faseLlamadaCc'
import { dispararEvidenciaLlamada, logEvidencia } from '../lib/dispararEvidenciaLlamada'
import {
  debeRegistrarEvidencia,
  esReenvioDeLaMismaLlamada,
  idEvidenciaEstable,
} from '../lib/evidenciaLlamadaEstado'

/**
 * Engancha el INICIO del bridge. No bloquea el escritorio: el disparo va en void.
 */
export function useEvidenciaLlamadaEntrante() {
  const auth = useAuth()
  const wrapDesde = useRef<number | null>(null)
  const gestionCerrada = useRef(false)
  const vistas = useRef(new Set<string>())
  const ultima = useRef<{ id: string; telefono: string; at: number } | null>(null)

  const onLlamadaFin = useCallback((habiaLlamada: boolean) => {
    if (!habiaLlamada || gestionCerrada.current) return
    if (wrapDesde.current == null) wrapDesde.current = Date.now()
  }, [])

  const onGestionCerrada = useCallback(() => {
    gestionCerrada.current = true
    wrapDesde.current = null
  }, [])

  const onLlamadaEntrante = useCallback(
    (call: DmsCallPayload, prev: EstadoLlamadaCc) => {
      const misma = esReenvioDeLaMismaLlamada(prev, call)
      const decision = debeRegistrarEvidencia({
        estadoPlanta: call.estadoAgente,
        wrapDesdeMs: wrapDesde.current,
        mismaLlamada: misma,
      })
      if (!decision) {
        if (!misma) {
          gestionCerrada.current = false
          wrapDesde.current = null
        }
        return
      }
      const uid = auth.profile?.uid || auth.user?.uid || ''
      const email = (auth.user?.email || auth.profile?.email || '').trim()
      if (!uid || !email) {
        logEvidencia('Llamada en estado no disponible, sin sesión para registrarla.')
        return
      }
      const ahora = Date.now()
      const id = idEvidenciaEstable(ultima.current, {
        uid,
        telefono: call.telefono,
        callId: call.callId,
        at: ahora,
      })
      ultima.current = { id, telefono: call.telefono, at: ahora }
      if (vistas.current.has(id)) return
      vistas.current.add(id)
      wrapDesde.current = null
      gestionCerrada.current = false
      const nombre = [auth.profile?.nombres, auth.profile?.apellidos]
        .filter(Boolean)
        .join(' ')
        .trim()
      const user = auth.user
      void dispararEvidenciaLlamada({
        id,
        uid,
        email,
        nombre,
        roles: auth.profile?.roles || [],
        estado: decision.estado,
        tipoPausa: decision.tipoPausa,
        desdeMs: decision.desdeMs,
        telefono: call.telefono,
        callId: call.callId,
        extension: call.extension,
        tipoNumero: call.tipoNumero,
        cola: call.cola || '',
        ruta: window.location.pathname,
        getIdToken: async () => (user ? user.getIdToken(false) : ''),
      }).catch((err) => logEvidencia('Disparo no controlado.', err))
    },
    [auth.profile, auth.user]
  )

  return { onLlamadaEntrante, onLlamadaFin, onGestionCerrada }
}
