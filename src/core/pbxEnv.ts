/**
 * Hosts de la planta / softphone (172.16.0.1 y 172.16.8.1 en LAN).
 * El build puede sustituirlos con VITE_PBX_* (por ejemplo https://pbx.<dominio interno>).
 * Si la variable viene vacía se usa el host LAN para que el iframe no quede en blanco.
 * Esas direcciones son RFC1918: no se alcanzan desde internet; el riesgo es revelarlas.
 */

export function pbxDesdeEnv(valor: string | undefined, fallback: string): string {
  const v = String(valor ?? '').trim()
  return v || fallback
}

const AGENTE_LAN = 'http://172.16.0.1/CallCenterV2/agente.php'
const ORIGEN_LAN = 'http://172.16.0.1'
const ORIGEN_ALT_LAN = 'http://172.16.8.1'
const DESEMPENO_LAN =
  'http://172.16.0.1/awapp/cmstat_in/vistadashdesempeno_optimize.php?fieldsval=CallCenter&tipo=acumulado&getRep=Monitorear'
const AGENTES_LAN = 'http://172.16.0.1:3600/'

export function pbxAgenteUrl(): string {
  return pbxDesdeEnv(import.meta.env.VITE_PBX_AGENTE_URL, AGENTE_LAN)
}

export function pbxOrigen(): string {
  return pbxDesdeEnv(import.meta.env.VITE_PBX_ORIGEN, ORIGEN_LAN)
}

export function pbxOrigenAlt(): string {
  return pbxDesdeEnv(import.meta.env.VITE_PBX_ORIGEN_ALT, ORIGEN_ALT_LAN)
}

export function pbxDesempenoUrl(): string {
  return pbxDesdeEnv(import.meta.env.VITE_PBX_DESEMPENO_URL, DESEMPENO_LAN)
}

export function pbxAgentesUrl(): string {
  return pbxDesdeEnv(import.meta.env.VITE_PBX_AGENTES_URL, AGENTES_LAN)
}
