/**
 * Formato teléfono CC (puro, sin I/O) — SV, troncal intl 50300, E.164.
 */

/** Prefijo DMS planta: acceso internacional (distinto de E.164 SV +503). */
export const PREFIJO_TRONCAL_INTL_CC = '50300'

export type TipoTelefonoCc = 'LOCAL_SV' | 'LOCAL_503' | 'INTERNACIONAL' | 'INVALIDO'

export type AnalisisTelefonoCc = {
  tipo: TipoTelefonoCc
  /** Solo dígitos (sin +). Si venía 50300…, ya sin el prefijo troncal. */
  digits: string
  /** Últimos 8 para SV (KEY TEL- / índice). */
  local8: string
  display: string
  /** true si el ANI traía prefijo planta 50300. */
  troncalIntl?: boolean
}

/** Quita `50300` de planta; null si no aplica. `''` si solo era 50300. */
export function stripPrefijoTroncalIntl(digits: string): string | null {
  const d = String(digits || '').replace(/\D/g, '')
  if (d === PREFIJO_TRONCAL_INTL_CC) return ''
  if (d.startsWith(PREFIJO_TRONCAL_INTL_CC) && d.length > PREFIJO_TRONCAL_INTL_CC.length) {
    return d.slice(PREFIJO_TRONCAL_INTL_CC.length)
  }
  return null
}

export function analizarTelefonoCc(raw: string): AnalisisTelefonoCc {
  const trimmed = String(raw || '').trim()
  let digits = trimmed.replace(/\D/g, '')

  // Planta: 50300 + número extranjero → internacional (antes de clasificar +503 SV)
  const trasTroncal = stripPrefijoTroncalIntl(digits)
  if (trasTroncal !== null) {
    digits = trasTroncal
    if (!digits || digits.length < 8) {
      return {
        tipo: 'INVALIDO',
        digits,
        local8: digits.slice(-8),
        display: digits ? `+${digits}` : PREFIJO_TRONCAL_INTL_CC,
        troncalIntl: true,
      }
    }
    return {
      tipo: 'INTERNACIONAL',
      digits,
      local8: digits.slice(-8),
      display: `+${digits}`,
      troncalIntl: true,
    }
  }

  if (digits.length < 7) {
    return { tipo: 'INVALIDO', digits, local8: digits.slice(-8), display: trimmed }
  }

  // E.164 SV: 503 + 8 nacionales (no 50300…)
  if (digits.startsWith('503') && !digits.startsWith('50300') && digits.length >= 11) {
    const local8 = digits.slice(-8)
    return {
      tipo: 'LOCAL_503',
      digits,
      local8,
      display: `+503 ${local8}`,
    }
  }

  if (digits.length === 8) {
    return {
      tipo: 'LOCAL_SV',
      digits,
      local8: digits,
      display: digits,
    }
  }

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
 */
export function normalizarTelefonoCc(raw: string): string {
  const a = analizarTelefonoCc(raw)
  if (a.tipo === 'LOCAL_SV' || a.tipo === 'LOCAL_503') return a.local8
  if (a.tipo === 'INTERNACIONAL') return a.digits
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
