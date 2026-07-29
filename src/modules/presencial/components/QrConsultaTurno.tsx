import QRCode from 'qrcode'
import { useEffect, useState } from 'react'
import { urlConsultaTurno } from '../lib/consultaTurno'

type QrConsultaTurnoProps = {
  turnoId: string
  /** Lado del QR en px. */
  tamano?: number
  leyenda?: string
}

/**
 * QR que abre la fila virtual del turno en el móvil del ciudadano.
 * Se genera en el navegador con el paquete `qrcode` — sin llamadas de red ni servicios externos.
 */
export function QrConsultaTurno({
  turnoId,
  tamano = 128,
  leyenda = 'Escanee para seguir su turno desde su teléfono',
}: QrConsultaTurnoProps) {
  const [dataUrl, setDataUrl] = useState<string | null>(null)

  useEffect(() => {
    if (!turnoId) {
      setDataUrl(null)
      return
    }
    let cancelled = false
    QRCode.toDataURL(urlConsultaTurno(turnoId), { margin: 1, width: tamano })
      .then((url) => {
        if (!cancelled) setDataUrl(url)
      })
      .catch(() => {
        if (!cancelled) setDataUrl(null)
      })
    return () => {
      cancelled = true
    }
  }, [turnoId, tamano])

  if (!dataUrl) return null

  return (
    <div className="flex flex-col items-center gap-1">
      <img
        src={dataUrl}
        alt="Código QR para seguir el turno"
        style={{ width: tamano, height: tamano }}
      />
      {leyenda ? <p className="max-w-[16rem] text-center text-xs text-slate-500">{leyenda}</p> : null}
    </div>
  )
}
