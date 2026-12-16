import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { useLocation } from 'react-router-dom'
import { puedeCapturarPantallaCc, useAuth } from '@/core'
import { enviarCapturaPantalla } from '../api/enviarCaptura'
import {
  MENSAJE_CAPTURA_ENVIADA,
  armarCuerpoCaptura,
  estadoPanelCaptura,
  esCancelacionCaptura,
  mensajeErrorCaptura,
  tipoImagenBase64,
  type ModoCaptura,
} from '../lib/imagenCaptura'
import {
  capturarPantallaCompleta,
  capturarVistaApp,
  detenerPantallaCompartida,
  pantallaCompartidaActiva,
  pantallaCompartidaSoportada,
  suscribirPantallaCompartida,
} from '../lib/tomarCaptura'
import { esRutaCallCenter } from '../lib/rutaCallCenter'

type Trabajo = 'vista' | 'pantalla' | 'envio'

function esperarPintado(): Promise<void> {
  return new Promise((resolve) => {
    window.requestAnimationFrame(() => window.requestAnimationFrame(() => window.setTimeout(resolve, 60)))
  })
}

/**
 * En el header del personal autenticado (AppLayout / StaffAuthGate).
 * Un clic toma la pantalla completa (monitor, con lo que esté encima de SIAC).
 * El navegador pide permiso una vez por sesión de página; la vista de SIAC
 * (html2canvas) queda como respaldo si no se comparte la pantalla.
 */
