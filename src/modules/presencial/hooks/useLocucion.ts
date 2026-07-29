/**
 * Aviso sonoro de la TV: ding + locución del turno llamado.
 *
 * Todo ocurre en el navegador (WebAudio + Web Speech API): sin archivos, sin red y sin costo
 * (doc 12 · doc 14 §11.2). Voz, velocidad y ding salen de `identity.medios.locucion`.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { dingPreset, duracionDingMs, type DingPresetId } from '../lib/dingPresets'

let contexto: AudioContext | null = null

/**
 * Un seno de WebAudio se percibe mucho más fuerte que la voz al mismo valor nominal, por eso el
 * ding va deliberadamente por debajo del deslizador: si sale parejo se come la locución.
 */
const GANANCIA_DING = 0.35

/**
 * `speechSynthesis` topa en `volume = 1` y no hay forma de amplificar más (su salida no se puede
 * enrutar por WebAudio). Para que la voz no se pierda bajo el video, el deslizador de la TV se
 * escala hacia arriba: llega al máximo digital cerca del 65 % y sigue siendo monótono, así que
 * bajarlo continúa surtiendo efecto.
 */
const BOOST_VOZ = 1.55

/** Volumen real que recibe la locución a partir del deslizador de la TV. */
export function volumenVoz(volumen: number): number {
  return Math.min(1, Math.max(0, volumen) * BOOST_VOZ)
}

function audioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null
  if (!contexto) {
    const Ctor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!Ctor) return null
    contexto = new Ctor()
  }
  return contexto
}

/** Reproduce un ding (también lo usa Mantenimiento → Medios para probar presets). */
export function sonarDing(volumen: number, dingId?: string): Promise<void> {
  const ctx = audioContext()
  if (!ctx) return Promise.resolve()
  if (ctx.state === 'suspended') void ctx.resume()
  const preset = dingPreset(dingId)
  const inicio = ctx.currentTime
  for (const { frecuencia, offset, duracion } of preset.notas) {
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = 'sine'
    osc.frequency.value = frecuencia
    gain.gain.setValueAtTime(0.0001, inicio + offset)
    gain.gain.linearRampToValueAtTime(
      Math.max(0.0001, volumen * GANANCIA_DING),
      inicio + offset + 0.02
    )
    gain.gain.exponentialRampToValueAtTime(0.0001, inicio + offset + duracion)
    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.start(inicio + offset)
    osc.stop(inicio + offset + duracion + 0.05)
  }
  return new Promise((resolve) => window.setTimeout(resolve, duracionDingMs(preset)))
}

function resolverVoz(vozUri?: string): SpeechSynthesisVoice | undefined {
  const voces = window.speechSynthesis?.getVoices() || []
  if (vozUri) {
    const exacta = voces.find((v) => v.voiceURI === vozUri)
    if (exacta) return exacta
  }
  const es = (prefijo: string) => voces.find((v) => v.lang.toLowerCase().startsWith(prefijo))
  return es('es-sv') || es('es-419') || es('es-mx') || es('es')
}

/**
 * `onFin` se invoca siempre, incluso si no hay síntesis disponible o el texto va vacío: quien
 * atenúa el video necesita la señal de cierre sí o sí para no quedarse con el audio bajo.
 */
export function hablar(
  texto: string,
  volumen: number,
  opts?: { vozUri?: string; velocidad?: number; onFin?: () => void }
): void {
  const synth = window.speechSynthesis
  if (!synth || !texto.trim()) {
    opts?.onFin?.()
    return
  }
  synth.cancel()
  const frase = new SpeechSynthesisUtterance(texto)
  frase.lang = 'es-SV'
  frase.volume = volumenVoz(volumen)
  frase.rate = Math.min(1.4, Math.max(0.6, opts?.velocidad ?? 0.95))
  const voz = resolverVoz(opts?.vozUri)
  if (voz) frase.voice = voz

  if (opts?.onFin) {
    const fin = opts.onFin
    let cerrado = false
    const cerrarUnaVez = () => {
      if (cerrado) return
      cerrado = true
      fin()
    }
    frase.onend = cerrarUnaVez
    frase.onerror = cerrarUnaVez
    // Chrome a veces no dispara `onend` si la pestaña pasa a segundo plano. Sin este respaldo
    // el video se quedaría atenuado para siempre.
    window.setTimeout(cerrarUnaVez, estimarDuracionMs(texto, frase.rate))
  }

  synth.speak(frase)
}

/** Cota superior de la locución, para el respaldo de `onend`. */
function estimarDuracionMs(texto: string, rate: number): number {
  const palabras = Math.max(1, texto.trim().split(/\s+/).length)
  const msPorPalabra = 700 / Math.max(0.6, rate)
  return Math.min(30_000, 2_000 + palabras * msPorPalabra)
}

/** Lista las voces del sistema (puede llegar vacía hasta el evento `voiceschanged`). */
export function listarVoces(): SpeechSynthesisVoice[] {
  return window.speechSynthesis?.getVoices() || []
}

export function codigoParaVoz(codigo: string): string {
  return codigo
    .replace(/-/g, ' ')
    .replace(/\b0+(\d)/g, '$1')
    .trim()
}

const VENTANA_ANUNCIO_MS = 20_000
const LLAMADOS_POR_TANDA = 3
const MS_ENTRE_LLAMADOS = 8_000
const MS_ENTRE_TANDAS = 20_000
const MAX_TANDAS = 2

