import { useEffect, useMemo, useState } from 'react'
import { mergeIdentityWithDefaults, downloadIdentityJson } from '@/core'
import { useConfirm } from '@/modules/shared-ui'
import type {
  IdentityColors,
  IdentityDoc,
  IdentityLocucion,
  IdentityLogos,
  IdentityVersionDoc,
} from '@/types/cms'
import { DING_PRESETS } from '@/modules/presencial/lib/dingPresets'
import {
  CALIBRACION_DEFAULT,
  CALIBRACION_LIMITES,
  hablar,
  listarVoces,
  normalizarCalibracion,
  sonarDing,
} from '@/modules/presencial/hooks/useLocucion'
import { discardIdentityDraft, publishIdentity, restoreIdentityVersion, saveIdentityDraft } from '../api/cms'
import { extraerVideoId, listaVideosTvDesdeMedios } from '../lib/youtube'

export type IdentidadSection = 'marca' | 'medios'

type IdentidadPanelProps = {
  identity: IdentityDoc
  section: IdentidadSection
  loading: boolean
  error: string | null
  versions: IdentityVersionDoc[]
  versionsLoading: boolean
  canEdit: boolean
  currentEmail?: string
  onReload: () => void
  onReloadVersions: () => void
}

type ColorKey = keyof IdentityColors

const COLOR_FIELDS: { key: ColorKey; label: string; hint: string }[] = [
  { key: 'primario', label: 'Primario', hint: 'Header, botones principales' },
  { key: 'secundario', label: 'Secundario', hint: 'Hover, nav secundaria' },
  { key: 'apoyo', label: 'Apoyo', hint: 'Acento cálido, uso puntual' },
  { key: 'confirmacion', label: 'Confirmación', hint: 'Éxito' },
  { key: 'advertencia', label: 'Advertencia', hint: 'Alertas' },
  { key: 'error', label: 'Error', hint: 'Errores' },
  { key: 'informacion', label: 'Información', hint: 'Avisos informativos' },
  { key: 'prioridad', label: 'Prioridad', hint: 'Turnos/casos prioritarios' },
]

type LogoKey = keyof IdentityLogos

const LOGO_FIELDS: { key: LogoKey; label: string }[] = [
  { key: 'imagotipoHorizontal', label: 'Imagotipo horizontal' },
  { key: 'imagotipoVertical', label: 'Imagotipo vertical' },
  { key: 'isotipo', label: 'Isotipo' },
  { key: 'monoClaro', label: 'Monocromático claro' },
  { key: 'monoOscuro', label: 'Monocromático oscuro (fondo navy)' },
  { key: 'gris', label: 'Escala de grises' },
]

function isValidHex(v: string): boolean {
  return /^#([0-9a-f]{6})$/i.test(v.trim())
}