export function BotonCapturaChat() {
  const auth = useAuth()
  const { pathname } = useLocation()
  const panelId = useId()
  const btnRef = useRef<HTMLButtonElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const enviandoRef = useRef(false)
  const [open, setOpen] = useState(false)
  const [oculto, setOculto] = useState(false)
  const [motivo, setMotivo] = useState('')
  const [imagen, setImagen] = useState('')
  const [modo, setModo] = useState<ModoCaptura>('vista')
  const [trabajo, setTrabajo] = useState<Trabajo | null>(null)
  const [error, setError] = useState('')
  const [aviso, setAviso] = useState('')
  const [nota, setNota] = useState('')
  const [compartiendo, setCompartiendo] = useState(() => pantallaCompartidaActiva())

  useEffect(() => suscribirPantallaCompartida(() => setCompartiendo(pantallaCompartidaActiva())), [])

  const puedePantalla = pantallaCompartidaSoportada()
  const ocupado = trabajo !== null
  const enviada = Boolean(aviso)
  const panel = estadoPanelCaptura({
    enviando: trabajo === 'envio',
    enviada,
    hayImagen: Boolean(imagen),
  })

  const cerrar = useCallback(() => {
    if (ocupado) return
    setOpen(false)
    setImagen('')
    setMotivo('')
    setError('')
    setAviso('')
    setNota('')
    setOculto(false)
  }, [ocupado])

  useEffect(() => {
    if (!open) return
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') cerrar()
    }
    function onPointer(e: MouseEvent) {
      const t = e.target
      if (!(t instanceof Node)) return
      if (panelRef.current?.contains(t) || btnRef.current?.contains(t)) return
      cerrar()
    }
    document.addEventListener('keydown', onKey)
    document.addEventListener('mousedown', onPointer)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('mousedown', onPointer)
    }
  }, [open, cerrar])

  useEffect(() => {
    if (!open || !panel.cerrarAutomaticoMs) return
    const timer = window.setTimeout(() => cerrar(), panel.cerrarAutomaticoMs)
    return () => window.clearTimeout(timer)
  }, [open, aviso, cerrar, panel.cerrarAutomaticoMs])

  /** Toma un cuadro de la pantalla compartida con el panel oculto. */
  async function tomarPantalla(): Promise<string> {
    flushSync(() => setOculto(true))
    // Si hay que pedir permiso, no se espera: getDisplayMedia necesita el gesto del clic.
    if (pantallaCompartidaActiva()) await esperarPintado()
    return capturarPantallaCompleta()
  }

  async function iniciar() {
    if (ocupado || open || !auth.user) return
    setError('')
    setAviso('')
    setNota('')
    setMotivo('')
    setImagen('')
    if (puedePantalla) {
      setTrabajo('pantalla')
      try {
        const b64 = await tomarPantalla()
        setImagen(b64)
        setModo('pantalla')
        setTrabajo(null)
        setOpen(true)
        return
      } catch (err) {
        // Sin permiso o cancelado: se usa la vista de la aplicación como respaldo.
        setNota(
          esCancelacionCaptura(err)
            ? 'No se compartió la pantalla; se tomó solo la vista de SIAC.'
            : 'No se pudo tomar la pantalla completa; se tomó solo la vista de SIAC.'
        )
      } finally {
        setOculto(false)
      }
    }
    setTrabajo('vista')
    try {
      const b64 = await capturarVistaApp()
      setImagen(b64)
      setModo('vista')
    } catch (err) {
      setError(mensajeErrorCaptura(err))
    } finally {
      setTrabajo(null)
      setOpen(true)
    }
  }

  async function capturar(siguiente: ModoCaptura) {
    if (ocupado || enviada || !auth.user) return
    setTrabajo(siguiente === 'pantalla' ? 'pantalla' : 'vista')
    setError('')
    setAviso('')
    // La vista usa data-html2canvas-ignore y no pide gesto. La pantalla completa
    // sí: ocultar el panel en el mismo clic, antes del cuadro de permiso.
    setNota('')
    try {
      const b64 = siguiente === 'pantalla' ? await tomarPantalla() : await capturarVistaApp()
      setImagen(b64)
      setModo(siguiente)
    } catch (err) {
      setError(mensajeErrorCaptura(err))
    } finally {
      setOculto(false)
      setTrabajo(null)
    }
  }

  async function enviar() {
    if (enviandoRef.current || ocupado || enviada || !imagen || !auth.user) return
    enviandoRef.current = true
    setTrabajo('envio')
    setError('')
    setAviso('')
    try {
      const idToken = await auth.user.getIdToken(false)
      const ficha = [auth.profile?.nombres, auth.profile?.apellidos].filter(Boolean).join(' ').trim()
      const cuerpo = armarCuerpoCaptura({
        idToken,
        imageBase64: imagen,
        motivo,
        nombre: ficha || auth.user.displayName || '',
        ruta: window.location.pathname,
        modo,
      })
      await enviarCapturaPantalla(cuerpo)
      setAviso(MENSAJE_CAPTURA_ENVIADA)
    } catch (err) {
      setError(mensajeErrorCaptura(err))
    } finally {
      enviandoRef.current = false
      setTrabajo(null)
    }
  }

  const puede =
    puedeCapturarPantallaCc(auth.profile?.roles) && esRutaCallCenter(pathname)
  if (!auth.isAuthenticated || !auth.user || !puede) return null

  return (
    <div className="relative flex shrink-0 items-center">
      <button
        ref={btnRef}
        type="button"
        onClick={() => void (open ? cerrar() : iniciar())}
        disabled={ocupado && !open}
        className={`inline-flex items-center gap-1.5 rounded px-2 py-1.5 text-xs text-white/90 transition hover:bg-white/15 disabled:opacity-60 ${
          open ? 'bg-white/15' : ''
        }`}
        aria-label="Enviar captura de la pantalla"
        aria-expanded={open}
        aria-controls={panelId}
        title="Enviar captura"
      >
        <svg
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 24 24"
          fill="currentColor"
          className="h-5 w-5"
          aria-hidden
        >
          <path d="M9.5 6.5 8.2 8H5.5A1.5 1.5 0 0 0 4 9.5v8A1.5 1.5 0 0 0 5.5 19h13a1.5 1.5 0 0 0 1.5-1.5v-8A1.5 1.5 0 0 0 18.5 8H15.8l-1.3-1.5h-5ZM12 16.25A3.25 3.25 0 1 1 12 9.75a3.25 3.25 0 0 1 0 6.5Z" />
        </svg>
        <span className="hidden sm:inline">{trabajo !== null && !open && trabajo !== 'envio' ? 'Capturando…' : 'Captura'}</span>
      </button>
      {compartiendo && !oculto ? (
        <button
          type="button"
          onClick={() => detenerPantallaCompartida()}
          data-captura-ignorar="true"
          data-html2canvas-ignore="true"
          className="ml-0.5 inline-flex items-center gap-1 rounded-full bg-white/15 px-1.5 py-0.5 text-[10px] text-white/90 hover:bg-white/25"
          title="La pantalla sigue compartida: cada captura es de un clic. Pulse para dejar de compartir."
          aria-label="Dejar de compartir la pantalla"
        >
          <span className="h-1.5 w-1.5 rounded-full bg-red-400" aria-hidden />
          <span className="hidden md:inline">Compartiendo</span>
          <span aria-hidden>×</span>
        </button>
      ) : null}
      {open ? (
        <div
          ref={panelRef}
          id={panelId}
          role="dialog"
          aria-label="Enviar captura"
          data-captura-ignorar="true"
          data-html2canvas-ignore="true"
          hidden={oculto}
          className="fixed right-3 top-16 z-50 w-[min(22rem,calc(100vw-1.5rem))] rounded-md border border-mtps-line bg-mtps-paper p-3 text-left text-mtps-ink shadow-lg"
        >
          <p className="font-display text-sm font-bold text-mtps-navy">Enviar captura</p>
          <p className="mt-1 text-xs leading-snug text-mtps-ink/80">
            El mensaje lleva su nombre, correo y la hora de El Salvador (-06:00).
          </p>
          <p className="mt-2 text-[11px] font-semibold uppercase tracking-wide text-mtps-ink/60">
            Vista previa
          </p>
          {trabajo === 'vista' || trabajo === 'pantalla' ? (
            <p className="mt-1 rounded border border-dashed border-mtps-line px-2 py-6 text-center text-xs text-mtps-ink/70">
              Preparando vista previa…
            </p>
          ) : imagen ? (
            <img
              src={`data:${tipoImagenBase64(imagen)};base64,${imagen}`}
              alt="Vista previa de la captura"
              className="mt-1 max-h-36 w-full rounded border border-mtps-line bg-white object-contain"
            />
          ) : (
            <p className="mt-1 rounded border border-dashed border-mtps-line px-2 py-4 text-center text-xs text-mtps-ink/70">
              No hay vista previa.
            </p>
          )}
          <label htmlFor={`${panelId}-motivo`} className="mt-3 block text-sm font-bold text-mtps-navy">
            Motivo de la captura
          </label>
          <textarea name="botoncapturachat-motivo"
            id={`${panelId}-motivo`}
            value={motivo}
            onChange={(e) => setMotivo(e.target.value)}
            maxLength={800}
            rows={3}
            disabled={ocupado}
            readOnly={panel.motivoSoloLectura}
            autoFocus
            placeholder="¿Por qué envías esta captura?"
            className="mt-1 w-full resize-y rounded-md border-2 border-mtps-navy/40 bg-white px-2.5 py-2 text-sm outline-none focus:border-mtps-navy"
          />
          <p className="mt-1 text-[11px] leading-snug text-mtps-ink/70">
            Opcional. Si lo escribe, se incluye en el mensaje de Chat.
          </p>
          {nota && !aviso ? (
            <p className="mt-2 text-[11px] leading-snug text-mtps-ink/70">{nota}</p>
          ) : null}
          {panel.mostrarRecaptura ? (
            <div className="mt-2 flex flex-wrap gap-2">
              {puedePantalla ? (
                <button
                  type="button"
                  onClick={() => void capturar('pantalla')}
                  disabled={ocupado}
                  className="text-[11px] font-semibold text-mtps-navy underline-offset-2 hover:underline disabled:opacity-60"
                  title="El navegador pedirá permiso para compartir la pantalla"
                >
                  {trabajo === 'pantalla' ? 'Capturando…' : 'Volver a capturar la pantalla'}
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => void capturar('vista')}
                disabled={ocupado}
                className="text-[11px] font-semibold text-mtps-navy underline-offset-2 hover:underline disabled:opacity-60"
              >
                {trabajo === 'vista' ? 'Capturando…' : 'Usar solo la vista de SIAC'}
              </button>
            </div>
          ) : null}
          {aviso ? (
            <p role="status" className="mt-3 text-xs font-medium text-mtps-success">
              {aviso}
            </p>
          ) : null}
          {panel.mostrarCerrar ? (
            <div className="mt-3 flex items-center justify-end">
              <button
                type="button"
                onClick={cerrar}
                className="rounded bg-mtps-navy px-3 py-1.5 text-xs font-semibold text-white hover:bg-mtps-navy-mid"
              >
                Cerrar
              </button>
            </div>
          ) : null}
          {panel.mostrarEnviar ? (
            <div className="mt-3 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={cerrar}
                disabled={ocupado}
                className="rounded border border-mtps-line px-3 py-1.5 text-xs font-semibold text-mtps-ink hover:bg-mtps-mist disabled:opacity-60"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => void enviar()}
                disabled={panel.enviarDeshabilitado}
                className="rounded bg-mtps-navy px-3 py-1.5 text-xs font-semibold text-white hover:bg-mtps-navy-mid disabled:opacity-60"
              >
                {trabajo === 'envio' ? 'Enviando…' : 'Enviar'}
              </button>
            </div>
          ) : null}
          {error ? (
            <p role="alert" className="mt-2 text-xs font-medium text-mtps-danger">
              {error}
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}
