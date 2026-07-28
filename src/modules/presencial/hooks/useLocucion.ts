/**
 * Aviso sonoro de la TV: ding + locución del turno llamado.
 *
 * Todo ocurre en el navegador (WebAudio + Web Speech API): sin archivos, sin red y sin costo
 * (doc 12 · doc 14 §11.2). Voz, velocidad y ding salen de `identity.medios.locucion`.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { dingPreset, duracionDingMs, type DingPresetId } from '../lib/dingPresets'

let contexto: AudioContext | null = null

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
    gain.gain.linearRampToValueAtTime(Math.max(0.0001, volumen * 0.5), inicio + offset + 0.02)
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

export function hablar(
  texto: string,
  volumen: number,
  opts?: { vozUri?: string; velocidad?: number }
): void {
  const synth = window.speechSynthesis
  if (!synth || !texto.trim()) return
  synth.cancel()
  const frase = new SpeechSynthesisUtterance(texto)
  frase.lang = 'es-SV'
  frase.volume = Math.min(1, Math.max(0, volumen))
  frase.rate = Math.min(1.4, Math.max(0.6, opts?.velocidad ?? 0.95))
  const voz = resolverVoz(opts?.vozUri)
  if (voz) frase.voice = voz
  synth.speak(frase)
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
  const anunciado = useRef<string | null>(null)
  const temporizadores = useRef<number[]>([])
  const opciones = useRef({ texto, volumen, habilitado, bloqueado, vozUri, velocidad, dingId })
  opciones.current = { texto, volumen, habilitado, bloqueado, vozUri, velocidad, dingId }
  const ultimoTexto = useRef<string | null>(null)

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
            void sonarDing(actual.volumen, actual.dingId).then(() =>
              hablar(actual.texto || '', actual.volumen, {
                vozUri: actual.vozUri,
                velocidad: actual.velocidad,
              })
            )
          }, retraso)
        )
      }
    }
  }, [clave, cancelarPendientes])

  useEffect(() => {
    if (confirmado || !clave) cancelarPendientes()
  }, [confirmado, clave, cancelarPendientes])

  useEffect(() => cancelarPendientes, [cancelarPendientes])

  const repetir = useCallback(() => {
    if (!ultimoTexto.current) return
    void sonarDing(volumen, dingId).then(() =>
      hablar(ultimoTexto.current || '', volumen, { vozUri, velocidad })
    )
  }, [volumen, dingId, vozUri, velocidad])

  return { bloqueado, desbloquear, repetir }
}
