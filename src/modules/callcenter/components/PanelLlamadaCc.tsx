import { useEffect, useState } from 'react'
import { construirKeyTel, normalizarTelefonoCc } from '../lib/identidadCc'
import {
  DMS_AGENTE_URL,
  bridgeListo,
  type DmsBridgeStatus,
} from '../hooks/useDmsBridge'
import {
  type EstadoLlamadaCc,
} from '../lib/faseLlamadaCc'
import { loadSiacOperativo } from '@/modules/mantenimiento/api/siacOperativo'
import { resolvePlantaUrls } from '../lib/plantaCc'
import { AvisoFaltaSiacOperativo } from './AvisoFaltaSiacOperativo'

const field =
  'mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm'

type Props = {
  value: EstadoLlamadaCc
  onChange: (next: EstadoLlamadaCc) => void
  onAplicarAni: (telefono: string) => void
  bridgeStatus?: DmsBridgeStatus
  /** Sin borde exterior (ya va dentro de PanelOmniIzqCc). */
  embedded?: boolean
}

function formatElapsed(ms: number): string {
  const s = Math.floor(ms / 1000)
  const m = Math.floor(s / 60)
  const r = s % 60
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`
}

function CheckRow({
  ok,
  pending,
  label,
  detail,
}: {
  ok: boolean
  pending?: boolean
  label: string
  detail: string
}) {
  const icon = pending ? '…' : ok ? '✓' : '✗'
  const tone = pending
    ? 'text-slate-500'
    : ok
      ? 'text-emerald-800'
      : 'text-red-800'
  return (
    <div className={`flex gap-2 text-xs ${tone}`}>
      <span className="mt-0.5 w-4 shrink-0 font-bold" aria-hidden>
        {icon}
      </span>
      <div>
        <p className="font-semibold">{label}</p>
        <p className="text-[11px] leading-snug opacity-90">{detail}</p>
      </div>
    </div>
  )
}

/**
 * Columna 1 — panel llamada + fase visual (entrante / atendiendo / …).
 */
export function PanelLlamadaCc({
  value,
  onChange,
  onAplicarAni,
  bridgeStatus,
  embedded = false,
}: Props) {
  const [tick, setTick] = useState(0)
  const [dmsAgenteUrl, setDmsAgenteUrl] = useState(DMS_AGENTE_URL)

  useEffect(() => {
    if (!value.enCurso || !value.iniciadoEn) return
    const id = window.setInterval(() => setTick((n) => n + 1), 1000)
    return () => window.clearInterval(id)
  }, [value.enCurso, value.iniciadoEn])

  useEffect(() => {
    let cancelled = false
    void loadSiacOperativo()
      .then((cfg) => {
        if (cancelled) return
        const resolved = resolvePlantaUrls({
          dmsAgenteUrl: cfg.dmsAgenteUrl,
          tableroDesempenoUrl: cfg.tableroDesempenoUrl,
          tableroAgentesUrl: cfg.tableroAgentesUrl,
          plantaUrlCertificada: cfg.plantaUrlCertificada,
        })
        const url = String(resolved.dmsAgente || cfg.dmsAgenteUrl || '').trim()
        if (url) setDmsAgenteUrl(url)
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [])

  const elapsed =
    value.enCurso && value.iniciadoEn
      ? formatElapsed(Date.now() - value.iniciadoEn + tick * 0)
      : '00:00'

  const st: DmsBridgeStatus = bridgeStatus || {
    extension: false,
    dmsTab: false,
    enabled: true,
    probed: false,
  }
  const pending = !st.probed
  const listo = bridgeListo(st)
  const faltaPlugin = st.probed && !st.extension
  const faltaCms = st.probed && st.extension && !st.dmsTab
  const pluginOff = st.probed && st.extension && st.enabled === false

  const keyPreview = construirKeyTel(value.telefono)
  const telNorm = normalizarTelefonoCc(value.telefono) || value.telefono.trim()

  const badgeLabel = listo
    ? 'Número automático listo'
    : pending
      ? 'Comprobando telefonía…'
      : 'Número automático incompleto'
  const badgeClass = listo
    ? 'bg-emerald-100 text-emerald-900'
    : pending
      ? 'bg-slate-100 text-slate-600'
      : 'bg-amber-100 text-amber-950'

  function colgar() {
    onChange({
      ...value,
      enCurso: false,
      iniciadoEn: null,
      origen: value.origen,
      fase: 'FINALIZADA',
    })
  }

  return (
    <div
      className={
        embedded
          ? 'flex flex-col gap-3 p-3'
          : 'flex h-full flex-col gap-3 border border-mtps-line bg-white p-3'
      }
    >
      {!embedded ? (
        <p className="text-xs font-semibold uppercase tracking-wide text-mtps-navy/70">
          Llamada
        </p>
      ) : null}

      <div className="flex w-full justify-center">
        <span
          className={`rounded-full px-3 py-1 text-center text-[12px] font-semibold leading-tight ${badgeClass}`}
        >
          {badgeLabel}
        </span>
      </div>

      {/* Diagnóstico telefonía */}
      <div className="space-y-2 rounded-lg border border-mtps-line bg-mtps-mist/40 p-2.5">
        <p className="text-[10px] font-semibold uppercase tracking-wide text-mtps-navy/70">
          Telefonía automática
        </p>
        <CheckRow
          ok={st.extension}
          pending={pending}
          label="1. Extensión de Chrome instalada"
          detail={
            st.extension
              ? 'Extensión detectada en este navegador.'
              : 'No detectada. Debe instalarse en Chrome (pida ayuda a soporte si no la tiene).'
          }
        />
        <CheckRow
          ok={st.dmsTab}
          pending={pending || !st.extension}
          label="2. Pantalla de la planta telefónica abierta"
          detail={
            st.dmsTab
              ? 'Planta conectada.'
              : 'Ábrala en otra pestaña del mismo Chrome para recibir el número automáticamente.'
          }
        />

        {faltaPlugin ? (
          <div className="border border-red-200 bg-red-50 px-2.5 py-2 text-[11px] leading-relaxed text-red-950">
            <p className="font-semibold">Falta la extensión de Chrome</p>
            <p className="mt-1">
              Solicite a soporte la instalación de la extensión de telefonía. Mientras tanto puede
              digitar el teléfono de la llamada.
            </p>
          </div>
        ) : null}

        {pluginOff ? (
          <div className="border border-amber-200 bg-amber-50 px-2.5 py-2 text-[11px] text-amber-950">
            La extensión está instalada pero <strong>desactivada</strong>. Ábrala y actívela.
          </div>
        ) : null}

        {faltaCms ? (
          <div className="border border-amber-200 bg-amber-50 px-2.5 py-2 text-[11px] leading-relaxed text-amber-950">
            <p className="font-semibold">Abra la pantalla de la planta telefónica</p>
            <p className="mt-1">
              Inicie sesión en el panel DMS (pestaña al lado / vista dividida). Si no lo ve, use{' '}
              <strong>Abrir planta telefónica</strong> arriba, o este enlace:
            </p>
            {dmsAgenteUrl ? (
              <>
                <a
                  href={dmsAgenteUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-1.5 inline-block font-semibold text-mtps-navy underline underline-offset-2"
                >
                  Abrir planta telefónica
                </a>
                <p className="mt-1 break-all font-mono text-[10px] text-amber-900/70">{dmsAgenteUrl}</p>
              </>
            ) : (
              <AvisoFaltaSiacOperativo className="mt-1.5" />
            )}
            <p className="mt-1.5 text-amber-900/90">
              Con la planta embebida o en otra pestaña del mismo Chrome, el número puede cargarse
              solo (extensión de telefonía).
            </p>
          </div>
        ) : null}

        {listo ? (
          <p className="text-[11px] font-medium text-emerald-800">
            Listo: al entrar una llamada verá la alerta de color y el número se cargará solo.
          </p>
        ) : null}
      </div>

      <label className="text-sm">
        <span className="siac-field-label">Teléfono de la llamada</span>
        <input id="panelllamadacc-telefono" name="panelllamadacc-telefono"
          className={`${field} font-mono`}
          value={value.telefono}
          onChange={(e) =>
            onChange({
              ...value,
              telefono: e.target.value.replace(/[^\d+]/g, ''),
              origen: 'MANUAL',
              fase: value.enCurso ? value.fase : 'DISPONIBLE',
            })
          }
          placeholder="Ej. 70123456"
        />
      </label>

      <div className="grid grid-cols-2 gap-2">
        <label className="text-sm">
          <span className="siac-field-label">Extensión</span>
          <input id="panelllamadacc-extension" name="panelllamadacc-extension"
            className={field}
            value={value.extension}
            onChange={(e) => onChange({ ...value, extension: e.target.value })}
            placeholder="3801"
          />
        </label>
        <label className="text-sm">
          <span className="siac-field-label">Call ID</span>
          <input id="panelllamadacc-callid" name="panelllamadacc-callid"
            className={`${field} font-mono text-xs`}
            value={value.callId}
            onChange={(e) => onChange({ ...value, callId: e.target.value })}
            placeholder="DMS"
          />
        </label>
      </div>

      {value.tipoNumero ? (
        <p className="text-xs text-slate-500">Tipo número: {value.tipoNumero}</p>
      ) : null}
      {value.origen ? (
        <p className="text-[10px] text-slate-500">Origen: {value.origen}</p>
      ) : null}

      <p className="font-mono text-2xl font-bold tabular-nums text-mtps-navy">{elapsed}</p>
      {keyPreview ? (
        <p className="text-xs text-slate-500">
          Referencia: {keyPreview.replace(/^TEL-(INT-)?/i, '')}
        </p>
      ) : null}

      <div className="flex flex-wrap gap-2">
        {telNorm && value.fase !== 'ENTRANTE' && value.fase !== 'ATENDIENDO' ? (
          <button
            type="button"
            className="rounded-lg border border-mtps-navy px-3 py-2 text-xs font-medium text-mtps-navy hover:bg-mtps-mist"
            onClick={() => onAplicarAni(telNorm)}
          >
            Reaplicar a captura
          </button>
        ) : null}
        {value.enCurso ? (
          <button
            type="button"
            className="rounded-lg border border-red-300 px-3 py-2 text-xs font-medium text-red-800 hover:bg-red-50"
            onClick={colgar}
          >
            Fin llamada
          </button>
        ) : null}
      </div>

      <div
        className={`space-y-1 border-t border-mtps-line pt-3 text-[11px] text-slate-500 ${
          embedded ? '' : 'mt-auto'
        }`}
      >
        <p className="font-semibold text-slate-600">Resumen</p>
        <p>
          Con extensión + planta abierta, el número y la alerta de <strong>Llamada entrante</strong>{' '}
          aparecen solos. Si falla, digite el teléfono de la llamada.
        </p>
      </div>
    </div>
  )
}
