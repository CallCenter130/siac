import { useEffect, useState } from 'react'
import { DEFAULT_SYSTEM_STATUS, useSystemStatus } from '@/core'
import { useConfirm } from '@/modules/shared-ui'
import { asegurarColaRegistroUsuario } from '../api/catalog'
import { resembrarSeedMinimo, setSystemStatus } from '../api/ops'
import { SiacOperativoPanel } from './SiacOperativoPanel'

const CONFIG_URL =
  'https://docs.google.com/spreadsheets/d/1ryfVvyvoW72aoo_Ai8vGz_zbdEYHaj6LnXnZWCi_bHw/edit'
const LISTAS_URL =
  'https://docs.google.com/spreadsheets/d/1fLKjO_rwXAZ9Q-G7T_LvL1z897l2cXZ1Tqp3sFnWpLg/edit'

type ConfigPanelProps = {
  canRoot: boolean
  canWrite?: boolean
  currentEmail?: string
  currentUid?: string
}

export function ConfigPanel({ canRoot, canWrite, currentEmail, currentUid }: ConfigPanelProps) {
  const { status, loading } = useSystemStatus()
  const confirm = useConfirm()
  const [mensaje, setMensaje] = useState(DEFAULT_SYSTEM_STATUS.mensaje)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)
  const [seedBusy, setSeedBusy] = useState(false)
  const [seedMsg, setSeedMsg] = useState<string | null>(null)
  const [regBusy, setRegBusy] = useState(false)
  const [regMsg, setRegMsg] = useState<string | null>(null)

  useEffect(() => {
    if (!loading) setMensaje(status.mensaje)
  }, [loading, status.mensaje])

  async function toggle() {
    if (!currentEmail) return
    const next = !status.enabled
    if (next) {
      const ok = await confirm(
        'Se mostrará un aviso de mantenimiento en Kiosco/TV y se bloqueará el uso ciudadano. El personal de Mantenimiento seguirá pudiendo trabajar.',
        { title: 'Activar modo mantenimiento', confirmLabel: 'Activar', danger: true }
      )
      if (!ok) return
    }
    setBusy(true)
    setMsg(null)
    try {
      await setSystemStatus({ enabled: next, mensaje: mensaje.trim() || DEFAULT_SYSTEM_STATUS.mensaje }, currentEmail)
      setMsg(next ? 'Modo mantenimiento activado' : 'Modo mantenimiento desactivado')
    } catch (err: unknown) {
      setMsg(err instanceof Error ? err.message : 'No se pudo cambiar el estado')
    } finally {
      setBusy(false)
    }
  }

  async function saveMensaje() {
    if (!currentEmail) return
    setBusy(true)
    setMsg(null)
    try {
      await setSystemStatus(
        { enabled: status.enabled, mensaje: mensaje.trim() || DEFAULT_SYSTEM_STATUS.mensaje },
        currentEmail
      )
      setMsg('Mensaje guardado')
    } catch (err: unknown) {
      setMsg(err instanceof Error ? err.message : 'No se pudo guardar el mensaje')
    } finally {
      setBusy(false)
    }
  }

  async function resembrar() {
    if (!currentEmail) return
    const ok = await confirm(
      'Reaplica el catálogo nacional de 14 sedes (sin borrar sedes adicionales) y crea listasMeta/identity/systemStatus solo si no existen. No sobreescribe identidad ni listas ya publicadas.',
      { title: 'Resembrar catálogo mínimo', confirmLabel: 'Resembrar', danger: true }
    )
    if (!ok) return
    setSeedBusy(true)
    setSeedMsg(null)
    try {
      const r = await resembrarSeedMinimo(currentEmail)
      setSeedMsg(
        `Listo: ${r.sedesUpserted} sedes reaplicadas` +
          (r.creados.length ? ` · creados: ${r.creados.join(', ')}` : ' · nada faltaba por crear')
      )
    } catch (err: unknown) {
      setSeedMsg(err instanceof Error ? err.message : 'No se pudo resembrar')
    } finally {
      setSeedBusy(false)
    }
  }

  async function asegurarRegistro() {
    if (!currentEmail) return
    const ok = await confirm(
      'Creará (si falta) Dirección Administrativa → Jefatura Atención al Usuario → cola y servicio «Registro de Usuario» en Sede Central. No borra nada existente. No necesita archivo de service account.',
      { title: 'Asegurar cola Registro de Usuario', confirmLabel: 'Crear / actualizar' }
    )
    if (!ok) return
    setRegBusy(true)
    setRegMsg(null)
    try {
      const r = await asegurarColaRegistroUsuario('SS-CENTRAL', currentEmail)
      setRegMsg(`Listo · cola ${r.colaId} · ${r.pasos.join(' · ')}`)
    } catch (err: unknown) {
      setRegMsg(err instanceof Error ? err.message : 'No se pudo crear la cola de registro')
    } finally {
      setRegBusy(false)
    }
  }

  return (
    <div className="space-y-6 text-sm text-slate-700">
      <section className="space-y-3 rounded border border-slate-200 bg-white p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="siac-section-title">Modo mantenimiento</h2>
            <p className="text-xs text-slate-500">
              Bloquea Kiosco/TV con un aviso mientras se hacen cambios delicados. El personal de
              Mantenimiento no se ve afectado.
            </p>
          </div>
          <span
            className={`inline-block rounded px-2 py-1 text-xs font-semibold ${
              status.enabled ? 'bg-amber-100 text-amber-900' : 'bg-emerald-100 text-emerald-800'
            }`}
          >
            {status.enabled ? 'ACTIVO' : 'Apagado'}
          </span>
        </div>

        {msg ? (
          <p className="rounded border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-700">{msg}</p>
        ) : null}

        <label className="block text-sm">
          <span className="siac-field-label">Mensaje mostrado al público</span>
          <textarea
            className="w-full rounded border border-slate-300 bg-white px-2 py-1.5"
            rows={2}
            value={mensaje}
            onChange={(e) => setMensaje(e.target.value)}
            disabled={busy || !canRoot}
          />
        </label>

        {canRoot ? (
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className={`rounded px-3 py-1.5 font-semibold text-white disabled:opacity-50 ${
                status.enabled ? 'bg-emerald-700 hover:bg-emerald-800' : 'bg-amber-600 hover:bg-amber-700'
              }`}
              disabled={busy}
              onClick={() => void toggle()}
            >
              {status.enabled ? 'Desactivar mantenimiento' : 'Activar mantenimiento'}
            </button>
            <button
              type="button"
              className="rounded border border-slate-300 bg-white px-3 py-1.5 font-semibold text-mtps-navy hover:bg-slate-50 disabled:opacity-50"
              disabled={busy}
              onClick={() => void saveMensaje()}
            >
              Guardar mensaje
            </button>
          </div>
        ) : (
          <p className="text-xs text-amber-800">Solo ROOT puede cambiar el modo mantenimiento.</p>
        )}
      </section>

      {canWrite || canRoot ? (
        <section className="space-y-2 rounded border border-slate-200 bg-white p-4">
          <h2 className="siac-section-title">Cola Registro de Usuario (ATUS)</h2>
          <p className="text-xs text-slate-500">
            El espejo KEY_ATUS y el registro operativo están en el menú principal{' '}
            <strong>ATUS</strong>. Aquí se mantiene el acceso rápido a asegurar la cola en Sede
            Central (kiosco miss → REG).
          </p>
          {regMsg ? (
            <p className="rounded border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-700">
              {regMsg}
            </p>
          ) : null}
          <button
            type="button"
            className="rounded bg-mtps-navy px-3 py-1.5 font-semibold text-white hover:bg-mtps-navy-mid disabled:opacity-50"
            disabled={regBusy || !currentEmail}
            onClick={() => void asegurarRegistro()}
          >
            {regBusy ? 'Creando…' : 'Asegurar cola en Sede Central'}
          </button>
        </section>
      ) : null}

      {canRoot ? (
        <section className="space-y-2 rounded border border-slate-200 bg-white p-4">
          <h2 className="siac-section-title">Resembrar catálogo mínimo</h2>
          <p className="text-xs text-slate-500">
            Recupera el catálogo base (14 sedes nacionales) si algo se borró por error. Es seguro:
            no borra sedes adicionales y solo crea <code>listasMeta</code>/<code>identity</code>/
            <code>config.systemStatus</code> si no existen — nunca sobreescribe identidad o listas
            ya publicadas.
          </p>
          {seedMsg ? (
            <p className="rounded border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-700">
              {seedMsg}
            </p>
          ) : null}
          <button
            type="button"
            className="rounded border border-mtps-navy px-3 py-1.5 font-semibold text-mtps-navy hover:bg-mtps-mist disabled:opacity-50"
            disabled={seedBusy}
            onClick={() => void resembrar()}
          >
            Resembrar
          </button>
        </section>
      ) : null}

      <SiacOperativoPanel
        canRoot={canRoot}
        canWrite={canWrite}
        currentEmail={currentEmail}
        currentUid={currentUid}
      />

      <section className="space-y-2">
        <p>
          La configuración de infraestructura (IDs Drive, flags) vive en Google Sheets (patrón SIGEP)
          y se sincroniza a Script Properties del GAS SIAC con <code>syncConfigFromSheet</code>.
        </p>
        <ul className="list-disc space-y-2 pl-5">
          <li>
            <a className="text-emerald-700 hover:underline" href={CONFIG_URL} target="_blank" rel="noreferrer">
              SIAC_CONFIG · TBL_CONFIGURACION
            </a>
          </li>
          <li>
            <a className="text-emerald-700 hover:underline" href={LISTAS_URL} target="_blank" rel="noreferrer">
              SIAC_LISTAS_MAESTRAS · LISTAS_MAESTRAS
            </a>
          </li>
        </ul>
        <p className="text-xs text-slate-500">
          Flags citas: <code>CITAS_LOOKUP_ENABLED=N</code> hasta contrato DTIC (semana ≥ 2026-07-28).
          Gate TV/Kiosco: <code>VITE_DEVICE_GATE_ENABLED=S</code> en preprod/prod (+ devices con{' '}
          <code>?d=</code>). NumLookup / API SIAC:{' '}
          <code>VITE_SIAC_GAS_URL</code> = URL Web App del GAS SIAC (<code>…/exec</code>). Buzones
          Gmail legacy (transición): <code>VITE_CALLCENTER_CRM_URL</code> opcional. El JSON de
          cuenta de servicio <strong>no</strong> va en el Sheet — solo Script Properties del GAS
          SIAC.
        </p>
      </section>

      <section className="space-y-2 border-t border-mtps-line pt-4">
        <p className="text-sm font-bold text-mtps-navy">F05.11 · Prueba de cuota Firestore</p>
        <p className="text-xs text-slate-600">
          No es una pantalla de SIAC: se mide en{' '}
          <strong>Firebase Console → Firestore → Usage</strong> durante el piloto. Checklist:
        </p>
        <ol className="list-decimal space-y-1 pl-5 text-xs text-slate-600">
          <li>Abrí 1 TV vinculada (<code>?d=</code>) 30 min en idle → lecturas de <code>colaState</code> ≈ 0 en reposo.</li>
          <li>Emití ~100 turnos con 1–3 TVs abiertas → suben lecturas solo al cambiar estado.</li>
          <li>Mantenimiento: abrí una sola pestaña; Auditoría no debe buclar.</li>
          <li>Meta orientativa: ver <code>infra/billing/README.md</code> §7 y doc 12 / 31.</li>
        </ol>
      </section>

      <section className="space-y-2 border-t border-mtps-line pt-4">
        <p className="text-sm font-bold text-mtps-navy">F05.12 / F1.4 · Fin de día (histórico persistente)</p>
        <p className="text-xs text-slate-600">
          Se ejecuta en <strong>Google Apps Script</strong> (menú SIAC del Sheet CONFIG), no en esta UI web:
        </p>
        <ol className="list-decimal space-y-1 pl-5 text-xs text-slate-600">
          <li>
            Abrí{' '}
            <a className="text-emerald-700 hover:underline" href={CONFIG_URL} target="_blank" rel="noreferrer">
              SIAC_CONFIG
            </a>{' '}
            → menú <strong>SIAC</strong> → <em>Fin de día → HIST completo</em> (o el trigger 23:20).
          </li>
          <li>
            Archiva a Drive <code>03_HISTORICOS</code>: turnos, gestiones y casos cerrados (+ CSV).
          </li>
          <li>
            Purga Firestore solo si Property <code>FIN_DIA_PURGE_FS=S</code> (por defecto no borra).
          </li>
          <li>
            Código: <code>gas/siac/FinDeDia.js</code> + <code>HistoricoPersistente.js</code> ·{' '}
            <code>clasp push</code> tras cambios.
          </li>
        </ol>
      </section>
    </div>
  )
}
