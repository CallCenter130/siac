import type { KbCanal } from '@/types/conocimiento'

export type CatalogoMisionalUnit = {
  key: string
  dir: string
  tipo: 'DEPARTAMENTO' | 'JEFATURA' | 'OFICINA'
  nombre: string
  parentKey: string
  existingId?: string
}

export type CatalogoMisionalServicio = {
  dir: string
  num: number
  unitKey: string
  nombre: string
  nombreCorto: string
  /** Texto corto para Organización / listados. El detalle va en `descripcion` y `procesoTexto`. */
  descripcionCorta: string
  descripcion: string
  procesoTexto?: string
  /** Nombres del Excel, para no duplicar al corregir redacción. */
  aliasNombres?: string[]
  usuario: string
  publicoObjetivo: string
  requisitos: string[]
  tiempoRespuesta: string
  telefono: string
  correo: string
  responsables: string
  modalidad: string
  canales: KbCanal[]
  url: string
  tramiteCod: string
  taxonomiaInspeccion: string
  visibilidadDefault: string
  interno: boolean
  notasInternas: string
}

export type CatalogoMisionalSeed = {
  fuente: string
  corte: string
  direcciones: Record<string, { lista: string; nombre: string }>
  units: CatalogoMisionalUnit[]
  servicios: CatalogoMisionalServicio[]
  avisos: string[]
}
