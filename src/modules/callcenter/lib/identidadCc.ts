/**
 * Teléfono Call Center — formatos SV + internacional.
 *
 * Local: 8 dígitos, o inicia con 503 (E.164 SV).
 * Otros: internacional → NumLookup vía GAS SIAC (NUM_LOOKUP_API_KEY) o fallbacks.
 */

import { resolveCrmBridgeConfig } from './crmBridge'

export type TipoTelefonoCc = 'LOCAL_SV' | 'LOCAL_503' | 'INTERNACIONAL' | 'INVALIDO'

export type AnalisisTelefonoCc = {
  tipo: TipoTelefonoCc
  /** Solo dígitos (sin +). */
  digits: string
  /** Últimos 8 para SV (KEY TEL- / índice). */
  local8: string
  display: string
}

export function analizarTelefonoCc(raw: string): AnalisisTelefonoCc {
  const trimmed = String(raw || '').trim()
  const digits = trimmed.replace(/\D/g, '')
  if (digits.length < 7) {
    return { tipo: 'INVALIDO', digits, local8: digits.slice(-8), display: trimmed }
  }

  // 503 + 8 dígitos nacionales (11) o 503 + más
  if (digits.startsWith('503') && digits.length >= 11) {
    const local8 = digits.slice(-8)
    return {
      tipo: 'LOCAL_503',
      digits,
      local8,
      display: `+503 ${local8}`,
    }
  }

  // Exactamente 8 dígitos → nacional SV
  if (digits.length === 8) {
    return {
      tipo: 'LOCAL_SV',
      digits,
      local8: digits,
      display: digits,
    }
  }

  // 7 dígitos: incompleto (no tratar como SV definitivo; evita truncar ANI intl al tipear)
  if (digits.length < 8) {
    return {
      tipo: 'INVALIDO',
      digits,
      local8: digits,
      display: digits,
    }
  }

  return {
    tipo: 'INTERNACIONAL',
    digits,
    local8: digits.slice(-8),
    display: trimmed.startsWith('+') ? `+${digits}` : `+${digits}`,
  }
}

/**
 * Normaliza para búsqueda / KEY local: últimos 8 si es SV; dígitos completos si internacional.
 * (Compat: ANI local sigue siendo 8 dígitos.)
 */
export function normalizarTelefonoCc(raw: string): string {
  const a = analizarTelefonoCc(raw)
  if (a.tipo === 'LOCAL_SV' || a.tipo === 'LOCAL_503') return a.local8
  if (a.tipo === 'INTERNACIONAL') return a.digits
  // Incompleto / inválido: devolver dígitos tal cual (no cortar a 8)
  return a.digits
}

/** KEY_ATUS telefónica local `TEL-########` o internacional `TEL-INT-…`. */
export function construirKeyTel(telefono: string): string | null {
  const a = analizarTelefonoCc(telefono)
  if (a.tipo === 'LOCAL_SV' || a.tipo === 'LOCAL_503') {
    if (a.local8.length < 7) return null
    return `TEL-${a.local8}`
  }
  if (a.tipo === 'INTERNACIONAL' && a.digits.length >= 8) {
    return `TEL-INT-${a.digits.slice(-14)}`
  }
  return null
}

export function esKeyTel(keyAtus: string): boolean {
  return /^TEL-(\d{7,8}|INT-\d{8,14})$/i.test(keyAtus.trim())
}

export function esTelefonoLocalSv(raw: string): boolean {
  const t = analizarTelefonoCc(raw).tipo
  return t === 'LOCAL_SV' || t === 'LOCAL_503'
}

export type LookupPaisTelCc = {
  country: string
  valid?: boolean
  countryCode?: string
  location?: string
}

