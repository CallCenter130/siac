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
 * Calibración del atenuado automático del video durante el anuncio.
 * Editable en Mantenimiento → Identidad → Medios (`identity.medios.locucion`); estos valores
 * son solo el punto de partida cuando el documento no trae nada.
 */
export type CalibracionLocucion = {
  /** Bajada: fracción de volumen que conserva el video mientras habla la locución. */
  atenuacionVideo: number
  /** Subida: margen antes de devolverle el volumen al video. */
  liberarVideoMs: number
  /** Refuerzo de la voz sobre el deslizador de la TV. */
  boostVoz: number
  /** Nivel del ding respecto al deslizador. */
  gananciaDing: number
}

export const CALIBRACION_DEFAULT: CalibracionLocucion = {
  atenuacionVideo: 0.05,
  liberarVideoMs: 700,
  boostVoz: 1.55,
  gananciaDing: 0.35,
}

/** Rangos aceptados; el panel de Medios usa los mismos límites que la TV. */
export const CALIBRACION_LIMITES: Record<keyof CalibracionLocucion, { min: number; max: number }> = {
  atenuacionVideo: { min: 0, max: 1 },
  liberarVideoMs: { min: 0, max: 5_000 },
  boostVoz: { min: 1, max: 3 },
  gananciaDing: { min: 0, max: 1 },
}

function acotar(valor: unknown, clave: keyof CalibracionLocucion): number {
  const { min, max } = CALIBRACION_LIMITES[clave]
  if (typeof valor !== 'number' || !Number.isFinite(valor)) return CALIBRACION_DEFAULT[clave]
  return Math.min(max, Math.max(min, valor))
}

/** Valores seguros a partir de lo publicado en Identidad (puede venir parcial o corrupto). */
export function normalizarCalibracion(
  cfg?: Partial<CalibracionLocucion> | null
): CalibracionLocucion {
  return {
    atenuacionVideo: acotar(cfg?.atenuacionVideo, 'atenuacionVideo'),
    liberarVideoMs: acotar(cfg?.liberarVideoMs, 'liberarVideoMs'),
    boostVoz: acotar(cfg?.boostVoz, 'boostVoz'),
    gananciaDing: acotar(cfg?.gananciaDing, 'gananciaDing'),
  }
}

/**
 * Volumen real que recibe la locución a partir del deslizador de la TV.
 *
 * `speechSynthesis` topa en `volume = 1` y su salida no se puede enrutar por WebAudio para
 * amplificarla, así que el boost solo adelanta el techo: sigue siendo monótono y bajar el
 * deslizador continúa surtiendo efecto.
 */
