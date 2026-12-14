import { useEffect, useMemo, useState } from 'react'
import { cargarDirectorioNombresColaboradores } from './directorioColaboradores'
import {
  DIRECTORIO_NOMBRES_VACIO,
  resolverNombreColaborador,
  type DirectorioNombresColaboradores,
  type ReferenciaColaborador,
} from './nombreColaboradorRegistrado'

export type ResolverNombreColaborador = (
  ref: ReferenciaColaborador | string | null | undefined
) => string

/** Normaliza la entrada: un string con @ es correo; sin @ es nombre guardado o usuario. */
export function refDesdeTexto(v: ReferenciaColaborador | string | null | undefined): ReferenciaColaborador {
  if (v == null) return {}
  if (typeof v !== 'string') return v
  const s = v.trim()
  if (s.includes('@') && !s.startsWith('@')) return { email: s }
  return { nombreGuardado: s.replace(/^@+/, ''), usuario: s.replace(/^@+/, '') }
}

/**
 * Hook: carga el directorio de nombres una vez (caché compartida) y devuelve un resolutor
 * estable. Mientras carga, resuelve con nombre guardado / usuario.
 */
export function useDirectorioNombresColaboradores(): {
  directorio: DirectorioNombresColaboradores
  nombreColaborador: ResolverNombreColaborador
  cargado: boolean
} {
  const [directorio, setDirectorio] = useState<DirectorioNombresColaboradores>(DIRECTORIO_NOMBRES_VACIO)
  const [cargado, setCargado] = useState(false)
  useEffect(() => {
    let vivo = true
    void cargarDirectorioNombresColaboradores().then((d) => {
      if (!vivo) return
      setDirectorio(d)
      setCargado(true)
    })
    return () => {
      vivo = false
    }
  }, [])
  const nombreColaborador = useMemo<ResolverNombreColaborador>(
    () => (ref) => resolverNombreColaborador(refDesdeTexto(ref), directorio),
    [directorio]
  )
  return { directorio, nombreColaborador, cargado }
}
