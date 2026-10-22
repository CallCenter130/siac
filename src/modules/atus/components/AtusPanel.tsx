import { useState } from 'react'
import { useConfirm } from '@/modules/shared-ui'
import {
  TIPOS_DOCUMENTO_ATUS,
  construirKeyAtus,
  etiquetaTipoDocumento,
  normalizarNumeroDocumento,
  type TipoDocumentoAtus,
} from '@/modules/presencial/lib/documentoIdentidad'
import { asegurarColaRegistroUsuario } from '@/modules/mantenimiento/api/catalog'
import {
  atusRuntimeFlags,
  buscarEspejoAtus,
  deleteEspejoAtus,
  upsertEspejoAtus,
  type EspejoAtusFicha,
} from '../api/atusEspejoAdmin'

type AtusPanelProps = {
  /** Alta/edición espejo (agentes + admin). */
  canWrite: boolean
  /** Asegurar cola REG + ops (solo admin catálogo). */
  canOps?: boolean
  canDelete: boolean
  currentEmail?: string
}

export function AtusPanel({
  canWrite,
  canOps = false,
  canDelete,
  currentEmail,
}: AtusPanelProps) {
  const confirm = useConfirm()
  const flags = atusRuntimeFlags()

  const [tipoDoc, setTipoDoc] = useState<TipoDocumentoAtus>('DUI-')
  const [numero, setNumero] = useState('')
  const [nombre, setNombre] = useState('')
  const [ficha, setFicha] = useState<EspejoAtusFicha | null>(null)
  const [buscado, setBuscado] = useState(false)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)
  const [regBusy, setRegBusy] = useState(false)
  const [regMsg, setRegMsg] = useState<string | null>(null)

  const keyPreview =
    numero.trim() &&
    (() => {
      try {
        const n = normalizarNumeroDocumento(tipoDoc, numero)
        return construirKeyAtus(tipoDoc, n)
      } catch {
        return ''
      }
    })()

  async function buscar() {
    setBusy(true)
    setMsg(null)
    setBuscado(false)
    try {
      const found = await buscarEspejoAtus({ tipoDoc, numero })
      setFicha(found)
      setBuscado(true)
      if (found) {
        setTipoDoc((found.tipoDoc as TipoDocumentoAtus) || tipoDoc)
        setNumero(found.docNorm)
        setNombre(found.nombre)
        setMsg(null)
      } else {
        setNombre('')
        setMsg('No está en el espejo. Podés darlo de alta abajo si tenés permiso.')
      }
    } catch (err: unknown) {
      setFicha(null)
      setBuscado(true)
      setMsg(err instanceof Error ? err.message : 'Error al buscar')
    } finally {
      setBusy(false)
    }
  }

  async function guardar() {
    if (!canWrite) return
    setBusy(true)
    setMsg(null)
    try {
      const saved = await upsertEspejoAtus({ tipoDoc, numero, nombre }, currentEmail)
      setFicha(saved)
      setBuscado(true)
      setNumero(saved.docNorm)
      setNombre(saved.nombre)
      setMsg(`Guardado en espejo: ${saved.keyAtus}`)
    } catch (err: unknown) {
      setMsg(err instanceof Error ? err.message : 'No se pudo guardar')
    } finally {
      setBusy(false)
    }
  }

  async function eliminar() {
    if (!canDelete || !ficha) return
    const ok = await confirm(
      `¿Eliminar ${ficha.keyAtus} del espejo?\n\nEl kiosco tratará ese documento como no registrado (cola REG) hasta el próximo sync del Sheet o un nuevo alta.`,
      { title: 'Eliminar del espejo ATUS', confirmLabel: 'Eliminar', danger: true }
    )
    if (!ok) return
    setBusy(true)
    setMsg(null)
    try {
      await deleteEspejoAtus(ficha.keyAtus, currentEmail)
      setFicha(null)
      setNombre('')
      setBuscado(true)
      setMsg(`Eliminado: ${ficha.keyAtus}`)
    } catch (err: unknown) {
      setMsg(err instanceof Error ? err.message : 'No se pudo eliminar')
    } finally {
      setBusy(false)
    }
  }

  async function asegurarCola() {
    if (!currentEmail) return
    const ok = await confirm(
      'Creará (si falta) Dirección Administrativa → Jefatura Atención al Usuario → cola y servicio «Registro de Usuario» en Sede Central.',
      { title: 'Asegurar cola Registro de Usuario', confirmLabel: 'Crear / actualizar' }
    )
    if (!ok) return
    setRegBusy(true)
    setRegMsg(null)
    try {
      const r = await asegurarColaRegistroUsuario('SS-CENTRAL', currentEmail)
      setRegMsg(r.pasos?.length ? r.pasos.join(' · ') : 'Cola de registro lista en Sede Central.')
    } catch (err: unknown) {
      setRegMsg(err instanceof Error ? err.message : 'Error al asegurar cola')
    } finally {
      setRegBusy(false)
    }
  }

  return (
    <div className="space-y-6">
      <header className="relative overflow-hidden rounded-2xl border border-mtps-navy/10 bg-gradient-to-br from-[#111E60] via-[#1A2A75] to-[#243a8c] px-5 py-6 text-white shadow-sm sm:px-7">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-white/70">
            Puente kiosco · registro
          </p>
          <h2 className="mt-1 font-display text-2xl font-bold tracking-tight">ATUS · Espejo SIAC</h2>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-white/80">
            Consultá y corregí fichas <code className="rounded bg-white/15 px-1">atusEspejo</code> (KEY_ATUS).
            El sync masivo desde Sheet sigue en GAS; aquí es alta puntual para operación.
          </p>
        </div>
      </header>

      <section className="rounded-2xl border border-mtps-line bg-white p-5 shadow-sm">
        <h3 className="font-display text-lg font-bold text-mtps-navy">Estado del build</h3>
        <p className="mt-1 text-xs text-slate-500">
          Valores embebidos en el front (Hosting). Cambiar requiere redeploy con secrets/env.
        </p>
        <dl className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <FlagCard
            label="Espejo kiosco"
            value={flags.espejoEnabled ? 'ACTIVO (S)' : 'APAGADO (N)'}
            ok={flags.espejoEnabled}
          />
          <FlagCard
            label="Lookup Web App"
            value={flags.lookupEnabled ? 'ACTIVO (S)' : 'APAGADO (N)'}
            ok={!flags.lookupEnabled}
            hint="Prod: debe estar apagado"
          />
          <FlagCard label="Cola registro (env)" value={flags.colaRegistro} ok />
        </dl>
      </section>

      <section className="rounded-2xl border border-mtps-line bg-white p-5 shadow-sm">
        <h3 className="font-display text-lg font-bold text-mtps-navy">Buscar / editar espejo</h3>
        <form
          className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault()
            void buscar()
          }}
        >
          <label className="text-sm">
            <span className="siac-field-label">Tipo de documento</span>
            <select id="atuspanel-tipodoc" name="atuspanel-tipodoc"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
              value={tipoDoc}
              onChange={(e) => setTipoDoc(e.target.value as TipoDocumentoAtus)}
              disabled={busy}
            >
              {TIPOS_DOCUMENTO_ATUS.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm">
            <span className="siac-field-label">Número</span>
            <input id="atuspanel-numero" name="atuspanel-numero"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono"
              value={numero}
              onChange={(e) => setNumero(e.target.value)}
              placeholder={tipoDoc === 'DUI-' ? '000000009' : 'Número'}
              disabled={busy}
              required
            />
          </label>
          <label className="text-sm sm:col-span-2">
            <span className="siac-field-label">Nombre completo</span>
            <input id="atuspanel-nombre" name="atuspanel-nombre"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 uppercase"
              value={nombre}
              onChange={(e) => setNombre(e.target.value)}
              placeholder="Como en ATUS / Sheet"
              disabled={busy || !canWrite}
            />
          </label>
          {keyPreview ? (
            <p className="sm:col-span-2 font-mono text-xs text-slate-500">
              KEY_ATUS · {keyPreview}
              {ficha ? ` · fuente ${ficha.fuente || '—'} · ${ficha.actualizadoEn || '—'}` : ''}
            </p>
          ) : null}

          <div className="flex flex-wrap gap-2 sm:col-span-2">
            <button
              type="submit"
              className="rounded-lg border border-mtps-navy px-4 py-2 text-sm font-semibold text-mtps-navy hover:bg-mtps-mist disabled:opacity-50"
              disabled={busy || !numero.trim()}
            >
              Buscar
            </button>
            {canWrite ? (
              <button
                type="button"
                className="rounded-lg bg-mtps-navy px-4 py-2 text-sm font-semibold text-white hover:bg-mtps-navy-mid disabled:opacity-50"
                disabled={busy || !numero.trim() || !nombre.trim()}
                onClick={() => void guardar()}
              >
                Guardar en espejo
              </button>
            ) : null}
            {canDelete && ficha ? (
              <button
                type="button"
                className="rounded-lg border border-red-300 px-4 py-2 text-sm font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50"
                disabled={busy}
                onClick={() => void eliminar()}
              >
                Eliminar
              </button>
            ) : null}
          </div>
        </form>

        {msg ? (
          <p
            className={`mt-3 rounded-lg border px-3 py-2 text-sm ${
              msg.startsWith('Guardado') || msg.startsWith('Eliminado')
                ? 'border-emerald-200 bg-emerald-50 text-emerald-950'
                : 'border-amber-200 bg-amber-50 text-amber-950'
            }`}
            role="status"
          >
            {msg}
          </p>
        ) : null}

        {buscado && ficha ? (
          <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50/50 px-4 py-3 text-sm">
            <p className="font-semibold text-emerald-900">En espejo</p>
            <p className="mt-1 text-mtps-ink">
              {ficha.nombre} · {etiquetaTipoDocumento(ficha.tipoDoc as TipoDocumentoAtus)} {ficha.docNorm}
            </p>
            <p className="font-mono text-xs text-slate-500">{ficha.keyAtus}</p>
          </div>
        ) : null}
        {buscado && !ficha ? (
          <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50/60 px-4 py-3 text-sm text-amber-950">
            Sin ficha en <code>atusEspejo</code> para esa KEY. El kiosco emitirá REG + destino de servicio.
          </div>
        ) : null}

        {!canWrite ? (
          <p className="mt-3 text-xs text-slate-500">
            Tu perfil puede consultar; pedí VENTANILLA/SUPERVISOR/ADMIN para guardar en el espejo.
          </p>
        ) : null}
      </section>

      <section className="rounded-2xl border border-mtps-line bg-white p-5 shadow-sm">
        <h3 className="font-display text-lg font-bold text-mtps-navy">Cola Registro de Usuario</h3>
        <p className="mt-1 text-sm text-slate-600">
          Asegura org + cola + servicio en Sede Central para el flujo miss del kiosco.
        </p>
        {regMsg ? (
          <p className="mt-2 rounded border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-700">
            {regMsg}
          </p>
        ) : null}
        {canOps ? (
          <button
            type="button"
            className="mt-3 rounded-lg bg-mtps-navy px-4 py-2 text-sm font-semibold text-white hover:bg-mtps-navy-mid disabled:opacity-50"
            disabled={regBusy || !currentEmail}
            onClick={() => void asegurarCola()}
          >
            {regBusy ? 'Creando…' : 'Asegurar cola en Sede Central'}
          </button>
        ) : (
          <p className="mt-2 text-xs text-slate-500">
            La creación de cola la hace un administrador. Los agentes usan buscar / guardar espejo arriba.
          </p>
        )}
      </section>

      <section className="rounded-xl border border-dashed border-mtps-line bg-slate-50/80 px-4 py-3 text-xs text-slate-600">
        <p className="font-semibold text-slate-700">Sync masivo</p>
        <p className="mt-1">
          Sheet ATUS → Firestore: menú GAS <strong>SIAC → Sincronizar espejo ATUS</strong> (
          <code>gas/atus/SyncEspejoAtus.js</code>). Trigger diario 03:00. Las altas aquí usan{' '}
          <code>fuente=SIAC_ADMIN</code> y pueden ser sobrescritas por el sync si el Sheet difiere.
        </p>
      </section>
    </div>
  )
}

function FlagCard({
  label,
  value,
  ok,
  hint,
}: {
  label: string
  value: string
  ok?: boolean
  hint?: string
}) {
  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-3">
      <p className="text-[10px] font-bold uppercase tracking-wide text-slate-400">{label}</p>
      <p className={`mt-1 text-sm font-semibold ${ok === false ? 'text-amber-800' : 'text-mtps-navy'}`}>
        {value}
      </p>
      {hint ? <p className="mt-0.5 text-[11px] text-slate-500">{hint}</p> : null}
    </div>
  )
}
