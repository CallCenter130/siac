import { useCallback, useEffect, useMemo, useState } from 'react'
import type { ColaState } from '@/types/turnos'
import { colaStateDelDia, fechaOperativa, fetchTurnosDelDia, subscribeColaState } from '../api/turnos'
import type { Turno } from '@/types/turnos'

/**
 * Fecha operativa vigente, revisada cada minuto (reloj local, sin lecturas Firestore).
 * Una TV de sala queda encendida toda la noche: al cruzar la medianoche no llega ningún
 * snapshot nuevo, así que sin este chequeo seguiría pintando la fila del día anterior.
 */
export function useFechaOperativa(): string {
  const [fecha, setFecha] = useState(() => fechaOperativa())
  useEffect(() => {
    const id = window.setInterval(() => {
      const hoy = fechaOperativa()
      setFecha((prev) => (prev === hoy ? prev : hoy))
    }, 60_000)
    return () => window.clearInterval(id)
  }, [])
  return fecha
}

type ColaStateHook = {
  /** `null` mientras carga o si la cola aún no tiene turnos emitidos. */
  estado: ColaState | null
  loading: boolean
  error: string | null
}

/**
 * Estado en vivo de una cola vía `onSnapshot`: **no** es polling.
 * Abre una sola suscripción y Firestore empuja el cambio cuando alguien emite/llama/atiende
 * (1 lectura por cambio real, 0 en reposo — doc 12 §2). Pásale `sedeId`/`colaId` vacíos para no suscribir.
 */
export function useColaState(sedeId: string, colaId: string): ColaStateHook {
  const [estado, setEstado] = useState<ColaState | null>(null)
  const [loading, setLoading] = useState(Boolean(sedeId && colaId))
  const [error, setError] = useState<string | null>(null)
  const fecha = useFechaOperativa()

  useEffect(() => {
    if (!sedeId || !colaId) {
      setEstado(null)
      setLoading(false)
      return
    }
    setLoading(true)
    setError(null)
    const unsubscribe = subscribeColaState(
      sedeId,
      colaId,
      (next) => {
        setEstado(next)
        setLoading(false)
      },
      (err) => {
        setError(err.message)
        setLoading(false)
      }
    )
    return unsubscribe
  }, [sedeId, colaId])

  const estadoVigente = useMemo(() => colaStateDelDia(estado, fecha), [estado, fecha])

  return { estado: estadoVigente, loading, error }
}

type ColasStateHook = {
  /** Un estado por cola con datos del día; las colas sin turnos aún no aparecen. */
  estados: ColaState[]
  loading: boolean
  error: string | null
}

/**
 * Estado en vivo de **varias** colas — es lo que necesita una TV de sala, porque una TV
 * se ubica por zona (sede + edificio + nivel) y esa zona puede tener más de una cola
 * (doc 23 §9.4). Abre una suscripción por cola; en reposo siguen costando 0 lecturas.
 */
export function useColasState(sedeId: string, colaIds: string[]): ColasStateHook {
  const [porCola, setPorCola] = useState<Record<string, ColaState>>({})
  const [loading, setLoading] = useState(Boolean(sedeId && colaIds.length))
  const [error, setError] = useState<string | null>(null)
  const fecha = useFechaOperativa()
  // Las listas se recrean en cada render del padre: la clave estable evita re-suscribir de más.
  const clave = colaIds.join('|')

  useEffect(() => {
    const ids = clave ? clave.split('|') : []
    if (!sedeId || ids.length === 0) {
      setPorCola({})
      setLoading(false)
      return
    }
    setLoading(true)
    setError(null)
    setPorCola({})
    const unsubs = ids.map((colaId) =>
      subscribeColaState(
        sedeId,
        colaId,
        (next) => {
          setLoading(false)
          setPorCola((prev) => {
            if (!next) {
              if (!(colaId in prev)) return prev
              const copia = { ...prev }
              delete copia[colaId]
              return copia
            }
            return { ...prev, [colaId]: next }
          })
        },
        (err) => {
          setError(err.message)
          setLoading(false)
        }
      )
    )
    return () => unsubs.forEach((u) => u())
  }, [sedeId, clave])

  const estados = useMemo(
    () =>
      Object.values(porCola)
        .map((e) => colaStateDelDia(e, fecha))
        .filter((e): e is ColaState => e !== null),
    [porCola, fecha]
  )

  return { estados, loading, error }
}

type TurnosDelDiaHook = {
  data: Turno[]
  loading: boolean
  error: string | null
  reload: () => void
}

/**
 * Turnos del día de una cola (historial de ventanilla / cierre diario).
 * Lectura puntual y bajo demanda — la TV nunca debe usar esto, para eso está `useColaState`.
 */
export function useTurnosDelDia(sedeId: string, colaId: string, fecha?: string): TurnosDelDiaHook {
  const [data, setData] = useState<Turno[]>([])
  const [loading, setLoading] = useState(Boolean(sedeId && colaId))
  const [error, setError] = useState<string | null>(null)
  const [tick, setTick] = useState(0)
  const dia = useMemo(() => fecha || fechaOperativa(), [fecha])

  useEffect(() => {
    if (!sedeId || !colaId) {
      setData([])
      setLoading(false)
      return
    }
    let cancelled = false
    setLoading(true)
    setError(null)
    fetchTurnosDelDia(sedeId, colaId, dia)
      .then((result) => {
        if (!cancelled) setData(result)
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Error al cargar turnos')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [sedeId, colaId, dia, tick])

  const reload = useCallback(() => setTick((n) => n + 1), [])

  return { data, loading, error, reload }
}
