/**
 * Hosts de la planta / softphone.
 * El build los toma de VITE_PBX_*. Si la variable viene vacía no se incrusta
 * una dirección: la IP LAN de planta va en la configuración local, no en el repositorio.
 */

export function pbxDesdeEnv(valor: string | undefined, fallback: string): string {
  const v = String(valor ?? '').trim()
  return v || fallback
}

const SIN_HOST = ''

export function pbxAgenteUrl(): string {
  return pbxDesdeEnv(import.meta.env.VITE_PBX_AGENTE_URL, SIN_HOST)
}

export function pbxOrigen(): string {
  return pbxDesdeEnv(import.meta.env.VITE_PBX_ORIGEN, SIN_HOST)
}

export function pbxOrigenAlt(): string {
  return pbxDesdeEnv(import.meta.env.VITE_PBX_ORIGEN_ALT, SIN_HOST)
}

export function pbxDesempenoUrl(): string {
  return pbxDesdeEnv(import.meta.env.VITE_PBX_DESEMPENO_URL, SIN_HOST)
}

export function pbxAgentesUrl(): string {
  return pbxDesdeEnv(import.meta.env.VITE_PBX_AGENTES_URL, SIN_HOST)
}

/** Texto visible cuando el build no trae el host. No es una dirección. */
export const TEXTO_HOST_PLANTA_LOCAL = 'IP LAN de planta, ver configuración local'

/** La pantalla lo muestra si el documento operativo no trae la URL. */
export const AVISO_FALTA_SIAC_OPERATIVO = 'Falta configurar en Mantenimiento → SIAC operativo'
