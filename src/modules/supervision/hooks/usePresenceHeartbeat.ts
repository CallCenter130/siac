import { useEffect, useMemo, useRef } from 'react'
import { latirPresencia } from '../api/presence'

const MS_LATIDO = 2 * 60_000

/**
 * Publica presencia mientras Ventanilla está montada.
 * Latido cada 2 min + uno inmediato al montar/cambiar contexto.
 */
export function usePresenceHeartbeat(input: {
  uid?: string
  email?: string
  sedeId: string
  direccionId?: string
  colaIds: string[]
  puestoId?: string
  puestoEtiqueta?: string
  enabled?: boolean
}) {
  const sessionId = useMemo(
    () =>
      typeof crypto !== 'undefined' && 'randomUUID' in crypto
        ? crypto.randomUUID()
        : `s-${Date.now()}`,
    []
  )
  const firma = [
    input.uid,
    input.email,
    input.sedeId,
    input.direccionId,
    input.colaIds.join(','),
    input.puestoId,
    input.puestoEtiqueta,
    input.enabled !== false ? '1' : '0',
  ].join('|')
  const firmaRef = useRef(firma)
  firmaRef.current = firma

  useEffect(() => {
    if (input.enabled === false || !input.uid || !input.sedeId) return

    let cancelled = false
    const emitir = () => {
      if (cancelled) return
      void latirPresencia({
        uid: input.uid!,
        email: input.email || '',
        sedeId: input.sedeId,
        direccionId: input.direccionId,
        colaIds: input.colaIds,
        puestoId: input.puestoId,
        puestoEtiqueta: input.puestoEtiqueta,
        sessionId,
      }).catch(() => undefined)
    }

    emitir()
    const id = window.setInterval(emitir, MS_LATIDO)
    return () => {
      cancelled = true
      window.clearInterval(id)
    }
    // firma agrupa todas las deps operativas relevantes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [firma, sessionId])
}
