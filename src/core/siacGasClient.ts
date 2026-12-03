/**
 * Cliente JSONP/GET hacia el Web App GAS SIAC.
 * El token (VITE_SIAC_BUZONES_TOKEN) es obligatorio para acciones sensibles
 * (buzones, notify*, lookupPhone). marcarPrimerAcceso y marcarCierreSesion NO lo usan:
 * autentican con el ID token de Firebase (parámetro idToken).
 *
 * Riesgo menor: el transporte es JSONP/GET, así que idToken viaja en la URL
 * (logs de proxy, historial). El ID token dura ~1 h; no reutilizar ni ampliar
 * el token compartido VITE_SIAC_BUZONES_TOKEN.
 */

import { ticketSiacValido } from './tickets'

export function siacGasUrl(): string {
  return String(import.meta.env.VITE_SIAC_GAS_URL || '').trim()
}

export function siacGasToken(): string {
  const primary = String(import.meta.env.VITE_SIAC_BUZONES_TOKEN || '').trim()
  if (primary) return primary
  return String(import.meta.env.VITE_CALLCENTER_BUZONES_TOKEN || '').trim()
}

export function siacGasConfigured(): boolean {
  return Boolean(siacGasUrl() && siacGasToken())
}

/** Añade token= a la URL del Web App. No-op si el token está vacío. */
export function attachSiacGasToken(u: URL, token: string): void {
  const tok = String(token || '').trim()
  if (tok) u.searchParams.set('token', tok)
}

export function applySiacGasAuth(u: URL): void {
  attachSiacGasToken(u, siacGasToken())
}

/**
 * El ID token y App Check van en el query (JSONP no puede mandar cabeceras sin
 * preflight, y el Web App no responde OPTIONS). No pisa un idToken ya puesto.
 * Si la URL superaría 7500 caracteres, se omite App Check: el ID token tiene prioridad.
 */
export function aplicarAppCheckSiCabe(u: URL, appCheckToken: string, maxLen = 7500): boolean {
  const token = String(appCheckToken || '').trim()
  if (!token || u.searchParams.get('appCheckToken')) return false
  const probe = new URL(u.toString())
  probe.searchParams.set('appCheckToken', token)
  if (probe.toString().length > maxLen) return false
  u.searchParams.set('appCheckToken', token)
  return true
}

/**
 * Copia idToken y appCheckToken al cuerpo POST. No pisa un idToken ya puesto.
 * No pone el token en la URL: el query de /exec se queda corto (idToken + App Check
 * + respuesta de correo) y GAS anotaba falta:'appCheck' porque el parámetro no llegaba.
 */
export function conIdentidadSiac(
  body: Record<string, unknown>,
  id: { idToken: string; appCheckToken: string }
): Record<string, unknown> {
  const idToken = String(body.idToken || id.idToken || '').trim()
  const yaApp = String(body.appCheckToken || body.appCheck || '').trim()
  return {
    ...body,
    ...(idToken ? { idToken } : {}),
    ...(!yaApp && id.appCheckToken ? { appCheckToken: id.appCheckToken } : {}),
  }
}

async function leerIdentidadCliente_(): Promise<{ idToken: string; appCheckToken: string }> {
  try {
    const mod = await import('./firebase')
    const [idToken, appCheckToken] = await Promise.all([mod.getSiacIdToken(), mod.getSiacAppCheckToken()])
    return { idToken: String(idToken || ''), appCheckToken: String(appCheckToken || '') }
  } catch {
    return { idToken: '', appCheckToken: '' }
  }
}

/** Añade idToken y appCheckToken de la sesión. No lanza. */
export async function adjuntarIdentidadSiac(u: URL): Promise<void> {
  const id = await leerIdentidadCliente_()
  if (id.idToken && !u.searchParams.get('idToken')) u.searchParams.set('idToken', id.idToken)
  aplicarAppCheckSiCabe(u, id.appCheckToken)
}

