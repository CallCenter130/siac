/**
 * Nombre visible de un colaborador «según registro» (ficha del usuario en `users`).
 *
 * Formato único en todo SIAC: «NOMBRES APELLIDOS» en mayúsculas, en el mismo orden en que se
 * captura y se muestra en Mantenimiento → Usuarios (primero nombres, luego apellidos).
 *
 * Resolución (en orden):
 *  1. Registro del colaborador en el directorio (por uid, por correo o por usuario = parte antes de @),
 *     si tiene nombres o apellidos.
 *  2. Nombre guardado en el registro histórico (p. ej. `agenteNombre` de una gestión), si no es solo
 *     el usuario del correo. Si viene en formato «APELLIDOS, NOMBRES» (ranking antiguo) se reordena.
 *  3. Usuario del correo en mayúsculas (último recurso).
 *
 * Lógica pura: sin Firestore ni React.
 */

export type UsuarioRegistroNombre = {
  uid?: string
  email?: string
  nombres?: string
  apellidos?: string
}

export type DirectorioNombresColaboradores = {
  porUid: Map<string, string>
  porEmail: Map<string, string>
  /** Parte local del correo → nombre. Solo si es única (dos correos con el mismo usuario no se usan). */
  porUsuario: Map<string, string>
}

export type ReferenciaColaborador = {
  uid?: string | null
  email?: string | null
  /** Usuario (parte antes de @) si no se conoce el correo. */
  usuario?: string | null
  /** Nombre guardado en el registro (histórico). */
  nombreGuardado?: string | null
}

function limpio(v: unknown): string {
  return String(v ?? '').trim().replace(/\s+/g, ' ')
}

function mayus(v: string): string {
  return v.toLocaleUpperCase('es')
}

/** «NOMBRES APELLIDOS» en mayúsculas; '' si no hay ninguno. */
export function formatearNombreRegistroCc(nombres?: string, apellidos?: string): string {
  const partes = [limpio(nombres), limpio(apellidos)].filter(Boolean)
  return mayus(partes.join(' '))
}

export function usuarioDeEmail(email: string): string {
  const e = limpio(email).toLowerCase()
  return e.includes('@') ? e.split('@')[0] : e
}

/** Último recurso: usuario del correo en mayúsculas, separadores → espacio (MTORRES, TATIANA ROJAS). */
export function nombreDesdeUsuarioColaborador(emailOUsuario: string): string {
  const u = usuarioDeEmail(emailOUsuario)
  return mayus(u.replace(/[._-]+/g, ' ').trim()) || mayus(limpio(emailOUsuario))
}

export function construirDirectorioNombres(
  usuarios: UsuarioRegistroNombre[]
): DirectorioNombresColaboradores {
  const porUid = new Map<string, string>()
  const porEmail = new Map<string, string>()
  const porUsuario = new Map<string, string>()
  const usuarioAmbiguo = new Set<string>()
  for (const u of usuarios) {
    const nombre = formatearNombreRegistroCc(u.nombres, u.apellidos)
    if (!nombre) continue
    const uid = limpio(u.uid)
    const email = limpio(u.email).toLowerCase()
    if (uid) porUid.set(uid, nombre)
    if (email) {
      porEmail.set(email, nombre)
      const usuario = usuarioDeEmail(email)
      if (usuario) {
        const previo = porUsuario.get(usuario)
        if (previo && previo !== nombre) usuarioAmbiguo.add(usuario)
        porUsuario.set(usuario, nombre)
      }
    }
  }
  for (const u of usuarioAmbiguo) porUsuario.delete(u)
  return { porUid, porEmail, porUsuario }
}

export const DIRECTORIO_NOMBRES_VACIO: DirectorioNombresColaboradores = {
  porUid: new Map(),
  porEmail: new Map(),
  porUsuario: new Map(),
}

/**
 * Reordena un nombre guardado: «APELLIDOS, NOMBRES» → «NOMBRES APELLIDOS». Sin coma se deja igual.
 * Devuelve mayúsculas.
 */
export function normalizarNombreGuardado(nombre: string): string {
  const n = limpio(nombre)
  const partes = n.split(',')
  if (partes.length === 2 && limpio(partes[0]) && limpio(partes[1])) {
    return mayus(`${limpio(partes[1])} ${limpio(partes[0])}`)
  }
  return mayus(n)
}

/** ¿El nombre guardado es solo el usuario del correo (o el correo)? */
function esSoloUsuario(nombre: string, usuario: string, email: string): boolean {
  const n = nombre.toLowerCase().replace(/[._\-\s]+/g, '')
  if (!n) return true
  if (email && n === email.toLowerCase()) return true
  return Boolean(usuario) && n === usuario.replace(/[._-]+/g, '')
}

export function resolverNombreColaborador(
  ref: ReferenciaColaborador,
  dir?: DirectorioNombresColaboradores | null
): string {
  const uid = limpio(ref.uid)
  let email = limpio(ref.email).toLowerCase()
  let usuario = limpio(ref.usuario).toLowerCase()
  // A veces se guarda el correo en el campo de nombre o el usuario como «@usuario».
  if (!email && usuario.includes('@')) email = usuario
  usuario = usuario.replace(/^@+/, '')
  if (!usuario && email) usuario = usuarioDeEmail(email)

  if (dir) {
    const porUid = uid ? dir.porUid.get(uid) : undefined
    if (porUid) return porUid
    const porEmail = email ? dir.porEmail.get(email) : undefined
    if (porEmail) return porEmail
    const porUsuario = usuario ? dir.porUsuario.get(usuario) : undefined
    if (porUsuario) return porUsuario
  }

  const guardado = limpio(ref.nombreGuardado)
  if (guardado && !guardado.includes('@') && !esSoloUsuario(guardado, usuario, email)) {
    return normalizarNombreGuardado(guardado)
  }
  if (guardado.includes('@')) {
    // nombre guardado es un correo
    const u = usuarioDeEmail(guardado)
    const porUsuario = dir?.porUsuario.get(u) ?? dir?.porEmail.get(guardado.toLowerCase())
    if (porUsuario) return porUsuario
  }
  return nombreDesdeUsuarioColaborador(email || usuario || guardado)
}