export function IdentidadPanel({
  identity,
  section,
  loading,
  error,
  versions,
  versionsLoading,
  canEdit,
  currentEmail,
  onReload,
  onReloadVersions,
}: IdentidadPanelProps) {
  const [form, setForm] = useState<IdentityDoc>(identity)
  const [iconRows, setIconRows] = useState<{ clave: string; url: string }[]>([])
  const [restriccionesText, setRestriccionesText] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)
  const [showHistorial, setShowHistorial] = useState(false)
  const [voces, setVoces] = useState<SpeechSynthesisVoice[]>([])
  const confirm = useConfirm()

  useEffect(() => {
    // Defensivo: por si llega un doc parcial/legado (ej. seed anterior a F0.6).
    const safe = mergeIdentityWithDefaults(identity)
    setForm(safe)
    setIconRows(Object.entries(safe.iconos || {}).map(([clave, url]) => ({ clave, url })))
    setRestriccionesText((safe.proteccion?.restricciones || []).join('\n'))
  }, [identity])

  useEffect(() => {
    function cargar() {
      setVoces(listarVoces())
    }
    cargar()
    window.speechSynthesis?.addEventListener('voiceschanged', cargar)
    return () => window.speechSynthesis?.removeEventListener('voiceschanged', cargar)
  }, [])

  const hasInvalidHex = useMemo(
    () => COLOR_FIELDS.some((f) => !isValidHex(form.colores[f.key]?.hex || '')),
    [form.colores]
  )

  /** Valores efectivos del atenuado, acotados igual que en la TV. */
  const calibracion = useMemo(() => normalizarCalibracion(form.medios?.locucion), [form.medios])

  function patchColor(key: ColorKey, patch: Partial<IdentityColors[ColorKey]>) {
    setForm((f) => ({ ...f, colores: { ...f.colores, [key]: { ...f.colores[key], ...patch } } }))
  }

  function patchLogo(key: LogoKey, url: string) {
    setForm((f) => ({ ...f, logos: { ...f.logos, [key]: { ...f.logos[key], url } } }))
  }

  function patchLogoMargin(key: LogoKey, side: 'margenTopPx' | 'margenBottomPx' | 'margenLeftPx' | 'margenRightPx', value: number) {
    setForm((f) => ({
      ...f,
      logos: { ...f.logos, [key]: { ...f.logos[key], [side]: Number.isFinite(value) ? value : 0 } },
    }))
  }

  function patchLocucion(patch: Partial<IdentityLocucion>) {
    setForm((f) => ({
      ...f,
      medios: { ...f.medios, locucion: { ...f.medios.locucion, ...patch } },
    }))
  }

  function patchLogoFondo(key: LogoKey, patch: { fondoVisible?: boolean; fondoColor?: string; invertir?: boolean }) {
    setForm((f) => ({ ...f, logos: { ...f.logos, [key]: { ...f.logos[key], ...patch } } }))
  }

  function buildIdentityToSave(): IdentityDoc {
    const iconos: Record<string, string> = {}
    for (const row of iconRows) {
      const k = row.clave.trim()
      if (k && row.url.trim()) iconos[k] = row.url.trim()
    }
    const videos = listaVideosTvDesdeMedios({
      tvYoutubeId: '',
      tvYoutubeIds: form.medios.tvYoutubeIds,
    })
    return {
      ...form,
      medios: {
        ...form.medios,
        tvYoutubeId: videos[0] || '',
        tvYoutubeIds: videos,
        tvYoutubePlaylistId: '',
      },
      iconos,
      proteccion: {
        ...form.proteccion,
        restricciones: restriccionesText
          .split('\n')
          .map((s) => s.trim())
          .filter(Boolean),
      },
    }
  }

  function setVideoLista(index: number, bruto: string) {
    const id = extraerVideoId(bruto) || bruto.trim()
    setForm((f) => {
      const list = [...(f.medios.tvYoutubeIds || [])]
      list[index] = id
      return {
        ...f,
        medios: {
          ...f.medios,
          tvYoutubeIds: list,
          tvYoutubeId: (list.find((x) => x.trim()) || '').trim(),
        },
      }
    })
  }

  function addVideoLista() {
    setForm((f) => ({
      ...f,
      medios: { ...f.medios, tvYoutubeIds: [...(f.medios.tvYoutubeIds || []), ''] },
    }))
  }

  function removeVideoLista(index: number) {
    setForm((f) => {
      const list = [...(f.medios.tvYoutubeIds || [])]
      list.splice(index, 1)
      return {
        ...f,
        medios: {
          ...f.medios,
          tvYoutubeIds: list,
          tvYoutubeId: list.map((x) => x.trim()).find(Boolean) || '',
        },
      }
    })
  }

  async function run(action: () => Promise<void>, okMsg: string) {
    setBusy(true)
    setMsg(null)
    try {
      await action()
      setMsg(okMsg)
    } catch (err: unknown) {
      setMsg(err instanceof Error ? err.message : 'Error al guardar')
    } finally {
      setBusy(false)
    }
  }

  async function onGuardarBorrador() {
    if (hasInvalidHex) {
      setMsg('Revisa los colores: deben ser HEX válidos (#RRGGBB)')
      return
    }
    await run(async () => {
      await saveIdentityDraft(buildIdentityToSave())
      onReload()
    }, 'Borrador guardado')
  }

  async function onPublicar() {
    if (hasInvalidHex) {
      setMsg('Revisa los colores: deben ser HEX válidos (#RRGGBB)')
      return
    }
    if (!form.nombreOficial.trim() || !form.acronimo.trim()) {
      setMsg('Nombre oficial y acrónimo son obligatorios para publicar')
      return
    }
    const ok = await confirm(
      '¿Publicar identidad? Se escribe en Firestore de inmediato. Para 0 lecturas en kiosco/TV hay que sincronizar identity.json en Hosting (Actions → Sync identity.json).',
      { title: 'Publicar identidad', confirmLabel: 'Publicar' }
    )
    if (!ok) return
    await run(async () => {
      await publishIdentity(buildIdentityToSave(), currentEmail || 'desconocido')
      onReload()
      onReloadVersions()
    }, 'Identidad publicada · se descargó identity.json — Actions → Sync identity.json (Hosting) para 0 lecturas FS')
  }

  async function onDescartarBorrador() {
    const ok = await confirm('¿Descartar el borrador sin publicar? Se perderán los cambios no publicados.', {
      title: 'Descartar borrador',
      confirmLabel: 'Descartar',
      danger: true,
    })
    if (!ok) return
    await run(async () => {
      await discardIdentityDraft()
      onReload()
    }, 'Borrador descartado')
  }

  async function onRestaurar(versionId: string) {
    const ok = await confirm(`¿Restaurar la versión ${versionId}? Se publicará como la más reciente.`, {
      title: 'Restaurar versión',
      confirmLabel: 'Restaurar',
    })
    if (!ok) return
    await run(async () => {
      await restoreIdentityVersion(versionId, currentEmail || 'desconocido')
      onReload()
      onReloadVersions()
    }, `Versión ${versionId} restaurada y publicada`)
  }

  if (loading) {
    return <p className="text-sm text-slate-500">Cargando identidad…</p>
  }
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

  const disabledField = busy || !canEdit

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="siac-section-title">
            Identidad institucional — {section === 'marca' ? 'Marca' : 'Medios (TV)'}
          </h2>
          <p className="text-sm font-medium text-slate-600">
            v{identity.version || 0}
            {identity.publishedAt ? ` · publicado ${identity.publishedAt}` : ' · sin publicar aún'}
            {!canEdit ? ' · solo lectura' : ''}
          </p>
        </div>
        <button type="button" onClick={onReload} className="text-sm font-semibold text-mtps-navy hover:underline">
          Actualizar
        </button>
      </div>

      {form.draft ? (
        <div className="rounded border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950">
          Identidad en borrador — hay cambios guardados que aún no se publican. La app sigue mostrando la
          última versión publicada hasta que uses <strong>Publicar</strong>.
        </div>
      ) : null}

      {!canEdit ? (
        <div className="rounded border border-slate-200 bg-white p-3 text-sm text-slate-600">
          No tiene permiso para editar o publicar identidad. La versión actual se muestra en solo lectura.
        </div>
      ) : null}

      {msg ? (
        <p className="rounded border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700">{msg}</p>
      ) : null}

      <div className="siac-form-panel space-y-5 text-sm">
      {section === 'marca' ? (
        <>
        {/* Identificación */}
        <section className="space-y-2">
          <p className="text-sm font-bold text-mtps-navy">Identificación</p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <label className="text-sm">
              <span className="siac-field-label">Nombre oficial</span>
              <input id="identidadpanel-nombreoficial" name="identidadpanel-nombreoficial"
                className="w-full rounded border border-slate-300 bg-white px-2 py-1.5"
                value={form.nombreOficial}
                onChange={(e) => setForm((f) => ({ ...f, nombreOficial: e.target.value }))}
                disabled={disabledField}
                required
              />
            </label>
            <label className="text-sm">
              <span className="siac-field-label">Acrónimo</span>
              <input id="identidadpanel-acronimo" name="identidadpanel-acronimo"
                className="w-full rounded border border-slate-300 bg-white px-2 py-1.5"
                value={form.acronimo}
                onChange={(e) => setForm((f) => ({ ...f, acronimo: e.target.value }))}
                disabled={disabledField}
                required
              />
            </label>
            <label className="text-sm">
              <span className="siac-field-label">Eslogan (opcional)</span>
              <input id="identidadpanel-eslogan" name="identidadpanel-eslogan"
                className="w-full rounded border border-slate-300 bg-white px-2 py-1.5"
                value={form.eslogan || ''}
                onChange={(e) => setForm((f) => ({ ...f, eslogan: e.target.value }))}
                disabled={disabledField}
              />
            </label>
          </div>
        </section>

        {/* Logos */}
        <section className="space-y-2 border-t border-mtps-line pt-4">
          <p className="text-sm font-bold text-mtps-navy">Logos (URL externa — Drive/CDN, sin subir binarios)</p>
          <p className="text-xs text-slate-500">
            Los márgenes (px) son el espacio de respeto propio de cada logo — se aplican como padding alrededor de
            la imagen dondequiera que se muestre (header, kiosco, TV, login, tickets). La placa de fondo y el
            invertir colores aplican al mostrar la imagen (ej. header sobre fondo navy).
          </p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {LOGO_FIELDS.map(({ key, label }) => {
              const asset = form.logos[key]
              const fondoVisible = !!asset?.fondoVisible
              const fondoColor = asset?.fondoColor || '#FFFFFF'
              return (
                <div key={key} className="space-y-2 rounded border border-slate-200 bg-white p-2">
                  <div className="flex items-center gap-2">
                    {asset?.url ? (
                      <span
                        className="flex h-9 w-14 shrink-0 items-center justify-center rounded border border-slate-100"
                        style={{ backgroundColor: fondoVisible ? fondoColor : 'transparent' }}
                      >
                        <img
                          src={asset.url}
                          alt={label}
                          className="h-full w-full object-contain"
                          style={{
                            paddingTop: asset.margenTopPx || 0,
                            paddingBottom: asset.margenBottomPx || 0,
                            paddingLeft: asset.margenLeftPx || 0,
                            paddingRight: asset.margenRightPx || 0,
                            filter: asset?.invertir ? 'invert(1)' : undefined,
                          }}
                          onError={(e) => {
                            ;(e.currentTarget as HTMLImageElement).style.visibility = 'hidden'
                          }}
                        />
                      </span>
                    ) : (
                      <span className="flex h-9 w-14 shrink-0 items-center justify-center rounded border border-dashed border-slate-300 text-[9px] text-slate-400">
                        sin URL
                      </span>
                    )}
                    <label className="flex-1 text-sm">
                      <span className="siac-field-label">{label}</span>
                      <input id="identidadpanel-url" name="identidadpanel-url"
                        className="w-full rounded border border-slate-300 bg-white px-2 py-1.5 text-xs"
                        placeholder="https://…"
                        value={asset?.url || ''}
                        onChange={(e) => patchLogo(key, e.target.value)}
                        disabled={disabledField}
                      />
                    </label>
                  </div>
                  <div className="grid grid-cols-4 gap-1">
                    {(
                      [
                        ['margenTopPx', 'Arriba'],
                        ['margenBottomPx', 'Abajo'],
                        ['margenLeftPx', 'Izq.'],
                        ['margenRightPx', 'Der.'],
                      ] as const
                    ).map(([side, sideLabel]) => (
                      <label key={side} className="text-[10px] text-slate-500">
                        {sideLabel}
                        <input id="identidadpanel-0" name="identidadpanel-0"
                          type="number"
                          min={0}
                          className="mt-0.5 w-full rounded border border-slate-300 bg-white px-1 py-1 text-xs"
                          value={asset?.[side] ?? 0}
                          onChange={(e) => patchLogoMargin(key, side, Number(e.target.value))}
                          disabled={disabledField}
                        />
                      </label>
                    ))}
                  </div>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-slate-100 pt-1.5">
                    <label className="inline-flex items-center gap-1 text-[11px] text-slate-600">
                      <input id="identidadpanel-fondovisible" name="identidadpanel-fondovisible"
                        type="checkbox"
                        checked={fondoVisible}
                        onChange={(e) => patchLogoFondo(key, { fondoVisible: e.target.checked })}
                        disabled={disabledField}
                      />
                      Mostrar placa de fondo
                    </label>
                    <label className="inline-flex items-center gap-1 text-[11px] text-slate-600">
                      Color
                      <input id="identidadpanel-fondocolor" name="identidadpanel-fondocolor"
                        type="color"
                        className="h-5 w-7 rounded border border-slate-300"
                        value={fondoColor}
                        onChange={(e) => patchLogoFondo(key, { fondoColor: e.target.value })}
                        disabled={disabledField || !fondoVisible}
                      />
                    </label>
                    <label className="inline-flex items-center gap-1 text-[11px] text-slate-600">
                      <input id="identidadpanel-invertir" name="identidadpanel-invertir"
                        type="checkbox"
                        checked={!!asset?.invertir}
                        onChange={(e) => patchLogoFondo(key, { invertir: e.target.checked })}
                        disabled={disabledField}
                      />
                      Invertir colores
                    </label>
                  </div>
                </div>
              )
            })}
          </div>
        </section>

        {/* Colores */}
        <section className="space-y-2 border-t border-mtps-line pt-4">
          <p className="text-sm font-bold text-mtps-navy">Colores</p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {COLOR_FIELDS.map(({ key, label, hint }) => {
              const token = form.colores[key]
              const valid = isValidHex(token?.hex || '')
              return (
                <div key={key} className="rounded border border-slate-200 bg-white p-2">
                  <div className="flex items-center gap-2">
                    <span
                      className="h-6 w-6 shrink-0 rounded border border-slate-300"
                      style={{ backgroundColor: valid ? token.hex : 'transparent' }}
                    />
                    <div className="min-w-0 flex-1">
                      <span className="siac-field-label mb-0.5">{label}</span>
                      <input id="identidadpanel-hex" name="identidadpanel-hex"
                        className={`w-full rounded border px-2 py-1 font-mono text-xs uppercase ${
                          valid ? 'border-slate-300' : 'border-red-400'
                        }`}
                        placeholder="#RRGGBB"
                        value={token?.hex || ''}
                        onChange={(e) => patchColor(key, { hex: e.target.value })}
                        disabled={disabledField}
                      />
                    </div>
                  </div>
                  <p className="mt-1 text-[11px] text-slate-500">{hint}</p>
                  <input id="identidadpanel-pantone" name="identidadpanel-pantone"
                    className="mt-1 w-full rounded border border-slate-200 px-2 py-1 text-[11px] text-slate-500"
                    placeholder="Pantone (opcional)"
                    value={token?.pantone || ''}
                    onChange={(e) => patchColor(key, { pantone: e.target.value || null })}
                    disabled={disabledField}
                  />
                </div>
              )
            })}
          </div>
        </section>

        {/* Tipografía */}
        <section className="space-y-2 border-t border-mtps-line pt-4">
          <p className="text-sm font-bold text-mtps-navy">Tipografía</p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {(['principal', 'secundaria'] as const).map((which) => (
              <div key={which} className="rounded border border-slate-200 bg-white p-2 space-y-2">
                <p className="text-xs font-semibold uppercase text-slate-500">
                  {which === 'principal' ? 'Principal (encabezados)' : 'Secundaria (texto/reportes)'}
                </p>
                <label className="block text-sm">
                  <span className="siac-field-label">Familia</span>
                  <input id={`identidadpanel-which-${which}`} name={`identidadpanel-which-${which}`}
                    className="w-full rounded border border-slate-300 bg-white px-2 py-1.5"
                    value={form.tipografia[which].family}
                    onChange={(e) =>
                      setForm((f) => ({
                        ...f,
                        tipografia: {
                          ...f.tipografia,
                          [which]: { ...f.tipografia[which], family: e.target.value },
                        },
                      }))
                    }
                    disabled={disabledField}
                  />
                </label>
                <label className="block text-sm">
                  <span className="siac-field-label">URL Google Fonts (opcional, si no está precargada)</span>
                  <input id={`identidadpanel-which-2-${which}`} name={`identidadpanel-which-2-${which}`}
                    className="w-full rounded border border-slate-300 bg-white px-2 py-1.5 text-xs"
                    placeholder="https://fonts.googleapis.com/css2?family=…"
                    value={form.tipografia[which].googleFontsUrl || ''}
                    onChange={(e) =>
                      setForm((f) => ({
                        ...f,
                        tipografia: {
                          ...f.tipografia,
                          [which]: { ...f.tipografia[which], googleFontsUrl: e.target.value },
                        },
                      }))
                    }
                    disabled={disabledField}
                  />
                </label>
              </div>
            ))}
          </div>
        </section>

        {/* Iconos */}
        <section className="space-y-2 border-t border-mtps-line pt-4">
          <div className="flex items-center justify-between">
            <p className="text-sm font-bold text-mtps-navy">Iconos (clave → URL, sin lista cerrada)</p>
            {canEdit ? (
              <button
                type="button"
                className="text-xs text-mtps-navy underline disabled:opacity-50"
                disabled={busy}
                onClick={() => setIconRows((rows) => [...rows, { clave: '', url: '' }])}
              >
                + Agregar icono
              </button>
            ) : null}
          </div>
          {iconRows.length === 0 ? <p className="text-xs text-slate-500">Sin iconos personalizados.</p> : null}
          <div className="space-y-2">
            {iconRows.map((row, idx) => (
              <div key={idx} className="flex items-center gap-2">
                <input id={`identidadpanel-clave-${idx}`} name={`identidadpanel-clave-${idx}`}
                  className="w-40 rounded border border-slate-300 bg-white px-2 py-1.5 text-xs"
                  placeholder="clave (ej. turnos)"
                  value={row.clave}
                  onChange={(e) =>
                    setIconRows((rows) => rows.map((r, i) => (i === idx ? { ...r, clave: e.target.value } : r)))
                  }
                  disabled={disabledField}
                />
                <input id={`identidadpanel-url-${idx}`} name={`identidadpanel-url-${idx}`}
                  className="flex-1 rounded border border-slate-300 bg-white px-2 py-1.5 text-xs"
                  placeholder="https://…/icono.svg"
                  value={row.url}
                  onChange={(e) =>
                    setIconRows((rows) => rows.map((r, i) => (i === idx ? { ...r, url: e.target.value } : r)))
                  }
                  disabled={disabledField}
                />
                {canEdit ? (
                  <button
                    type="button"
                    className="text-xs text-red-700 underline disabled:opacity-50"
                    disabled={busy}
                    onClick={() => setIconRows((rows) => rows.filter((_, i) => i !== idx))}
                  >
                    Quitar
                  </button>
                ) : null}
              </div>
            ))}
          </div>
        </section>

        {/* Protección / restricciones */}
        <section className="space-y-2 border-t border-mtps-line pt-4">
          <p className="text-sm font-bold text-mtps-navy">Protección y restricciones de uso</p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <label className="text-sm">
              <span className="siac-field-label">Margen mínimo (%)</span>
              <input id="identidadpanel-0-2" name="identidadpanel-0-2"
                type="number"
                className="w-full rounded border border-slate-300 bg-white px-2 py-1.5"
                value={form.proteccion.margenMinPct ?? 0}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    proteccion: { ...f.proteccion, margenMinPct: Number(e.target.value) || 0 },
                  }))
                }
                disabled={disabledField}
              />
            </label>
            <label className="text-sm sm:col-span-2">
              <span className="siac-field-label">Restricciones (una por línea)</span>
              <textarea id="identidadpanel-restriccionestext" name="identidadpanel-restriccionestext"
                className="w-full rounded border border-slate-300 bg-white px-2 py-1.5"
                rows={3}
                value={restriccionesText}
                onChange={(e) => setRestriccionesText(e.target.value)}
                disabled={disabledField}
              />
            </label>
          </div>
        </section>
        </>
      ) : (
        <>
        {/* Medios TV + locución + lista local de videoIds */}
        <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(15rem,18rem)]">
          <div className="min-w-0 space-y-4">
        <section className="space-y-2">
          <p className="text-sm font-bold text-mtps-navy">Medios (TV)</p>
          <p className="text-xs text-slate-500">
            Contenido/fondo institucional que se muestra en las pantallas TV. El <strong>registro físico</strong> de
            cada pantalla (sede, edificio, nivel) se hace en Mantenimiento → Dispositivos — son cosas distintas.
          </p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="text-sm sm:col-span-2">
              <span className="siac-field-label">Mensaje del riel inferior (TV)</span>
              <input id="identidadpanel-tvmensajerail" name="identidadpanel-tvmensajerail"
                className="w-full rounded border border-slate-300 bg-white px-2 py-1.5"
                placeholder="Ministerio de Trabajo y Previsión Social"
                value={form.medios.tvMensajeRail || ''}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    medios: { ...f.medios, tvMensajeRail: e.target.value },
                  }))
                }
                disabled={disabledField}
              />
              <span className="mt-1 block text-[11px] text-slate-500">
                Texto bajo el video a todo el ancho: fondo blanco, tipografía negra en negrita y desplazamiento
                continuo (marquee).
              </span>
            </label>
            <label className="text-sm">
              <span className="siac-field-label">Privacidad del video</span>
              <select id="identidadpanel-unlisted" name="identidadpanel-unlisted"
                className="w-full rounded border border-slate-300 bg-white px-2 py-1.5"
                value={form.medios.tvYoutubePrivacy || 'unlisted'}
                onChange={(e) =>
                  setForm((f) => ({ ...f, medios: { ...f.medios, tvYoutubePrivacy: e.target.value } }))
                }
                disabled={disabledField}
              >
                <option value="unlisted">No listado</option>
                <option value="public">Público</option>
                <option value="private">Privado (requiere permiso)</option>
              </select>
            </label>
            <label className="text-sm">
              <span className="siac-field-label">Recorte superior chrome YT (px)</span>
              <input id="identidadpanel-55" name="identidadpanel-55"
                type="number"
                min={0}
                max={120}
                className="w-full rounded border border-slate-300 bg-white px-2 py-1.5"
                value={form.medios.cropTopPx ?? 55}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    medios: { ...f.medios, cropTopPx: Number(e.target.value) || 0 },
                  }))
                }
                disabled={disabledField}
              />
            </label>
            <label className="text-sm">
              <span className="siac-field-label">Recorte inferior chrome YT (px)</span>
              <input id="identidadpanel-58" name="identidadpanel-58"
                type="number"
                min={0}
                max={120}
                className="w-full rounded border border-slate-300 bg-white px-2 py-1.5"
                value={form.medios.cropBottomPx ?? 58}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    medios: { ...f.medios, cropBottomPx: Number(e.target.value) || 0 },
                  }))
                }
                disabled={disabledField}
              />
            </label>
          </div>
          <p className="text-[11px] text-slate-500">
            El recorte tapa el título y la barra de controles de YouTube (patrón Academy / doc 11). Ajusta si se ve
            chrome o se corta el contenido.
          </p>
        </section>

        <section className="space-y-2 border-t border-mtps-line pt-4">
          <p className="text-sm font-bold text-mtps-navy">Locución (TV)</p>
          <p className="text-xs text-slate-500">
            Voz y ding del anuncio de turnos. Usa las voces instaladas en el sistema operativo de la TV; el texto del
            anuncio se edita en Identidad → Textos (<code>tv.locucion</code>).
          </p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="text-sm sm:col-span-2">
              <span className="siac-field-label">Voz</span>
              <select id="identidadpanel-vozuri" name="identidadpanel-vozuri"
                className="w-full rounded border border-slate-300 bg-white px-2 py-1.5"
                value={form.medios.locucion?.vozUri || ''}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    medios: {
                      ...f.medios,
                      locucion: { ...f.medios.locucion, vozUri: e.target.value },
                    },
                  }))
                }
                disabled={disabledField}
              >
                <option value="">Automática (mejor español disponible)</option>
                {voces.map((v) => (
                  <option key={v.voiceURI} value={v.voiceURI}>
                    {v.name} ({v.lang}){v.default ? ' · default' : ''}
                  </option>
                ))}
              </select>
              {!voces.length ? (
                <span className="mt-1 block text-[11px] text-amber-700">
                  No se detectaron voces aún. Abre esta página en el equipo de la TV o toca “Probar voz”.
                </span>
              ) : null}
            </label>

            <label className="text-sm">
              <span className="siac-field-label">
                Velocidad ({(form.medios.locucion?.velocidad ?? 0.95).toFixed(2)})
              </span>
              <input id="identidadpanel-100" name="identidadpanel-100"
                type="range"
                min={70}
                max={130}
                step={5}
                className="w-full accent-mtps-navy"
                value={Math.round((form.medios.locucion?.velocidad ?? 0.95) * 100)}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    medios: {
                      ...f.medios,
                      locucion: { ...f.medios.locucion, velocidad: Number(e.target.value) / 100 },
                    },
                  }))
                }
                disabled={disabledField}
              />
            </label>

            <div className="flex items-end gap-2">
              <button
                type="button"
                className="rounded border border-mtps-navy px-3 py-1.5 text-sm font-semibold text-mtps-navy hover:bg-mtps-mist disabled:opacity-50"
                disabled={disabledField}
                onClick={() => {
                  void sonarDing(0.7, form.medios.locucion?.dingId, calibracion.gananciaDing).then(() =>
                    hablar('Turno A 45, favor pasar a ventanilla 3', 0.8, {
                      vozUri: form.medios.locucion?.vozUri,
                      velocidad: form.medios.locucion?.velocidad,
                      boostVoz: calibracion.boostVoz,
                    })
                  )
                }}
              >
                Probar voz + ding
              </button>
            </div>
          </div>

          <p className="siac-field-label mt-2">Ding / dong</p>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {DING_PRESETS.map((p) => {
              const activo = (form.medios.locucion?.dingId || 'clasico') === p.id
              return (
                <label
                  key={p.id}
                  className={`flex cursor-pointer items-start gap-2 rounded border px-3 py-2 text-sm ${
                    activo ? 'border-mtps-navy bg-mtps-mist/60' : 'border-slate-200 bg-white'
                  }`}
                >
                  <input id={`identidadpanel-activo-${p.id}`} name={`identidadpanel-activo-${p.id}`}
                    type="radio"
                   
                    className="mt-1"
                    checked={activo}
                    disabled={disabledField}
                    onChange={() =>
                      setForm((f) => ({
                        ...f,
                        medios: {
                          ...f.medios,
                          locucion: { ...f.medios.locucion, dingId: p.id },
                        },
                      }))
                    }
                  />
                  <span className="min-w-0 flex-1">
                    <span className="font-semibold text-mtps-navy">{p.nombre}</span>
                    <span className="block text-[11px] text-slate-500">{p.descripcion}</span>
                  </span>
                  <button
                    type="button"
                    className="shrink-0 text-xs text-mtps-navy underline"
                    disabled={disabledField}
                    onClick={(e) => {
                      e.preventDefault()
                      void sonarDing(0.7, p.id, calibracion.gananciaDing)
                    }}
                  >
                    Oír
                  </button>
                </label>
              )
            })}
          </div>

          <div className="mt-4 space-y-2 rounded border border-slate-200 bg-slate-50/70 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="siac-field-label !mb-0">Atenuado automático del video</p>
              <button
                type="button"
                className="text-xs text-mtps-navy underline disabled:opacity-50"
                disabled={disabledField}
                onClick={() => patchLocucion(CALIBRACION_DEFAULT)}
              >
                Valores sugeridos
              </button>
            </div>
            <p className="text-[11px] text-slate-500">
              La TV baja el audio del video mientras suena el ding y la voz, y lo devuelve al terminar. Calibra hasta
              que el llamado se entienda sin que el video dé sensación de corte. Aplica al publicar, sin recargar las
              pantallas.
            </p>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="text-sm">
                <span className="siac-field-label">
                  Bajada · volumen del video al anunciar ({Math.round(calibracion.atenuacionVideo * 100)} %)
                </span>
                <input id="identidadpanel-100-2" name="identidadpanel-100-2"
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  className="w-full accent-mtps-navy"
                  value={Math.round(calibracion.atenuacionVideo * 100)}
                  onChange={(e) => patchLocucion({ atenuacionVideo: Number(e.target.value) / 100 })}
                  disabled={disabledField}
                />
                <span className="mt-1 block text-[11px] text-slate-500">
                  Porcentaje del volumen de video configurado en la TV. 0 % lo deja mudo; sugerido 5 %.
                </span>
              </label>

              <label className="text-sm">
                <span className="siac-field-label">Subida · espera antes de devolver el volumen (ms)</span>
                <input id="identidadpanel-liberarvideoms" name="identidadpanel-liberarvideoms"
                  type="number"
                  min={CALIBRACION_LIMITES.liberarVideoMs.min}
                  max={CALIBRACION_LIMITES.liberarVideoMs.max}
                  step={100}
                  className="w-full rounded border border-slate-300 bg-white px-2 py-1.5"
                  value={calibracion.liberarVideoMs}
                  onChange={(e) => patchLocucion({ liberarVideoMs: Number(e.target.value) })}
                  disabled={disabledField}
                />
                <span className="mt-1 block text-[11px] text-slate-500">
                  Margen para que el video no pise la última palabra; sugerido 700 ms.
                </span>
              </label>

              <label className="text-sm">
                <span className="siac-field-label">Refuerzo de voz (×{calibracion.boostVoz.toFixed(2)})</span>
                <input id="identidadpanel-100-3" name="identidadpanel-100-3"
                  type="range"
                  min={Math.round(CALIBRACION_LIMITES.boostVoz.min * 100)}
                  max={Math.round(CALIBRACION_LIMITES.boostVoz.max * 100)}
                  step={5}
                  className="w-full accent-mtps-navy"
                  value={Math.round(calibracion.boostVoz * 100)}
                  onChange={(e) => patchLocucion({ boostVoz: Number(e.target.value) / 100 })}
                  disabled={disabledField}
                />
                <span className="mt-1 block text-[11px] text-slate-500">
                  Adelanta el techo del deslizador de audio de la TV. La voz del navegador no pasa de su máximo
                  digital: si aún se oye suave, sube el volumen del televisor.
                </span>
              </label>

              <label className="text-sm">
                <span className="siac-field-label">
                  Nivel del ding ({Math.round(calibracion.gananciaDing * 100)} % del deslizador)
                </span>
                <input id="identidadpanel-100-4" name="identidadpanel-100-4"
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  className="w-full accent-mtps-navy"
                  value={Math.round(calibracion.gananciaDing * 100)}
                  onChange={(e) => patchLocucion({ gananciaDing: Number(e.target.value) / 100 })}
                  disabled={disabledField}
                />
                <span className="mt-1 block text-[11px] text-slate-500">
                  El timbre se percibe más fuerte que la voz al mismo valor; sugerido 35 %.
                </span>
              </label>
            </div>
          </div>
        </section>

          </div>

          <aside className="rounded border border-mtps-line bg-slate-50/80 p-3 lg:sticky lg:top-28">
            <p className="text-sm font-bold text-mtps-navy">Lista local (videoIds)</p>
            <p className="mt-1 text-[11px] text-slate-500">
              Un video o varios en loop. Pegá ID o enlace. El primero es el de arranque; no hace falta un campo
              aparte.
            </p>
            <ol className="mt-3 space-y-2">
              {(form.medios.tvYoutubeIds || []).map((vid, i) => (
                <li key={`lista-${i}`} className="flex items-start gap-1.5">
                  <span className="mt-1.5 w-5 shrink-0 text-center text-[11px] font-semibold text-slate-400">
                    {i + 1}
                  </span>
                  <input id={`identidadpanel-vid-${vid}`} name={`identidadpanel-vid-${vid}`}
                    className="min-w-0 flex-1 rounded border border-slate-300 bg-white px-2 py-1 font-mono text-xs"
                    placeholder="ID o URL de YouTube"
                    value={vid}
                    onChange={(e) => setVideoLista(i, e.target.value)}
                    disabled={disabledField}
                  />
                  <button
                    type="button"
                    className="mt-0.5 shrink-0 text-xs text-red-700 underline disabled:opacity-40"
                    disabled={disabledField}
                    onClick={() => removeVideoLista(i)}
                  >
                    Quitar
                  </button>
                </li>
              ))}
            </ol>
            {!(form.medios.tvYoutubeIds || []).length ? (
              <p className="mt-2 text-[11px] text-amber-800">Sin videos: la TV no mostrará contenido.</p>
            ) : null}
            <button
              type="button"
              className="mt-3 w-full rounded border border-mtps-navy px-2 py-1.5 text-xs font-semibold text-mtps-navy hover:bg-white disabled:opacity-50"
              disabled={disabledField}
              onClick={addVideoLista}
            >
              + Agregar video
            </button>
            <p className="mt-2 text-[11px] text-slate-500">
              Orden en TV:{' '}
              <span className="font-mono text-[10px] text-slate-700">
                {(form.medios.tvYoutubeIds || [])
                  .map((x) => (x || '').trim())
                  .filter(Boolean)
                  .join(' → ') || '—'}
              </span>
            </p>
          </aside>
        </div>
        </>
      )}

        {canEdit ? (
          <div className="flex flex-wrap items-center gap-3 border-t border-mtps-line pt-4">
            <button
              type="button"
              className="rounded border border-mtps-navy px-3 py-1.5 font-semibold text-mtps-navy hover:bg-mtps-mist disabled:opacity-50"
              disabled={busy}
              onClick={() => void onGuardarBorrador()}
            >
              Guardar borrador
            </button>
            <button
              type="button"
              className="rounded bg-mtps-navy px-3 py-1.5 font-semibold text-white hover:bg-mtps-navy-mid disabled:opacity-50"
              disabled={busy}
              onClick={() => void onPublicar()}
            >
              Publicar
            </button>
            <button
              type="button"
              className="rounded border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              disabled={busy}
              title="Descarga el JSON publicado para public/identity.json (F0.12)"
              onClick={() => downloadIdentityJson(mergeIdentityWithDefaults(buildIdentityToSave()))}
            >
              Descargar identity.json
            </button>
            {form.draft ? (
              <button
                type="button"
                className="text-xs text-red-700 underline disabled:opacity-50"
                disabled={busy}
                onClick={() => void onDescartarBorrador()}
              >
                Descartar borrador
              </button>
            ) : null}
          </div>
        ) : null}
      </div>

      {/* Historial */}
      <div className="rounded border border-slate-200 bg-white p-3">
        <button
          type="button"
          className="text-sm font-semibold text-mtps-navy hover:underline"
          onClick={() => setShowHistorial((s) => !s)}
        >
          {showHistorial ? 'Ocultar historial de versiones' : 'Ver historial de versiones'}
        </button>
        {showHistorial ? (
          <div className="mt-3 space-y-2">
            {versionsLoading ? <p className="text-sm text-slate-500">Cargando historial…</p> : null}
            {!versionsLoading && versions.length === 0 ? (
              <p className="text-sm text-slate-500">Sin versiones publicadas todavía.</p>
            ) : null}
            {versions.map((v) => (
              <div
                key={v.versionId}
                className="flex flex-wrap items-center justify-between gap-2 rounded border border-slate-100 px-3 py-2 text-sm"
              >
                <div>
                  <span className="font-semibold">v{v.versionId}</span>{' '}
                  <span className="text-slate-500">
                    {v.publishedAt ? `· ${v.publishedAt}` : ''} {v.publishedBy ? `· ${v.publishedBy}` : ''}
                  </span>
                </div>
                {canEdit ? (
                  <button
                    type="button"
                    className="text-xs text-mtps-navy underline disabled:opacity-50"
                    disabled={busy}
                    onClick={() => void onRestaurar(v.versionId)}
                  >
                    Restaurar
                  </button>
                ) : null}
              </div>
            ))}
          </div>
        ) : null}
      </div>
    </div>
  )
}