export function volumenVoz(volumen: number, boostVoz?: number): number {
  return Math.min(1, Math.max(0, volumen) * acotar(boostVoz, 'boostVoz'))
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

/**
 * Reproduce un ding (también lo usa Mantenimiento → Medios para probar presets).
 *
 * Un seno de WebAudio se percibe mucho más fuerte que la voz al mismo valor nominal, por eso el
 * ding va por debajo del deslizador: si sale parejo se come la locución.
 */
export function sonarDing(volumen: number, dingId?: string, gananciaDing?: number): Promise<void> {
  const ctx = audioContext()
  if (!ctx) return Promise.resolve()
  if (ctx.state === 'suspended') void ctx.resume()
  const preset = dingPreset(dingId)
  const ganancia = acotar(gananciaDing, 'gananciaDing')
  const inicio = ctx.currentTime
  for (const { frecuencia, offset, duracion } of preset.notas) {
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = 'sine'
    osc.frequency.value = frecuencia
    gain.gain.setValueAtTime(0.0001, inicio + offset)
    gain.gain.linearRampToValueAtTime(
      Math.max(0.0001, volumen * ganancia),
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

function resolverVoz(
  voces: SpeechSynthesisVoice[],
  vozUri?: string
): SpeechSynthesisVoice | undefined {
  if (vozUri) {
    const exacta = voces.find((v) => v.voiceURI === vozUri)
    if (exacta) return exacta
  }
  const es = (prefijo: string) => voces.find((v) => v.lang.toLowerCase().startsWith(prefijo))
  return es('es-sv') || es('es-419') || es('es-mx') || es('es')
}

/**
 * En el primer `speak` Chrome a menudo aún no tiene voces: dispara `voiceschanged` a mitad
 * de la frase y la corta tras “Turno B…”. Esperamos la lista (o un tope) antes de hablar.
 */
function asegurarVoces(): Promise<SpeechSynthesisVoice[]> {
  const synth = window.speechSynthesis
  if (!synth) return Promise.resolve([])
  const ya = synth.getVoices()
  if (ya.length) return Promise.resolve(ya)
  return new Promise((resolve) => {
    let cerrado = false
    const fin = () => {
      if (cerrado) return
      cerrado = true
      synth.removeEventListener('voiceschanged', fin)
      window.clearTimeout(timo)
      resolve(synth.getVoices())
    }
    const timo = window.setTimeout(fin, 1_000)
    synth.addEventListener('voiceschanged', fin)
    // Algunos Chromium no disparan el evento hasta otro getVoices().
    void synth.getVoices()
  })
}

/** Evita que un `cancel` + `speak` en el mismo tick de Chrome corte tras la 1.ª palabra. */
let pendienteHablar: number | null = null
let generacionHablar = 0
let keepAliveHablar: number | null = null

function detenerKeepAlive() {
  if (keepAliveHablar != null) {
    window.clearInterval(keepAliveHablar)
    keepAliveHablar = null
  }
}

/**
 * `onFin` se invoca siempre, incluso si no hay síntesis disponible o el texto va vacío: quien
 * atenúa el video necesita la señal de cierre sí o sí para no quedarse con el audio bajo.
 *
 * Chrome corta el primer anuncio si: (1) las voces cargan a mitad de frase, (2) `cancel()` +
 * `speak()` van en el mismo tick, o (3) quedó un `speak(' ')` de desbloqueo en la cola.
 */
export function hablar(
  texto: string,
  volumen: number,
  opts?: { vozUri?: string; velocidad?: number; boostVoz?: number; onFin?: () => void }
): void {
  const synth = window.speechSynthesis
  if (!synth || !texto.trim()) {
    opts?.onFin?.()
    return
  }

  const miGen = ++generacionHablar
  if (pendienteHablar != null) {
    window.clearTimeout(pendienteHablar)
    pendienteHablar = null
  }
  detenerKeepAlive()

  const rate = Math.min(1.4, Math.max(0.6, opts?.velocidad ?? 0.95))
  const volumenFrase = volumenVoz(volumen, opts?.boostVoz)
  let respaldoFin: number | null = null
  let reintento = 0

  const cerrarFin = (() => {
    const fin = opts?.onFin
    let cerrado = false
    return () => {
      if (cerrado) return
      cerrado = true
      detenerKeepAlive()
      if (respaldoFin != null) {
        window.clearTimeout(respaldoFin)
        respaldoFin = null
      }
      fin?.()
    }
  })()

  const encolarSpeak = (voces: SpeechSynthesisVoice[], esReintento: boolean) => {
    if (miGen !== generacionHablar) {
      cerrarFin()
      return
    }

    const habiaCola = synth.speaking || synth.pending
    if (habiaCola) synth.cancel()

    const arrancar = () => {
      pendienteHablar = null
      if (miGen !== generacionHablar) {
        cerrarFin()
        return
      }

      const voz = resolverVoz(voces, opts?.vozUri)
      const frase = new SpeechSynthesisUtterance(texto)
      // Lang de la voz elegida: forzar `es-SV` con una voz es-MX interrumpe tras la 1.ª sílaba.
      frase.lang = voz?.lang || 'es-SV'
      frase.volume = volumenFrase
      frase.rate = rate
      if (voz) frase.voice = voz

      const inicioMs = Date.now()

      frase.onend = cerrarFin
      frase.onerror = (ev) => {
        if (miGen !== generacionHablar) {
          cerrarFin()
          return
        }
        const codigo = (ev as SpeechSynthesisErrorEvent).error
        // Primer speak: Chrome a veces dispara interrupted/canceled al cargar voces.
        if (
          !esReintento &&
          reintento < 1 &&
          (codigo === 'interrupted' || codigo === 'canceled') &&
          Date.now() - inicioMs < 2_000
        ) {
          reintento += 1
          if (respaldoFin != null) {
            window.clearTimeout(respaldoFin)
            respaldoFin = null
          }
          detenerKeepAlive()
          pendienteHablar = window.setTimeout(() => encolarSpeak(voces, true), 180)
          return
        }
        cerrarFin()
      }
      frase.onstart = () => {
        if (synth.paused) synth.resume()
        detenerKeepAlive()
        // Chrome pausa en silencio locuciones “largas”; un resume periódico lo evita.
        keepAliveHablar = window.setInterval(() => {
          if (miGen !== generacionHablar) {
            detenerKeepAlive()
            return
          }
          if (synth.speaking && synth.paused) synth.resume()
        }, 4_000)
      }

      respaldoFin = window.setTimeout(cerrarFin, estimarDuracionMs(texto, rate))

      try {
        synth.speak(frase)
        if (synth.paused) synth.resume()
      } catch {
        cerrarFin()
      }
    }

    // Margen tras `cancel` (o tras ding/WebAudio) para que el motor asiente.
    pendienteHablar = window.setTimeout(arrancar, habiaCola || esReintento ? 160 : 80)
  }

  void asegurarVoces().then((voces) => {
    if (miGen !== generacionHablar) {
      cerrarFin()
      return
    }
    encolarSpeak(voces, false)
  })
}

/** Cota superior de la locución, para el respaldo de `onend` (solo libera video, no corta voz). */
function estimarDuracionMs(texto: string, rate: number): number {
  const palabras = Math.max(1, texto.trim().split(/\s+/).length)
  const msPorPalabra = 900 / Math.max(0.6, rate)
  return Math.min(45_000, 4_000 + palabras * msPorPalabra)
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

/** Pausa tras el ding: si se habla encima del WebAudio, Chrome corta la 1.ª palabra. */
const MS_TRAS_DING = 280

/** Veces que se repite cada llamado (el «Rellamar» del agente suma aparte). */
const REPETICIONES_POR_LLAMADO = 3
/** Separación entre repeticiones del mismo turno. */
const MS_ENTRE_REPETICIONES = 15_000
/** Silencio mínimo entre dos anuncios distintos, para que no se encimen. */
const MS_ENTRE_ANUNCIOS = 1_200
/** Al abrir la TV no se anuncian llamados anteriores a esta ventana. */
const VENTANA_ANUNCIO_MS = 20_000
/** Un anuncio que no pudo salir a tiempo (audio bloqueado, locución en Off) se descarta. */
const MS_CADUCIDAD = 90_000
/** Latido del planificador de la cola: temporizador local, sin lecturas a Firestore. */
const MS_TICK = 400

function anunciarConDing(
  texto: string,
  volumen: number,
  opts: {
    dingId?: string
    gananciaDing?: number
    vozUri?: string
    velocidad?: number
    boostVoz?: number
    onFin: () => void
  }
): void {
  void sonarDing(volumen, opts.dingId, opts.gananciaDing).then(() => {
    window.setTimeout(() => {
      hablar(texto, volumen, {
        vozUri: opts.vozUri,
        velocidad: opts.velocidad,
        boostVoz: opts.boostVoz,
        onFin: opts.onFin,
      })
    }, MS_TRAS_DING)
  })
}

/** Un llamado vivo de la zona. Varias ventanillas pueden llamar a la vez: se encolan. */
export interface AnuncioLocucion {
  /** Identidad estable del llamado (`colaId|ts`); un `ts` nuevo = rellamada. */
  clave: string
  texto: string
  /** Momento del llamado (ISO) — descarta llamados viejos al abrir la pantalla. */
  ts?: string
  /** El agente ya inició la atención: sale de la cola sin terminar las repeticiones. */
  confirmado?: boolean
}

export interface LocucionOpciones {
  /** Llamados vivos de la zona, del más antiguo al más reciente. */
  anuncios: AnuncioLocucion[]
  habilitado: boolean
  volumen: number
  vozUri?: string
  velocidad?: number
  dingId?: DingPresetId | string
  /** Refuerzo de la voz — Identidad → Medios. */
  boostVoz?: number
  /** Nivel del ding — Identidad → Medios. */
  gananciaDing?: number
  /** Margen antes de devolverle el volumen al video, para que no pise la última palabra. */
  liberarVideoMs?: number
}

export interface LocucionHook {
  bloqueado: boolean
  desbloquear: () => void
  repetir: () => void
  /** `true` mientras suena el ding o la voz — la TV baja el volumen del video mientras dure. */
  anunciando: boolean
  /** Llamados esperando turno para sonar (0 = nada pendiente). */
  enCola: number
}

/** Entrada de la cola de anuncios: un turno con sus repeticiones pendientes. */
type LlamadoEnCola = {
  clave: string
  texto: string
  restantes: number
  /** Epoch ms a partir del cual puede sonar. */
  proximoEn: number
  /** Orden de llegada: el que llamó primero se anuncia primero. */
  orden: number
}

/**
 * Cola de anuncios de la TV.
 *
 * Varias ventanillas llaman a la vez y `speechSynthesis` no mezcla voces: si el segundo llamado
 * hablara de inmediato, mataría al primero. Cada llamado entra a una cola FIFO y suena completo,
 * con sus repeticiones, antes de dar paso al siguiente.
 */
export function useLocucion({
  anuncios,
  habilitado,
  volumen,
  vozUri,
  velocidad = 0.95,
  dingId = 'clasico',
  boostVoz,
  gananciaDing,
  liberarVideoMs,
}: LocucionOpciones): LocucionHook {
  const [bloqueado, setBloqueado] = useState(true)
  const [anunciando, setAnunciando] = useState(false)
  const [enCola, setEnCola] = useState(0)

  const opciones = useRef({ volumen, habilitado, vozUri, velocidad, dingId, boostVoz, gananciaDing })
  opciones.current = { volumen, habilitado, vozUri, velocidad, dingId, boostVoz, gananciaDing }
  // La calibración se lee por ref para que un cambio publicado desde Identidad aplique al
  // siguiente anuncio sin reiniciar la cola en curso.
  const msLiberar = useRef(acotar(liberarVideoMs, 'liberarVideoMs'))
  msLiberar.current = acotar(liberarVideoMs, 'liberarVideoMs')

  const cola = useRef(new Map<string, LlamadoEnCola>())
  /** Claves ya encoladas alguna vez: `colaState.llamando` persiste y no debe reencolarse. */
  const vistos = useRef(new Set<string>())
  const contadorOrden = useRef(0)
  const primeraSync = useRef(true)
  /** Anuncio en el aire: nada más puede sonar hasta que termine. */
  const hablando = useRef(false)
  /** Epoch ms a partir del cual se admite el siguiente anuncio. */
  const libreDesde = useRef(0)
  const ultimoTexto = useRef<string | null>(null)
  const liberacion = useRef<number | null>(null)

  const abrirAnuncio = useCallback(() => {
    if (liberacion.current) {
      window.clearTimeout(liberacion.current)
      liberacion.current = null
    }
    setAnunciando(true)
  }, [])

  const cerrarAnuncio = useCallback(() => {
    if (liberacion.current) window.clearTimeout(liberacion.current)
    liberacion.current = window.setTimeout(() => {
      liberacion.current = null
      setAnunciando(false)
    }, msLiberar.current)
  }, [])

  useEffect(
    () => () => {
      if (liberacion.current) window.clearTimeout(liberacion.current)
    },
    []
  )

  /** Emite un anuncio y bloquea la cola hasta que termine la voz. */
  const emitir = useCallback(
    (textoAnuncio: string) => {
      const actual = opciones.current
      if (!actual.habilitado || !textoAnuncio.trim()) return
      hablando.current = true
      ultimoTexto.current = textoAnuncio
      abrirAnuncio()
      anunciarConDing(textoAnuncio, actual.volumen, {
        dingId: actual.dingId,
        gananciaDing: actual.gananciaDing,
        vozUri: actual.vozUri,
        velocidad: actual.velocidad,
        boostVoz: actual.boostVoz,
        onFin: () => {
          hablando.current = false
          libreDesde.current = Date.now() + MS_ENTRE_ANUNCIOS
          cerrarAnuncio()
        },
      })
    },
    [abrirAnuncio, cerrarAnuncio]
  )

  /**
   * No hacer `speak(' ')` aquí: deja basura en la cola y el primer anuncio real se corta tras
   * “Turno B…”. Con un gesto de usuario basta para desbloquear WebAudio + speechSynthesis.
   */
  const desbloquear = useCallback(() => {
    void audioContext()?.resume()
    // Precarga de voces en el gesto del usuario (evita el corte del primer speak).
    void asegurarVoces()
    setBloqueado(false)
  }, [])

  useEffect(() => {
    // Precarga pasiva: si el SO ya tiene voces, no esperamos al primer llamado.
    void asegurarVoces()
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

  // Sincroniza los llamados vivos con la cola. La firma evita re-sincronizar en cada snapshot.
  const firma = anuncios.map((a) => `${a.clave}${a.confirmado ? '#ok' : ''}`).join(',')
  const anunciosRef = useRef(anuncios)
  anunciosRef.current = anuncios

  useEffect(() => {
    const ahora = Date.now()
    const esPrimera = primeraSync.current
    primeraSync.current = false

    for (const anuncio of anunciosRef.current) {
      if (anuncio.confirmado) {
        // Ya lo atienden: no tiene sentido seguir llamándolo.
        cola.current.delete(anuncio.clave)
        vistos.current.add(anuncio.clave)
        continue
      }
      if (vistos.current.has(anuncio.clave)) continue
      vistos.current.add(anuncio.clave)
      // Al abrir la pantalla no se re-anuncian llamados de hace rato. Solo en la primera
      // sincronización: después el reloj del equipo no debe decidir si algo suena o no.
      if (esPrimera && anuncio.ts) {
        const momento = Date.parse(anuncio.ts)
        if (!Number.isNaN(momento) && ahora - momento > VENTANA_ANUNCIO_MS) continue
      }
      if (!anuncio.texto.trim()) continue
      cola.current.set(anuncio.clave, {
        clave: anuncio.clave,
        texto: anuncio.texto,
        restantes: REPETICIONES_POR_LLAMADO,
        proximoEn: ahora,
        orden: ++contadorOrden.current,
      })
    }
    setEnCola(cola.current.size)
  }, [firma])

  // Planificador: un solo anuncio a la vez, por orden de llegada.
  useEffect(() => {
    const id = window.setInterval(() => {
      if (!cola.current.size) return

      const ahora = Date.now()
      // Locución en Off: se descarta la cola (al encenderla no debe vomitar lo viejo).
      if (!opciones.current.habilitado) {
        cola.current.clear()
        setEnCola(0)
        return
      }
      for (const [clave, item] of cola.current) {
        if (ahora - item.proximoEn > MS_CADUCIDAD) cola.current.delete(clave)
      }
      if (bloqueado || hablando.current || ahora < libreDesde.current) return
      const synth = window.speechSynthesis
      if (synth?.speaking || synth?.pending) return

      let siguiente: LlamadoEnCola | null = null
      for (const item of cola.current.values()) {
        if (item.proximoEn > ahora) continue
        if (!siguiente || item.orden < siguiente.orden) siguiente = item
      }
      if (!siguiente) return

      siguiente.restantes -= 1
      siguiente.proximoEn = ahora + MS_ENTRE_REPETICIONES
      if (siguiente.restantes <= 0) cola.current.delete(siguiente.clave)
      setEnCola(cola.current.size)
      emitir(siguiente.texto)
    }, MS_TICK)
    return () => window.clearInterval(id)
  }, [bloqueado, emitir])

  /** Repite el último anuncio (botón «Probar» de la TV). */
  const repetir = useCallback(() => {
    const texto = ultimoTexto.current || anunciosRef.current[anunciosRef.current.length - 1]?.texto
    if (!texto) return
    emitir(texto)
  }, [emitir])

  return { bloqueado, desbloquear, repetir, anunciando, enCola }
}
