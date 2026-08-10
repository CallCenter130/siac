/**
 * Snapshot del escritorio CC en sessionStorage.
 * Sobrevive a `page reload` de Vite/HMR (Windows + OneDrive tocan muchos archivos).
 */
import { LLAMADA_INICIAL, type EstadoLlamadaCc, type FaseLlamadaCc } from './faseLlamadaCc'

const KEY = 'siac.cc.escritorio.v1'
const MAX_AGE_MS = 2 * 60 * 60 * 1000

export type SnapshotEscritorioCc = {
  llamada: EstadoLlamadaCc
  telefonoCaptura: string
  llamadaFsId: string | null
  atendidaUi: boolean
  alertaKey: string
  savedAt: number
}

function faseActiva(fase: FaseLlamadaCc): boolean {
  return fase === 'ENTRANTE' || fase === 'ATENDIENDO'
}

export function leerSnapshotEscritorioCc(): SnapshotEscritorioCc | null {
  try {
    const raw = sessionStorage.getItem(KEY)
    if (!raw) return null
    const data = JSON.parse(raw) as Partial<SnapshotEscritorioCc>
    if (!data || typeof data !== 'object' || !data.llamada) return null
    const savedAt = Number(data.savedAt) || 0
    if (!savedAt || Date.now() - savedAt > MAX_AGE_MS) {
      sessionStorage.removeItem(KEY)
      return null
    }
    const llamada = { ...LLAMADA_INICIAL, ...data.llamada } as EstadoLlamadaCc
    if (!llamada.enCurso && !faseActiva(llamada.fase)) {
      sessionStorage.removeItem(KEY)
      return null
    }
    return {
      llamada,
      telefonoCaptura: String(data.telefonoCaptura || llamada.telefono || ''),
      llamadaFsId: data.llamadaFsId ? String(data.llamadaFsId) : null,
      atendidaUi: data.atendidaUi === true,
      alertaKey: String(data.alertaKey || ''),
      savedAt,
    }
  } catch {
    return null
  }
}

export function guardarSnapshotEscritorioCc(input: {
  llamada: EstadoLlamadaCc
  telefonoCaptura: string
  llamadaFsId: string | null
  atendidaUi: boolean
  alertaKey: string
}): void {
  try {
    if (!input.llamada.enCurso && !faseActiva(input.llamada.fase)) {
      sessionStorage.removeItem(KEY)
      return
    }
    const snap: SnapshotEscritorioCc = {
      ...input,
      savedAt: Date.now(),
    }
    sessionStorage.setItem(KEY, JSON.stringify(snap))
  } catch {
    /* quota / private mode */
  }
}

export function limpiarSnapshotEscritorioCc(): void {
  try {
    sessionStorage.removeItem(KEY)
  } catch {
    /* ignore */
  }
}
