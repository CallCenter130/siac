import { useEffect, useState } from 'react'
import type { Cola, OrgUnidad, SedeServicio, Servicio } from '@/types/siac'
import {
  fetchColasBySede,
  fetchOrgUnidades,
  fetchSedeServicios,
  fetchServicios,
} from '../api/catalog'

export function useOrgCatalog() {
  const [unidades, setUnidades] = useState<OrgUnidad[]>([])
  const [servicios, setServicios] = useState<Servicio[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [tick, setTick] = useState(0)

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setError(null)
    Promise.all([fetchOrgUnidades(), fetchServicios()])
      .then(([u, s]) => {
        if (!cancelled) {
          setUnidades(u)
          setServicios(s)
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Error org')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [tick])

  return {
    unidades,
    servicios,
    loading,
    error,
    reload: () => setTick((n) => n + 1),
  }
}

export function useSedeOperativa(sedeId: string) {
  const [colas, setColas] = useState<Cola[]>([])
  const [disposicion, setDisposicion] = useState<SedeServicio[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [tick, setTick] = useState(0)

  useEffect(() => {
    if (!sedeId) {
      setColas([])
      setDisposicion([])
      setLoading(false)
      return
    }
    let cancelled = false
    setLoading(true)
    setError(null)
    Promise.all([fetchColasBySede(sedeId), fetchSedeServicios(sedeId)])
      .then(([c, d]) => {
        if (!cancelled) {
          setColas(c)
          setDisposicion(d)
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Error sede operativa')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [sedeId, tick])

  return {
    colas,
    disposicion,
    loading,
    error,
    reload: () => setTick((n) => n + 1),
  }
}
