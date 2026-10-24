/** Acceso de usuarios por GAS. Apagado hasta después de E3. Solo el valor true lo enciende. */
export function accesoGasActivo(): boolean {
  return String(import.meta.env.VITE_SIAC_ACCESO_GAS || '').trim().toLowerCase() === 'true'
}

export const MENSAJE_BANDERA_ACCESO_APAGADA =
  'Permiso denegado con VITE_SIAC_ACCESO_GAS apagada. Las reglas E4 no aceptan esta escritura directa (ficha sin sede, usuarios, invitaciones o borrados). Encienda la bandera, publíquela en Hosting y verifíquela. Mientras E4 esté en vigor no se apaga: el rollback es publicar reglas-e2 primero. No se guardó nada.'

/** Con la bandera apagada, un permission-denied de E4 se explica. Si la bandera está encendida, no sustituye el error. */
export function mensajeSiBanderaApagada(err: unknown): Error | null {
  if (accesoGasActivo()) return null
  const code =
    err && typeof err === 'object' && 'code' in err ? String((err as { code: unknown }).code) : ''
  const texto = err instanceof Error ? err.message : String(err || '')
  const denegado =
    code === 'permission-denied' || /permission-denied|Missing or insufficient permissions/i.test(texto)
  if (!denegado) return null
  return new Error(MENSAJE_BANDERA_ACCESO_APAGADA)
}
