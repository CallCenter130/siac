import type { Cola, Servicio } from '@/types/siac'

/**
 * Resuelve la cola operativa de registro:
 * Dirección Administrativa → Jefatura Atención al Usuario → Cola «Registro de Usuario» (doc 28).
 *
 * Orden: env `VITE_ATUS_COLA_REGISTRO` → nombre/código → colaId (…-REG / …-RU).
 */
export function resolverColaRegistro(
  colas: Cola[],
  servicios?: Pick<Servicio, 'servicioId' | 'nombre'>[]
): { cola: Cola; servicioId?: string } | null {
  const envId = String(import.meta.env.VITE_ATUS_COLA_REGISTRO || '')
    .trim()
    .toUpperCase()
  const esRegistro = (texto: string) => /registro\s*(de\s*)?usuario/i.test(String(texto || ''))
  const esColaReg = (c: Cola) => {
    if (esRegistro(c.nombre) || esRegistro(c.codigo)) return true
    const id = String(c.colaId || '').toUpperCase()
    return /(?:^|-)REG(?:-|$)/.test(id) || /(?:^|-)RU$/.test(id)
  }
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
