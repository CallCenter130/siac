import { useCallback } from 'react'
import { useSearchParams } from 'react-router-dom'
import type { FuenteFiltro } from './parseCodigoTrabajo'
import {
  parseNormativaSearch,
  type SeccionNormativa,
} from './normativaNav'

/** Lee y escribe `?seccion=` y `?fuente=` en la URL, al estilo de Manuales (`?seccion=` / `?doc=`). */
export function useNormativaSearch() {
  const [params, setParams] = useSearchParams()
  const parsed = parseNormativaSearch(params)

  const abrirSeccion = useCallback(
    (seccion: SeccionNormativa, opts?: { fuente?: FuenteFiltro | null; replace?: boolean }) => {
      const next = new URLSearchParams()
      next.set('seccion', seccion)
      if (opts?.fuente && opts.fuente !== 'todos') next.set('fuente', opts.fuente)
      setParams(next, { replace: opts?.replace ?? false })
    },
    [setParams],
  )

  const setFuente = useCallback(
    (fuente: FuenteFiltro, opts?: { replace?: boolean }) => {
      const next = new URLSearchParams(params)
      if (!fuente || fuente === 'todos') next.delete('fuente')
      else next.set('fuente', fuente)
      setParams(next, { replace: opts?.replace ?? true })
    },
    [params, setParams],
  )

  return {
    seccion: parsed.seccion,
    fuente: parsed.fuente,
    abrirSeccion,
    setFuente,
  }
}