export function siacGasMissingConfigMessage(): string {
  if (!siacGasUrl()) return 'Sin VITE_SIAC_GAS_URL'
  if (!siacGasToken()) return 'Sin VITE_SIAC_BUZONES_TOKEN'
  return 'API GAS SIAC no configurada'
}

/** Tope práctico de URL para el Web App (idToken + App Check en el query). */
export const SIAC_GAS_JSONP_MAX_URL = 7500

export function urlJsonpExcedeTope(url: string, maxLen = SIAC_GAS_JSONP_MAX_URL): boolean {
  return String(url || '').length > maxLen
}

/**
 * Traduce fallos de transporte (POST/JSONP, timeout, HTML de error) a un mensaje
 * accionable. No cambia errores de negocio (rol, rango, hoja).
 */
export function mensajeFalloTransporteGas(err: unknown): string {
  const raw = (err instanceof Error ? err.message : String(err || '')).trim()
  if (!raw) {
    return 'No se pudo consultar el Web App de GAS SIAC. Pulse Actualizar para reintentar.'
  }
  if (/timeout/i.test(raw)) {
    return 'Se agotó el tiempo de espera al consultar el Web App de GAS SIAC. Pulse Actualizar. Si persiste, el Sheet de planta puede estar tardando demasiado en leerse.'
  }
  if (/Fallo de red JSONP|Fallo de red hacia GAS|Failed to fetch|NetworkError|Network request failed/i.test(raw)) {
    return 'No se pudo consultar el Web App de GAS SIAC (falló la conexión). Pulse Actualizar. Si continúa, revise su red o que el despliegue del Web App esté activo.'
  }
  if (/Respuesta no JSON|no es JSON|página de error/i.test(raw)) {
    return 'El Web App de GAS SIAC no devolvió datos válidos (recibió una página de error). Pulse Actualizar. Si continúa, puede que la lectura del Sheet haya fallado o expirado.'
  }
  if (/URL demasiado larga|excede el tope/i.test(raw)) {
    return 'No se pudo usar el respaldo JSONP porque la URL del Web App quedó demasiado larga. Pulse Actualizar para reintentar por POST.'
  }
  return raw
}

export function esAvisoTransporteGas(aviso?: string | null): boolean {
  const s = String(aviso || '')
  return /GAS SIAC|JSONP|tiempo de espera al consultar el Web App|Fallo de red|no devolvió datos válidos|URL demasiado larga|página de error/i.test(
    s
  )
}

export type SiacGasJsonpOptions = {
  /** Parámetros de query (sin callback). */
  params?: Record<string, string>
  /** Timeout ms (default 20000). */
  timeoutMs?: number
  /**
   * Si true, adjunta VITE_SIAC_BUZONES_TOKEN. Default true (compat con buzones).
   * marcarPrimerAcceso y marcarCierreSesion deben pasar false.
   */
  withSharedToken?: boolean
  /** Default true. Adjunta el ID token y App Check de la sesión Firebase. */
  withIdentity?: boolean
}

/**
 * Llama a ?page=api&action=… via JSONP (mismo contrato que
 * src/modules/callcenter/lib/buzonesCcApi.ts).
 */
