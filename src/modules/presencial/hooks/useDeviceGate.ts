import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { DEVICE_GATE_ENABLED } from '@/core'
import type { DeviceTipo, SiacDevice } from '@/types/siac'
import { fetchDeviceByCode } from '@/modules/mantenimiento/api/usersDevices'

type GateState =
  | { status: 'open'; device: SiacDevice | null }
  | { status: 'loading' }
  | { status: 'denied'; reason: string }

/**
 * TV/Kiosco: con DEVICE_GATE_ENABLED=false siempre open (libre hasta preprod).
 * Con true: exige ?d= código de device activo y tipo correcto.
 */
export function useDeviceGate(expectedTipo: DeviceTipo): GateState {
  const [params] = useSearchParams()
  const code = (params.get('d') || '').trim()
  const [state, setState] = useState<GateState>(
    DEVICE_GATE_ENABLED ? { status: 'loading' } : { status: 'open', device: null }
  )

  useEffect(() => {
    if (!DEVICE_GATE_ENABLED) {
      setState({ status: 'open', device: null })
      return
    }
    if (!code) {
      setState({
        status: 'denied',
        reason: 'Falta código de dispositivo (?d=). Registra el equipo en Mantenimiento → Dispositivos.',
      })
      return
    }
    let cancelled = false
    setState({ status: 'loading' })
    fetchDeviceByCode(code)
      .then((device) => {
        if (cancelled) return
        if (!device || !device.activo) {
          setState({ status: 'denied', reason: `Dispositivo "${code}" no encontrado o inactivo.` })
          return
        }
        if (device.tipo !== expectedTipo) {
          setState({
            status: 'denied',
            reason: `Este código es ${device.tipo}, no ${expectedTipo}.`,
          })
          return
        }
        setState({ status: 'open', device })
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setState({
            status: 'denied',
            reason: err instanceof Error ? err.message : 'Error validando dispositivo',
          })
        }
      })
    return () => {
      cancelled = true
    }
  }, [code, expectedTipo])

  return state
}