/** Margen antes de devolverle el volumen al video, para que no pise la última palabra. */
const MS_LIBERAR_VIDEO = 700

export interface LocucionOpciones {
  clave?: string
  texto: string | null
  habilitado: boolean
  volumen: number
  confirmado?: boolean
  vozUri?: string
  velocidad?: number
  dingId?: DingPresetId | string
}

export interface LocucionHook {
  bloqueado: boolean
  desbloquear: () => void
  repetir: () => void
  /** `true` mientras suena el ding o la voz — la TV baja el volumen del video mientras dure. */
  anunciando: boolean
}

export function useLocucion({
  clave,
  texto,
  habilitado,
  volumen,
  confirmado = false,
  vozUri,
  velocidad = 0.95,
  dingId = 'clasico',
}: LocucionOpciones): LocucionHook {
  const [bloqueado, setBloqueado] = useState(true)
  const [anunciando, setAnunciando] = useState(false)
  const anunciado = useRef<string | null>(null)
  const temporizadores = useRef<number[]>([])
  const opciones = useRef({ texto, volumen, habilitado, bloqueado, vozUri, velocidad, dingId })
  opciones.current = { texto, volumen, habilitado, bloqueado, vozUri, velocidad, dingId }
  const ultimoTexto = useRef<string | null>(null)
  /** Locuciones en curso: con varias tandas encimadas el video no debe subir a medias. */
  const enCurso = useRef(0)
  const liberacion = useRef<number | null>(null)

  const abrirAnuncio = useCallback(() => {
    if (liberacion.current) {
      window.clearTimeout(liberacion.current)
      liberacion.current = null
    }
    enCurso.current += 1
    setAnunciando(true)
  }, [])

  const cerrarAnuncio = useCallback(() => {
    enCurso.current = Math.max(0, enCurso.current - 1)
    if (enCurso.current > 0) return
    if (liberacion.current) window.clearTimeout(liberacion.current)
    liberacion.current = window.setTimeout(() => {
      liberacion.current = null
      setAnunciando(false)
    }, MS_LIBERAR_VIDEO)
  }, [])

  useEffect(
    () => () => {
      if (liberacion.current) window.clearTimeout(liberacion.current)
    },
    []
  )

  const cancelarPendientes = useCallback(() => {
    temporizadores.current.forEach((id) => window.clearTimeout(id))
    temporizadores.current = []
  }, [])

  const desbloquear = useCallback(() => {
    const ctx = audioContext()
    void ctx?.resume()
    const synth = window.speechSynthesis
    if (synth) {
      synth.cancel()
      synth.speak(new SpeechSynthesisUtterance(' '))
    }
    setBloqueado(false)
  }, [])

  useEffect(() => {
    const ctx = audioContext()
    if (ctx?.state === 'running') {
      setBloqueado(false)
      return
    }
    const alInteractuar = () => desbloquear()
    window.addEventListener('pointerdown', alInteractuar, { once: true })
    window.addEventListener('keydown', alInteractuar, { once: true })
    return () => {
      window.removeEventListener('pointerdown', alInteractuar)
      window.removeEventListener('keydown', alInteractuar)
    }
  }, [desbloquear])

  useEffect(() => {
    ultimoTexto.current = texto
  }, [texto])

  useEffect(() => {
    if (!clave || clave === anunciado.current) return
    const primerValor = anunciado.current === null
    anunciado.current = clave
    if (primerValor) {
      const momento = Date.parse(clave)
      if (!Number.isNaN(momento) && Date.now() - momento > VENTANA_ANUNCIO_MS) return
    }
    cancelarPendientes()
    for (let tanda = 0; tanda < MAX_TANDAS; tanda++) {
      for (let n = 0; n < LLAMADOS_POR_TANDA; n++) {
        const retraso =
          tanda * (LLAMADOS_POR_TANDA * MS_ENTRE_LLAMADOS + MS_ENTRE_TANDAS) + n * MS_ENTRE_LLAMADOS
        temporizadores.current.push(
          window.setTimeout(() => {
            const actual = opciones.current
            if (!actual.habilitado || actual.bloqueado || !actual.texto) return
            abrirAnuncio()
            void sonarDing(actual.volumen, actual.dingId).then(() =>
              hablar(actual.texto || '', actual.volumen, {
                vozUri: actual.vozUri,
                velocidad: actual.velocidad,
                onFin: cerrarAnuncio,
              })
            )
          }, retraso)
        )
      }
    }
  }, [clave, cancelarPendientes, abrirAnuncio, cerrarAnuncio])

  useEffect(() => {
    if (confirmado || !clave) cancelarPendientes()
  }, [confirmado, clave, cancelarPendientes])

  useEffect(() => cancelarPendientes, [cancelarPendientes])

  const repetir = useCallback(() => {
    if (!ultimoTexto.current) return
    abrirAnuncio()
    void sonarDing(volumen, dingId).then(() =>
      hablar(ultimoTexto.current || '', volumen, {
        vozUri,
        velocidad,
        onFin: cerrarAnuncio,
      })
    )
  }, [volumen, dingId, vozUri, velocidad, abrirAnuncio, cerrarAnuncio])

  return { bloqueado, desbloquear, repetir, anunciando }
}
