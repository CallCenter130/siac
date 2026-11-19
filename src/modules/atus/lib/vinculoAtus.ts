/**
 * Vínculo del visitante identificado (KEY_ATUS) por ámbito de pantalla.
 * Se guarda solo la llave y de dónde salió (sin nombre ni datos de ficha) en sessionStorage:
 * al recargar o volver a la pantalla, el formulario vuelve a identificar al mismo visitante
 * sin que el agente digite otra vez el documento. «Siguiente visitante» / «Limpiar» lo borra.
 *
 * Ámbitos: 'ventanilla' y 'atus' hoy; 'callcenter' reservado para la siguiente fase.
 */
import type { TipoDocumentoAtus } from '@/modules/presencial/lib/documentoIdentidad'
import { CacheSesion, type AlmacenSimple } from './cacheSesion'

export type AmbitoVinculo = 'ventanilla' | 'atus' | 'callcenter'

export type VinculoAtus = {
  keyAtus: string
  tipoDoc: TipoDocumentoAtus
  docNorm: string
  /** Dónde se identificó: padrón SIAC o espejo del ATUS legado. */
  fuente: 'padron' | 'espejo'
  /** true si la persona existe (o existió) en el ATUS legado. */
  enAtus: boolean
  vinculadoEn: string
  /** Turno en atención cuando se identificó (Ventanilla). Sin turno: undefined. */
  turnoId?: string
}

/** Una jornada: pasado ese tiempo no se restaura un visitante viejo. */
export const VINCULO_TTL_MS = 8 * 60 * 60 * 1000

let cache = new CacheSesion<VinculoAtus>({
  prefijo: 'siac.vinculoAtus.',
  ttlMs: VINCULO_TTL_MS,
  persistir: true,
})

/** Solo pruebas: almacén y reloj inyectados. */
export function configurarVinculoAtusParaPruebas(almacen: AlmacenSimple, ahora?: () => number) {
  cache = new CacheSesion<VinculoAtus>({
    prefijo: 'siac.vinculoAtus.',
    ttlMs: VINCULO_TTL_MS,
    persistir: true,
    almacen: () => almacen,
    ahora,
  })
}

export function recordarVinculo(ambito: AmbitoVinculo, v: Omit<VinculoAtus, 'vinculadoEn'>): VinculoAtus {
  const guardado: VinculoAtus = {
    ...v,
    keyAtus: v.keyAtus.trim().toUpperCase(),
    vinculadoEn: new Date().toISOString(),
  }
  cache.set(ambito, guardado)
  return guardado
}

export function leerVinculo(ambito: AmbitoVinculo): VinculoAtus | null {
  const v = cache.get(ambito)
  if (!v || !v.keyAtus || !v.tipoDoc || !v.docNorm) return null
  return v
}

/** El vínculo guardado aplica al turno actual (o a la pantalla sin turno). */
export function vinculoAplica(v: VinculoAtus | null, turnoId: string | undefined): v is VinculoAtus {
  if (!v) return false
  return (v.turnoId || '') === (turnoId || '')
}

export function olvidarVinculo(ambito: AmbitoVinculo): void {
  cache.delete(ambito)
}
