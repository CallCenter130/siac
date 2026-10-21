import { useState } from 'react'
import type { DmsBridgeStatus } from '../hooks/useDmsBridge'
import {
  PASOS_ACTUALIZAR_BRIDGE,
  VERSION_BRIDGE_REQUERIDA,
  debeMostrarAvisoExtension,
  estadoAvisoExtension,
  textoAvisoExtension,
  urlDescargaBridge,
} from '../lib/versionBridgeCc'

/**
 * Franja del escritorio. No es fija: el aviso de llamada queda debajo, visible.
 * «Ocultar» solo dura esta vista; al recargar vuelve si sigue desactualizada.
 */
export function AvisoExtensionBridge({ status }: { status: DmsBridgeStatus }) {
  const [oculto, setOculto] = useState(false)
  const [pasosAbiertos, setPasosAbiertos] = useState(false)
  const decision = estadoAvisoExtension({
    probed: status.probed,
    extensionDetectada: status.extension,
    versionInstalada: status.version,
    requerida: VERSION_BRIDGE_REQUERIDA,
  })
  if (!debeMostrarAvisoExtension(decision.estado, oculto)) return null
  const texto = textoAvisoExtension(decision)
  if (!texto) return null
  const href = urlDescargaBridge(decision.requerida)

  return (
    <div
      role="status"
      className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-950"
    >
      <div className="flex flex-wrap items-center gap-2">
        <p className="min-w-0 flex-1 font-medium">{texto}</p>
        <a
          href={href}
          download
          className="rounded-md bg-amber-900 px-3 py-1 text-xs font-semibold text-white hover:bg-amber-950"
        >
          Descargar
        </a>
        <button
          type="button"
          className="rounded-md border border-amber-400 bg-white px-3 py-1 text-xs font-semibold text-amber-950"
          aria-expanded={pasosAbiertos}
          onClick={() => setPasosAbiertos((v) => !v)}
        >
          {pasosAbiertos ? 'Ocultar pasos' : 'Ver pasos'}
        </button>
        <button
          type="button"
          className="rounded-md px-2 py-1 text-xs text-amber-900 underline"
          onClick={() => setOculto(true)}
        >
          Ocultar
        </button>
      </div>
      {pasosAbiertos ? (
        <ol className="mt-2 list-decimal space-y-1 pl-5 text-xs leading-snug">
          {PASOS_ACTUALIZAR_BRIDGE.map((paso) => (
            <li key={paso}>{paso}</li>
          ))}
        </ol>
      ) : null}
    </div>
  )
}
