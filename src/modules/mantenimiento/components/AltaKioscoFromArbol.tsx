/**
 * Alta de cola (sin disposición) o de disposición (elige cola ya creada).
 * Zona/TV se capturan aquí: la TV de sala escucha por edificio|nivel o tvAnuncioDeviceId.
 * No toca ofertaSede.
 */
import { useEffect, useMemo, useState } from 'react'
import { etiquetaModoAtencionCola } from '@/core'
import type { Cola, OrgUnidad, Servicio, SedeServicio, SiacDevice } from '@/types/siac'
import type { KbOfertaSede } from '@/types/conocimiento'
import { upsertCola, upsertSedeServicio } from '../api/catalog'
import { nextColaId, nextPrefijoTicket } from '../lib/ids'
import { tvsEnSede, tvsEnZona, sedeUsaZonas, zonaLabelOf } from '../lib/tvAnuncio'
import { sugerirColaDisposicion, sugerirZonaServicio } from '../lib/zonaConocimiento'
import type { SedeTipo } from '@/types/siac'

type Props = {
  modo: 'cola' | 'disposicion'
  sedeId: string
  servicio: Servicio
  servicios?: Servicio[]
  colas: Cola[]
  disposicion?: SedeServicio[]
  unidades?: OrgUnidad[]
  oferta?: KbOfertaSede | null
  devices?: SiacDevice[]
  sedeTipo?: SedeTipo
  colaPrefillId?: string
  canWrite: boolean
  busy: boolean
  currentEmail?: string
  onBusy: (v: boolean) => void
  onDone: (colaId?: string) => void
  onCancel: () => void
  onError: (msg: string) => void
}

