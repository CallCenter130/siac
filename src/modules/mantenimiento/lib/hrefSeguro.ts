/** Solo rutas internas, anclas y http(s)/mailto/tel. Rechaza javascript: y data:. */
export function hrefSeguro(dest: string): string | null {
  const t = dest.trim()
  if (!t || t.length > 500 || /\s/.test(t)) return null
  if (/^(javascript|data|vbscript):/i.test(t)) return null
  if (t.startsWith('//')) return null
  if (t.startsWith('#') || t.startsWith('/') || t.startsWith('?')) return t
  if (/^(https?:\/\/|mailto:|tel:)/i.test(t)) return t
  if (/^[A-Za-z0-9_./?#=&%-]+$/.test(t)) return t
  return null
}
