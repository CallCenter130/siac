/** Arma la entrada de historial del turno, sin Firebase.  */

const CAMPOS_VIGILADOS = ['estado', 'colaId', 'puestoId', 'agenteEmail', 'prioridad', 'servicioId']

export function armarEntradaHistorialTurno(
  antes: Record<string, unknown>,
  cambios: Record<string, unknown>,
  actor: { uid: string; email: string }
): {
  clave: string
  campos: string[]
  antes: Record<string, unknown>
  despues: Record<string, unknown>
  actorUid: string
  actorEmail: string
} {
  const previo =
    antes.historial && typeof antes.historial === 'object' && !Array.isArray(antes.historial)
      ? (antes.historial as Record<string, unknown>)
      : {}
  const clave = String(Object.keys(previo).length + 1)
  const campos = Object.keys(cambios).filter((k) => {
    if (k === 'historial') return false
    // Ausente y null no son lo mismo: null sobre un campo que no estaba sí es cambio.
    if (!(k in antes)) return true
    return JSON.stringify(antes[k]) !== JSON.stringify(cambios[k])
  })
  const antesCampos: Record<string, unknown> = {}
  const despuesCampos: Record<string, unknown> = {}
  for (const k of CAMPOS_VIGILADOS) {
    if (!campos.includes(k)) continue
    antesCampos[k] = antes[k] ?? null
    despuesCampos[k] = cambios[k] ?? null
  }
  return {
    clave,
    campos,
    antes: antesCampos,
    despues: despuesCampos,
    actorUid: actor.uid,
    actorEmail: actor.email.trim().toLowerCase(),
  }
}
