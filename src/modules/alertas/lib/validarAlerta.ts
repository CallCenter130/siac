import { SIAC_ROLES } from '../../../core/auth/roles'
import { ALERTA_SECCIONES } from '../types'

const SECCIONES = new Set<string>(ALERTA_SECCIONES.map((s) => s.id))
const ROLES = new Set<string>(SIAC_ROLES)
const ESTADOS = new Set(['borrador', 'pendiente_aprobacion', 'publicado', 'rechazado'])
const MODOS = new Set(['todos', 'uids'])

export type AlertaEntrada = {
  titulo: string
  mensaje: string
  seccion: string
  linkTo?: string
  prioridad?: number
  rolesAudience?: string[]
  sedeIds?: string[]
  direccionIds?: string[]
  jefaturaIds?: string[]
  audienceMode?: string
  audienceUids?: string[]
  estadoPublicacion?: string
  rechazoMotivo?: string | null
}

/** Ruta interna. Acepta `?`, `#` y `.`. Rechaza esquemas y dominios externos. */
export function enlaceInternoOk(link: string): boolean {
  if (!link || link.length > 180) return false
  if (/[\s<>"'\\]/.test(link)) return false
  if (link.startsWith('//')) return false
  if (/^(javascript|data|vbscript):/i.test(link)) return false
  if (/^[a-z][a-z0-9+.-]*:/i.test(link)) return false
  if (!link.startsWith('/')) return false
  return /^\/[A-Za-z0-9/_\-.]*([?#][A-Za-z0-9/_\-.:%=&+~#]*)?$/.test(link)
}

function listaCorta(nombre: string, valores: string[] | undefined, max: number, patron: RegExp): void {
  const lista = valores || []
  if (lista.length > max) throw new Error(`${nombre} supera el máximo permitido.`)
  for (const valor of lista) {
    if (!patron.test(valor)) throw new Error(`${nombre} contiene un valor no permitido.`)
  }
}

/** Tipos, largos y listas permitidas antes de escribir `alertasSiac`. */
export function validarAlertaEntrada(input: AlertaEntrada): void {
  const titulo = input.titulo.trim()
  const mensaje = input.mensaje.trim()
  if (!titulo || titulo.length > 140) throw new Error('El título debe tener entre 1 y 140 caracteres.')
  if (!mensaje || mensaje.length > 4000) throw new Error('El mensaje debe tener entre 1 y 4000 caracteres.')
  if (!SECCIONES.has(input.seccion)) throw new Error('Sección no permitida.')
  const link = (input.linkTo || '').trim()
  if (link && !enlaceInternoOk(link)) {
    throw new Error('El enlace debe ser una ruta interna del sistema.')
  }
  if (input.prioridad != null) {
    if (!Number.isInteger(input.prioridad) || input.prioridad < 0 || input.prioridad > 999) {
      throw new Error('La prioridad debe ser un entero entre 0 y 999.')
    }
  }
  const roles = input.rolesAudience || []
  if (roles.length > 20) throw new Error('Demasiados roles en la audiencia.')
  for (const rol of roles) {
    if (!ROLES.has(rol)) throw new Error('Rol de audiencia no permitido.')
  }
  const id = /^[A-Za-z0-9_-]{1,80}$/
  listaCorta('Sedes', input.sedeIds, 40, id)
  listaCorta('Direcciones', input.direccionIds, 40, id)
  listaCorta('Jefaturas', input.jefaturaIds, 40, id)
  if (input.audienceMode && !MODOS.has(input.audienceMode)) {
    throw new Error('Modo de audiencia no permitido.')
  }
  listaCorta('Destinatarios', input.audienceUids, 300, /^[A-Za-z0-9]{1,128}$/)
  if (input.estadoPublicacion && !ESTADOS.has(input.estadoPublicacion)) {
    throw new Error('Estado de publicación no permitido.')
  }
  if (input.rechazoMotivo && input.rechazoMotivo.length > 300) {
    throw new Error('El motivo de rechazo es demasiado largo.')
  }
}
