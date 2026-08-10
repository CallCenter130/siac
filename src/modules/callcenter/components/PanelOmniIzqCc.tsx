import { useState } from 'react'
import { resolveCrmBridgeConfig } from '../lib/crmBridge'
import { PanelLlamadaCc } from './PanelLlamadaCc'
import type { EstadoLlamadaCc } from '../lib/faseLlamadaCc'
import type { DmsBridgeStatus } from '../hooks/useDmsBridge'
import { PanelHistorialCc } from './PanelHistorialCc'

export type OmniTabCc = 'llamada' | 'buzones'

type Props = {
  tab: OmniTabCc
  onTabChange: (tab: OmniTabCc) => void
  llamada: EstadoLlamadaCc
  onLlamadaChange: (next: EstadoLlamadaCc) => void
  onAplicarAni: (telefono: string) => void
  bridgeStatus?: DmsBridgeStatus
  /** KEY ciudadano para historial bajo Bridge DMS. */
  keyHistorial?: string
  refreshHistorial?: number
}

/**
 * Columna izquierda CRM: tabs Llamada | Buzones + historial ciudadano bajo el panel.
 */
export function PanelOmniIzqCc({
  tab,
  onTabChange,
  llamada,
  onLlamadaChange,
  onAplicarAni,
  bridgeStatus,
  keyHistorial = '',
  refreshHistorial = 0,
}: Props) {
  const crm = resolveCrmBridgeConfig()
  const [filtro, setFiltro] = useState<'todos' | 'asesoria' | 'sugerencias'>('todos')

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden border border-mtps-line bg-white">
      <div className="flex border-b border-mtps-line text-sm">
        {(
          [
            ['llamada', 'Llamada'],
            ['buzones', 'Buzones'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            className={`flex-1 px-3 py-2 ${
              tab === id
                ? 'border-b-2 border-mtps-navy font-semibold text-mtps-navy'
                : 'text-slate-600 hover:text-mtps-navy'
            }`}
            onClick={() => onTabChange(id)}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'llamada' ? (
        <div className="min-h-0 flex-1 overflow-y-auto">
          <PanelLlamadaCc
            value={llamada}
            onChange={onLlamadaChange}
            onAplicarAni={onAplicarAni}
            bridgeStatus={bridgeStatus}
            embedded
          />
          <div className="border-t border-mtps-line">
            <PanelHistorialCc
              keyAtus={keyHistorial}
              refreshToken={refreshHistorial}
              compact
              maxItems={5}
            />
          </div>
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col">
          <div className="flex items-center justify-between border-b border-mtps-line px-2 py-1.5 text-[11px] text-slate-500">
            <span className="font-semibold">@MTPS.GOB.SV</span>
            {crm.enabled ? (
              <a
                href={crm.legacyWebAppUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-mtps-navy underline underline-offset-2"
              >
                Abrir CRM
              </a>
            ) : null}
          </div>
          <div className="space-y-2 border-b border-mtps-line px-2 py-2">
            <div className="flex gap-1">
              {(
                [
                  ['todos', 'Todos'],
                  ['asesoria', 'Asesoría'],
                  ['sugerencias', 'Sugerencias'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  className={`flex-1 rounded border px-1 py-1 text-[10px] font-medium ${
                    filtro === id
                      ? 'border-mtps-navy bg-mtps-navy text-white'
                      : 'border-mtps-line bg-white text-slate-600'
                  }`}
                  onClick={() => setFiltro(id)}
                >
                  {label}
                </button>
              ))}
            </div>
            <p className="text-[10px] leading-snug text-slate-500">
              Use «Atender en formulario» en la bandeja para pasar el correo a la captura.
            </p>
          </div>
          {crm.enabled ? (
            <iframe
              title="Buzones de correo"
              src={crm.legacyWebAppUrl}
              className="min-h-[14rem] w-full flex-1 border-0"
              allow="clipboard-read; clipboard-write"
              referrerPolicy="strict-origin-when-cross-origin"
            />
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center gap-2 p-4 text-center">
              <p className="text-sm text-slate-600">Bandeja no disponible</p>
              <p className="text-[11px] leading-relaxed text-slate-500">
                Solicite a soporte la activación de los buzones de correo.
              </p>
            </div>
          )}
          <div className="border-t border-mtps-line">
            <PanelHistorialCc
              keyAtus={keyHistorial}
              refreshToken={refreshHistorial}
              compact
              maxItems={5}
            />
          </div>
        </div>
      )}
    </div>
  )
}
