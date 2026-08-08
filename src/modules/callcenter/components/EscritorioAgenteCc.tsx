import { useCallback, useState } from 'react'
import type { CiudadanoDoc } from '@/types/siac'
import { FormularioCapturaCc } from './FormularioCapturaCc'
import {
  LLAMADA_INICIAL,
  PanelLlamadaCc,
  type EstadoLlamadaCc,
} from './PanelLlamadaCc'
import { PanelHistorialCc } from './PanelHistorialCc'
import { PanelAlertasCc } from './PanelAlertasCc'
import { ListaGestionesCc } from './ListaGestionesCc'
import { resolveCrmBridgeConfig } from '../lib/crmBridge'
import { normalizarTelefonoCc } from '../lib/identidadCc'
import { useDmsBridge } from '../hooks/useDmsBridge'

type Vista = 'escritorio' | 'mis' | 'legacy'

type Props = {
  agenteEmail: string
}

/**
 * Escritorio agente 3 columnas — nativo SIAC, sin OTP.
 * ANI desde MTPS-Chrome-Bridge (DMS planta) vía postMessage — doc 33.
 */
export function EscritorioAgenteCc({ agenteEmail }: Props) {
  const crmLegacy = resolveCrmBridgeConfig()
  const [vista, setVista] = useState<Vista>('escritorio')
  const [llamada, setLlamada] = useState<EstadoLlamadaCc>(LLAMADA_INICIAL)
  const [keyHistorial, setKeyHistorial] = useState('')
  const [refreshHist, setRefreshHist] = useState(0)
  const [refreshLista, setRefreshLista] = useState(0)
  const [telefonoCaptura, setTelefonoCaptura] = useState('')

  const onAplicarAni = useCallback((tel: string) => {
    const n = normalizarTelefonoCc(tel) || tel.trim()
    setTelefonoCaptura(n)
  }, [])

  const { status: bridgeStatus } = useDmsBridge({
    enabled: vista === 'escritorio',
    onCallStart: (call) => {
      setLlamada({
        telefono: call.telefono,
        callId: call.callId,
        extension: call.extension || '',
        enCurso: true,
        iniciadoEn: Date.now(),
        origen: call.origen,
        tipoNumero: call.tipoNumero || undefined,
      })
      onAplicarAni(call.telefono)
    },
    onCallEnd: () => {
      setLlamada((prev) => ({
        ...prev,
        enCurso: false,
        iniciadoEn: null,
      }))
    },
  })

  const onIdentificado = useCallback((c: CiudadanoDoc | null) => {
    setKeyHistorial(c?.keyAtus || '')
  }, [])

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-1 border-b border-mtps-line">
        {(
          [
            ['escritorio', 'Escritorio'],
            ['mis', 'Mis gestiones'],
            ['legacy', 'CRM legacy'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setVista(id)}
            className={`px-4 py-2 text-sm transition-colors ${
              vista === id
                ? 'border-b-2 border-mtps-navy font-semibold text-mtps-navy'
                : 'text-slate-600 hover:text-mtps-navy'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {vista === 'escritorio' ? (
        <div className="grid min-h-[70vh] gap-3 lg:grid-cols-12">
          <div className="lg:col-span-3">
            <PanelLlamadaCc
              value={llamada}
              onChange={setLlamada}
              onAplicarAni={onAplicarAni}
              bridgeStatus={bridgeStatus}
            />
          </div>
          <div className="lg:col-span-6 min-h-[32rem]">
            <FormularioCapturaCc
              agenteEmail={agenteEmail}
              telefonoLlamada={telefonoCaptura || llamada.telefono}
              callId={llamada.callId}
              onIdentificado={onIdentificado}
              onRegistrada={(_gid, _caso, key) => {
                if (key) setKeyHistorial(key)
                setRefreshHist((n) => n + 1)
                setRefreshLista((n) => n + 1)
              }}
            />
          </div>
          <div className="flex flex-col gap-3 lg:col-span-3">
            <div className="min-h-[18rem] flex-1">
              <PanelHistorialCc keyAtus={keyHistorial} refreshToken={refreshHist} />
            </div>
            <div className="min-h-[10rem]">
              <PanelAlertasCc />
            </div>
          </div>
        </div>
      ) : null}

      {vista === 'mis' ? (
        <ListaGestionesCc agenteEmail={agenteEmail} refreshToken={refreshLista} />
      ) : null}

      {vista === 'legacy' ? (
        crmLegacy.enabled ? (
          <div className="flex min-h-[65vh] flex-col overflow-hidden border border-mtps-line bg-white">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-mtps-line bg-mtps-mist/40 px-3 py-2 text-xs text-slate-600">
              <span>Respaldo CRM GAS (Gmail hasta completar F2.3)</span>
              <a
                href={crmLegacy.legacyWebAppUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-mtps-navy underline underline-offset-2"
              >
                Abrir en pestaña nueva
              </a>
            </div>
            <iframe
              title="CRM Call Center MTPS"
              src={crmLegacy.legacyWebAppUrl}
              className="min-h-[65vh] w-full flex-1 border-0"
              allow="clipboard-read; clipboard-write"
              referrerPolicy="strict-origin-when-cross-origin"
            />
          </div>
        ) : (
          <div className="border border-amber-200 bg-amber-50 px-5 py-6 text-sm text-amber-950">
            <p className="font-semibold">Bridge CRM opcional no configurado</p>
            <p className="mt-2 leading-relaxed">
              El escritorio nativo + extensión DMS no lo necesitan. Para el iframe legacy definí{' '}
              <code className="rounded bg-white/80 px-1">VITE_CALLCENTER_CRM_URL</code> y
              redesplegá Hosting.
            </p>
          </div>
        )
      ) : null}
    </div>
  )
}
