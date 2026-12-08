/**
 * Fases operativas de la llamada en el escritorio CC.
 * (La planta DMS hoy envía INICIO/FIN; ENTRANTE = ANI recién llegado.)
 */
export type FaseLlamadaCc =
  | 'DISPONIBLE'
  | 'ENTRANTE'
  | 'ATENDIENDO'
  | 'FINALIZADA'

export type EstadoLlamadaCc = {
  telefono: string
  callId: string
  extension: string
  enCurso: boolean
  iniciadoEn: number | null
  origen?: string
  tipoNumero?: string
  /** Fase visual para el agente. */
  fase: FaseLlamadaCc
}

export const LLAMADA_INICIAL: EstadoLlamadaCc = {
  telefono: '',
  callId: '',
  extension: '',
  enCurso: false,
  iniciadoEn: null,
  origen: undefined,
  tipoNumero: undefined,
  fase: 'DISPONIBLE',
}

export function metaFaseLlamada(fase: FaseLlamadaCc): {
  label: string
  hint: string
  className: string
  pulse: boolean
} {
  switch (fase) {
    case 'ENTRANTE':
      return {
        label: 'Llamada entrante',
        hint: 'Número recibido de la planta. Atienda y complete la captura.',
        className: 'border-amber-400 bg-amber-100 text-amber-950',
        pulse: true,
      }
    case 'ATENDIENDO':
      return {
        label: 'Atendiendo',
        hint: 'Llamada en curso. Registre la gestión al finalizar.',
        className: 'border-emerald-500 bg-emerald-100 text-emerald-950',
        pulse: false,
      }
    case 'FINALIZADA':
      return {
        label: 'Llamada finalizada',
        hint: 'Gestión registrada. Esperando la siguiente llamada.',
        className: 'border-slate-400 bg-slate-100 text-slate-800',
        pulse: false,
      }
    default:
      return {
        label: 'Disponible',
        hint: 'En línea. Esperando llamada de la planta.',
        className: 'border-slate-300 bg-slate-50 text-slate-700',
        pulse: false,
      }
  }
}

/** Beep corto al entrar llamada (best-effort; falla en silencio si el browser bloquea audio). */
export function sonarAlertaLlamadaCc(): void {
  try {
    const Ctx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!Ctx) return
    const ctx = new Ctx()
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = 'sine'
    osc.frequency.value = 880
    gain.gain.value = 0.08
    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.start()
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35)
    osc.stop(ctx.currentTime + 0.4)
    window.setTimeout(() => void ctx.close(), 500)
  } catch {
    /* ignore */
  }
}

/** Tono grave y breve, una sola vez, al pasar el objetivo de tiempo de captura (best-effort). */
export function sonarAvisoTiempoCapturaCc(): void {
  try {
    const Ctx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!Ctx) return
    const ctx = new Ctx()
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = 'sine'
    osc.frequency.value = 523
    gain.gain.value = 0.05
    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.start()
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.5)
    osc.stop(ctx.currentTime + 0.55)
    window.setTimeout(() => void ctx.close(), 700)
  } catch {
    /* ignore */
  }
}
