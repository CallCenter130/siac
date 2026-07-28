/**
 * Presets de ding/dong de la TV (WebAudio, sin archivos).
 * Se eligen en Mantenimiento → Identidad → Medios y los consume `useLocucion`.
 */
export type DingPresetId = 'clasico' | 'grave' | 'agudo' | 'triple' | 'campana'

export interface DingNota {
  frecuencia: number
  offset: number
  duracion: number
}

export interface DingPreset {
  id: DingPresetId
  nombre: string
  descripcion: string
  notas: DingNota[]
}

export const DING_PRESETS: DingPreset[] = [
  {
    id: 'clasico',
    nombre: 'Clásico',
    descripcion: 'Dos tonos ascendentes (default)',
    notas: [
      { frecuencia: 880, offset: 0, duracion: 0.35 },
      { frecuencia: 1174.7, offset: 0.18, duracion: 0.35 },
    ],
  },
  {
    id: 'grave',
    nombre: 'Grave',
    descripcion: 'Más bajo, menos intrusivo',
    notas: [
      { frecuencia: 523.25, offset: 0, duracion: 0.4 },
      { frecuencia: 659.25, offset: 0.22, duracion: 0.4 },
    ],
  },
  {
    id: 'agudo',
    nombre: 'Agudo',
    descripcion: 'Más alto, llama la atención',
    notas: [
      { frecuencia: 1046.5, offset: 0, duracion: 0.3 },
      { frecuencia: 1396.9, offset: 0.16, duracion: 0.3 },
    ],
  },
  {
    id: 'triple',
    nombre: 'Triple',
    descripcion: 'Tres notas cortas',
    notas: [
      { frecuencia: 784, offset: 0, duracion: 0.22 },
      { frecuencia: 988, offset: 0.16, duracion: 0.22 },
      { frecuencia: 1174.7, offset: 0.32, duracion: 0.28 },
    ],
  },
  {
    id: 'campana',
    nombre: 'Campana',
    descripcion: 'Una nota larga',
    notas: [{ frecuencia: 660, offset: 0, duracion: 0.7 }],
  },
]

export function dingPreset(id?: string): DingPreset {
  return DING_PRESETS.find((p) => p.id === id) || DING_PRESETS[0]
}

export function duracionDingMs(preset: DingPreset): number {
  const ultimo = preset.notas[preset.notas.length - 1]
  return Math.ceil((ultimo.offset + ultimo.duracion + 0.15) * 1000)
}
