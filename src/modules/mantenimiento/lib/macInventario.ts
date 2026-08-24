/** Normaliza MAC de inventario TI a `AA:BB:CC:DD:EE:FF`. Vacío si inválida. */
export function normalizarMacInventario(raw: string): string {
  const compact = raw.trim().replace(/[^0-9A-Fa-f]/g, '').toUpperCase()
  if (!/^[0-9A-F]{12}$/.test(compact)) return ''
  return compact.match(/.{2}/g)!.join(':')
}

export function macInventarioValida(raw: string): boolean {
  return normalizarMacInventario(raw) !== ''
}
