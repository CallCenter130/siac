/**
 * Teléfono Call Center — formatos SV + internacional + lookup país.
 *
 * Formato puro: telefonoFmtCc.ts
 * Lookup: NumLookup vía GAS SIAC (NUM_LOOKUP_API_KEY en Script Properties).
 */

import { siacApiPost, siacGasToken, siacGasUrl } from '@/core/siacGasClient'
import { resolveCrmBridgeConfig } from './crmBridge'
import {
  analizarTelefonoCc,
  construirKeyTel,
  esKeyTel,
  esTelefonoLocalSv,
  normalizarTelefonoCc,
  PREFIJO_TRONCAL_INTL_CC,
  stripPrefijoTroncalIntl,
  type AnalisisTelefonoCc,
  type TipoTelefonoCc,
} from './telefonoFmtCc'

export {
  analizarTelefonoCc,
  construirKeyTel,
  esKeyTel,
  esTelefonoLocalSv,
  normalizarTelefonoCc,
  PREFIJO_TRONCAL_INTL_CC,
  stripPrefijoTroncalIntl,
}
export type { AnalisisTelefonoCc, TipoTelefonoCc }

export type LookupPaisTelCc = {
  country: string
  valid?: boolean
  countryCode?: string
  location?: string
}

function jsonpLookup(urlBase: string, phone: string): Promise<LookupPaisTelCc> {
  return new Promise((resolve, reject) => {
    void (async () => {
    try {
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
    } catch (err) {
      reject(err instanceof Error ? err : new Error(String(err)))
    }
    })()
  })
}

async function lookupViaSiacGas(phoneDisplay: string): Promise<LookupPaisTelCc | null> {
  const url = siacGasUrl()
  if (!url) return null
  try {
    const token = siacGasToken()
    const d = await siacApiPost<Record<string, unknown>>(
      { action: 'lookupPhone', phone: phoneDisplay, ...(token ? { token } : {}) },
      15_000
    )
    const country = String(d.country || d.country_name || '').trim()
    if (!country) return null
    return {
      country,
      valid: d.valid === true || d.success === true,
      countryCode: String(d.countryCode || d.country_code || '').trim() || undefined,
      location: String(d.location || '').trim() || undefined,
    }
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

/**
 * País/ubicación para números internacionales.
 * GAS SIAC JSONP (NUM_LOOKUP_API_KEY en Script Properties + token API).
 * Fallback: CRM legacy JSONP solo si hay VITE_CALLCENTER_CRM_URL.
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
