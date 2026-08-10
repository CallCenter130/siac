import { resolveCrmBridgeConfig } from '../lib/crmBridge'

type Props = {
  /** Si true, muestra mensaje compacto (tab dedicada). */
  compact?: boolean
}

/** Buzones de correo — UI agente. Config técnica: 07-INTEGRACIONES.md */
export function PanelBuzonesCc({ compact = false }: Props) {
  const crm = resolveCrmBridgeConfig()

  if (!crm.enabled) {
    return (
      <div className="border border-amber-200 bg-amber-50 px-5 py-6 text-sm text-amber-950">
        <p className="font-semibold">Bandeja de correos no disponible</p>
        <p className="mt-2 leading-relaxed">
          Solicite a soporte la activación de los buzones. Mientras tanto puede registrar la
          gestión en Escritorio con canal <strong>Correos</strong> o <strong>Redes sociales</strong>.
        </p>
      </div>
    )
  }

  return (
    <div className="flex min-h-[65vh] flex-col overflow-hidden border border-mtps-line bg-white">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-mtps-line bg-mtps-mist/40 px-3 py-2 text-xs text-slate-600">
        <span>
          {compact ? 'Buzones · ' : ''}
          Asesoría Laboral y Sugerencias. Use «Atender en formulario» para pasar el correo a la
          captura.
        </span>
        <a
          href={crm.legacyWebAppUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="text-mtps-navy underline underline-offset-2"
        >
          Abrir en pestaña nueva
        </a>
      </div>
      <iframe
        title="Buzones de correo"
        src={crm.legacyWebAppUrl}
        className="min-h-0 w-full flex-1 border-0"
        allow="clipboard-read; clipboard-write"
        referrerPolicy="strict-origin-when-cross-origin"
      />
    </div>
  )
}