export function AltaKioscoFromArbol({
  modo,
  sedeId,
  servicio,
  servicios: serviciosCat = [],
  colas,
  disposicion = [],
  unidades = [],
  oferta = null,
  devices = [],
  sedeTipo,
  colaPrefillId,
  canWrite,
  busy,
  currentEmail,
  onBusy,
  onDone,
  onCancel,
  onError,
}: Props) {
  const colasActivas = useMemo(
    () => colas.filter((c) => c.activo !== false && c.sedeId === sedeId),
    [colas, sedeId]
  )
  const sedeTieneZonas = sedeUsaZonas(
    sedeTipo ? { tipo: sedeTipo } : undefined,
    colasActivas
  )
  const catServicios = useMemo(
    () => (serviciosCat.length ? serviciosCat : [servicio]),
    [serviciosCat, servicio]
  )
  const zonaSugerida = useMemo(
    () =>
      sugerirZonaServicio({
        servicioId: servicio.servicioId,
        sedeId,
        servicios: catServicios,
        colas,
        disposicion,
        unidades,
        oferta,
      }),
    [servicio, sedeId, catServicios, colas, disposicion, unidades, oferta]
  )
  const colaSugerida = useMemo(
    () =>
      modo === 'disposicion'
        ? sugerirColaDisposicion({
            servicioId: servicio.servicioId,
            sedeId,
            servicios: catServicios,
            colas,
            disposicion,
            unidades,
            oferta,
          })
        : null,
    [modo, servicio, sedeId, catServicios, colas, disposicion, unidades, oferta]
  )

  const [colaId, setColaId] = useState(
    colaPrefillId || colaSugerida?.colaId || colasActivas[0]?.colaId || ''
  )
  const [nombre, setNombre] = useState(servicio.nombre)
  const [prefijo, setPrefijo] = useState(
    nextPrefijoTicket(colas.map((c) => c.prefijoTicket || c.codigo || ''))
  )
  const [modoAtencion, setModoAtencion] = useState<Cola['modoAtencion']>('MIXTO')
  const [edificio, setEdificio] = useState(zonaSugerida.edificio)
  const [nivel, setNivel] = useState(zonaSugerida.nivel)
  const [hayTvZona, setHayTvZona] = useState<boolean | null>(null)
  const [tvAnuncioId, setTvAnuncioId] = useState('')

  const tvsZona = useMemo(
    () => tvsEnZona(devices, sedeId, edificio, nivel),
    [devices, sedeId, edificio, nivel]
  )
  const tvsSede = useMemo(() => tvsEnSede(devices, sedeId), [devices, sedeId])

  useEffect(() => {
    if (modo !== 'disposicion' || colaPrefillId) return
    if (colaSugerida?.colaId) setColaId((prev) => prev || colaSugerida.colaId)
  }, [modo, colaPrefillId, colaSugerida?.colaId])

  async function guardarCola() {
    if (!canWrite) return
    const pref = prefijo.trim().toUpperCase()
    if (!nombre.trim() || !pref) {
      onError('Nombre y prefijo de ticket son requeridos.')
      return
    }
    const ed = edificio.trim()
    const nv = nivel.trim()
    if ((ed && !nv) || (!ed && nv)) {
      onError('Indica edificio y nivel juntos, o déjalos vacíos (sedes regionales).')
      return
    }
    if (sedeTieneZonas && (!ed || !nv)) {
      onError(
        'Esta sede ya usa zonas (edificio y nivel). Completalas para que la TV de piso anuncie esta cola.'
      )
      return
    }
    if (ed && nv) {
      // TV opcional: solo exige respaldo si marcó «No» y ya hay TVs en la sede.
      if (hayTvZona === false && tvsSede.length > 0 && !tvAnuncioId) {
        onError('Elegí la TV vinculada de respaldo, o dejá «Más tarde» si aún no hay anuncio.')
        return
      }
    }
    onBusy(true)
    try {
      const id = nextColaId(
        sedeId,
        pref,
        colas.map((c) => c.colaId)
      )
      const tvId =
        hayTvZona === true
          ? tvAnuncioId || tvsZona[0]?.deviceId || ''
          : hayTvZona === false
            ? tvAnuncioId
            : ''
      await upsertCola(
        {
          colaId: id,
          sedeId,
          codigo: pref,
          nombre: nombre.trim(),
          prefijoTicket: pref,
          modoAtencion,
          activo: true,
          edificio: ed || undefined,
          nivel: nv || undefined,
          zonaLabel: zonaLabelOf(ed, nv) || undefined,
          tvAnuncioDeviceId: tvId || undefined,
        },
        currentEmail
      )
      onDone(id)
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'No se pudo crear la cola')
    } finally {
      onBusy(false)
    }
  }

  async function guardarDisposicion() {
    if (!canWrite) return
    if (!colaId) {
      onError('Elegí la cola a la que se dispone este servicio.')
      return
    }
    onBusy(true)
    try {
      await upsertSedeServicio(
        {
          sedeId,
          servicioId: servicio.servicioId,
          colaId,
          activo: true,
        },
        currentEmail
      )
      onDone(colaId)
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'No se pudo guardar la disposición')
    } finally {
      onBusy(false)
    }
  }

  if (modo === 'cola') {
    return (
      <div className="space-y-3 rounded border border-emerald-200 bg-emerald-50/70 p-3 text-sm">
        <p className="font-semibold text-emerald-950">Crear cola en esta sede</p>
        <p className="text-[11px] text-slate-600">
          No asigna el servicio al kiosco. Después usá <strong>Crear disposición</strong>. Default{' '}
          <strong>Mixto</strong>: el agente integral de sede también puede llamar. Zona = lo que
          escucha la TV.
        </p>
        <div className="grid gap-2 sm:grid-cols-12">
          <label className="text-sm sm:col-span-6">
            <span className="siac-field-label">Nombre de la cola</span>
            <input id="altakioscofromarbol-nombre" name="altakioscofromarbol-nombre"
              className="w-full rounded border border-slate-300 bg-white px-2 py-1.5"
              value={nombre}
              onChange={(e) => setNombre(e.target.value)}
              disabled={busy}
            />
          </label>
          <label className="text-sm sm:col-span-2">
            <span className="siac-field-label">Prefijo</span>
            <input id="altakioscofromarbol-prefijo" name="altakioscofromarbol-prefijo"
              className="w-full rounded border border-slate-300 bg-white px-2 py-1.5 font-mono"
              value={prefijo}
              maxLength={4}
              onChange={(e) => setPrefijo(e.target.value)}
              disabled={busy}
            />
          </label>
          <label className="text-sm sm:col-span-4">
            <span className="siac-field-label">Quién atiende</span>
            <select id="altakioscofromarbol-modoatencion" name="altakioscofromarbol-modoatencion"
              className="w-full rounded border border-slate-300 bg-white px-2 py-1.5"
              value={modoAtencion}
              onChange={(e) => setModoAtencion(e.target.value as Cola['modoAtencion'])}
              disabled={busy}
            >
              <option value="MIXTO">Mixto — directo y overflow integral</option>
              <option value="VENTANILLA">Personal directo (ventanilla asignada)</option>
              <option value="COLAB_INTEGRAL">Solo agentes integrales</option>
            </select>
          </label>
          <label className="text-sm sm:col-span-6">
            <span className="siac-field-label">Edificio (zona TV)</span>
            <input id="altakioscofromarbol-edificio" name="altakioscofromarbol-edificio"
              className="w-full rounded border border-slate-300 bg-white px-2 py-1.5"
              placeholder={sedeTieneZonas ? 'Requerido en esta sede' : 'Opcional en regionales'}
              value={edificio}
              onChange={(e) => {
                setEdificio(e.target.value)
                setHayTvZona(null)
                setTvAnuncioId('')
              }}
              disabled={busy}
            />
          </label>
          <label className="text-sm sm:col-span-6">
            <span className="siac-field-label">Nivel</span>
            <input id="altakioscofromarbol-nivel" name="altakioscofromarbol-nivel"
              className="w-full rounded border border-slate-300 bg-white px-2 py-1.5"
              placeholder={sedeTieneZonas ? 'Requerido en esta sede' : 'Opcional'}
              value={nivel}
              onChange={(e) => {
                setNivel(e.target.value)
                setHayTvZona(null)
                setTvAnuncioId('')
              }}
              disabled={busy}
            />
          </label>
        </div>
        {zonaSugerida.hint ? (
          <p className="text-xs text-sky-800">
            Zona sugerida (Conocimiento / orgánica):{' '}
            {zonaSugerida.zonaLabel || `${zonaSugerida.edificio} · ${zonaSugerida.nivel}`} —{' '}
            {zonaSugerida.hint}
          </p>
        ) : null}
        {edificio.trim() && nivel.trim() ? (
          <fieldset className="space-y-1.5 text-xs">
            <legend className="font-semibold text-slate-700">¿Hay TV en esa zona?</legend>
            <label className="mr-3 inline-flex items-center gap-1.5">
              <input id="altakioscofromarbol-true" name="altakioscofromarbol-true"
                type="radio"
                checked={hayTvZona === true}
                onChange={() => {
                  setHayTvZona(true)
                  setTvAnuncioId(tvsZona[0]?.deviceId || '')
                }}
                disabled={busy}
              />
              Sí — anunciar en el lugar
            </label>
            <label className="mr-3 inline-flex items-center gap-1.5">
              <input id="altakioscofromarbol-false" name="altakioscofromarbol-false"
                type="radio"
                checked={hayTvZona === false}
                onChange={() => {
                  setHayTvZona(false)
                  setTvAnuncioId(tvsSede[0]?.deviceId || '')
                }}
                disabled={busy}
              />
              No — TV vinculada de respaldo
            </label>
            <label className="inline-flex items-center gap-1.5">
              <input id="altakioscofromarbol-null" name="altakioscofromarbol-null"
                type="radio"
                checked={hayTvZona === null}
                onChange={() => {
                  setHayTvZona(null)
                  setTvAnuncioId('')
                }}
                disabled={busy}
              />
              Más tarde — sin TV aún
            </label>
            {hayTvZona === true && tvsZona.length > 0 ? (
              <p className="text-emerald-800">
                TV de zona: {tvsZona.map((t) => t.etiqueta || t.deviceCode).join(', ')}
              </p>
            ) : null}
            {hayTvZona === true && tvsZona.length === 0 ? (
              <p className="text-amber-800">
                Sin TV en la zona aún: puedes guardar la cola; el anuncio se configura después en
                Dispositivos.
              </p>
            ) : null}
            {hayTvZona === false ? (
              tvsSede.length > 0 ? (
                <select id="altakioscofromarbol-tvanuncioid" name="altakioscofromarbol-tvanuncioid"
                  className="max-w-md rounded border border-slate-300 bg-white px-2 py-1.5"
                  value={tvAnuncioId}
                  onChange={(e) => setTvAnuncioId(e.target.value)}
                  disabled={busy}
                >
                  <option value="">Selecciona TV…</option>
                  {tvsSede.map((t) => (
                    <option key={t.deviceId} value={t.deviceId}>
                      {t.etiqueta} ({t.deviceCode})
                    </option>
                  ))}
                </select>
              ) : (
                <p className="text-amber-800">
                  No hay TVs en la sede. Guarda la cola igual; configura el anuncio después.
                </p>
              )
            ) : null}
          </fieldset>
        ) : null}
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className="rounded bg-mtps-navy px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
            disabled={busy}
            onClick={() => void guardarCola()}
          >
            Guardar cola
          </button>
          <button type="button" className="text-xs text-slate-600 underline" onClick={onCancel}>
            Cancelar
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-3 rounded border border-sky-200 bg-sky-50/70 p-3 text-sm">
      <p className="font-semibold text-sky-950">Crear disposición (servicio → cola)</p>
      <p className="text-[11px] text-slate-600">
        Escribe <code>sedeServicios</code>: el kiosco listará este servicio en esta sede. La oferta
        de sedes del catálogo no alcanza.
      </p>
      <label className="block text-sm">
        <span className="siac-field-label">Cola</span>
        <select id="altakioscofromarbol-colaid" name="altakioscofromarbol-colaid"
          className="w-full max-w-md rounded border border-slate-300 bg-white px-2 py-1.5"
          value={colaId}
          onChange={(e) => setColaId(e.target.value)}
          disabled={busy}
        >
          <option value="">Selecciona…</option>
          {colasActivas.map((c) => (
            <option key={c.colaId} value={c.colaId}>
              {c.nombre} ({c.prefijoTicket}) · {etiquetaModoAtencionCola(c.modoAtencion)}
              {c.zonaLabel ? ` · ${c.zonaLabel}` : ''}
            </option>
          ))}
        </select>
      </label>
      {colasActivas.length === 0 ? (
        <p className="text-xs text-amber-800">Primero creá una cola en esta fila.</p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className="rounded bg-mtps-navy px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
          disabled={busy || !colaId}
          onClick={() => void guardarDisposicion()}
        >
          Guardar disposición
        </button>
        <button type="button" className="text-xs text-slate-600 underline" onClick={onCancel}>
          Cancelar
        </button>
      </div>
    </div>
  )
}
