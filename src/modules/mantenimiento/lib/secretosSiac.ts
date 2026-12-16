/**
 * Secretos del sistema (Mantenimiento SIAC, solo ROOT). Lista cerrada de nombres: debe
 * coincidir con SIAC_SECRETOS_DEF_ en gas/siac/SecretosSiac.js (ver tests/secretosSiac.test.mjs).
 * Aquí solo hay nombres, etiquetas y reglas de validación: nunca valores.
 */

export type SecretoSiacDef = {
  nombre: string
  etiqueta: string
  min: number
  rotable?: boolean
  webhook?: boolean
  ayuda?: string
}

export const SECRETOS_SIAC: SecretoSiacDef[] = [
  {
    nombre: 'SIAC_API_TOKEN',
    etiqueta: 'Token estático de la Web API (solo servicios)',
    min: 16,
    rotable: true,
    ayuda:
      'La app web ya no lo usa: autentica con el ID token de Firebase de cada usuario. GAS solo lo acepta en acciones marcadas para servicios (hoy ninguna), así que puede borrarse.',
  },
  { nombre: 'SIAC_BUZONES_TOKEN', etiqueta: 'Token estático de la Web API (alias, solo servicios)', min: 16 },
  { nombre: 'SIAC_API_TOKEN_ANTERIOR', etiqueta: 'Token estático anterior de la Web API (rotación)', min: 16 },
  {
    nombre: 'SICAP_SERVICE_TOKEN',
    etiqueta: 'Token de servicio SICAP → SIAC',
    min: 16,
    rotable: true,
    ayuda: 'Al rotar, entregue el nuevo valor a SICAP por un canal seguro; el anterior se acepta hasta que lo borre.',
  },
  { nombre: 'SICAP_SERVICE_TOKEN_ANTERIOR', etiqueta: 'Token anterior de servicio SICAP (rotación)', min: 16 },
  {
    nombre: 'SIAC_ROLES_PUSH_TOKEN',
    etiqueta: 'Token del envío de roles SIAC → SICAP',
    min: 32,
    rotable: true,
    ayuda: 'Mínimo 32 caracteres y distinto del token de servicio SICAP.',
  },
  { nombre: 'SIAC_ROLES_PUSH_TOKEN_ANTERIOR', etiqueta: 'Token anterior del envío de roles (rotación)', min: 32 },
  { nombre: 'CHAT_CAPTURAS_WEBHOOK_URL', etiqueta: 'Webhook de Google Chat (capturas)', min: 40, webhook: true },
  { nombre: 'NUM_LOOKUP_API_KEY', etiqueta: 'Clave del servicio de consulta de números', min: 8 },
  { nombre: 'FIREBASE_WEB_API_KEY', etiqueta: 'apiKey web de Firebase', min: 20, ayuda: 'Es pública por diseño (va en la app web).' },
]

export const SECRETOS_SIAC_REAUTH_SEG = 300

export function secretoSiacDef(nombre: string): SecretoSiacDef | undefined {
  return SECRETOS_SIAC.find((s) => s.nombre === nombre)
}

const WEBHOOK_CHAT = /^https:\/\/chat\.googleapis\.com\/v1\/spaces\/[A-Za-z0-9_-]+\/messages\?/

/** '' si el valor sirve; si no, el motivo (sin repetir el valor). Misma regla que GAS. */
export function validarValorSecretoSiac(nombre: string, valor: string): string {
  const def = secretoSiacDef(nombre)
  if (!def) return 'Nombre no permitido.'
  const v = String(valor ?? '')
  if (v !== v.trim()) return 'El valor no puede empezar ni terminar con espacios.'
  if (v.length < def.min) return 'El valor debe tener al menos ' + def.min + ' caracteres.'
  if (v.length > 4096) return 'El valor es demasiado largo.'
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001f\u007f]/.test(v)) return 'El valor tiene caracteres de control.'
  if (def.webhook) {
    if (v.length > 2000 || !WEBHOOK_CHAT.test(v) || !v.includes('key=') || !v.includes('token=')) {
      return 'No es un webhook de Google Chat válido.'
    }
  } else if (/\s/.test(v)) {
    return 'El valor no puede tener espacios.'
  }
  return ''
}

/** true si la última autenticación (segundos epoch) tiene menos de 5 min (con 20 s de margen). */
export function reautenticacionVigente(authTimeSeg: number, ahoraSeg: number): boolean {
  if (!Number.isFinite(authTimeSeg) || authTimeSeg <= 0) return false
  const edad = ahoraSeg - authTimeSeg
  return edad >= -60 && edad < SECRETOS_SIAC_REAUTH_SEG - 20
}

export type EstadoSecretoSiac = {
  nombre: string
  etiqueta: string
  configurado: boolean
  almacen: 'cifrado' | 'scriptProperties' | 'ninguno'
  actualizadoEn: string
  actualizadoPor: string
  huella: string
  rotable: boolean
}

export type AuditoriaSecretoSiac = {
  fecha: string
  nombre: string
  accion: string
  email: string
  origen: string
  huella: string
}
