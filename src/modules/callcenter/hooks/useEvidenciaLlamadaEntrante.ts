import { useCallback, useRef } from 'react'
import { useAuth } from '@/core'
import type { DmsAgentState, DmsCallPayload } from './useDmsBridge'
import type { EstadoLlamadaCc } from '../lib/faseLlamadaCc'
import { dispararEvidenciaLlamada, logEvidencia } from '../lib/dispararEvidenciaLlamada'
import {
  clasificarEstadoPlanta,
  debeRegistrarEvidencia,
  esReenvioDeLaMismaLlamada,
  idEvidenciaEstable,
  resolverEstadoAlEntrar,
  type EstadoPlantaRecordado,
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
  const planta = useRef<EstadoPlantaRecordado | null>(null)

  const onEstadoPlanta = useCallback((s: DmsAgentState) => {
    const texto = (s.estadoAgente || '').trim()
    const tipo = (s.tipoPausa || '').trim()
    if (!texto && !tipo) return
    const clas = clasificarEstadoPlanta(texto) || (!texto ? clasificarEstadoPlanta(tipo) : null)
    if (clas?.estado === 'pausa') {
      const previo = planta.current
      const etiqueta = texto || tipo
      const tipoResuelto = clas.tipoPausa || tipo
      const mismo = previo && previo.estadoAgente === etiqueta && previo.tipoPausa === tipoResuelto
      const desde =
        (s.estadoDesdeMs && s.estadoDesdeMs > 0 ? s.estadoDesdeMs : null) ||
        (mismo ? previo?.desdeMs : null) ||
        Date.now()
      planta.current = { estadoAgente: etiqueta, tipoPausa: tipoResuelto, desdeMs: desde }
      return
    }
    if (texto) planta.current = null
  }, [])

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
      const resuelto = resolverEstadoAlEntrar(call, planta.current)
      const decision = debeRegistrarEvidencia({
        estadoPlanta: resuelto.estadoAgente,
        tipoPausaPlanta: resuelto.tipoPausa,
        pausaDesdeMs: resuelto.pausaDesdeMs,
        wrapDesdeMs: wrapDesde.current,
        mismaLlamada: misma,
      })
      const textoLlamada = (call.estadoAgente || '').trim()
      if (textoLlamada && clasificarEstadoPlanta(textoLlamada)?.estado !== 'pausa') {
        planta.current = null
      }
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

  return { onLlamadaEntrante, onLlamadaFin, onGestionCerrada, onEstadoPlanta }
}
