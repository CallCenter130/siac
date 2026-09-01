/** Link directo al módulo Normativa completo — análogo a `/calculadora`, `/buscador` y `/tv`. */
export function normativaPath(): string {
  return '/normativa'
}

export function normativaAbsoluteLink(): string {
  if (typeof window === 'undefined') return normativaPath()
  return `${window.location.origin}${normativaPath()}`
}
