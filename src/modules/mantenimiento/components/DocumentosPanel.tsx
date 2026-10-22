import { useEffect, useId, useMemo, useState } from 'react'
import {
  DEFAULT_DOCUMENTO_CMS,
  DEFAULT_DOCUMENTO_PLANTILLA_MTPS,
} from '@/core'
import type { DocumentoCmsDoc, DocumentoPlantilla, InformePdfId } from '@/types/documento'
import { INFORME_PDF_LABELS } from '@/types/documento'
import { saveDocumentoCms } from '../api/documento'

type DocumentosPanelProps = {
  documento: DocumentoCmsDoc
  loading: boolean
  error: string | null
  canWrite: boolean
  currentEmail?: string
  onReload: () => void
}

const INFORMES: InformePdfId[] = ['productividad', 'cierreDiario', 'ticketPdf']

function nuevaPlantillaId(): string {
  return `plantilla-${Date.now().toString(36)}`
}

function clonePlantilla(base?: DocumentoPlantilla): DocumentoPlantilla {
  const src = base || DEFAULT_DOCUMENTO_PLANTILLA_MTPS
  return {
    ...structuredClone(src),
    plantillaId: nuevaPlantillaId(),
    nombre: `${src.nombre} (copia)`,
    activo: true,
  }
}

