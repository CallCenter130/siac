import { useCallback, useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useIdentity, useUiCopy, DEVICE_GATE_ENABLED } from '@/core'
import type { ColaState, ColaStateLlamado } from '@/types/turnos'
import { MaintenanceGate, MtpsLogo } from '@/modules/shared-ui'
import { GeoSedeBloqueo } from '../components/GeoSedeBloqueo'
import { useColasState } from '../hooks/useColaState'
import { useVerificacionGeoSede } from '../hooks/useVerificacionGeoSede'
import { useDeviceGate } from '../hooks/useDeviceGate'
import { useSedesActivas, useSeleccionRecordada, useZonasSede } from '../hooks/useCatalogoPresencial'
import {
  codigoParaVoz,
  normalizarCalibracion,
  useLocucion,
  type AnuncioLocucion,
} from '../hooks/useLocucion'
import { TvBrandedPlayer } from '../components/TvBrandedPlayer'
import { listaVideosTvDesdeMedios } from '@/modules/mantenimiento/lib/youtube'
import { colaIdsParaTv, destinoLlamado, esTvRecepcion } from '@/modules/mantenimiento/lib/tvAnuncio'

/** Cuántos turnos caben en cada lista sin encoger la tipografía de sala. */
const MAX_ANUNCIADOS = 4
const MAX_EN_ESPERA = 10
const MAX_ATENDIDOS = 12

/** Segundos que el turno recién llamado se muestra resaltado. */
const SEGUNDOS_RESALTADO = 12

type LlamadoZona = ColaStateLlamado & { colaId: string }

function useRelojZona() {
  const [ahora, setAhora] = useState(() => new Date())
  useEffect(() => {
    const id = window.setInterval(() => setAhora(new Date()), 1000)
    return () => window.clearInterval(id)
  }, [])
  return {
    hora: ahora.toLocaleTimeString('es-SV', { hour: '2-digit', minute: '2-digit' }),
    fecha: ahora.toLocaleDateString('es-SV', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }),
  }
}

/** Une las colas de la zona en las listas que ve el ciudadano (doc 23 §9.4). */
function agregarZona(estados: ColaState[]) {
  const anunciados: LlamadoZona[] = estados
    .filter((e) => e.llamando)
    .map((e) => ({ ...(e.llamando as ColaStateLlamado), colaId: e.colaId }))
    .sort((a, b) => b.ts.localeCompare(a.ts))

  const espera = estados
    .flatMap((e) => e.espera.map((t) => ({ ...t, colaId: e.colaId })))
    .sort((a, b) => Number(b.prioridad) - Number(a.prioridad))

  const atendidos = estados
    .flatMap((e) => e.atendidosRecientes.map((t) => ({ ...t, colaId: e.colaId })))
    .sort((a, b) => b.ts.localeCompare(a.ts))

  return {
    llamandoAhora: anunciados[0] || null,
    anunciados,
    espera,
    atendidos,
    ticker: estados.find((e) => e.mensajeTicker)?.mensajeTicker,
  }
}

