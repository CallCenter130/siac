const CONFIG_URL =
  'https://docs.google.com/spreadsheets/d/1ryfVvyvoW72aoo_Ai8vGz_zbdEYHaj6LnXnZWCi_bHw/edit'
const LISTAS_URL =
  'https://docs.google.com/spreadsheets/d/1fLKjO_rwXAZ9Q-G7T_LvL1z897l2cXZ1Tqp3sFnWpLg/edit'

export function ConfigPanel() {
  return (
    <div className="space-y-4 text-sm text-slate-700">
      <p>
        La configuración operativa vive en Google Sheets (patrón SIGEP) y se sincroniza a Script
        Properties con <code>syncConfigFromSheet</code>.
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
        Gate TV/Kiosco: <code>DEVICE_GATE_ENABLED=false</code> en app hasta preprod.
        El JSON de cuenta de servicio <strong>no</strong> va en el Sheet — solo Script Properties.
      </p>
    </div>
  )
}
