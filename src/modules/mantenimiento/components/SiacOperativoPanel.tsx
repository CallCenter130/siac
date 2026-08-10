import { useEffect, useState } from 'react'
import {
  SIAC_OPERATIVO_DEFAULTS,
  type SiacOperativoConfig,
  loadSiacOperativo,
  saveSiacOperativo,
} from '../api/siacOperativo'

type Props = {
  canRoot: boolean
  currentEmail?: string
  currentUid?: string
}

const CONFIG_SHEET =
  'https://docs.google.com/spreadsheets/d/1ryfVvyvoW72aoo_Ai8vGz_zbdEYHaj6LnXnZWCi_bHw/edit'
const GAS_SIAC_EDIT =
  'https://script.google.com/home/projects/16xTfHICAw0EcK5zzZanFsg4IIuHG3lXTI6TK2rIoZfaqXBfESM05W4Ou/edit'

export function SiacOperativoPanel({ canRoot, currentEmail, currentUid }: Props) {
  const [cfg, setCfg] = useState<SiacOperativoConfig>({ ...SIAC_OPERATIVO_DEFAULTS })
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)

  useEffect(() => {
    void (async () => {
      setBusy(true)
      try {
        setCfg(await loadSiacOperativo())
      } catch (err: unknown) {
        setMsg(err instanceof Error ? err.message : 'No se pudo cargar config operativa')
      } finally {
        setBusy(false)
      }
    })()
  }, [])

  function setField<K extends keyof SiacOperativoConfig>(key: K, value: SiacOperativoConfig[K]) {
    setCfg((c) => ({ ...c, [key]: value }))
  }

  async function save() {
    if (!canRoot || !currentEmail) return
    setBusy(true)
    setMsg(null)
    try {
      await saveSiacOperativo(cfg, currentEmail, currentUid)
      setMsg('Guardado en Firestore configOperativo/current (SIAC nativo)')
      setCfg(await loadSiacOperativo())
    } catch (err: unknown) {
      setMsg(err instanceof Error ? err.message : 'No se pudo guardar')
    } finally {
      setBusy(false)
    }
  }

  const siacGasUrl = String(import.meta.env.VITE_SIAC_GAS_URL || '').trim()

  return (
    <section className="space-y-4 rounded border border-slate-200 bg-white p-4">
      <div>
        <h2 className="siac-section-title">Config operativa SIAC</h2>
        <p className="text-xs text-slate-500">
          Parámetros no secretos del Call Center / alertas. Viven en Firestore DB{' '}
          <code>siac</code> → <code>configOperativo/current</code>. La API key NumLookup{' '}
          <strong>no</strong> se guarda aquí: solo en el GAS SIAC.
        </p>
      </div>

      <div className="rounded border border-slate-100 bg-slate-50 px-3 py-2 text-xs text-slate-700">
        <p className="font-semibold text-mtps-navy">Secretos e integración (GAS SIAC)</p>
        <ul className="mt-1 list-disc space-y-1 pl-4">
          <li>
            Editor GAS:{' '}
            <a className="text-emerald-700 hover:underline" href={GAS_SIAC_EDIT} target="_blank" rel="noreferrer">
              proyecto 16xTfH… (SIAC)
            </a>
          </li>
          <li>
            Property <code>NUM_LOOKUP_API_KEY</code> — ejecutar en el editor{' '}
            <code>configurarNumLookupSiac('tu_clave')</code> (ver <code>gas/siac/WebApi.js</code>).
          </li>
          <li>
            Desplegar Web App → URL <code>/exec</code> en{' '}
            <code>VITE_SIAC_GAS_URL</code> (y opcionalmente Sheet{' '}
            <a className="text-emerald-700 hover:underline" href={CONFIG_SHEET} target="_blank" rel="noreferrer">
              GAS_WEBAPP_URL
            </a>
            ).
          </li>
          <li>
            Estado env:{' '}
            {siacGasUrl ? (
              <span className="font-semibold text-emerald-700">VITE_SIAC_GAS_URL configurada</span>
            ) : (
              <span className="font-semibold text-amber-800">falta VITE_SIAC_GAS_URL en .env</span>
            )}
          </li>
        </ul>
        <label className="mt-2 flex items-center gap-2">
          <input
            type="checkbox"
            disabled={!canRoot || busy}
            checked={cfg.numLookupEnGasConfirmado}
            onChange={(e) => setField('numLookupEnGasConfirmado', e.target.checked)}
          />
          Confirmo que <code>NUM_LOOKUP_API_KEY</code> ya está en Properties del GAS SIAC
        </label>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        {(
          [
            ['alertaPresencialHoras', 'SLA presencial (horas)'],
            ['alertaQuejaHoras', 'SLA queja (horas)'],
            ['alertaCorreoHoras', 'SLA correo (horas)'],
            ['alertaInspeccionHoras', 'SLA inspección (horas)'],
            ['correoCr', 'Correo centro recreación'],
            ['correoAlcaldia', 'Correo alcaldía'],
            ['gmailCuentaBuzones', 'Cuenta Gmail buzones (referencia)'],
            ['allowedDomain', 'Dominio permitido'],
            ['logoUrl', 'URL logo'],
            ['dmsExtensionDefault', 'Extensión DMS por defecto'],
          ] as const
        ).map(([key, label]) => (
          <label key={key} className="block space-y-1 text-xs">
            <span className="font-medium text-slate-700">{label}</span>
            <input
              className="w-full rounded border border-slate-300 px-2 py-1.5"
              disabled={!canRoot || busy}
              value={String(cfg[key] ?? '')}
              onChange={(e) => setField(key, e.target.value)}
            />
          </label>
        ))}
      </div>

      {canRoot ? (
        <button
          type="button"
          className="rounded bg-mtps-navy px-3 py-1.5 text-sm font-semibold text-white disabled:opacity-50"
          disabled={busy}
          onClick={() => void save()}
        >
          Guardar config operativa SIAC
        </button>
      ) : (
        <p className="text-xs text-amber-800">Solo ROOT puede guardar.</p>
      )}

      {cfg.updatedAt ? (
        <p className="text-[11px] text-slate-500">
          Última actualización: {cfg.updatedAt}
          {cfg.updatedBy ? ` · ${cfg.updatedBy}` : ''}
        </p>
      ) : null}
      {msg ? (
        <p className="rounded border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700">{msg}</p>
      ) : null}
    </section>
  )
}
