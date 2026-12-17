import { useEffect, useState } from 'react'
import {
  SIAC_OPERATIVO_DEFAULTS,
  type SiacOperativoConfig,
  loadSiacOperativo,
  saveSiacOperativo,
} from '../api/siacOperativo'
import { correosDeEstadoCierre } from '@/modules/callcenter/lib/correosPorEstadoCierreCc'
import { fechaLegible } from '@/core/fechaLegible'
import {
  ETIQUETAS_METAS_SUPERVISION,
  type MetasSupervisionCc,
} from '@/modules/supervision/lib/gestionSupervisionCc'
import { pbxAgenteUrl, pbxOrigen, TEXTO_HOST_PLANTA_LOCAL } from '@/core/pbxEnv'

type Props = {
  canRoot: boolean
  /** ADMIN / ROOT con escritura en mantenimiento. */
  canWrite?: boolean
  currentEmail?: string
  currentUid?: string
}

export function SiacOperativoPanel({
  canRoot,
  canWrite = false,
  currentEmail,
  currentUid,
}: Props) {
  const canSave = Boolean((canRoot || canWrite) && currentEmail)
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
    if (!canSave || !currentEmail) {
      setMsg('No tiene permiso para guardar.')
      return
    }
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

  const saveBar = (
    <div className="flex flex-wrap items-center gap-2 border-t border-slate-200 bg-white/95 py-2">
      {canSave ? (
        <button
          type="button"
          className="rounded bg-mtps-navy px-4 py-2 text-sm font-semibold text-white shadow-sm disabled:opacity-50"
          disabled={busy}
          onClick={() => void save()}
        >
          {busy ? 'Guardando…' : 'Guardar config operativa SIAC'}
        </button>
      ) : (
        <p className="text-xs text-amber-800">
          No tiene permiso para guardar. Los campos están en solo lectura.
        </p>
      )}
      {msg ? <span className="text-xs text-slate-700">{msg}</span> : null}
    </div>
  )

  return (
    <section className="space-y-4 rounded border border-slate-200 bg-white p-4">
      <div className="sticky top-0 z-10 -mx-4 -mt-4 space-y-2 border-b border-slate-200 bg-white px-4 pb-2 pt-4">
        <div>
          <h2 className="siac-section-title">Config operativa SIAC</h2>
          <p className="text-xs text-slate-500">
            Parámetros no secretos del Call Center / alertas. Viven en Firestore DB{' '}
            <code>siac</code> → <code>configOperativo/current</code>. La API key NumLookup{' '}
            <strong>no</strong> se guarda aquí: solo en el GAS SIAC.
          </p>
        </div>
        {saveBar}
      </div>

      <div className="rounded border border-slate-100 bg-slate-50 px-3 py-2 text-xs text-slate-700">
        <p className="font-semibold text-mtps-navy">Secretos e integración (GAS SIAC)</p>
        <ul className="mt-1 list-disc space-y-1 pl-4">
          <li>Editor GAS SIAC: el proyecto ligado a clasp. El id del script no va en el bundle.</li>
          <li>
            Property <code>NUM_LOOKUP_API_KEY</code> — ejecutar en el editor{' '}
            <code>configurarNumLookupSiac('tu_clave')</code> (ver <code>gas/siac/WebApi.js</code>).
          </li>
          <li>
            Desplegar Web App → URL <code>/exec</code> en <code>VITE_SIAC_GAS_URL</code>. La
            property <code>GAS_WEBAPP_URL</code> se edita en el Sheet desde el editor GAS.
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
          <input id="siacoperativopanel-numlookupengasconfirmado" name="siacoperativopanel-numlookupengasconfirmado"
            type="checkbox"
            disabled={!canSave || busy}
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
            ['dmsAgenteUrl', 'URL planta telefónica (agente.php) · LAN Bridge'],
            ['plantaUrlCertificada', 'URL planta certificada (público / proxy TLS)'],
            ['tableroDesempenoUrl', 'Tablero · URL desempeño (cmstat) · LAN'],
            ['gemCalidadUrl', 'Enlace del Gem de Gemini · asistente de calidad (botón «Revisar en Gem»)'],
            ['sicapAsistenciaUrl', 'URL de Operatividad SICAP (/exec)'],
            ['tableroLookerUrl', 'Tablero · URL Looker Studio (embed)'],
            ['tableroAgentesUrl', 'Tablero · URL agentes / cola · LAN'],
            [
              'idFileTransaccionesCc',
              'ID Sheet PBX · tbl_transacciones (informe DA · Eficiencia)',
            ],
            [
              'idFileSolicitudInspeccion',
              'ID Sheet · Solicitudes de inspección (hoja SolicitudInspeccion)',
            ],
          ] as const
        ).map(([key, label]) => (
          <label key={key} className="block space-y-1 text-xs">
            <span className="font-medium text-slate-700">{label}</span>
            <input id={`siacoperativopanel-${key}`} name={`siacoperativopanel-${key}`}
              className="w-full rounded border border-slate-300 px-2 py-1.5 font-mono text-[11px]"
              disabled={!canSave || busy}
              value={String(cfg[key] ?? '')}
              onChange={(e) => setField(key, e.target.value)}
              placeholder={
                key === 'dmsAgenteUrl'
                  ? pbxAgenteUrl() || TEXTO_HOST_PLANTA_LOCAL
                  : key === 'plantaUrlCertificada'
                    ? `${pbxOrigen() || TEXTO_HOST_PLANTA_LOCAL}  →  https://pbx.<dominio interno>`
                    : key === 'tableroLookerUrl'
                      ? 'https://lookerstudio.google.com/embed/reporting/…'
                      : key === 'sicapAsistenciaUrl'
                        ? 'https://script.google.com/…/exec'
                        : key === 'idFileTransaccionesCc'
                          ? '1fruORkkMxJFjMR1-_K9WvaPwb67P80WaBVH80PQ7UTU'
                          : key === 'idFileSolicitudInspeccion'
                            ? '121Q5LYyvGs7fUlynTNclwjnHBTfSSsV1sNv8rNgr4sA'
                            : undefined
              }
            />
            {key === 'dmsAgenteUrl' ? (
              <span className="block text-[10px] text-slate-500">
                LAN para Bridge ANI. Acepta <code>http://</code> o <code>https://</code>.
              </span>
            ) : null}
            {key === 'plantaUrlCertificada' ? (
              <span className="block text-[10px] text-slate-500">
                <strong>Hoy:</strong> HTTP en LAN ({pbxOrigen() || TEXTO_HOST_PLANTA_LOCAL}). <strong>Futuro:</strong>{' '}
                IT publica <code>https://pbx.&lt;dominio interno&gt;</code> y se cambia esta URL.
                Mientras sea HTTP, SIAC en HTTPS no embebe planta (abrir en pestaña). Ranking,
                productividad y snapshots cmstat vía Bridge siguen activos.
              </span>
            ) : null}
            {key === 'tableroLookerUrl' ? (
              <span className="block text-[10px] text-slate-500">
                URL embed para informes históricos (Sheets/GAS). El ranking del turno en Supervisión
                es SIAC tiempo real.
              </span>
            ) : null}
            {key === 'tableroDesempenoUrl' || key === 'tableroAgentesUrl' ? (
              <span className="block text-[10px] text-slate-500">
                Rutas LAN actuales. Con URL certificada HTTPS, el Tablero reescribe el origen para
                intentar embed; si no, botón «Abrir planta».
              </span>
            ) : null}
            {key === 'idFileTransaccionesCc' ? (
              <span className="block text-[10px] text-slate-500">
                Solo el ID del archivo (no la URL completa). Hoja requerida:{' '}
                <code>tbl_transacciones</code>. El GAS SIAC lo lee de{' '}
                <code>configOperativo/current</code> al generar Eficiencia.
              </span>
            ) : null}
            {key === 'idFileSolicitudInspeccion' ? (
              <span className="block text-[10px] text-slate-500">
                Solo el ID del archivo. Hoja: <code>SolicitudInspeccion</code>. Se actualiza desde
                Supervisión → Solicitudes de inspección → Sincronizar Sheet.
              </span>
            ) : null}
          </label>
        ))}
        <label className="block space-y-1 text-xs sm:col-span-2">
          <span className="font-medium text-slate-700">
            Tablero · minutos entre recargas Looker (10–60)
          </span>
          <input id="siacoperativopanel-lookerrefreshminutos" name="siacoperativopanel-lookerrefreshminutos"
            type="number"
            min={10}
            max={60}
            className="w-full max-w-xs rounded border border-slate-300 px-2 py-1.5"
            disabled={!canSave || busy}
            value={cfg.lookerRefreshMinutos}
            onChange={(e) =>
              setField('lookerRefreshMinutos', Number(e.target.value) || 15)
            }
          />
          <span className="block text-[10px] text-slate-500">
            Planta (desempeño/agentes) no se auto-recarga desde SIAC; use el botón «Recargar
            planta» en la pestaña Tablero.
          </span>
        </label>
      </div>

      <div className="mt-3 space-y-2 rounded border border-slate-200 bg-slate-50/80 px-3 py-3">
        <div>
          <h3 className="text-sm font-semibold text-mtps-navy">Umbrales KPI Call Center</h3>
          <p className="mt-0.5 text-[11px] leading-snug text-slate-600">
            Usados en Supervisión → KPI semanal (CC-PCD-KPI-001). KPI por colaborador/día =
            max(llamadas recibidas ÷ días hábiles ÷ colaboradores evaluados, piso mínimo). Valores
            por defecto: 6 colaboradores y piso 35. En Supervisión → KPI semanal se pueden ajustar
            solo para la sesión con «Recalcular»; la jefatura puede guardarlos para todos los colaboradores con «Aplicar recálculo».
          </p>
        </div>
        <div className="grid gap-2 sm:grid-cols-3 lg:grid-cols-6">
          {(
            [
              ['tmoSegMax', 'TMO máx. (seg)'],
              ['nivelServicioPctMin', 'NS mín. (%)'],
              ['accesibilidadPctMin', 'Accesib. mín. (%)'],
              ['ocupacionPctMax', 'Ocup. máx. (%)'],
              ['gestionesDiaMin', 'Gest./día (manual)'],
              ['pisoGestionesDia', 'Piso mínimo gest./día'],
              ['colaboradoresEvaluados', 'Colaboradores evaluados (divisor)'],
            ] as const
          ).map(([key, label]) => (
            <label key={key} className="block space-y-1 text-xs">
              <span className="font-medium text-slate-700">{label}</span>
              <input id={`siacoperativopanel-field-${key}`} name={`siacoperativopanel-field-${key}`}
                type="number"
                className="w-full rounded border border-slate-300 px-2 py-1.5"
                disabled={!canSave || busy}
                value={cfg.kpiUmbralesCc[key]}
                onChange={(e) =>
                  setField('kpiUmbralesCc', {
                    ...cfg.kpiUmbralesCc,
                    [key]: Number(e.target.value) || 0,
                  })
                }
              />
            </label>
          ))}
          <label className="block space-y-1 text-xs">
            <span className="font-medium text-slate-700">Cálculo promedio/día</span>
            <select
              id="siacoperativopanel-gestionesdiamodo"
              name="siacoperativopanel-gestionesdiamodo"
              className="w-full rounded border border-slate-300 bg-white px-2 py-1.5"
              disabled={!canSave || busy}
              value={cfg.kpiUmbralesCc.gestionesDiaModo || 'AUTO_HIBRIDO_MES'}
              onChange={(e) =>
                setField('kpiUmbralesCc', {
                  ...cfg.kpiUmbralesCc,
                  gestionesDiaModo: e.target.value as typeof cfg.kpiUmbralesCc.gestionesDiaModo,
                })
              }
            >
              <option value="AUTO_HIBRIDO_MES">
                Automático · ciclo Jue–Mié (último cerrado o seleccionado) (recomendado)
              </option>
              <option value="AUTO_RANGO">Automático · llamadas del rango</option>
              <option value="AUTO_MES_ACTUAL">Automático · acumulado mes actual</option>
              <option value="AUTO_MES_ANTERIOR">Automático · mes anterior</option>
              <option value="MANUAL">Manual (valor fijo)</option>
            </select>
          </label>
        </div>
      </div>

      <div className="space-y-3 rounded border border-slate-200 bg-slate-50/80 px-3 py-3">
        <div>
          <h3 className="text-sm font-semibold text-mtps-navy">Metas de gestión de supervisión</h3>
          <p className="mt-0.5 text-[11px] leading-snug text-slate-600">
            Usadas en Supervisión → Gestión de supervisión para calcular el «Índice de supervisión»
            (0–100) de cada supervisor. Monitoreo QA: 3 en la mañana y 3 en la tarde por
            supervisor cada día hábil, y al menos 1 monitoreo por colaborador cada día hábil (valores
            entre llaves configurables). Las metas semanales (coaching) se prorratean por días hábiles.
          </p>
        </div>
        <div className="grid gap-2 sm:grid-cols-3 lg:grid-cols-5">
          {(Object.keys(ETIQUETAS_METAS_SUPERVISION) as (keyof MetasSupervisionCc)[]).map((key) => (
            <label key={key} className="block space-y-1 text-xs">
              <span className="font-medium text-slate-700">{ETIQUETAS_METAS_SUPERVISION[key]}</span>
              <input
                id={`siacoperativopanel-metasup-${key}`}
                name={`siacoperativopanel-metasup-${key}`}
                type={key === 'horaCorteManana' || key === 'horaFinJornada' ? 'time' : 'number'}
                step={key === 'horaCorteManana' || key === 'horaFinJornada' ? undefined : '1'}
                className="w-full rounded border border-slate-300 px-2 py-1.5"
                disabled={!canSave || busy}
                value={cfg.metasSupervisionCc[key]}
                onChange={(e) =>
                  setField('metasSupervisionCc', {
                    ...cfg.metasSupervisionCc,
                    [key]:
                      key === 'horaCorteManana' || key === 'horaFinJornada'
                        ? e.target.value
                        : Number(e.target.value) || 0,
                  })
                }
              />
            </label>
          ))}
        </div>
      </div>

      {saveBar}

      <div className="space-y-3 rounded border border-slate-200 bg-slate-50/80 px-3 py-3">
        <div>
          <h3 className="text-sm font-semibold text-mtps-navy">Estado al cerrar captura</h3>
          <p className="mt-0.5 text-[11px] leading-snug text-slate-600">
            No va en Listas. Aquí se editan etiqueta, orden, visibilidad y el valor por defecto del
            escritorio CC. Los códigos de sistema (CERRADA, ABIERTA, etc.) no se renombran en
            Firestore: solo la etiqueta que ve el agente.
          </p>
        </div>

        <label className="block max-w-sm space-y-1 text-xs">
          <span className="font-medium text-slate-700">Valor por defecto</span>
          <select id="siacoperativopanel-estadocierredefault" name="siacoperativopanel-estadocierredefault"
            className="w-full rounded border border-slate-300 bg-white px-2 py-1.5"
            disabled={!canSave || busy}
            value={cfg.estadoCierreDefault}
            onChange={(e) =>
              setField('estadoCierreDefault', e.target.value as typeof cfg.estadoCierreDefault)
            }
          >
            {cfg.estadosCierreCaptura
              .filter((e) => e.activo)
              .map((e) => (
                <option key={e.codigo} value={e.codigo}>
                  {e.label} ({e.codigo})
                </option>
              ))}
          </select>
        </label>

        <ul className="space-y-2">
          {cfg.estadosCierreCaptura.map((est, idx) => (
            <li
              key={est.codigo}
              className="grid gap-2 rounded border border-slate-200 bg-white px-2.5 py-2 sm:grid-cols-12"
            >
              <div className="sm:col-span-2">
                <p className="text-[10px] font-semibold uppercase text-slate-500">Código</p>
                <p className="font-mono text-xs font-semibold text-slate-800">{est.codigo}</p>
              </div>
              <label className="sm:col-span-3 text-xs">
                <span className="text-[10px] font-semibold uppercase text-slate-500">Orden</span>
                <input id={`siacoperativopanel-orden-${est.codigo}`} name={`siacoperativopanel-orden-${est.codigo}`}
                  type="number"
                  className="mt-0.5 w-full rounded border border-slate-300 px-2 py-1"
                  disabled={!canSave || busy}
                  value={est.orden}
                  onChange={(e) => {
                    const orden = Number(e.target.value) || 0
                    setCfg((c) => ({
                      ...c,
                      estadosCierreCaptura: c.estadosCierreCaptura.map((x, i) =>
                        i === idx ? { ...x, orden } : x
                      ),
                    }))
                  }}
                />
              </label>
              <label className="sm:col-span-4 text-xs">
                <span className="text-[10px] font-semibold uppercase text-slate-500">
                  Etiqueta agente
                </span>
                <input id={`siacoperativopanel-label-${est.codigo}`} name={`siacoperativopanel-label-${est.codigo}`}
                  className="mt-0.5 w-full rounded border border-slate-300 px-2 py-1"
                  disabled={!canSave || busy}
                  value={est.label}
                  onChange={(e) => {
                    const label = e.target.value
                    setCfg((c) => ({
                      ...c,
                      estadosCierreCaptura: c.estadosCierreCaptura.map((x, i) =>
                        i === idx ? { ...x, label } : x
                      ),
                    }))
                  }}
                />
              </label>
              <label className="flex items-end gap-2 pb-1 text-xs sm:col-span-3">
                <input id={`siacoperativopanel-activo-${est.codigo}`} name={`siacoperativopanel-activo-${est.codigo}`}
                  type="checkbox"
                  disabled={!canSave || busy || est.codigo === 'CERRADA'}
                  checked={est.activo}
                  onChange={(e) => {
                    const activo = e.target.checked
                    setCfg((c) => ({
                      ...c,
                      estadosCierreCaptura: c.estadosCierreCaptura.map((x, i) =>
                        i === idx ? { ...x, activo } : x
                      ),
                    }))
                  }}
                />
                <span>Visible en captura{est.codigo === 'CERRADA' ? ' (siempre)' : ''}</span>
              </label>
              <label className="text-xs sm:col-span-12">
                <span className="text-[10px] font-semibold uppercase text-slate-500">
                  Descripción (leyenda)
                </span>
                <input id={`siacoperativopanel-descripcion-${est.codigo}`} name={`siacoperativopanel-descripcion-${est.codigo}`}
                  className="mt-0.5 w-full rounded border border-slate-300 px-2 py-1"
                  disabled={!canSave || busy}
                  value={est.descripcion}
                  onChange={(e) => {
                    const descripcion = e.target.value
                    setCfg((c) => ({
                      ...c,
                      estadosCierreCaptura: c.estadosCierreCaptura.map((x, i) =>
                        i === idx ? { ...x, descripcion } : x
                      ),
                    }))
                  }}
                />
              </label>
              {(() => {
                const mail = correosDeEstadoCierre(est.codigo)
                if (!mail) return null
                return (
                  <div className="rounded bg-slate-50 px-2 py-1.5 text-[10px] leading-snug text-slate-700 sm:col-span-12">
                    <p className="font-semibold uppercase tracking-wide text-mtps-navy/70">
                      Correos al finalizar
                    </p>
                    <p>
                      <span className="font-semibold">Cuándo:</span> {mail.cuando}
                    </p>
                    <p>
                      <span className="font-semibold">A quién:</span> {mail.aQuien}
                    </p>
                    <p>
                      <span className="font-semibold">Qué:</span> {mail.que}
                    </p>
                  </div>
                )
              })()}
            </li>
          ))}
        </ul>
      </div>

      {saveBar}

      {cfg.updatedAt ? (
        <p className="text-[11px] text-slate-500">
          Última actualización: {fechaLegible(cfg.updatedAt) || cfg.updatedAt}
          {cfg.updatedBy ? ` · ${cfg.updatedBy}` : ''}
        </p>
      ) : null}
    </section>
  )
}