export function siacGasJsonp<T = unknown>(
  action: string,
  options: SiacGasJsonpOptions = {}
): Promise<T> {
  const base = siacGasUrl()
  if (!base) {
    return Promise.reject(new Error(siacGasMissingConfigMessage()))
  }
  const timeoutMs = options.timeoutMs ?? 20_000
  const withSharedToken = options.withSharedToken !== false

  return new Promise<T>((resolve, reject) => {
    void (async () => {
    try {
    const cbName = `_siacGasCb_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
    const script = document.createElement('script')
    let settled = false

    const cleanup = () => {
      window.clearTimeout(timer)
      try {
        delete (window as unknown as Record<string, unknown>)[cbName]
      } catch {
        ;(window as unknown as Record<string, unknown>)[cbName] = undefined
      }
      script.remove()
    }

    const finish = (fn: () => void) => {
      if (settled) return
      settled = true
      cleanup()
      fn()
    }

    const timer = window.setTimeout(() => {
      finish(() => reject(new Error('Timeout JSONP hacia GAS SIAC')))
    }, timeoutMs)

    ;(window as unknown as Record<string, (data: unknown) => void>)[cbName] = (data: unknown) => {
      finish(() => resolve(data as T))
    }
    script.onerror = () => {
      finish(() => reject(new Error('Fallo de red JSONP hacia GAS SIAC')))
    }

    const u = new URL(base)
    u.searchParams.set('page', 'api')
    u.searchParams.set('action', action)
    u.searchParams.set('callback', cbName)
    if (options.params) {
      for (const [k, v] of Object.entries(options.params)) {
        if (v) u.searchParams.set(k, v)
      }
    }
    if (withSharedToken) applySiacGasAuth(u)
    if (options.withIdentity !== false) await adjuntarIdentidadSiac(u)

    const src = u.toString()
    if (urlJsonpExcedeTope(src)) {
      finish(() =>
        reject(new Error('URL demasiado larga para JSONP hacia GAS SIAC'))
      )
      return
    }

    script.async = true
    script.src = src
    document.body.appendChild(script)
    } catch (err) {
      reject(err instanceof Error ? err : new Error(String(err)))
    }
    })()
  })
}

/**
 * POST al mismo Web App (`VITE_SIAC_GAS_URL`, …/exec). No abre otra implementación.
 *
 * El cuerpo va como text/plain para que el navegador no haga preflight CORS
 * (application/json sí lo haría, y el Web App de GAS no responde ese OPTIONS).
 * doPost lee e.postData.contents y responde ContentService JSON. fetch sigue
 * el 302 de /exec hacia script.googleusercontent.com, que es la respuesta con
 * Access-Control-Allow-Origin.
 */
export function siacGasPostInit(body: unknown): RequestInit {
  return {
    method: 'POST',
    redirect: 'follow',
    credentials: 'omit',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(body),
  }
}

async function postViaDevProxy_(
  payload: unknown,
  signal: AbortSignal
): Promise<string | null> {
  if (!import.meta.env?.DEV) return null
  const res = await fetch('/api/siac-gas', {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(payload),
    signal,
  })
  const ct = (res.headers.get('content-type') || '').toLowerCase()
  if (ct.includes('text/html')) return null
  const text = (await res.text()).trim()
  if (!text || text.startsWith('<')) return null
  return text
}

function scalarParamsParaJsonp_(body: Record<string, unknown>): Record<string, string> | null {
  const out: Record<string, string> = {}
  for (const [k, v] of Object.entries(body)) {
    if (k === 'action' || k === 'page' || k === 'callback') continue
    if (v == null) continue
    if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') {
      const s = String(v)
      if (s) out[k] = s
      continue
    }
    return null
  }
  return out
}

export async function siacGasPost<T = unknown>(body: unknown, timeoutMs = 60_000): Promise<T> {
  const base = siacGasUrl()
  if (!base) throw new Error('Sin VITE_SIAC_GAS_URL')
  const ctrl = new AbortController()
  const timer = window.setTimeout(() => ctrl.abort(), timeoutMs)
  let payload = body
  if (payload && typeof payload === 'object' && !Array.isArray(payload)) {
    const id = await leerIdentidadCliente_()
    payload = conIdentidadSiac(payload as Record<string, unknown>, id)
  }
  try {
    let trimmed = ''
    try {
      const res = await fetch(base, { ...siacGasPostInit(payload), signal: ctrl.signal })
      trimmed = (await res.text()).trim()
    } catch (directErr) {
      if (directErr instanceof TypeError) {
        const proxied = await postViaDevProxy_(payload, ctrl.signal).catch(() => null)
        if (proxied != null) trimmed = proxied
        else throw directErr
      } else {
        throw directErr
      }
    }
    if (!trimmed || trimmed.startsWith('<')) {
      throw new Error('Puede que la captura ya se haya enviado; revise el chat antes de reintentar.')
    }
    try {
      return JSON.parse(trimmed) as T
    } catch {
      throw new Error('Puede que la captura ya se haya enviado; revise el chat antes de reintentar.')
    }
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new Error('Puede que la captura ya se haya enviado; revise el chat antes de reintentar.')
    }
    if (err instanceof TypeError) {
      throw new Error('Puede que la captura ya se haya enviado; revise el chat antes de reintentar.')
    }
    throw err
  } finally {
    window.clearTimeout(timer)
  }
}

/**
 * POST JSON al mismo /exec para las acciones que antes iban por JSONP
 * (marcas, buzones, notify, lookup, productividad). El cuerpo es text/plain
 * (sin preflight). doPost reenvía a doGet con los mismos parámetros, así que
 * el token estático, el ID token y App Check se exigen igual que en el GET.
 */
export async function siacApiPost<T = unknown>(
  body: Record<string, unknown>,
  timeoutMs = 20_000
): Promise<T> {
  const base = siacGasUrl()
  if (!base) throw new Error(siacGasMissingConfigMessage())
  const ctrl = new AbortController()
  const timer = window.setTimeout(() => ctrl.abort(), timeoutMs)
  const id = await leerIdentidadCliente_()
  const payload = conIdentidadSiac({ page: 'api', ...body }, id)
  const inicioMs = Date.now()
  const intentarJsonp = async (causa: Error): Promise<T> => {
    const action = String(body.action || '').trim()
    const src =
      payload && typeof payload === 'object' && !Array.isArray(payload)
        ? (payload as Record<string, unknown>)
        : body
    const params = scalarParamsParaJsonp_(src)
    if (!action || !params) throw causa
    try {
      return await siacGasJsonp<T>(action, {
        params,
        // El respaldo no suma otra espera completa: usa el tiempo que queda (mínimo 8 s).
        timeoutMs: Math.max(8_000, timeoutMs - (Date.now() - inicioMs)),
        withSharedToken: !('token' in params),
        withIdentity: !params.idToken,
      })
    } catch (jsonpErr) {
      throw new Error(mensajeFalloTransporteGas(jsonpErr))
    }
  }

  try {
    let text = ''
    try {
      const res = await fetch(base, { ...siacGasPostInit(payload), signal: ctrl.signal })
      text = (await res.text()).trim()
    } catch (directErr) {
      if (directErr instanceof TypeError) {
        const proxied = await postViaDevProxy_(payload, ctrl.signal).catch(() => null)
        if (proxied != null) {
          text = proxied
        } else {
          return await intentarJsonp(
            directErr instanceof Error ? directErr : new Error('Fallo de red hacia GAS SIAC')
          )
        }
      } else {
        throw directErr
      }
    }
    if (!text || text.startsWith('<')) {
      return await intentarJsonp(new Error('Respuesta no JSON del Web App'))
    }
    try {
      return JSON.parse(text) as T
    } catch {
      return await intentarJsonp(new Error('Respuesta no JSON del Web App'))
    }
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new Error(mensajeFalloTransporteGas(new Error('Timeout hacia GAS SIAC')))
    }
    if (err instanceof TypeError) {
      throw new Error(mensajeFalloTransporteGas(new Error('Fallo de red hacia GAS SIAC')))
    }
    throw err
  } finally {
    window.clearTimeout(timer)
  }
}

export type RespuestaAccesoSiac = {
  ok: boolean
  rev?: number
  rolesVersion?: number
  codigo?: string
}

/** Asignación de roles y fichas.  */
export async function gestionarAccesoUsuario(
  body: Record<string, unknown>
): Promise<RespuestaAccesoSiac> {
  const ticket = String(body.ticket || '').trim()
  const motivo = String(body.motivo || '').trim()
  if (!ticketSiacValido(ticket) || !motivo) {
    throw new Error('Ticket y motivo son obligatorios. El ticket es SIAC-AAAA-MM-NNNN.')
  }
  const res = await siacGasPost<RespuestaAccesoSiac>({
    action: 'gestionarAccesoUsuario',
    ...body,
    ticket,
    motivo,
  })
  if (!res || res.ok !== true) throw new Error('No se pudo actualizar el acceso.')
  return res
}
