/**
 * Consulta / alta ATUS por DUI (doc 28).
 *
 * El navegador NO puede hacer fetch directo a script.google.com (CORS + 302).
 * - Dev: VITE_ATUS_LOOKUP_URL=/api/atus → proxy Vite → ATUS_UPSTREAM_URL
 * - Si la URL es script.google.com: JSONP (script tag, sin CORS)
 */
import type { DatosDuiPdf417 } from './duiPdf417'
import { duiValido, normalizarDui } from './duiPdf417'

export interface AtusLookupResultado {
  /** `null` = lookup apagado o no disponible. */
  registrado: boolean | null
  nombre?: string
  verificado: boolean
  mensaje?: string
}

export interface AtusRegistroResultado {
  ok: boolean
  mensaje?: string
}

const ATUS_ENABLED = String(import.meta.env.VITE_ATUS_LOOKUP_ENABLED || 'N').toUpperCase() === 'S'
const ATUS_URL = String(import.meta.env.VITE_ATUS_LOOKUP_URL || '').trim()

function esUrlGoogleApps(url: string): boolean {
  return /script\.google\.com/i.test(url)
}

/** JSONP — Apps Script no envía Access-Control-Allow-Origin; el tag <script> sí carga. */
function jsonp<T extends Record<string, unknown>>(url: string, timeoutMs = 8000): Promise<T> {
  return new Promise((resolve, reject) => {
    const cb = `__atusCb_${Date.now()}_${Math.floor(Math.random() * 1e6)}`
    const script = document.createElement('script')
    let settled = false

    const cleanup = () => {
      window.clearTimeout(timer)
      delete (window as unknown as Record<string, unknown>)[cb]
      script.remove()
    }

    const timer = window.setTimeout(() => {
      if (settled) return
      settled = true
      cleanup()
      reject(new Error('ATUS timeout'))
    }, timeoutMs)

    ;(window as unknown as Record<string, unknown>)[cb] = (data: T) => {
      if (settled) return
      settled = true
      cleanup()
      resolve(data)
    }

    const sep = url.includes('?') ? '&' : '?'
    script.src = `${url}${sep}callback=${encodeURIComponent(cb)}`
    script.onerror = () => {
      if (settled) return
      settled = true
      cleanup()
      reject(new Error('ATUS JSONP failed'))
    }
    document.head.appendChild(script)
  })
}

async function atusGetJson(url: string): Promise<Record<string, unknown>> {
  if (esUrlGoogleApps(url)) {
    return jsonp(url)
  }
  const ctrl = new AbortController()
  const timer = window.setTimeout(() => ctrl.abort(), 8000)
  try {
    const res = await fetch(url, { signal: ctrl.signal, redirect: 'follow' })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    return (await res.json()) as Record<string, unknown>
  } finally {
    window.clearTimeout(timer)
  }
}

async function atusPostJson(url: string, body: Record<string, unknown>): Promise<Record<string, unknown>> {
  // Sin CORS: registrar vía GET + JSONP cuando el destino es Apps Script.
  if (esUrlGoogleApps(url)) {
    const u = new URL(url)
    u.searchParams.set('accion', 'registrar')
    for (const [k, v] of Object.entries(body)) {
      if (v !== undefined && v !== null && k !== 'accion') u.searchParams.set(k, String(v))
    }
    return jsonp(u.toString())
  }
  const ctrl = new AbortController()
  const timer = window.setTimeout(() => ctrl.abort(), 8000)
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: ctrl.signal,
      body: JSON.stringify(body),
      redirect: 'follow',
    })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    return (await res.json()) as Record<string, unknown>
  } finally {
    window.clearTimeout(timer)
  }
}

export async function consultarAtus(dui: string): Promise<AtusLookupResultado> {
  const normalizado = normalizarDui(dui)
  if (!duiValido(normalizado)) {
    return { registrado: null, verificado: false, mensaje: 'DUI incompleto' }
  }
  if (!ATUS_ENABLED || !ATUS_URL) {
    return {
      registrado: null,
      verificado: false,
      mensaje:
        'Verificación en ATUS requerida — no se puede continuar sin consultar el registro',
    }
  }

  try {
    const url = new URL(ATUS_URL, window.location.origin)
    url.searchParams.set('dui', normalizado)
    const data = await atusGetJson(url.toString())
    if (data.error && data.registrado === undefined) {
      return {
        registrado: null,
        verificado: false,
        mensaje: String(data.error),
      }
    }
    return {
      registrado: Boolean(data.registrado),
      nombre: data.nombre ? String(data.nombre) : undefined,
      verificado: true,
    }
  } catch {
    return {
      registrado: null,
      verificado: false,
      mensaje: 'No se pudo consultar ATUS — no se puede continuar sin verificar el DUI',
    }
  }
}

/**
 * Alta automática cuando el PDF417 trae datos suficientes para el formulario ATUS (doc 28).
 */
export async function registrarEnAtus(datos: DatosDuiPdf417): Promise<AtusRegistroResultado> {
  if (!datos.suficientesParaAtus) {
    return { ok: false, mensaje: 'Datos del DUI incompletos para registro automático' }
  }
  if (!ATUS_ENABLED || !ATUS_URL) {
    return { ok: false, mensaje: 'Registro ATUS desactivado' }
  }

  try {
    const url = new URL(ATUS_URL, window.location.origin)
    const data = await atusPostJson(url.toString(), {
      accion: 'registrar',
      dui: datos.dui,
      nombres: datos.nombres,
      apellidos: datos.apellidos,
      nombreCompleto: datos.nombreCompleto,
      fechaNacimiento: datos.fechaNacimiento,
      sexo: datos.sexo,
    })
    return { ok: data.ok !== false, mensaje: data.mensaje ? String(data.mensaje) : undefined }
  } catch {
    return { ok: false, mensaje: 'No se pudo registrar en ATUS automáticamente' }
  }
}

export { duiValido, normalizarDui } from './duiPdf417'
