import { useEffect, useMemo, useState } from 'react'
import { subscribePausasDiaAgentePresencial } from '../api/pausasPresencial'
import {
  esEfectivaPresencial,
  pausaPendientePresencial,
  type PausaPresencial,
} from '../lib/pausasPresencial'

/** Pausas del día del agente de Ventanilla / Toma Turno, en vivo. */
export function usePausasPresencialAgente(uid?: string) {
  const [rows, setRows] = useState<PausaPresencial[]>([])
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    if (!uid) {
      setRows([])
      return
    }
    return subscribePausasDiaAgentePresencial(
      uid,
      (r) => {
        setRows(r)
        setError(null)
      },
      (e) => setError(e.message)
    )
  }, [uid])
  return useMemo(() => {
    const abiertas = rows.filter((p) => !p.endedAt && esEfectivaPresencial(p))
    const impuesta = abiertas.find((p) => p.impuesta) ?? null
    const propia = abiertas.find((p) => !p.impuesta) ?? null
    return {
      rows,
      error,
      impuesta,
      propia,
      pendiente: pausaPendientePresencial(rows),
      /** El agente no debe llamar siguientes mientras tenga cualquier pausa vigente. */
      enPausa: !!(impuesta || propia),
    }
  }, [rows, error])
}
