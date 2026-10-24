import type { Cola, Servicio } from '@/types/siac'

/**
 * Resuelve la cola operativa de registro:
 * Dirección Administrativa → Jefatura Atención al Usuario → Cola «Registro de Usuario» (doc 28).
 *
 * Orden: env `VITE_ATUS_COLA_REGISTRO` → nombre/código → colaId (…-REG / …-RU).
 */
const esNombreRegistro = (texto: string) =>
  /registro\s*(de\s*)?usuario|atenci[oó]n\s*al\s*usuario/i.test(String(texto || ''))

/**
 * ¿Esta cola es la de Atención al Usuario / Registro (ATUS)?
 * Coincide por env, por nombre/código o por sufijo de id (`…-REG`, `…-RU`).
 */
export function esColaRegistro(
  cola: Pick<Cola, 'colaId' | 'nombre' | 'codigo'> | null | undefined
): boolean {
  if (!cola) return false
  const envId = String(import.meta.env?.VITE_ATUS_COLA_REGISTRO || '')
    .trim()
    .toUpperCase()
  const id = String(cola.colaId || '').toUpperCase()
  if (envId && id === envId) return true
  if (esNombreRegistro(cola.nombre) || esNombreRegistro(cola.codigo)) return true
  return /(?:^|-)REG(?:-|$)/.test(id) || /(?:^|-)RU$/.test(id)
}

export function resolverColaRegistro(
  colas: Cola[],
  servicios?: Pick<Servicio, 'servicioId' | 'nombre'>[]
): { cola: Cola; servicioId?: string } | null {
  const envId = String(import.meta.env?.VITE_ATUS_COLA_REGISTRO || '')
    .trim()
    .toUpperCase()
  const esRegistro = (texto: string) => /registro\s*(de\s*)?usuario/i.test(String(texto || ''))
  const esColaReg = esColaRegistro
  const activas = colas.filter((c) => c.activo !== false)

  const srvId =
    servicios?.find((s) => esRegistro(s.nombre))?.servicioId || 'SRV-REG-USUARIO'

  if (envId) {
    const porEnv = activas.find((c) => String(c.colaId || '').toUpperCase() === envId)
    if (porEnv) return { cola: porEnv, servicioId: srvId }
  }

  const porPatron = activas.find(esColaReg)
  if (porPatron) return { cola: porPatron, servicioId: srvId }

  return null
}
