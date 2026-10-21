/**
 * Área Call Center del shell de personal.
 * App.tsx monta la misma página en /callcenter, /call y /cc.
 * /supervision es otro módulo aunque lo use un supervisor CC.
 */
export function esRutaCallCenter(pathname: string): boolean {
  const path = String(pathname || '')
    .split('?')[0]
    .split('#')[0]
    .replace(/\/+$/, '') || '/'
  return (
    path === '/callcenter' ||
    path.startsWith('/callcenter/') ||
    path === '/call' ||
    path === '/cc'
  )
}
