/**
 * Lectura del token de App Check con un solo reintento.
 * El SDK (`ReCaptchaEnterpriseProvider`) a veces falla la primera vez: el script
 * enterprise acaba de cargar, o `succeeded` aún no está en true cuando `execute()`
 * ya resolvió. Un segundo intento suele alcanzar el token en caché del SDK.
 * No inventa un token: si los dos intentos fallan, devuelve ''.
 */

export type LeerToken = () => Promise<string>

let enVuelo: Promise<string> | null = null
let avisoEmitido = false

export function codigoErrorAppCheck(err: unknown): string {
  if (err && typeof err === 'object' && 'code' in err) {
    const code = String((err as { code?: unknown }).code || '').trim()
    if (code) return code.slice(0, 80)
  }
  return 'error'
}

/** Un aviso por carga de página. Nunca incluye el token ni la site key. */
export function avisarAppCheckSinToken(code: string, log: (m: string) => void = console.warn): void {
  if (avisoEmitido) return
  avisoEmitido = true
  log('[SIAC] App Check sin token (' + code + ')')
}

export function reiniciarAvisoAppCheck(): void {
  avisoEmitido = false
}

async function leerUna(leer: LeerToken): Promise<{ token: string; code: string }> {
  try {
    const token = String((await leer()) || '').trim()
    return { token, code: token ? '' : 'vacio' }
  } catch (err) {
    return { token: '', code: codigoErrorAppCheck(err) }
  }
}

export async function leerTokenAppCheckConReintento(
  leer: LeerToken,
  esperar: (ms: number) => Promise<void> = (ms) => new Promise((r) => setTimeout(r, ms)),
  pausaMs = 400
): Promise<string> {
  const primero = await leerUna(leer)
  if (primero.token) return primero.token
  await esperar(pausaMs)
  const segundo = await leerUna(leer)
  if (segundo.token) return segundo.token
  avisarAppCheckSinToken(segundo.code || primero.code || 'vacio')
  return ''
}

/** Las llamadas paralelas (primer acceso + buzón) comparten el mismo intento. */
export function tokenAppCheckUnico(
  leer: LeerToken,
  esperar?: (ms: number) => Promise<void>,
  pausaMs?: number
): Promise<string> {
  if (!enVuelo) {
    enVuelo = leerTokenAppCheckConReintento(leer, esperar, pausaMs).finally(() => {
      enVuelo = null
    })
  }
  return enVuelo
}
