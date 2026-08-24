import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { DEVICE_GATE_ENABLED } from '@/core'
import type { DeviceTipo, SiacDevice } from '@/types/siac'
import { fetchDeviceByCode } from '@/modules/mantenimiento/api/usersDevices'

type GateState =
  | { status: 'open'; device: SiacDevice | null }
  | { status: 'loading' }
  | { status: 'denied'; reason: string }

const MSG_GATE_SIN_DEVICE =
  'Acceso restringido. Registre la PC o mini-PC que muestra esta pantalla en Mantenimiento → Dispositivos (tipo TV, con MAC de inventario) y abra el link «Copiar link» (?d=CODIGO) solo en ese equipo. Con gate activo no se permite /tv sin dispositivo vinculado.'

function storageKey(tipo: DeviceTipo): string {
  return `siac.device.bind.${tipo}`
}

function leerCodigoRecordado(tipo: DeviceTipo): string {
  try {
    return (window.localStorage.getItem(storageKey(tipo)) || '').trim()
  } catch {
    return ''
  }
}

function recordarCodigo(tipo: DeviceTipo, code: string) {
  try {
    if (code) window.localStorage.setItem(storageKey(tipo), code)
    else window.localStorage.removeItem(storageKey(tipo))
  } catch {
    // kiosco/TV a veces bloquean storage
  }
}

/**
 * TV/Kiosco — vinculación por `?d=CODIGO` (F05.10).
 *
 * - Gate **on** (`VITE_DEVICE_GATE_ENABLED=S`): exige dispositivo activo del tipo correcto.
 * - Gate **off**: permite selector libre; si hay `?d=` (o código recordado), vincula igual
 *   para probar binding sin activar el gate global.
 * - Tras un bind válido, el código queda en localStorage; al reabrir `/tv` o `/kiosco`
 *   sin `?d=` se reutiliza (y se puede poner `?unbind=1` para olvidarlo).
 */
export function useDeviceGate(expectedTipo: DeviceTipo): GateState {
  const [params, setParams] = useSearchParams()
  const codeParam = (params.get('d') || '').trim()
  const unbind = params.get('unbind') === '1'
  const [state, setState] = useState<GateState>({ status: 'loading' })

  useEffect(() => {
    if (unbind) {
      recordarCodigo(expectedTipo, '')
      const next = new URLSearchParams(params)
      next.delete('unbind')
      next.delete('d')
      setParams(next, { replace: true })
      if (!DEVICE_GATE_ENABLED) {
        setState({ status: 'open', device: null })
      } else {
        setState({
          status: 'denied',
          reason: 'Dispositivo desvinculado. Abrí el link con ?d=CODIGO desde Mantenimiento → Dispositivos.',
        })
      }
      return
    }

    const remembered = leerCodigoRecordado(expectedTipo)
    const code = codeParam || remembered

    if (!code) {
      if (DEVICE_GATE_ENABLED) {
        setState({
          status: 'denied',
          reason: MSG_GATE_SIN_DEVICE,
        })
      } else {
        setState({ status: 'open', device: null })
      }
      return
    }

    let cancelled = false
    setState({ status: 'loading' })
    fetchDeviceByCode(code)
      .then((device) => {
        if (cancelled) return
        if (!device || !device.activo) {
          if (DEVICE_GATE_ENABLED || codeParam) {
            setState({
              status: 'denied',
              reason: `Dispositivo "${code}" no encontrado o inactivo.`,
            })
          } else {
            // Código recordado obsoleto con gate off → liberar selector manual
            recordarCodigo(expectedTipo, '')
            setState({ status: 'open', device: null })
          }
          return
        }
        if (device.tipo !== expectedTipo) {
          setState({
            status: 'denied',
            reason: `Este código es ${device.tipo}, no ${expectedTipo}.`,
          })
          return
        }
        recordarCodigo(expectedTipo, device.deviceCode)
        // Si entró por memoria, deja ?d= en la URL para bookmarks / soporte.
        if (!codeParam && device.deviceCode) {
          const next = new URLSearchParams(params)
          next.set('d', device.deviceCode)
          setParams(next, { replace: true })
        }
        setState({ status: 'open', device })
      })
      .catch((err: unknown) => {
        if (cancelled) return
        if (DEVICE_GATE_ENABLED || codeParam) {
          setState({
            status: 'denied',
            reason: err instanceof Error ? err.message : 'Error validando dispositivo',
          })
        } else {
          setState({ status: 'open', device: null })
        }
      })
    return () => {
      cancelled = true
    }
    // params object identity cambia; usamos valores escalares
    // eslint-disable-next-line react-hooks/exhaustive-deps -- setParams estable; params solo para unbind/d
  }, [codeParam, expectedTipo, unbind, setParams])

  return state
}