function jsonpLookup(urlBase: string, phone: string): Promise<LookupPaisTelCc> {
  return new Promise((resolve, reject) => {
    const cb = `_mtpsPhoneCb_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`
    const script = document.createElement('script')
    const timer = window.setTimeout(() => {
      cleanup()
      reject(new Error('timeout'))
    }, 15000)

    function cleanup() {
      window.clearTimeout(timer)
      try {
        delete (window as unknown as Record<string, unknown>)[cb]
      } catch {
        ;(window as unknown as Record<string, unknown>)[cb] = undefined
      }
      script.remove()
    }

    ;(window as unknown as Record<string, (data: unknown) => void>)[cb] = (data: unknown) => {
      cleanup()
      const d = (data || {}) as Record<string, unknown>
      const country = String(d.country || d.country_name || '').trim()
      if (!country) {
        reject(new Error('empty'))
        return
      }
      resolve({
        country,
        valid: d.valid === true || d.success === true,
        countryCode: String(d.countryCode || d.country_code || '').trim() || undefined,
        location: String(d.location || '').trim() || undefined,
      })
    }

    script.onerror = () => {
      cleanup()
      reject(new Error('script error'))
    }

    const u = new URL(urlBase)
    u.searchParams.set('page', 'api')
    u.searchParams.set('action', 'lookupPhone')
    u.searchParams.set('phone', phone)
    u.searchParams.set('callback', cb)
    script.src = u.toString()
    document.body.appendChild(script)
  })
}

async function lookupViaSiacGas(phoneDisplay: string): Promise<LookupPaisTelCc | null> {
  const url = String(import.meta.env.VITE_SIAC_GAS_URL || '').trim()
  if (!url) return null
  try {
    return await jsonpLookup(url, phoneDisplay)
  } catch {
    return null
  }
}

async function lookupViaCrmGas(phoneDisplay: string): Promise<LookupPaisTelCc | null> {
  const crm = resolveCrmBridgeConfig()
  if (!crm.enabled || !crm.legacyWebAppUrl) return null
  try {
    return await jsonpLookup(crm.legacyWebAppUrl, phoneDisplay)
  } catch {
    return null
  }
}

async function lookupViaNumLookupDirect(phoneDisplay: string): Promise<LookupPaisTelCc | null> {
  const apiKey = String(import.meta.env.VITE_NUM_LOOKUP_API_KEY || '').trim()
  if (!apiKey) return null

  const encoded = encodeURIComponent(phoneDisplay)
  const url = `https://api.numlookupapi.com/v1/validate/${encoded}?apikey=${apiKey}`

  try {
    const res = await fetch(url)
    if (!res.ok) {
      return { country: `Internacional (API ${res.status})`, valid: false }
    }
    const data = (await res.json()) as {
      valid?: boolean
      country_name?: string
      country_code?: string
      location?: string
    }
    if (data?.valid === true && data.country_name) {
      return {
        country: data.country_name,
        valid: true,
        countryCode: data.country_code,
        location: data.location || '',
      }
    }
    return { country: 'Internacional (No identificado)', valid: false }
  } catch {
    return { country: 'Internacional (Error de conexión)', valid: false }
  }
}

/**
 * País/ubicación para números internacionales.
 * 1) GAS SIAC JSONP (NUM_LOOKUP_API_KEY en Script Properties SIAC + VITE_SIAC_GAS_URL)
 * 2) CRM legacy JSONP (solo si aún hay VITE_CALLCENTER_CRM_URL)
 * 3) NumLookup directo si hay VITE_NUM_LOOKUP_API_KEY (evitar en prod)
 */
export async function lookupPaisTelefonoCc(raw: string): Promise<LookupPaisTelCc> {
  const a = analizarTelefonoCc(raw)
  if (a.tipo !== 'INTERNACIONAL') {
    return { country: 'EL SALVADOR', valid: true, countryCode: 'SV' }
  }

  const phone = a.display.startsWith('+') ? a.display : `+${a.digits}`

  const viaSiac = await lookupViaSiacGas(phone)
  if (viaSiac?.country) return viaSiac

  const viaCrm = await lookupViaCrmGas(phone)
  if (viaCrm?.country) return viaCrm

  const viaDirect = await lookupViaNumLookupDirect(phone)
  if (viaDirect?.country) return viaDirect

  return {
    country:
      'Internacional (país no verificado — avise a soporte si se repite)',
    valid: false,
  }
}

export const CC_TIPOS_CONTACTO = [
  'TRABAJADOR',
  'EMPLEADOR',
  'PARTICULAR',
  'ESTUDIANTE',
] as const

export type CcTipoContacto = (typeof CC_TIPOS_CONTACTO)[number]
