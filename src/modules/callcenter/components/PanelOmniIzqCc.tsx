import { useEffect, useState } from 'react'
import { PanelLlamadaCc } from './PanelLlamadaCc'
import { PanelBuzonesCc } from './PanelBuzonesCc'
import type { EstadoLlamadaCc } from '../lib/faseLlamadaCc'
import type { DmsBridgeStatus } from '../hooks/useDmsBridge'
import { PanelHistorialCc } from './PanelHistorialCc'
import type { PrefillCorreoCc } from '../lib/prefillCorreoCc'

export type OmniTabCc = 'llamada' | 'buzones'

type Props = {
  tab: OmniTabCc
  onTabChange: (tab: OmniTabCc) => void
  llamada: EstadoLlamadaCc
  onLlamadaChange: (next: EstadoLlamadaCc) => void
  onAplicarAni: (telefono: string) => void
  bridgeStatus?: DmsBridgeStatus
  keyHistorial?: string
  refreshHistorial?: number
  canAccessBuzones?: boolean
  agenteEmail: string
  onAtenderCorreo: (prefill: PrefillCorreoCc) => void
  onConteoPendientes?: (c: {
    filtro: 'general' | 'asesoria' | 'sugerencias'
    total: number
    asesoria: number
    sugerencias: number
  }) => void
}

/**
 * Columna izquierda CRM: Llamada | Buzones (bandeja nativa SIAC).
 * Gmail institucional: asesorialaboral@ vía API CRM (no iframe Google).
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
  canAccessBuzones = false,
  agenteEmail,
  onAtenderCorreo,
  onConteoPendientes,
}: Props) {
  const [filtro, setFiltro] = useState<'general' | 'asesoria' | 'sugerencias'>('general')

  useEffect(() => {
    if (!canAccessBuzones && tab === 'buzones') onTabChange('llamada')
  }, [canAccessBuzones, tab, onTabChange])

  const tabs = (
    [
      ['llamada', 'Llamada'],
      ...(canAccessBuzones ? ([['buzones', 'Buzones']] as const) : []),
    ] as const
  )

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden border border-mtps-line bg-white">
      <div className="flex border-b border-mtps-line text-sm">
        {tabs.map(([id, label]) => (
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

      {tab === 'llamada' || !canAccessBuzones ? (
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
          <PanelBuzonesCc
            agenteEmail={agenteEmail}
            filtro={filtro}
            onFiltroChange={setFiltro}
            onAtender={onAtenderCorreo}
            onConteoPendientes={onConteoPendientes}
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
      )}
    </div>
  )
}
