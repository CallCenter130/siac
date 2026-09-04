/**
 * Flujo Call Center 130 — Solicitud de Inspección (SOL_INSPE).
 */
import type { ListaMaestraDoc } from '@/types/siac'
import { normalizarTramiteCod } from '../../mantenimiento/lib/catalogoUnificado'

export const CC_TRAMITE_INSPECCION_COD = 'SOL_INSPE'
export const CC_TRAMITE_INSPECCION_NOMBRE = 'Solicitud de Inspección'

/** Máximo de motivos de tipo (Denuncia anónima / Inspección especial). */
export const CC_MOTIVOS_TIPO_INSPE_MAX = 2
/** Máximo de motivos adicionales que justifican la solicitud. */
export const CC_MOTIVOS_JUSTIFICAN_INSPE_MAX = 5

function fold(s: string): string {
  return String(s || '')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .trim()
}

/** Motivos LIST_MOTIV del tipo de solicitud SOL_INSPE (no los de justificación). */
export function esMotivoInspeccionCc(nombre: string): boolean {
  const f = fold(nombre)
  return f === 'denuncia anonima' || f === 'solicitud de inspeccion especial'
}

export function esMotivoDenunciaAnonimaCc(nombre: string): boolean {
  return fold(nombre) === 'denuncia anonima'
}

export function esMotivoInspeccionEspecialCc(nombre: string): boolean {
  return fold(nombre) === 'solicitud de inspeccion especial'
}

/**
 * Cómo se comporta la pestaña Denunciante según motivos de tipo:
 * - solo Denuncia anónima → anónimo forzado, pestaña oculta
 * - solo Inspección especial → pestaña visible, anónimo apagado
 * - ambos → prevalece Denuncia anónima (sin datos de denunciante)
 * - ninguno → sin forzar (UI mínima / solo empresa)
 */
export type ModoDenuncianteInspeccion = 'anonimo' | 'identificado' | 'indefinido'

export function modoDenuncianteInspeccion(motivosTipo: string[]): ModoDenuncianteInspeccion {
  const tieneAnonima = (motivosTipo || []).some(esMotivoDenunciaAnonimaCc)
  const tieneEspecial = (motivosTipo || []).some(esMotivoInspeccionEspecialCc)
  if (tieneAnonima) return 'anonimo'
  if (tieneEspecial) return 'identificado'
  return 'indefinido'
}

export function filtrarMotivosInspeccionCc(motivos: ListaMaestraDoc[]): ListaMaestraDoc[] {
  return motivos.filter((m) => esMotivoInspeccionCc(m.lista))
}

/**
 * Motivos que pueden justificar la solicitud (resto del catálogo LIST_MOTIV,
 * excluyendo Denuncia anónima / Solicitud de inspección especial).
 */
export function filtrarMotivosJustificanInspeccionCc(
  motivos: ListaMaestraDoc[]
): ListaMaestraDoc[] {
  return motivos.filter(
    (m) => m.activo !== false && m.lista?.trim() && !esMotivoInspeccionCc(m.lista)
  )
}

export type MotivosInspeccionPartidos = {
  tipo: { motivos: string[]; motivosCod: string[] }
  justifican: { motivos: string[]; motivosCod: string[] }
}

/** Separa tipo de solicitud vs motivos que la justifican (mismo índice nombre/código). */
export function partirMotivosInspeccion(
  nombres: string[] = [],
  codes: string[] = []
): MotivosInspeccionPartidos {
  const tipo = { motivos: [] as string[], motivosCod: [] as string[] }
  const justifican = { motivos: [] as string[], motivosCod: [] as string[] }
  const n = Math.max(nombres.length, codes.length)
  for (let i = 0; i < n; i++) {
    const nombre = String(nombres[i] || '')
    const cod = String(codes[i] || '')
    if (!nombre.trim() && !cod.trim()) continue
    if (esMotivoInspeccionCc(nombre)) {
      tipo.motivos.push(nombre)
      tipo.motivosCod.push(cod)
    } else {
      justifican.motivos.push(nombre)
      justifican.motivosCod.push(cod)
    }
  }
  return { tipo, justifican }
}

/** Une tipo + justificación en `motivos`/`motivosCod` (tipo primero) y campos dedicados. */
export function unirMotivosInspeccion(
  tipo: { motivos: string[]; motivosCod: string[] },
  justifican: { motivos: string[]; motivosCod: string[] }
): {
  motivos: string[]
  motivosCod: string[]
  motivosJustifican: string[]
  motivosJustificanCod: string[]
} {
  return {
    motivos: [...tipo.motivos, ...justifican.motivos],
    motivosCod: [...tipo.motivosCod, ...justifican.motivosCod],
    motivosJustifican: [...justifican.motivos],
    motivosJustificanCod: [...justifican.motivosCod],
  }
}

export function tramiteSeleccionEsInspeccion(
  tramitesCod?: string[],
  tramites?: string[]
): boolean {
  const codes = (tramitesCod || []).map(normalizarTramiteCod).filter(Boolean)
  if (codes.includes(CC_TRAMITE_INSPECCION_COD)) return true
  return (tramites || []).some((n) => fold(n).includes('solicitud de inspeccion'))
}

export function tipoServicioEsInspeccionFormal(tipoServicio: string): boolean {
  return fold(tipoServicio) === 'solicitud de inspeccion'
}

export function tipoServicioEsAsesoria(tipoServicio: string): boolean {
  const f = fold(tipoServicio)
  return f === 'asesoria' || f === 'solicitud de tramite'
}

/** Asesoría con trámite SOL_INSPE: solo motivos de inspección, sin captura empresa. */
export function esAsesoriaInspeccion(
  tipoServicio: string,
  tramitesCod?: string[],
  tramites?: string[]
): boolean {
  return tipoServicioEsAsesoria(tipoServicio) && tramiteSeleccionEsInspeccion(tramitesCod, tramites)
}

export function resolverTramiteInspeccion(
  opcionesTram: ListaMaestraDoc[]
): { nombre: string; cod: string } {
  const hit = opcionesTram.find(
    (t) => normalizarTramiteCod(t.codLista) === CC_TRAMITE_INSPECCION_COD
  )
  return {
    cod: CC_TRAMITE_INSPECCION_COD,
    nombre: hit?.lista || CC_TRAMITE_INSPECCION_NOMBRE,
  }
}

export function seccionDefaultInspeccion(tipoServicio: string, opcionesTram: ListaMaestraDoc[]) {
  const { nombre, cod } = resolverTramiteInspeccion(opcionesTram)
  return {
    tipo: tipoServicio,
    tramites: [nombre],
    tramitesCod: [cod],
  }
}
