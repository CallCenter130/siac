/**
 * Firestore rechaza `undefined` en cualquier nivel (también dentro de mapas/arrays).
 * Los opcionales se omiten; `null` se conserva.
 */

export function sinUndefinedDeep(value: unknown): unknown {
  if (value === undefined) return undefined
  if (value === null || typeof value !== 'object') return value
  if (Array.isArray(value)) {
    return value
      .map((item) => sinUndefinedDeep(item))
      .filter((item) => item !== undefined)
  }
  const out: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if (v === undefined) continue
    const cleaned = sinUndefinedDeep(v)
    if (cleaned !== undefined) out[k] = cleaned
  }
  return out
}

export function sinUndefined<T extends Record<string, unknown>>(obj: T): Record<string, unknown> {
  return sinUndefinedDeep(obj) as Record<string, unknown>
}
