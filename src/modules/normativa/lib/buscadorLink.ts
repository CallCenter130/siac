/** Link directo Buscador de normativas — análogo a `/calculadora` y `/tv`, con correo autorizado. */
export function buscadorPath(): string {
  return '/buscador'
}

export function buscadorAbsoluteLink(): string {
  if (typeof window === 'undefined') return buscadorPath()
  return `${window.location.origin}${buscadorPath()}`
}
