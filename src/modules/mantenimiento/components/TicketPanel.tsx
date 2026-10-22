import QRCode from 'qrcode'
import { useEffect, useMemo, useState } from 'react'
import { useIdentity, useUiCopy } from '@/core'
import type {
  TicketAlineacion,
  TicketAnchoMm,
  TicketCampoConfig,
  TicketCampoKey,
  TicketTamano,
  TicketTemplateDoc,
} from '@/types/ticket'
import { saveTicketTemplate } from '../api/ticket'

const CAMPO_LABEL: Record<TicketCampoKey, string> = {
  logo: 'Logo institucional',
  sede: 'Sede',
  cola: 'Cola / servicio',
  codigoTurno: 'Código de turno',
  nombreCiudadano: 'Nombre del ciudadano',
  fechaHora: 'Fecha y hora',
}

const ALINEACION_LABEL: Record<TicketAlineacion, string> = {
  izquierda: 'Izquierda',
  centro: 'Centro',
  derecha: 'Derecha',
}

const TAMANO_LABEL: Record<TicketTamano, string> = {
  pequena: 'Pequeña',
  normal: 'Normal',
  doble: 'Doble',
}

/** px de referencia por tamaño — Fuente B/A/doble ancho-alto ESC/POS (ver types/ticket.ts). */
const TAMANO_PX: Record<TicketTamano, number> = { pequena: 9, normal: 11, doble: 22 }

const ANCHO_CARACTERES_SUGERIDO: Record<TicketAnchoMm, number> = { 58: 32, 80: 48 }

const SAMPLE = {
  sede: 'Sede Central — San Salvador',
  cola: 'A — Atención General',
  codigoTurno: 'A-045',
  nombreCiudadano: 'JUAN PÉREZ',
  fechaHora: new Date().toLocaleString('es-SV', { dateStyle: 'short', timeStyle: 'short' }),
}

function alineacionCss(a: TicketAlineacion): 'left' | 'center' | 'right' {
  return a === 'centro' ? 'center' : a === 'derecha' ? 'right' : 'left'
}

/**
 * Línea de texto con su propio formato (alineación/tamaño/negrita) vía CSS real
 * (`text-align`, `font-size`, `font-weight`) — no con relleno manual de espacios, para que
 * la alineación se mantenga correcta aunque el texto envuelva a una segunda línea.
 */
function CampoTexto({ texto, cfg }: { texto: string; cfg: TicketCampoConfig | { alineacion: TicketAlineacion; tamano: TicketTamano; negrita: boolean } }) {
  return (
    <div
      style={{
        whiteSpace: 'pre-wrap',
        wordBreak: 'break-word',
        textAlign: alineacionCss(cfg.alineacion),
        fontSize: `${TAMANO_PX[cfg.tamano]}px`,
        fontWeight: cfg.negrita ? 800 : 400,
        lineHeight: 1.3,
      }}
    >
      {texto}
    </div>
  )
}

type TicketPanelProps = {
  ticket: TicketTemplateDoc
  loading: boolean
  error: string | null
  canWrite: boolean
  currentEmail?: string
  onReload: () => void
}

