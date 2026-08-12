/** Link directo Calculadora Laboral — análogo a `/tv`, pero con correo autorizado. */
export function calculadoraPath(): string {
  return '/calculadora'
}

export function calculadoraAbsoluteLink(): string {
  if (typeof window === 'undefined') return calculadoraPath()
  return `${window.location.origin}${calculadoraPath()}`
}
