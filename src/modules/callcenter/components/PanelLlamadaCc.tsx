import { useEffect, useState } from 'react'
import { construirKeyTel, normalizarTelefonoCc } from '../lib/identidadCc'
import {
  DMS_AGENTE_URL,
  bridgeListo,
  type DmsBridgeStatus,
} from '../hooks/useDmsBridge'

const field =
  'mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm'

export type EstadoLlamadaCc = {
  telefono: string
  callId: string
  extension: string
  enCurso: boolean
  iniciadoEn: number | null
  origen?: string
  tipoNumero?: string
}

type Props = {
  value: EstadoLlamadaCc
  onChange: (next: EstadoLlamadaCc) => void
  onAplicarAni: (telefono: string) => void
  bridgeStatus?: DmsBridgeStatus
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
 * Columna 1 — panel llamada.
 * Diagnóstico explícito: extensión + CMS (agente.php) — doc 33.
 */
export function PanelLlamadaCc({
  value,
  onChange,
  onAplicarAni,
  bridgeStatus,
}: Props) {
  const [tick, setTick] = useState(0)

  useEffect(() => {
    if (!value.enCurso || !value.iniciadoEn) return
    const id = window.setInterval(() => setTick((n) => n + 1), 1000)
    return () => window.clearInterval(id)
  }, [value.enCurso, value.iniciadoEn])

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

  function simularAni() {
    const fake = `7${String(Math.floor(1000000 + Math.random() * 8999999))}`
    const callId = `SIM-${Date.now().toString(36).toUpperCase()}`
    onChange({
      ...value,
      telefono: fake,
      callId,
      enCurso: true,
      iniciadoEn: Date.now(),
      origen: 'SIMULACION',
    })
    onAplicarAni(fake)
  }

  function colgar() {
    onChange({
      ...value,
      enCurso: false,
      iniciadoEn: null,
      origen: value.origen,
    })
  }

  return (
    <div className="flex h-full flex-col gap-3 border border-mtps-line bg-white p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-semibold uppercase tracking-wide text-mtps-navy/70">
          Llamada
        </p>
        <span
          className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
            listo
              ? 'bg-emerald-100 text-emerald-900'
              : pending
                ? 'bg-slate-100 text-slate-600'
                : 'bg-amber-100 text-amber-950'
          }`}
        >
          {listo
            ? 'ANI automático listo'
            : pending
              ? 'Detectando bridge…'
              : 'ANI automático incompleto'}
        </span>
      </div>

      {/* Diagnóstico bridge */}
      <div className="space-y-2 rounded-lg border border-mtps-line bg-mtps-mist/40 p-2.5">
        <p className="text-[10px] font-semibold uppercase tracking-wide text-mtps-navy/70">
          Bridge DMS / CMS planta
        </p>
        <CheckRow
          ok={st.extension}
          pending={pending}
          label="1. Plugin Chrome MTPS-Chrome-Bridge"
          detail={
            st.extension
              ? 'Extensión detectada en esta pestaña.'
              : 'No detectada. Debe instalarse e incorporarse en Chrome.'
          }
        />
        <CheckRow
          ok={st.dmsTab}
          pending={pending || !st.extension}
          label="2. Página CMS (agente.php) abierta"
          detail={
            st.dmsTab
              ? 'Pestaña DMS conectada (heartbeat OK).'
              : 'Sí es necesaria: sin ella el plugin no puede leer el ANI.'
          }
        />

        {faltaPlugin ? (
          <div className="border border-red-200 bg-red-50 px-2.5 py-2 text-[11px] leading-relaxed text-red-950">
            <p className="font-semibold">Falta incorporar el plugin</p>
            <ol className="mt-1 list-decimal space-y-0.5 pl-4">
              <li>
                Abra <code className="rounded bg-white/80 px-0.5">chrome://extensions</code>
              </li>
              <li>Active «Modo de desarrollador»</li>
              <li>
                «Cargar sin empaquetar» → carpeta{' '}
                <code className="rounded bg-white/80 px-0.5">MTPS-Chrome-Bridge</code> (v1.2+)
              </li>
              <li>Recargue esta página SIAC</li>
            </ol>
            <p className="mt-1.5 text-red-900/90">
              Sin el plugin el ANI no llega solo. Puede digitar el teléfono o usar «Simular ANI».
            </p>
          </div>
        ) : null}

        {pluginOff ? (
          <div className="border border-amber-200 bg-amber-50 px-2.5 py-2 text-[11px] text-amber-950">
            La extensión está instalada pero <strong>deshabilitada</strong> en su popup. Ábrala y
            marque «Bridge habilitado».
          </div>
        ) : null}

        {faltaCms ? (
          <div className="border border-amber-200 bg-amber-50 px-2.5 py-2 text-[11px] leading-relaxed text-amber-950">
            <p className="font-semibold">Debe abrir la página del CMS telefónico</p>
            <p className="mt-1">
              El plugin solo lee el número cuando tiene abierta (y logueada) la planta DMS en{' '}
              <strong>otra pestaña del mismo Chrome</strong>:
            </p>
            <a
              href={DMS_AGENTE_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-1.5 inline-block font-semibold text-mtps-navy underline underline-offset-2"
            >
              Abrir agente.php (CMS)
            </a>
            <p className="mt-1.5 text-amber-900/90">
              No se embebe dentro de SIAC: hacen falta <strong>dos pestañas</strong> (CMS + Call
              Center). El webhook GAS no sustituye esa pestaña para el flujo nativo.
            </p>
          </div>
        ) : null}

        {listo ? (
          <p className="text-[11px] font-medium text-emerald-800">
            Listo: al entrar una llamada el ANI se cargará solo en este panel y en la captura.
          </p>
        ) : null}
      </div>

      <label className="text-sm">
        <span className="siac-field-label">ANI / teléfono</span>
        <input
          className={`${field} font-mono`}
          value={value.telefono}
          onChange={(e) =>
            onChange({
              ...value,
              telefono: normalizarTelefonoCc(e.target.value) || e.target.value,
              origen: 'MANUAL',
            })
          }
          placeholder="Ej. 70123456"
        />
      </label>

      <div className="grid grid-cols-2 gap-2">
        <label className="text-sm">
          <span className="siac-field-label">Extensión</span>
          <input
            className={field}
            value={value.extension}
            onChange={(e) => onChange({ ...value, extension: e.target.value })}
            placeholder="3801"
          />
        </label>
        <label className="text-sm">
          <span className="siac-field-label">Call ID</span>
          <input
            className={`${field} font-mono text-xs`}
            value={value.callId}
            onChange={(e) => onChange({ ...value, callId: e.target.value })}
            placeholder="DMS / sim"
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
          KEY telefónica: <code>{keyPreview}</code>
        </p>
      ) : null}

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className="rounded-lg bg-mtps-navy px-3 py-2 text-xs font-semibold text-white hover:bg-mtps-navy-mid disabled:opacity-50"
          onClick={() => onAplicarAni(value.telefono)}
          disabled={!value.telefono.trim()}
        >
          Usar en captura
        </button>
        <button
          type="button"
          className="rounded-lg border border-mtps-navy px-3 py-2 text-xs font-medium text-mtps-navy hover:bg-mtps-mist"
          onClick={simularAni}
        >
          Simular ANI
        </button>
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

      <div className="mt-auto space-y-1 border-t border-mtps-line pt-3 text-[11px] text-slate-500">
        <p className="font-semibold text-slate-600">Resumen</p>
        <p>
          <strong>Sí necesita</strong> el plugin + la página CMS abierta para ANI automático.
          Digitación / simulación son contingencia.
        </p>
      </div>
    </div>
  )
}

export const LLAMADA_INICIAL: EstadoLlamadaCc = {
  telefono: '',
  callId: '',
  extension: '',
  enCurso: false,
  iniciadoEn: null,
  origen: undefined,
  tipoNumero: undefined,
}
