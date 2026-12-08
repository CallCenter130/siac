import { useCallback, useEffect, useRef, useState } from 'react'
import { segundosCaptura } from '../lib/tiempoCapturaCc'

/**
 * Reloj de captura de la gestión (ver lib/tiempoCapturaCc.ts para la definición de inicio/fin).
 * Solo estado local: un setInterval de 1 s mientras hay captura en curso; cero lecturas ni
 * escrituras en Firestore. El inicio se guarda también en un ref para leerlo al guardar sin
 * depender del último render.
 */
export function useTiempoCapturaCc() {
  const inicioRef = useRef<number | null>(null)
  const [inicioMs, setInicioMs] = useState<number | null>(null)
  const [ahoraMs, setAhoraMs] = useState(() => Date.now())

  useEffect(() => {
    if (inicioMs == null) return
    setAhoraMs(Date.now())
    const id = window.setInterval(() => setAhoraMs(Date.now()), 1000)
    return () => window.clearInterval(id)
  }, [inicioMs])

  /** Inicia solo si no hay captura en curso (primer campo tocado). */
  const iniciarSiNoIniciada = useCallback(() => {
    if (inicioRef.current != null) return
    const t = Date.now()
    inicioRef.current = t
    setInicioMs(t)
  }, [])

  /** Inicia o reinicia (llamada o correo nuevo cargado en el formulario). */
  const reiniciar = useCallback(() => {
    const t = Date.now()
    inicioRef.current = t
    setInicioMs(t)
  }, [])

  /** Apaga el reloj (tras guardar o limpiar). */
  const detener = useCallback(() => {
    inicioRef.current = null
    setInicioMs(null)
  }, [])

  return {
    activo: inicioMs != null,
    segundos: segundosCaptura(inicioMs, ahoraMs),
    inicioActualMs: () => inicioRef.current,
    iniciarSiNoIniciada,
    reiniciar,
    detener,
  }
}
