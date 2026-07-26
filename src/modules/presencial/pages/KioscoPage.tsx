import { DEVICE_GATE_ENABLED } from '@/core'
import { PlaceholderPage } from '@/modules/shared-ui'
import { useDeviceGate } from '../hooks/useDeviceGate'

export function KioscoPage() {
  const gate = useDeviceGate('KIOSCO')

  if (gate.status === 'loading') {
    return <p className="text-sm text-slate-500">Validando dispositivo…</p>
  }
  if (gate.status === 'denied') {
    return (
      <div className="rounded border border-red-200 bg-red-50 p-4 text-sm text-red-900">
        <p className="font-medium">Kiosco — acceso denegado</p>
        <p className="mt-1">{gate.reason}</p>
      </div>
    )
  }

  const suffix = gate.device
    ? ` · ${gate.device.etiqueta} (${gate.device.deviceCode})`
    : DEVICE_GATE_ENABLED
      ? ''
      : ' · acceso libre (gate off hasta preprod)'

  return (
    <PlaceholderPage
      title="Kiosco"
      description={`Toma de turno presencial — DUI, servicios de la sede, ticket por cola${suffix}.`}
    />
  )
}
