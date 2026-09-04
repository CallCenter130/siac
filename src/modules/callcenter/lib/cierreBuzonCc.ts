/**
 * Reglas de cierre Gmail al finalizar una gestión de buzón.
 * ABIERTA / EN_PROCESO no responden al ciudadano (escalamiento interno).
 */
export type AccionCierreBuzon = {
  responderRemitente: boolean
  marcarLeido: boolean
}

export function decidirCierreBuzon(
  estado: string,
  opts?: { forzarResponder?: boolean; forzarLeido?: boolean }
): AccionCierreBuzon {
  const e = String(estado || '').trim().toUpperCase()
  const responderDefault = e === 'CERRADA'
  return {
    responderRemitente:
      opts?.forzarResponder !== undefined ? opts.forzarResponder : responderDefault,
    marcarLeido: opts?.forzarLeido !== undefined ? opts.forzarLeido : true,
  }
}

export function esEstadoSeguimientoBuzon(estado?: string): boolean {
  const e = String(estado || '').trim().toUpperCase()
  return e === 'ABIERTA' || e === 'EN_PROCESO'
}
