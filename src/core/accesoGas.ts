/** Acceso de usuarios por GAS. Apagado hasta después de E3. Solo el valor true lo enciende. */
export function accesoGasActivo(): boolean {
  return String(import.meta.env.VITE_SIAC_ACCESO_GAS || '').trim().toLowerCase() === 'true'
}