export function TvPage() {
  const gate = useDeviceGate('TV')
  const { identity } = useIdentity()
  const { t } = useUiCopy()
  const [params] = useSearchParams()
  const { hora, fecha } = useRelojZona()

  const device = gate.status === 'open' ? gate.device : null
  const sedeParam = params.get('sede') || ''
  const zonaParam = params.get('zona') || ''
  const alcanceParam = params.get('alcance') || ''
  const [sedeManual, setSedeManual] = useSeleccionRecordada('tv.sede', sedeParam)
  const [zonaManual, setZonaManual] = useSeleccionRecordada(
    'tv.zona',
    alcanceParam === 'recepcion' ? '__RECEPCION__' : zonaParam
  )
  const sedeId = device?.sedeId || (!DEVICE_GATE_ENABLED ? sedeManual : '')

  const { sedes } = useSedesActivas()
  const geo = useVerificacionGeoSede(device?.sedeId, sedes, {
    enabled: Boolean(device?.sedeId),
    modulo: 'TV',
    deviceCode: device?.deviceCode,
  })
  const { zonas, colas } = useZonasSede(sedeId)

  const modoRecepcion =
    esTvRecepcion(device) ||
    (!device && (alcanceParam === 'recepcion' || zonaManual === '__RECEPCION__'))

  // Web sin device: deep link ?alcance=recepcion o auto-zona si solo hay una.
  useEffect(() => {
    if (device || !sedeId) return
    if (alcanceParam === 'recepcion' && zonaManual !== '__RECEPCION__') {
      setZonaManual('__RECEPCION__')
      return
    }
    if (zonaParam && zonaManual !== zonaParam) {
      setZonaManual(zonaParam)
      return
    }
    if (!zonaManual && zonas.length === 1 && zonas[0].clave) {
      setZonaManual(zonas[0].clave)
    }
  }, [
    device,
    sedeId,
    alcanceParam,
    zonaParam,
    zonaManual,
    zonas,
    setZonaManual,
  ])

  // Mantener URL compartible al elegir sede/zona manualmente (solo web sin device).
  useEffect(() => {
    if (device || !sedeId) return
    const next = new URLSearchParams(params)
    let changed = false
    if (next.get('sede') !== sedeId) {
      next.set('sede', sedeId)
      changed = true
    }
    if (modoRecepcion) {
      if (next.get('alcance') !== 'recepcion') {
        next.set('alcance', 'recepcion')
        changed = true
      }
      if (next.has('zona')) {
        next.delete('zona')
        changed = true
      }
    } else if (zonaManual && zonaManual !== '__RECEPCION__') {
      if (next.get('zona') !== zonaManual) {
        next.set('zona', zonaManual)
        changed = true
      }
      if (next.has('alcance')) {
        next.delete('alcance')
        changed = true
      }
    }
    if (changed) {
      window.history.replaceState(null, '', `${window.location.pathname}?${next.toString()}`)
    }
  }, [device, sedeId, zonaManual, modoRecepcion, params])

  // Con dispositivo de zona la clave sale de edificio/nivel; recepción no usa zona.
  const zonaClave = modoRecepcion
    ? null
    : device?.edificio || device?.nivel
      ? `${device.edificio || ''}|${device.nivel || ''}`
      : zonaManual && zonaManual !== '__RECEPCION__'
        ? zonaManual
        : ''
  const zona =
    modoRecepcion
      ? null
      : zonas.find((z) => z.clave === zonaClave) ||
        (!device && zonas.length === 1 ? zonas[0] : null)
  const colaIdsTv = useMemo(
    () => colaIdsParaTv(colas, device, zona ? zona.clave : null, { recepcion: modoRecepcion }),
    [colas, device, zona, modoRecepcion]
  )
  const colasById = useMemo(() => Object.fromEntries(colas.map((c) => [c.colaId, c])), [colas])
  const configurada = Boolean(sedeId && colaIdsTv.length)

  const { estados, error } = useColasState(sedeId, colaIdsTv)
  const { llamandoAhora, anunciados, espera, atendidos, ticker } = useMemo(
    () => agregarZona(estados),
    [estados]
  )

  const [resaltado, setResaltado] = useState(false)
  const llamandoTs = llamandoAhora?.ts || ''
  useEffect(() => {
    if (!llamandoTs) return
    setResaltado(true)
    const id = window.setTimeout(() => setResaltado(false), SEGUNDOS_RESALTADO * 1000)
    return () => window.clearTimeout(id)
  }, [llamandoTs])

  const [silencio, setSilencio] = useSeleccionRecordada('tv.silencio')
  const [volumenGuardado, setVolumenGuardado] = useSeleccionRecordada('tv.volumen', '')
  const volumen = volumenGuardado ? Number(volumenGuardado) : 0.8
  const conAudio = silencio !== '1'

  const [videoSilencio, setVideoSilencio] = useSeleccionRecordada('tv.video.silencio', '1')
  const [videoVolumenGuardado, setVideoVolumenGuardado] = useSeleccionRecordada('tv.video.volumen', '')
  const videoVolumen = videoVolumenGuardado ? Number(videoVolumenGuardado) : 0.4
  const videoConAudio = videoSilencio !== '1'
  const [ccGuardado, setCcGuardado] = useSeleccionRecordada('tv.video.cc', '0')
  const subtitulos = ccGuardado === '1'

  const locCfg = identity.medios?.locucion
  /** Calibración del atenuado: Mantenimiento → Identidad → Medios (doc 02 · Locución). */
  const calibracion = useMemo(() => normalizarCalibracion(locCfg), [locCfg])

  const destinoActual = useMemo(
    () =>
      llamandoAhora
        ? destinoLlamado(llamandoAhora, colasById[llamandoAhora.colaId])
        : '',
    [llamandoAhora, colasById]
  )

  // El texto vive en `uiCopy` (doc 14 §11.2): se ajusta desde Mantenimiento sin tocar código.
  // Recepción incluye {destino} (edificio · nivel) para orientar a quien está perdido en el hall.
  const textoLocucion = useCallback(
    (llamado: LlamadoZona) => {
      const destino = destinoLlamado(llamado, colasById[llamado.colaId])
      const conDestino = Boolean(destino)
      let plantilla: string
      if (modoRecepcion && conDestino && llamado.puestoEtiqueta) {
        plantilla = t(
          'tv.locucionRecepcion',
          'Turno {codigo}. Diríjase a {destino}, {puesto}.'
        )
      } else if (modoRecepcion && conDestino) {
        plantilla = t(
          'tv.locucionRecepcionSinPuesto',
          'Turno {codigo}. Diríjase a {destino} y espere su llamado.'
        )
      } else if (!modoRecepcion && conDestino && llamado.puestoEtiqueta) {
        plantilla = t(
          'tv.locucionZonaConDestino',
          'Turno {codigo}. {destino}. Favor pasar a {puesto}.'
        )
      } else if (!modoRecepcion && conDestino) {
        plantilla = t(
          'tv.locucionZonaConDestinoSinPuesto',
          'Turno {codigo}. {destino}. Favor acercarse.'
        )
      } else if (llamado.puestoEtiqueta) {
        plantilla = t('tv.locucion', 'Turno {codigo}, favor pasar a {puesto}')
      } else {
        plantilla = t('tv.locucionSinPuesto', 'Turno {codigo}, favor acercarse')
      }
      return plantilla
        .replace(/\{codigo\}/g, codigoParaVoz(llamado.codigo))
        .replace(/\{puesto\}/g, llamado.puestoEtiqueta || '')
        .replace(/\{destino\}/g, destino)
    },
    [t, modoRecepcion, colasById]
  )

  /**
   * Todos los llamados vivos de la zona, del más antiguo al más reciente: si dos ventanillas
   * llaman casi a la vez, la locución los encola en lugar de que el segundo tape al primero.
   */
  const anuncios = useMemo<AnuncioLocucion[]>(
    () =>
      anunciados
        .map((llamado) => ({
          clave: `${llamado.colaId}|${llamado.ts}`,
          texto: textoLocucion(llamado),
          ts: llamado.ts,
          confirmado: Boolean(llamado.atendiendo),
        }))
        .reverse(),
    [anunciados, textoLocucion]
  )

  const locucion = useLocucion({
    anuncios,
    habilitado: conAudio,
    volumen,
    vozUri: locCfg?.vozUri,
    velocidad: locCfg?.velocidad ?? 0.95,
    dingId: locCfg?.dingId || 'clasico',
    boostVoz: calibracion.boostVoz,
    gananciaDing: calibracion.gananciaDing,
    liberarVideoMs: calibracion.liberarVideoMs,
  })

  // Ducking: mientras suena el anuncio el video baja a un fondo audible pero no competitivo.
  const videoVolumenEfectivo = locucion.anunciando
    ? videoVolumen * calibracion.atenuacionVideo
    : videoVolumen

  const sedeNombre = sedes.find((s) => s.sedeId === sedeId)?.nombre || ''
  const youtubeIds = listaVideosTvDesdeMedios(identity.medios)
  const hasTvMedia = youtubeIds.length > 0
  const ministerio = t('app.ministerio', 'Ministerio de Trabajo y Previsión Social')
  const etiquetaPantalla =
    device?.etiqueta ||
    (sedeNombre
      ? modoRecepcion
        ? `TV · ${sedeNombre} · Recepción`
        : `TV · ${sedeNombre}${zona ? ` · ${zona.label}` : ''}`
      : 'TV')

  if (gate.status === 'loading') {
    return <p className="p-6 text-sm text-slate-500">Validando dispositivo…</p>
  }
  if (gate.status === 'denied') {
    return (
      <div className="m-6 rounded border border-red-200 bg-red-50 p-4 text-sm text-red-900">
        <p className="font-medium">TV — acceso denegado</p>
        <p className="mt-1">{gate.reason}</p>
        {DEVICE_GATE_ENABLED ? (
          <p className="mt-2 text-xs text-red-800">
            El parámetro <code>?sede=</code> no sustituye al código de dispositivo. Use el link{' '}
            <code>?d=CODIGO</code> copiado desde Mantenimiento → Dispositivos.
          </p>
        ) : null}
      </div>
    )
  }

  if (device && (geo.status === 'loading' || geo.bloqueado)) {
    return <GeoSedeBloqueo geo={geo} titulo="TV" />
  }

  return (
    <MaintenanceGate>
      <div className="flex min-h-screen flex-col bg-mtps-navy text-white">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-white/15 px-8 py-3">
          <div className="flex min-w-0 items-center gap-4">
            <MtpsLogo className="h-12" variant="dark" />
            <div className="min-w-0">
              <p className="truncate font-display text-base font-bold leading-tight text-white sm:text-lg">
                {identity.nombreOficial || 'Sistema Integral de Atención al Ciudadano'}
              </p>
              <p className="truncate text-sm text-white/70">
                {etiquetaPantalla} — {ministerio}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-5">
            <div className="text-right">
              <p className="font-display text-lg font-bold uppercase leading-none tracking-wide tabular-nums sm:text-xl">
                {hora}
              </p>
              <p className="text-xs capitalize text-white/70 sm:text-sm">{fecha}</p>
            </div>

            <div className="flex flex-col gap-1 text-[11px] text-white/60">
              <div className="flex items-center gap-1.5">
                <span className="w-14 shrink-0">Locución</span>
                <button
                  type="button"
                  className="rounded border border-white/25 px-1.5 py-0.5 hover:bg-white/10"
                  onClick={() => setSilencio(conAudio ? '1' : '0')}
                >
                  {conAudio ? 'On' : 'Off'}
                </button>
                <input id="tvpage-100" name="tvpage-100"
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  className="w-16 accent-mtps-accent"
                  value={Math.round(volumen * 100)}
                  onChange={(e) => setVolumenGuardado(String(Number(e.target.value) / 100))}
                  disabled={!conAudio}
                  aria-label="Volumen locución"
                />
                <button
                  type="button"
                  className="rounded border border-white/25 px-1.5 py-0.5 hover:bg-white/10 disabled:opacity-40"
                  onClick={locucion.repetir}
                  disabled={!conAudio || !llamandoAhora}
                >
                  Probar
                </button>
                {locucion.enCola > 0 ? (
                  <span title="Llamados esperando para sonar">+{locucion.enCola}</span>
                ) : null}
              </div>
              <div className="flex items-center gap-1.5">
                {/* Solo silencia/activa el audio del video: no lo enciende ni lo apaga. */}
                <span className="w-14 shrink-0" title="Audio del video institucional">
                  Audio video
                </span>
                <button
                  type="button"
                  className="rounded border border-white/25 px-1.5 py-0.5 hover:bg-white/10"
                  onClick={() => setVideoSilencio(videoConAudio ? '1' : '0')}
                  title="Silencia o activa el audio del video (el video reproduce siempre)"
                >
                  {videoConAudio ? 'On' : 'Off'}
                </button>
                <input id="tvpage-100-2" name="tvpage-100-2"
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  className="w-16 accent-mtps-accent"
                  value={Math.round(videoVolumen * 100)}
                  onChange={(e) => setVideoVolumenGuardado(String(Number(e.target.value) / 100))}
                  disabled={!videoConAudio}
                  aria-label="Volumen video"
                />
                <button
                  type="button"
                  className={`rounded border px-1.5 py-0.5 hover:bg-white/10 ${
                    subtitulos
                      ? 'border-mtps-accent bg-mtps-accent/20 text-mtps-accent'
                      : 'border-white/25'
                  }`}
                  onClick={() => setCcGuardado(subtitulos ? '0' : '1')}
                  title="Subtítulos cerrados del video (CC)"
                  aria-pressed={subtitulos}
                >
                  CC {subtitulos ? 'On' : 'Off'}
                </button>
              </div>
            </div>
          </div>
        </header>

        {conAudio && locucion.bloqueado ? (
          <button
            type="button"
            onClick={locucion.desbloquear}
            className="w-full bg-mtps-accent/90 px-8 py-2 text-center text-sm font-semibold text-mtps-navy"
          >
            {t('tv.audioBloqueado', 'Toca la pantalla para activar el aviso de voz')}
          </button>
        ) : null}

        {!configurada ? (
          <main className="flex flex-1 items-center justify-center p-8">
            <div className="w-full max-w-2xl rounded-lg border border-white/20 bg-white/5 p-6">
              <h1 className="font-display text-2xl font-bold">Configura esta pantalla</h1>
              {device ? (
                <p className="mt-2 text-sm text-amber-200">
                  {modoRecepcion ? (
                    <>
                      Dispositivo <code className="text-white">{device.deviceCode}</code> en modo
                      recepción, pero la sede no tiene colas activas.
                    </>
                  ) : (
                    <>
                      Dispositivo <code className="text-white">{device.deviceCode}</code> vinculado, pero
                      no hay colas para anunciar. Revisá edificio/nivel de la TV y de las colas, o
                      el vínculo en Organización → Colas.
                    </>
                  )}
                </p>
              ) : !DEVICE_GATE_ENABLED ? (
                <>
                  <p className="mt-1 text-sm text-white/70">
                    Modo desarrollo (gate off): elegí sede y alcance{' '}
                    <strong>Recepción</strong> o una <strong>zona</strong>. En producción usá el link{' '}
                    <code>?d=CODIGO</code> desde Dispositivos.
                  </p>
                  <div className="mt-4 flex flex-wrap items-end gap-4">
                    <label className="text-sm">
                      <span className="mb-1 block text-xs font-medium text-white/70">Sede</span>
                      <select id="tvpage-sedemanual" name="tvpage-sedemanual"
                        className="rounded border border-white/25 bg-white/10 px-2 py-1.5 text-sm text-white"
                        value={sedeManual}
                        onChange={(e) => {
                          setSedeManual(e.target.value)
                          setZonaManual('')
                        }}
                      >
                        <option value="" className="text-slate-900">
                          Selecciona una sede
                        </option>
                        {sedes.map((s) => (
                          <option key={s.sedeId} value={s.sedeId} className="text-slate-900">
                            {s.nombre}
                          </option>
                        ))}
                      </select>
                    </label>

                    <label className="text-sm">
                      <span className="mb-1 block text-xs font-medium text-white/70">
                        Alcance
                      </span>
                      <select id="tvpage-zonamanual" name="tvpage-zonamanual"
                        className="rounded border border-white/25 bg-white/10 px-2 py-1.5 text-sm text-white"
                        value={zonaManual}
                        onChange={(e) => setZonaManual(e.target.value)}
                        disabled={!sedeId}
                      >
                        <option value="" className="text-slate-900">
                          Selecciona…
                        </option>
                        <option value="__RECEPCION__" className="text-slate-900">
                          Recepción (toda la sede)
                        </option>
                        {zonas.map((z) => (
                          <option key={z.clave} value={z.clave} className="text-slate-900">
                            {z.label} ({z.colaIds.length} cola{z.colaIds.length === 1 ? '' : 's'})
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                </>
              ) : null}
            </div>
          </main>
        ) : (
          <main className="flex flex-1 flex-col gap-4 p-6">
            {/* Llamando ahora — placa blanca para resaltar el anuncio sobre el fondo navy. */}
            <section
              className={`flex flex-wrap items-center justify-between gap-6 rounded-xl border-2 px-8 py-5 transition-shadow ${
                resaltado && !llamandoAhora?.atendiendo
                  ? 'border-mtps-accent bg-white shadow-[0_0_0_4px_rgba(201,168,146,0.35)]'
                  : 'border-white bg-white'
              }`}
            >
              <p className="text-2xl font-medium uppercase tracking-[0.3em] text-mtps-navy/70">
                {t('tv.llamandoAhora', 'Llamando ahora')}
              </p>
              {llamandoAhora ? (
                <div className="flex flex-wrap items-baseline gap-6 sm:gap-8">
                  <span className="font-display text-8xl font-bold leading-none text-mtps-navy">
                    {llamandoAhora.codigo}
                  </span>
                  <div className="flex flex-col gap-1">
                    {destinoActual ? (
                      <span className="text-2xl font-semibold text-mtps-navy/80">
                        {destinoActual}
                      </span>
                    ) : null}
                    {llamandoAhora.puestoEtiqueta ? (
                      <span className="text-5xl font-semibold text-mtps-accent">
                        {llamandoAhora.puestoEtiqueta}
                      </span>
                    ) : null}
                  </div>
                </div>
              ) : (
                <span className="text-4xl text-mtps-navy/35">
                  {t('tv.sinLlamados', 'Sin turnos en anuncio')}
                </span>
              )}
            </section>

            <div className="grid flex-1 grid-cols-1 gap-4 lg:grid-cols-3">
              <section className="overflow-hidden rounded-xl border border-white/20 bg-black/30 lg:col-span-2">
                {hasTvMedia ? (
                  <TvBrandedPlayer
                    videoIds={youtubeIds}
                    volumen={videoVolumenEfectivo}
                    silenciado={!videoConAudio}
                    subtitulos={subtitulos}
                    cropTopPx={identity.medios?.cropTopPx ?? 55}
                    cropBottomPx={identity.medios?.cropBottomPx ?? 58}
                    bottomMessage={
                      identity.medios?.tvMensajeRail?.trim() ||
                      t('tv.mensajeRail', 'Ministerio de Trabajo y Previsión Social')
                    }
                    className="h-full min-h-[18rem]"
                  />
                ) : (
                  <div className="flex h-full min-h-[18rem] flex-col items-center justify-center p-8 text-center">
                    <p className="text-lg text-white/50">Espacio para contenido institucional</p>
                    <p className="mt-1 text-sm text-white/35">
                      Configúralo en Mantenimiento → Identidad → Medios (lista local de videoIds).
                    </p>
                  </div>
                )}
              </section>

              <aside className="flex flex-col gap-4">
                <section className="rounded-xl border border-white/20 bg-white/5 p-5">
                  <p className="text-xs font-medium uppercase tracking-[0.2em] text-white/60">
                    {t('tv.anunciados', 'Turnos anunciados')}
                  </p>
                  <ul className="mt-2 space-y-1">
                    {anunciados.slice(0, MAX_ANUNCIADOS).map((a) => (
                      <li key={a.turnoId} className="flex items-baseline justify-between gap-3">
                        <span className="font-display text-3xl font-bold">{a.codigo}</span>
                        <span className="text-right text-lg text-mtps-accent">
                          {destinoLlamado(a, colasById[a.colaId])
                            ? `${destinoLlamado(a, colasById[a.colaId])} · `
                            : ''}
                          {a.puestoEtiqueta || '—'}
                        </span>
                      </li>
                    ))}
                    {!anunciados.length ? <li className="text-white/40">—</li> : null}
                  </ul>
                </section>

                <section className="flex-1 rounded-xl border border-white/20 bg-white/5 p-5">
                  <p className="text-xs font-medium uppercase tracking-[0.2em] text-white/60">
                    {t('tv.enEspera', 'Turnos en espera')}
                    {espera.length ? ` (${espera.length})` : ''}
                  </p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {espera.slice(0, MAX_EN_ESPERA).map((e) => (
                      <span
                        key={e.turnoId}
                        className={`rounded px-2.5 py-1 font-display text-2xl font-bold ${
                          e.prioridad ? 'bg-mtps-accent/20 text-mtps-accent' : 'text-white/90'
                        } ${e.grupoId ? 'ring-1 ring-sky-300/60' : ''}`}
                        title={e.grupoId ? `Grupo ${e.grupoId}` : undefined}
                      >
                        {e.codigo}
                        {e.grupoId ? (
                          <span className="ml-1 align-middle text-[10px] font-semibold text-sky-200">
                            G
                          </span>
                        ) : null}
                      </span>
                    ))}
                    {!espera.length ? (
                      <span className="text-white/40">
                        {t('tv.filaVacia', 'No hay turnos en espera')}
                      </span>
                    ) : null}
                  </div>
                </section>

                <section className="rounded-xl border border-white/20 bg-white/5 p-5">
                  <p className="text-xs font-medium uppercase tracking-[0.2em] text-white/60">
                    {t('tv.atendidos', 'Turnos atendidos')}
                  </p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {atendidos.slice(0, MAX_ATENDIDOS).map((a) => (
                      <span
                        key={`${a.turnoId}-${a.ts}`}
                        className="rounded bg-white/10 px-2 py-0.5 font-display text-lg font-semibold text-white/60"
                      >
                        {a.codigo}
                      </span>
                    ))}
                    {!atendidos.length ? <span className="text-white/40">—</span> : null}
                  </div>
                </section>
              </aside>
            </div>
            {error ? <p className="text-sm text-red-300">{error}</p> : null}
          </main>
        )}

        <footer className="border-t border-white/15 px-8 py-2.5 text-center text-sm text-white/60">
          {ticker || t('app.ministerio', 'Ministerio de Trabajo y Previsión Social')}
        </footer>
      </div>
    </MaintenanceGate>
  )
}
