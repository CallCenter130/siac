/**
 * Caché en memoria del historial SIAC por KEY_ATUS (turnos + gestiones + casos).
 * Abrir/cerrar la pestaña Historial no repite las 3 consultas a Firestore.
 * Se invalida al registrar una gestión desde esta misma pestaña del navegador.
 */
import { CacheSesion } from './cacheSesion'
import type { EventoHistorial } from './historialUnificado'

export const historialSiacCache = new CacheSesion<EventoHistorial[]>({
  prefijo: 'siac.histSiac.',
  ttlMs: 2 * 60 * 1000,
})

export function invalidarHistorialSiac(keyAtus: string) {
  historialSiacCache.delete(keyAtus.trim().toUpperCase())
}