export function TicketPanel({ ticket, loading, error, canWrite, currentEmail, onReload }: TicketPanelProps) {
  const { identity } = useIdentity()
  const { t } = useUiCopy()
  const [form, setForm] = useState<TicketTemplateDoc>(ticket)
  const [pieTexto, setPieTexto] = useState(ticket.pie.join('\n'))
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)

  useEffect(() => {
    if (!loading) {
      setForm(ticket)
      setPieTexto(ticket.pie.join('\n'))
    }
  }, [loading, ticket])

  const qrResuelto = useMemo(
    () => form.qr.plantilla.replace('{codigo}', SAMPLE.codigoTurno),
    [form.qr.plantilla]
  )
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null)

  useEffect(() => {
    if (!form.qr.habilitado || !qrResuelto) {
      setQrDataUrl(null)
      return
    }
    let cancelled = false
    // Generado 100% en el navegador (paquete `qrcode`, sin llamadas de red) — cero costo/dependencia externa.
    QRCode.toDataURL(qrResuelto, { margin: 1, width: 120 })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url)
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl(null)
      })
    return () => {
      cancelled = true
    }
  }, [form.qr.habilitado, qrResuelto])

  function patchCampo(key: TicketCampoKey, patch: Partial<TicketCampoConfig>) {
    setForm((f) => ({ ...f, campos: { ...f.campos, [key]: { ...f.campos[key], ...patch } } }))
  }

  function onAncho(ancho: TicketAnchoMm) {
    setForm((f) => ({ ...f, anchoMm: ancho, anchoCaracteres: ANCHO_CARACTERES_SUGERIDO[ancho] }))
  }

  async function save() {
    if (!currentEmail) return
    setBusy(true)
    setMsg(null)
    try {
      const pie = pieTexto
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean)
      await saveTicketTemplate({ ...form, pie }, currentEmail)
      setMsg('Plantilla guardada')
      onReload()
    } catch (err: unknown) {
      setMsg(err instanceof Error ? err.message : 'No se pudo guardar')
    } finally {
      setBusy(false)
    }
  }

  if (loading) return <p className="text-sm text-slate-500">Cargando plantilla de ticket…</p>
  if (error) {
    return (
      <div className="rounded border border-red-200 bg-red-50 p-4 text-sm text-red-800">
        <p>{error}</p>
        <button type="button" className="mt-2 underline" onClick={onReload}>
          Reintentar
        </button>
      </div>
    )
  }

  const ancho = form.anchoCaracteres || 48
  const qrColumnasCodigo = form.qr.habilitado && form.qr.layout === 'columnas'
  const qrColumnasLogo = form.qr.habilitado && form.qr.layout === 'columnas-logo'
  const qrColumnas = qrColumnasCodigo || qrColumnasLogo
  const logoUrl = identity.logos.imagotipoHorizontal.url

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="siac-section-title">Plantilla de ticket</h2>
          <p className="text-sm font-medium text-slate-600">
            Layout de comprobante térmico · v{ticket.version || 1} · impresión ESC/POS real es Fase 0.6
          </p>
        </div>
        <button type="button" onClick={onReload} className="text-sm font-semibold text-mtps-navy hover:underline">
          Actualizar
        </button>
      </div>

      <div className="rounded border border-sky-200 bg-sky-50 p-3 text-xs text-sky-900">
        Una impresora térmica ESC/POS de rollo (58/80mm) solo imprime en un sentido —de arriba hacia
        abajo del rollo— y el largo del ticket lo define el contenido, no un valor fijo (por eso no
        hay "orientación horizontal" ni "largo" como opciones: no aplican a este hardware). Lo que sí
        existe de verdad en ESC/POS y puedes controlar aquí por campo: <b>alineación</b>,{' '}
        <b>tamaño de letra</b> (pequeña/normal/doble), <b>negrita</b>, <b>margen lateral</b> y{' '}
        <b>densidad</b> (espaciado) del ticket completo.
      </div>

      {msg ? (
        <p className="rounded border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700">{msg}</p>
      ) : null}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="space-y-4">
          <section className="siac-form-panel space-y-3 text-sm">
            <p className="text-sm font-bold text-mtps-navy">Formato del rollo</p>
            <div className="flex flex-wrap items-end gap-3">
              {([58, 80] as TicketAnchoMm[]).map((a) => (
                <label key={a} className="inline-flex items-center gap-1.5 text-sm font-medium">
                  <input id={`ticketpanel-a-${a}`} name={`ticketpanel-a-${a}`}
                    type="radio"
                   
                    checked={form.anchoMm === a}
                    onChange={() => onAncho(a)}
                    disabled={busy || !canWrite}
                  />
                  {a} mm
                </label>
              ))}
              <label className="text-sm">
                <span className="siac-field-label">Caracteres por línea</span>
                <input id="ticketpanel-anchocaracteres" name="ticketpanel-anchocaracteres"
                  type="number"
                  min={20}
                  max={64}
                  className="w-24 rounded border border-slate-300 bg-white px-2 py-1"
                  value={form.anchoCaracteres}
                  onChange={(e) => setForm((f) => ({ ...f, anchoCaracteres: Number(e.target.value) || 48 }))}
                  disabled={busy || !canWrite}
                />
              </label>
              <label className="text-sm">
                <span className="siac-field-label">Margen lateral (columnas)</span>
                <input id="ticketpanel-margenlateralch" name="ticketpanel-margenlateralch"
                  type="number"
                  min={0}
                  max={10}
                  className="w-20 rounded border border-slate-300 bg-white px-2 py-1"
                  value={form.margenLateralCh}
                  onChange={(e) => setForm((f) => ({ ...f, margenLateralCh: Math.max(0, Number(e.target.value) || 0) }))}
                  disabled={busy || !canWrite}
                />
              </label>
              <label className="text-sm">
                <span className="siac-field-label">Densidad (largo del ticket)</span>
                <select id="ticketpanel-densidad" name="ticketpanel-densidad"
                  className="rounded border border-slate-300 bg-white px-2 py-1"
                  value={form.densidad}
                  onChange={(e) => setForm((f) => ({ ...f, densidad: e.target.value as 'compacta' | 'normal' }))}
                  disabled={busy || !canWrite}
                >
                  <option value="normal">Normal</option>
                  <option value="compacta">Compacta (rollo más corto)</option>
                </select>
              </label>
            </div>
          </section>

          <section className="siac-form-panel space-y-2 text-sm">
            <p className="text-sm font-bold text-mtps-navy">Campos visibles y formato</p>
            <div className="space-y-2">
              {(Object.keys(CAMPO_LABEL) as TicketCampoKey[]).map((k) => {
                const cfg = form.campos[k]
                return (
                  <div key={k} className="space-y-1 border-b border-slate-100 pb-2">
                    <label className="inline-flex items-center gap-1.5 text-sm font-medium">
                      <input id={`ticketpanel-visible-${k}`} name={`ticketpanel-visible-${k}`}
                        type="checkbox"
                        checked={cfg.visible}
                        onChange={(e) => patchCampo(k, { visible: e.target.checked })}
                        disabled={busy || !canWrite}
                      />
                      {CAMPO_LABEL[k]}
                    </label>
                    <div className="flex flex-wrap gap-2 pl-5">
                      <select id={`ticketpanel-alineacion-${k}`} name={`ticketpanel-alineacion-${k}`}
                        className="rounded border border-slate-300 bg-white px-2 py-1 text-xs"
                        value={cfg.alineacion}
                        onChange={(e) => patchCampo(k, { alineacion: e.target.value as TicketAlineacion })}
                        disabled={busy || !canWrite || !cfg.visible}
                        title="Alineación"
                      >
                        {(Object.keys(ALINEACION_LABEL) as TicketAlineacion[]).map((a) => (
                          <option key={a} value={a}>
                            {ALINEACION_LABEL[a]}
                          </option>
                        ))}
                      </select>
                      <select id={`ticketpanel-tamano-${k}`} name={`ticketpanel-tamano-${k}`}
                        className="rounded border border-slate-300 bg-white px-2 py-1 text-xs"
                        value={cfg.tamano}
                        onChange={(e) => patchCampo(k, { tamano: e.target.value as TicketTamano })}
                        disabled={busy || !canWrite || !cfg.visible}
                        title="Tamaño de letra"
                      >
                        {(Object.keys(TAMANO_LABEL) as TicketTamano[]).map((t) => (
                          <option key={t} value={t}>
                            {TAMANO_LABEL[t]}
                          </option>
                        ))}
                      </select>
                      <label className="inline-flex items-center gap-1 text-xs">
                        <input id={`ticketpanel-negrita-${k}`} name={`ticketpanel-negrita-${k}`}
                          type="checkbox"
                          checked={cfg.negrita}
                          onChange={(e) => patchCampo(k, { negrita: e.target.checked })}
                          disabled={busy || !canWrite || !cfg.visible}
                        />
                        Negrita
                      </label>
                    </div>
                  </div>
                )
              })}
            </div>
          </section>

          <section className="siac-form-panel space-y-2 text-sm">
            <p className="text-sm font-bold text-mtps-navy">Pie del ticket</p>
            <div className="flex flex-wrap gap-2">
              <select id="ticketpanel-alineacion" name="ticketpanel-alineacion"
                className="rounded border border-slate-300 bg-white px-2 py-1 text-xs"
                value={form.pieFormato.alineacion}
                onChange={(e) => setForm((f) => ({ ...f, pieFormato: { ...f.pieFormato, alineacion: e.target.value as TicketAlineacion } }))}
                disabled={busy || !canWrite}
                title="Alineación"
              >
                {(Object.keys(ALINEACION_LABEL) as TicketAlineacion[]).map((a) => (
                  <option key={a} value={a}>
                    {ALINEACION_LABEL[a]}
                  </option>
                ))}
              </select>
              <select id="ticketpanel-tamano" name="ticketpanel-tamano"
                className="rounded border border-slate-300 bg-white px-2 py-1 text-xs"
                value={form.pieFormato.tamano}
                onChange={(e) => setForm((f) => ({ ...f, pieFormato: { ...f.pieFormato, tamano: e.target.value as TicketTamano } }))}
                disabled={busy || !canWrite}
                title="Tamaño de letra"
              >
                {(Object.keys(TAMANO_LABEL) as TicketTamano[]).map((t) => (
                  <option key={t} value={t}>
                    {TAMANO_LABEL[t]}
                  </option>
                ))}
              </select>
              <label className="inline-flex items-center gap-1 text-xs">
                <input id="ticketpanel-negrita" name="ticketpanel-negrita"
                  type="checkbox"
                  checked={form.pieFormato.negrita}
                  onChange={(e) => setForm((f) => ({ ...f, pieFormato: { ...f.pieFormato, negrita: e.target.checked } }))}
                  disabled={busy || !canWrite}
                />
                Negrita
              </label>
            </div>
            <p className="text-xs text-slate-500">
              Una línea por renglón — avisos legales, canal de denuncias/ética, etc.
            </p>
            <textarea id="ticketpanel-pietexto" name="ticketpanel-pietexto"
              className="w-full rounded border border-slate-300 bg-white px-2 py-1.5 font-mono text-xs"
              rows={4}
              value={pieTexto}
              onChange={(e) => setPieTexto(e.target.value)}
              disabled={busy || !canWrite}
            />
          </section>

          <section className="siac-form-panel space-y-2 text-sm">
            <p className="text-sm font-bold text-mtps-navy">Código QR</p>
            <label className="inline-flex items-center gap-1.5 text-sm">
              <input id="ticketpanel-habilitado" name="ticketpanel-habilitado"
                type="checkbox"
                checked={form.qr.habilitado}
                onChange={(e) => setForm((f) => ({ ...f, qr: { ...f.qr, habilitado: e.target.checked } }))}
                disabled={busy || !canWrite}
              />
              Incluir QR
            </label>
            <div className="flex flex-wrap gap-3">
              <label className="inline-flex items-center gap-1.5 text-sm">
                <input id="ticketpanel-columnas"
                  type="radio"
                  name="qrLayout"
                  checked={form.qr.layout === 'columnas'}
                  onChange={() => setForm((f) => ({ ...f, qr: { ...f.qr, layout: 'columnas' } }))}
                  disabled={busy || !canWrite || !form.qr.habilitado}
                />
                2 columnas: QR + código lado a lado (ahorra rollo)
              </label>
              <label className="inline-flex items-center gap-1.5 text-sm">
                <input id="ticketpanel-logo"
                  type="radio"
                  name="qrLayout"
                  checked={form.qr.layout === 'columnas-logo'}
                  onChange={() => setForm((f) => ({ ...f, qr: { ...f.qr, layout: 'columnas-logo' } }))}
                  disabled={busy || !canWrite || !form.qr.habilitado}
                />
                2 columnas: QR + logo institucional lado a lado
              </label>
              {form.qr.layout === 'columnas-logo' ? (
                <label className="inline-flex items-center gap-1.5 pl-5 text-sm text-slate-600">
                  <input id="ticketpanel-logoinvertido" name="ticketpanel-logoinvertido"
                    type="checkbox"
                    checked={!!form.qr.logoInvertido}
                    onChange={(e) => setForm((f) => ({ ...f, qr: { ...f.qr, logoInvertido: e.target.checked } }))}
                    disabled={busy || !canWrite || !form.qr.habilitado}
                  />
                  Invertir colores del logo
                </label>
              ) : null}
              <label className="inline-flex items-center gap-1.5 text-sm">
                <input id="ticketpanel-apilado"
                  type="radio"
                  name="qrLayout"
                  checked={form.qr.layout === 'apilado'}
                  onChange={() => setForm((f) => ({ ...f, qr: { ...f.qr, layout: 'apilado' } }))}
                  disabled={busy || !canWrite || !form.qr.habilitado}
                />
                Apilado: código arriba, QR abajo
              </label>
            </div>
            <label className="block text-sm">
              <span className="siac-field-label">Plantilla de contenido (usa {'{codigo}'})</span>
              <input id="ticketpanel-plantilla" name="ticketpanel-plantilla"
                className="w-full rounded border border-slate-300 bg-white px-2 py-1.5 font-mono text-xs"
                value={form.qr.plantilla}
                onChange={(e) => setForm((f) => ({ ...f, qr: { ...f.qr, plantilla: e.target.value } }))}
                disabled={busy || !canWrite || !form.qr.habilitado}
              />
            </label>
          </section>

          {canWrite ? (
            <button
              type="button"
              className="rounded bg-mtps-navy px-3 py-1.5 font-semibold text-white hover:bg-mtps-navy-mid disabled:opacity-50"
              disabled={busy}
              onClick={() => void save()}
            >
              Guardar plantilla
            </button>
          ) : (
            <p className="text-xs text-amber-800">No tiene permiso para editar la plantilla de ticket.</p>
          )}
        </div>

        <div>
          <p className="siac-field-label">Vista previa (datos de ejemplo)</p>
          {/*
            El ancho (ancho ch) se fija UNA sola vez en este contenedor interior, sin padding
            propio (box-sizing: border-box + padding en el envoltorio EXTERIOR, no aquí) — así el
            padding/borde decorativos nunca le roban columnas al ancho declarado. El margen lateral
            configurable sí resta columnas a propósito (padding interno del rollo).
          */}
          <div className="mx-auto w-fit rounded border border-slate-300 bg-white p-4 shadow-sm">
            <div
              className="font-mono text-slate-900"
              style={{
                width: `${ancho}ch`,
                boxSizing: 'border-box',
                paddingLeft: `${form.margenLateralCh}ch`,
                paddingRight: `${form.margenLateralCh}ch`,
              }}
            >
              {form.campos.logo.visible ? (
                <>
                  <CampoTexto texto={identity.nombreOficial || 'MTPS'} cfg={form.campos.logo} />
                  <CampoTexto
                    texto={identity.acronimo || 'SIAC'}
                    cfg={{ alineacion: form.campos.logo.alineacion, tamano: 'pequena', negrita: false }}
                  />
                  <div className={form.densidad === 'normal' ? 'h-3' : 'h-1.5'} />
                </>
              ) : null}

              {form.campos.sede.visible ? <CampoTexto texto={SAMPLE.sede} cfg={form.campos.sede} /> : null}
              {form.campos.cola.visible ? <CampoTexto texto={`Cola: ${SAMPLE.cola}`} cfg={form.campos.cola} /> : null}
              {form.densidad === 'normal' && (form.campos.sede.visible || form.campos.cola.visible) ? (
                <div className="h-2" />
              ) : null}

              {form.campos.codigoTurno.visible && !qrColumnasCodigo ? (
                <CampoTexto texto={SAMPLE.codigoTurno} cfg={form.campos.codigoTurno} />
              ) : null}

              {form.qr.habilitado && qrColumnas ? (
                <div className={`my-2 flex w-full items-center gap-3 ${qrColumnasLogo ? 'justify-center' : ''}`}>
                  <div className="shrink-0">
                    {qrDataUrl ? (
                      <img src={qrDataUrl} alt="Código QR de ejemplo" className="h-16 w-16" />
                    ) : (
                      <div className="flex h-16 w-16 items-center justify-center border border-dashed border-slate-400 text-[9px] text-slate-500">
                        QR
                      </div>
                    )}
                  </div>
                  {qrColumnasCodigo && form.campos.codigoTurno.visible ? (
                    <div className="min-w-0 flex-1">
                      <CampoTexto texto={SAMPLE.codigoTurno} cfg={form.campos.codigoTurno} />
                    </div>
                  ) : null}
                  {qrColumnasLogo ? (
                    <div className="min-w-0 shrink">
                      {logoUrl ? (
                        <img
                          src={logoUrl}
                          alt="Logo institucional"
                          className="max-h-16 max-w-full object-contain"
                          style={{ filter: form.qr.logoInvertido ? 'invert(1)' : undefined }}
                        />
                      ) : (
                        <p className="text-center text-xs font-bold leading-tight text-slate-900">
                          {identity.nombreOficial || 'MTPS'}
                        </p>
                      )}
                    </div>
                  ) : null}
                </div>
              ) : null}

              {form.campos.nombreCiudadano.visible ? (
                <CampoTexto texto={`Nombre: ${SAMPLE.nombreCiudadano}`} cfg={form.campos.nombreCiudadano} />
              ) : null}
              {form.campos.fechaHora.visible ? (
                <CampoTexto texto={`Fecha: ${SAMPLE.fechaHora}`} cfg={form.campos.fechaHora} />
              ) : null}
              {form.densidad === 'normal' ? <div className="h-3" /> : <div className="h-1.5" />}

              {pieTexto.trim() ? (
                <CampoTexto
                  texto={pieTexto
                    .split('\n')
                    .map((l) => l.trim())
                    .filter(Boolean)
                    .join('\n')}
                  cfg={form.pieFormato}
                />
              ) : null}

              {form.qr.habilitado && !qrColumnas ? (
                <div className="mt-3 flex flex-col items-center gap-1">
                  {qrDataUrl ? (
                    <img src={qrDataUrl} alt="Código QR de ejemplo" className="h-16 w-16" />
                  ) : (
                    <div className="flex h-16 w-16 items-center justify-center border border-dashed border-slate-400 text-[9px] text-slate-500">
                      QR
                    </div>
                  )}
                </div>
              ) : null}
              {form.qr.habilitado ? (
                <>
                  <p className="mt-1 break-all text-center text-[10px] text-slate-400">{qrResuelto}</p>
                  <p className="text-center text-[10px] text-slate-400">
                    {t('app.ministerio', 'Ministerio de Trabajo y Previsión Social')}
                  </p>
                </>
              ) : null}
            </div>
          </div>
          <p className="mt-2 text-center text-[11px] text-slate-400">
            {form.anchoMm} mm · {ancho} caracteres (margen {form.margenLateralCh}) · Fuente A ESC/POS · densidad{' '}
            {form.densidad}
          </p>
        </div>
      </div>
    </div>
  )
}