export function DocumentosPanel({
  documento,
  loading,
  error,
  canWrite,
  currentEmail,
  onReload,
}: DocumentosPanelProps) {
  const [form, setForm] = useState<DocumentoCmsDoc>(documento)
  const [selectedId, setSelectedId] = useState<string>(
    documento.plantillas[0]?.plantillaId || DEFAULT_DOCUMENTO_PLANTILLA_MTPS.plantillaId
  )
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)

  useEffect(() => {
    if (!loading) {
      setForm(documento)
      const still =
        documento.plantillas.find((p) => p.plantillaId === selectedId)?.plantillaId ||
        documento.plantillas[0]?.plantillaId ||
        DEFAULT_DOCUMENTO_PLANTILLA_MTPS.plantillaId
      setSelectedId(still)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- solo al recargar CMS
  }, [loading, documento])

  const selected = useMemo(
    () => form.plantillas.find((p) => p.plantillaId === selectedId) || form.plantillas[0] || null,
    [form.plantillas, selectedId]
  )

  function patchPlantilla(patch: Partial<DocumentoPlantilla>) {
    if (!selected) return
    setForm((prev) => ({
      ...prev,
      plantillas: prev.plantillas.map((p) =>
        p.plantillaId === selected.plantillaId ? { ...p, ...patch } : p
      ),
    }))
  }

  function agregarPlantilla() {
    const p = clonePlantilla(selected || undefined)
    setForm((prev) => ({ ...prev, plantillas: [...prev.plantillas, p] }))
    setSelectedId(p.plantillaId)
    setMsg(null)
  }

  function eliminarSeleccionada() {
    if (!selected) return
    if (form.plantillas.length <= 1) {
      setMsg('Debe quedar al menos una plantilla.')
      return
    }
    const id = selected.plantillaId
    setForm((prev) => {
      const plantillas = prev.plantillas.filter((p) => p.plantillaId !== id)
      const usos = { ...prev.usos }
      for (const k of INFORMES) {
        if (usos[k] === id) usos[k] = plantillas[0]?.plantillaId
      }
      return { ...prev, plantillas, usos }
    })
    setSelectedId((prevId) => {
      if (prevId !== id) return prevId
      return form.plantillas.find((p) => p.plantillaId !== id)?.plantillaId || ''
    })
  }

  async function guardar() {
    if (!canWrite || !currentEmail) {
      setMsg('Sin permiso de escritura o sesión.')
      return
    }
    if (!form.plantillas.length) {
      setMsg('Agregue al menos una plantilla.')
      return
    }
    const ids = new Set(form.plantillas.map((p) => p.plantillaId.trim()))
    if (ids.size !== form.plantillas.length || [...ids].some((id) => !id)) {
      setMsg('Cada plantilla necesita un plantillaId único y no vacío.')
      return
    }
    setBusy(true)
    setMsg(null)
    try {
      await saveDocumentoCms(form, currentEmail)
      setMsg('Plantillas y asignaciones guardadas.')
      onReload()
    } catch (e) {
      setMsg(e instanceof Error ? e.message : 'Error al guardar')
    } finally {
      setBusy(false)
    }
  }

  if (loading) {
    return <p className="text-sm text-slate-600">Cargando plantillas de documento…</p>
  }
  if (error) {
    return (
      <div className="rounded border border-rose-200 bg-rose-50 p-3 text-sm text-rose-900">
        {error}
        <button type="button" className="ml-2 underline" onClick={onReload}>
          Reintentar
        </button>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <header className="space-y-1">
        <h2 className="font-display text-lg font-bold uppercase tracking-wide text-mtps-navy">
          Documento — plantillas PDF
        </h2>
        <p className="text-sm text-slate-600">
          Defina plantillas institucionales (fondo, contacto, colores) y asigne cuál usa cada informe.
          Por ahora la productividad de agentes ya respeta la asignación; el resto de PDF A4 se
          migrará al mismo motor.
        </p>
        <p className="text-xs text-slate-500">
          Versión CMS: {form.version}
          {form.updatedAt ? ` · ${new Date(form.updatedAt).toLocaleString('es-SV')}` : ''}
          {form.updatedBy ? ` · ${form.updatedBy}` : ''}
        </p>
      </header>

      <section className="rounded border border-mtps-line bg-white p-4">
        <h3 className="mb-3 text-sm font-bold text-mtps-navy">Asignación de usos</h3>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {INFORMES.map((inf) => (
            <label key={inf} className="block text-sm">
              <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">
                {INFORME_PDF_LABELS[inf]}
              </span>
              <select id={`documentospanel-inf-${inf}`} name={`documentospanel-inf-${inf}`}
                className="w-full rounded border border-mtps-line px-2 py-1.5 text-sm"
                disabled={!canWrite}
                value={form.usos[inf] || ''}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    usos: { ...prev.usos, [inf]: e.target.value },
                  }))
                }
              >
                <option value="">(plantilla activa por defecto)</option>
                {form.plantillas.map((p) => (
                  <option key={p.plantillaId} value={p.plantillaId}>
                    {p.nombre} {p.activo === false ? '(inactiva)' : ''}
                  </option>
                ))}
              </select>
            </label>
          ))}
        </div>
      </section>

      <div className="grid gap-4 lg:grid-cols-[220px_1fr]">
        <aside className="space-y-2 rounded border border-mtps-line bg-white p-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-mtps-navy">Plantillas</h3>
            {canWrite ? (
              <button
                type="button"
                className="text-xs font-semibold text-mtps-navy underline"
                onClick={agregarPlantilla}
              >
                + Nueva
              </button>
            ) : null}
          </div>
          <ul className="space-y-1">
            {form.plantillas.map((p) => (
              <li key={p.plantillaId}>
                <button
                  type="button"
                  onClick={() => setSelectedId(p.plantillaId)}
                  className={`w-full rounded px-2 py-1.5 text-left text-sm ${
                    p.plantillaId === selected?.plantillaId
                      ? 'bg-mtps-mist font-semibold text-mtps-navy'
                      : 'hover:bg-slate-50'
                  }`}
                >
                  {p.nombre}
                  {p.activo === false ? (
                    <span className="ml-1 text-xs text-slate-400">off</span>
                  ) : null}
                </button>
              </li>
            ))}
          </ul>
          {canWrite && selected ? (
            <button
              type="button"
              className="mt-2 text-xs text-rose-700 underline"
              onClick={eliminarSeleccionada}
            >
              Eliminar seleccionada
            </button>
          ) : null}
        </aside>

        {selected ? (
          <section className="space-y-4 rounded border border-mtps-line bg-white p-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <h3 className="text-sm font-bold text-mtps-navy">Editar: {selected.nombre}</h3>
              <label className="flex items-center gap-2 text-sm">
                <input id="documentospanel-false" name="documentospanel-false"
                  type="checkbox"
                  checked={selected.activo !== false}
                  disabled={!canWrite}
                  onChange={(e) => patchPlantilla({ activo: e.target.checked })}
                />
                Activa
              </label>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <Field
                label="plantillaId"
                value={selected.plantillaId}
                disabled={!canWrite}
                onChange={(v) => patchPlantilla({ plantillaId: v.trim() })}
              />
              <Field
                label="Nombre"
                value={selected.nombre}
                disabled={!canWrite}
                onChange={(v) => patchPlantilla({ nombre: v })}
              />
              <Field
                label="Código (metadatos)"
                value={selected.codigo}
                disabled={!canWrite}
                onChange={(v) => patchPlantilla({ codigo: v })}
              />
              <Field
                label="Versión"
                value={selected.versionLabel}
                disabled={!canWrite}
                onChange={(v) => patchPlantilla({ versionLabel: v })}
              />
              <Field
                label="Unidad responsable"
                value={selected.unidadResponsable}
                disabled={!canWrite}
                onChange={(v) => patchPlantilla({ unidadResponsable: v })}
                className="sm:col-span-2"
              />
              <label className="block text-sm sm:col-span-2">
                <span className="mb-1 block text-xs font-semibold uppercase text-slate-500">
                  Orientación por defecto
                </span>
                <select id="documentospanel-orientaciondefault" name="documentospanel-orientaciondefault"
                  className="w-full rounded border border-mtps-line px-2 py-1.5"
                  disabled={!canWrite}
                  value={selected.orientacionDefault}
                  onChange={(e) =>
                    patchPlantilla({
                      orientacionDefault: e.target.value === 'landscape' ? 'landscape' : 'portrait',
                    })
                  }
                >
                  <option value="portrait">Portrait (A4 vertical)</option>
                  <option value="landscape">Landscape (A4 horizontal)</option>
                </select>
              </label>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <Field
                label="Dirección (bloque contacto)"
                value={selected.direccion}
                disabled={!canWrite}
                onChange={(v) => patchPlantilla({ direccion: v })}
                className="sm:col-span-2"
              />
              <Field
                label="Teléfono"
                value={selected.telefono}
                disabled={!canWrite}
                onChange={(v) => patchPlantilla({ telefono: v })}
              />
              <Field
                label="Correo"
                value={selected.correo}
                disabled={!canWrite}
                onChange={(v) => patchPlantilla({ correo: v })}
              />
              <Field
                label="Sitio web (pie)"
                value={selected.sitioWeb}
                disabled={!canWrite}
                onChange={(v) => patchPlantilla({ sitioWeb: v })}
              />
              <Field
                label="Handle redes"
                value={selected.redesHandle}
                disabled={!canWrite}
                onChange={(v) => patchPlantilla({ redesHandle: v })}
              />
              <Field
                label="Eslogan (pie)"
                value={selected.eslogan}
                disabled={!canWrite}
                onChange={(v) => patchPlantilla({ eslogan: v })}
                className="sm:col-span-2"
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <Field
                label="fondoUrl (plantilla A4)"
                value={selected.fondoUrl}
                disabled={!canWrite}
                onChange={(v) => patchPlantilla({ fondoUrl: v })}
                className="sm:col-span-2"
                hint="Ej. /brand/plantilla-pdf-mtps.webp — en landscape el motor dibuja geometría para no deformar."
              />
              <Field
                label="escudoUrl"
                value={selected.escudoUrl}
                disabled={!canWrite}
                onChange={(v) => patchPlantilla({ escudoUrl: v })}
              />
              <Field
                label="marcaAguaUrl"
                value={selected.marcaAguaUrl}
                disabled={!canWrite}
                onChange={(v) => patchPlantilla({ marcaAguaUrl: v })}
              />
              <Field
                label="Color primario"
                value={selected.colorPrimario}
                disabled={!canWrite}
                onChange={(v) => patchPlantilla({ colorPrimario: v })}
              />
              <Field
                label="Color acento"
                value={selected.colorAcento}
                disabled={!canWrite}
                onChange={(v) => patchPlantilla({ colorAcento: v })}
              />
            </div>

            {(selected.fondoUrl || selected.escudoUrl) && (
              <div className="flex flex-wrap gap-4 rounded border border-dashed border-mtps-line bg-slate-50 p-3">
                {selected.fondoUrl ? (
                  <div>
                    <p className="mb-1 text-xs font-semibold uppercase text-slate-500">Vista fondo</p>
                    <img
                      src={selected.fondoUrl}
                      alt="Fondo plantilla"
                      className="max-h-40 rounded border border-mtps-line bg-white object-contain"
                    />
                  </div>
                ) : null}
                {selected.escudoUrl ? (
                  <div>
                    <p className="mb-1 text-xs font-semibold uppercase text-slate-500">Escudo</p>
                    <img
                      src={selected.escudoUrl}
                      alt="Escudo"
                      className="max-h-24 rounded border border-mtps-line bg-white object-contain"
                    />
                  </div>
                ) : null}
                <div>
                  <p className="mb-1 text-xs font-semibold uppercase text-slate-500">Ejemplo con datos</p>
                  <img
                    src="/brand/plantilla-pdf-mtps-ejemplo.jpg"
                    alt="Ejemplo plantilla con datos"
                    className="max-h-40 rounded border border-mtps-line bg-white object-contain"
                  />
                </div>
              </div>
            )}

            <label className="block text-sm">
              <span className="mb-1 block text-xs font-semibold uppercase text-slate-500">
                Notas internas
              </span>
              <textarea id="documentospanel-notasinternas" name="documentospanel-notasinternas"
                className="min-h-[72px] w-full rounded border border-mtps-line px-2 py-1.5 text-sm"
                disabled={!canWrite}
                value={selected.notasInternas}
                onChange={(e) => patchPlantilla({ notasInternas: e.target.value })}
              />
            </label>
          </section>
        ) : (
          <p className="text-sm text-slate-600">No hay plantillas. Restaure defaults o cree una nueva.</p>
        )}
      </div>

      <section className="rounded border border-mtps-line bg-white p-4">
        <h3 className="mb-2 text-sm font-bold text-mtps-navy">Especificaciones para el diseñador</h3>
        <p className="mb-2 text-xs text-slate-500">
          Texto editable que Comunicación / diseño debe seguir al entregar arte (fondo, márgenes,
          zonas dinámicas).
        </p>
        <textarea id="documentospanel-especificacionesdisenador" name="documentospanel-especificacionesdisenador"
          className="min-h-[220px] w-full rounded border border-mtps-line px-3 py-2 font-mono text-xs leading-relaxed"
          disabled={!canWrite}
          value={form.especificacionesDisenador}
          onChange={(e) => setForm((prev) => ({ ...prev, especificacionesDisenador: e.target.value }))}
        />
        {canWrite ? (
          <button
            type="button"
            className="mt-2 text-xs text-mtps-navy underline"
            onClick={() =>
              setForm((prev) => ({
                ...prev,
                especificacionesDisenador: DEFAULT_DOCUMENTO_CMS.especificacionesDisenador,
              }))
            }
          >
            Restaurar especificaciones por defecto
          </button>
        ) : null}
      </section>

      <div className="flex flex-wrap items-center gap-3">
        {canWrite ? (
          <button
            type="button"
            disabled={busy}
            onClick={() => void guardar()}
            className="rounded bg-mtps-navy px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
          >
            {busy ? 'Guardando…' : 'Guardar documento'}
          </button>
        ) : (
          <p className="text-sm text-slate-500">Solo lectura — se requiere permiso de identidad.</p>
        )}
        <button type="button" className="text-sm text-mtps-navy underline" onClick={onReload}>
          Recargar
        </button>
        {msg ? <p className="text-sm text-slate-700">{msg}</p> : null}
      </div>
    </div>
  )
}

function Field({
  label,
  value,
  onChange,
  disabled,
  className = '',
  hint,
}: {
  label: string
  value: string
  onChange: (v: string) => void
  disabled?: boolean
  className?: string
  hint?: string
}) {
  const fieldId = useId()
  return (
    <label className={`block text-sm ${className}`}>
      <span className="mb-1 block text-xs font-semibold uppercase text-slate-500">{label}</span>
      <input id={fieldId} name={fieldId}
        className="w-full rounded border border-mtps-line px-2 py-1.5 text-sm"
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
      />
      {hint ? <span className="mt-0.5 block text-[11px] text-slate-400">{hint}</span> : null}
    </label>
  )
}
