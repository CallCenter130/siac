/**
 * Catálogo que consumen kiosco/TV/ventanilla. Lee las mismas colecciones que Mantenimiento
 * (lectura pública en rules), pero expone solo lo activo y ya cruzado servicio→cola.
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import { collection, getDocs, query, where } from 'firebase/firestore'
import { getSiacFirestore } from '@/core'
import { subscribeCatalogInvalidation } from '@/core/catalogCache'
import { aliasDirecciones, idsEquivalentesDireccion } from '@/modules/conocimiento/lib/orgKb'
import type { Cola, OrgUnidad, Puesto, Sede, Servicio } from '@/types/siac'
import {
  fetchColasBySede,
  fetchOrgUnidades,
  fetchSedeServicios,
  fetchSedeUnidades,
  fetchSedes,
  fetchServicios,
} from '@/modules/mantenimiento/api/catalog'

type Estado = { loading: boolean; error: string | null }

const FRESH = { fresh: true } as const

function useCatalogEpoch(): number {
  const [epoch, setEpoch] = useState(0)
  useEffect(
    () => subscribeCatalogInvalidation(() => setEpoch((n) => n + 1)),
    []
  )
  return epoch
}

export function useSedesActivas(): Estado & { sedes: Sede[] } {
  const [sedes, setSedes] = useState<Sede[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const epoch = useCatalogEpoch()

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    fetchSedes(FRESH)
      .then((all) => {
        if (!cancelled) setSedes(all.filter((s) => s.activo))
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Error al cargar sedes')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [epoch])

  return { sedes, loading, error }
}

export function useColasActivas(sedeId: string): Estado & { colas: Cola[] } {
  const [colas, setColas] = useState<Cola[]>([])
  const [loading, setLoading] = useState(Boolean(sedeId))
  const [error, setError] = useState<string | null>(null)
  const epoch = useCatalogEpoch()

  useEffect(() => {
    if (!sedeId) {
      setColas([])
      setLoading(false)
      return
    }
    let cancelled = false
    setLoading(true)
    setError(null)
    fetchColasBySede(sedeId, FRESH)
      .then((all) => {
        if (!cancelled) setColas(all.filter((c) => c.activo !== false))
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Error al cargar colas')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [sedeId, epoch])

  return { colas, loading, error }
}

/**
 * Puestos (ventanillas/módulos) activos de una cola. Sirven para que el agente no teclee
 * su ventanilla: si la cola tiene uno solo, se asigna solo; si tiene varios, elige una vez.
 */
export function usePuestosCola(sedeId: string, colaId: string): Estado & { puestos: Puesto[] } {
  const [puestos, setPuestos] = useState<Puesto[]>([])
  const [loading, setLoading] = useState(Boolean(sedeId && colaId))
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!sedeId || !colaId) {
      setPuestos([])
      setLoading(false)
      return
    }
    let cancelled = false
    setLoading(true)
    setError(null)
    const q = query(
      collection(getSiacFirestore(), 'puestos'),
      where('sedeId', '==', sedeId),
      where('colaId', '==', colaId)
    )
    getDocs(q)
      .then((snap) => {
        if (cancelled) return
        setPuestos(
          snap.docs
            .map((d) => {
              const data = d.data()
              return {
                puestoId: String(data.puestoId || d.id),
                sedeId: String(data.sedeId || sedeId),
                colaId: String(data.colaId || colaId),
                etiqueta: String(data.etiqueta || d.id),
                activo: Boolean(data.activo),
              } satisfies Puesto
            })
            .filter((p) => p.activo)
            .sort((a, b) => a.etiqueta.localeCompare(b.etiqueta, 'es'))
        )
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Error al cargar puestos')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [sedeId, colaId])

  return { puestos, loading, error }
}

/** Dirección orgánica con las colas de la sede que atienden servicios de esa dirección (o sus hijos). */
export interface DireccionConColas {
  unidadId: string
  nombre: string
  colaIds: string[]
  colas: Cola[]
  /** IDs duplicados del mismo nombre (árbol legacy vs LIST_DIREC). */
  aliasUnidadIds?: string[]
}

/**
 * Direcciones activas de la sede y las colas que les corresponden vía
 * `servicios.unidadId` → árbol org → `sedeServicios`.
 *
 * Un agente elige Dirección y luego una cola específica, o "mixto" (todas las de esa dirección).
 */
export function useDireccionesSede(sedeId: string): Estado & { direcciones: DireccionConColas[]; colas: Cola[] } {
  const [direcciones, setDirecciones] = useState<DireccionConColas[]>([])
  const [colas, setColas] = useState<Cola[]>([])
  const [loading, setLoading] = useState(Boolean(sedeId))
  const [error, setError] = useState<string | null>(null)
  const epoch = useCatalogEpoch()

  useEffect(() => {
    if (!sedeId) {
      setDirecciones([])
      setColas([])
      setLoading(false)
      return
    }
    let cancelled = false
    setLoading(true)
    setError(null)
    Promise.all([
      fetchOrgUnidades(FRESH),
      fetchSedeUnidades(sedeId),
      fetchServicios(FRESH),
      fetchSedeServicios(sedeId, FRESH),
      fetchColasBySede(sedeId, FRESH),
    ])
      .then(([org, sedeUnidades, servicios, disposicion, colasSede]) => {
        if (cancelled) return
        const activas = colasSede.filter((c) => c.activo !== false)
        setColas(activas)
        const colaPorId = new Map(activas.map((c) => [c.colaId, c]))

        const orgActivas = org.filter((u) => u.activo)
        const porId = new Map(orgActivas.map((u) => [u.unidadId, u]))

        const enSede = new Set(
          sedeUnidades.filter((su) => su.activo).map((su) => su.unidadId)
        )
        const porDisposicion = new Set<string>()
        for (const d of disposicion) {
          if (!d.activo || !colaPorId.has(d.colaId)) continue
          const srv = servicios.find((s) => s.servicioId === d.servicioId && s.activo)
          if (!srv) continue
          let cur: OrgUnidad | undefined = porId.get(srv.unidadId)
          const seen = new Set<string>()
          while (cur && !seen.has(cur.unidadId)) {
            seen.add(cur.unidadId)
            porDisposicion.add(cur.unidadId)
            cur = cur.parentId ? porId.get(cur.parentId) : undefined
          }
        }
        const unidadesSede =
          enSede.size > 0
            ? orgActivas.filter((u) => enSede.has(u.unidadId))
            : orgActivas.filter((u) => porDisposicion.has(u.unidadId))

        function raizDireccion(unidadId: string): OrgUnidad | null {
          let actual: OrgUnidad | undefined = porId.get(unidadId)
          while (actual) {
            if (actual.tipo === 'DIRECCION') return actual
            if (!actual.parentId) return null
            actual = porId.get(actual.parentId)
          }
          return null
        }

        // Alias LIST_DIREC ↔ árbol: hijos de un id deben contar en el otro (ej. Dir. Admin).
        const alias = aliasDirecciones(orgActivas, enSede)

        function bajoDireccionGrupo(dirId: string): Set<string> {
          const ids = new Set<string>(idsEquivalentesDireccion(alias, dirId))
          let cambio = true
          while (cambio) {
            cambio = false
            for (const u of orgActivas) {
              if (u.parentId && ids.has(u.parentId) && !ids.has(u.unidadId)) {
                ids.add(u.unidadId)
                cambio = true
              }
            }
          }
          return ids
        }

        const dirs = unidadesSede.filter((u) => u.tipo === 'DIRECCION')
        const direccionIdSet = new Set<string>()
        if (dirs.length > 0) {
          for (const d of dirs) direccionIdSet.add(d.unidadId)
        } else {
          for (const u of unidadesSede) {
            const r = raizDireccion(u.unidadId)
            if (r) direccionIdSet.add(r.unidadId)
          }
        }
        // Incluir raíces de la disposición aunque la unidad no esté en sedeUnidades
        // (evita Dir. Admin vacía cuando Atención al Usuario cuelga de un alias).
        for (const d of disposicion) {
          if (!d.activo || !colaPorId.has(d.colaId)) continue
          const srv = servicios.find((s) => s.servicioId === d.servicioId && s.activo)
          if (!srv) continue
          const raiz = raizDireccion(srv.unidadId)
          if (raiz) direccionIdSet.add(raiz.unidadId)
        }

        const resultado: DireccionConColas[] = []
        for (const dirId of direccionIdSet) {
          const dir = porId.get(dirId)
          if (!dir || dir.tipo !== 'DIRECCION') continue
          const subarbol = bajoDireccionGrupo(dirId)
          const serviciosDir = new Set(
            servicios.filter((s) => s.activo && subarbol.has(s.unidadId)).map((s) => s.servicioId)
          )
          const colaIds = [
            ...new Set(
              disposicion
                .filter((d) => d.activo && serviciosDir.has(d.servicioId) && colaPorId.has(d.colaId))
                .map((d) => d.colaId)
            ),
          ]
          resultado.push({
            unidadId: dir.unidadId,
            nombre: dir.nombre,
            colaIds,
            colas: colaIds.map((id) => colaPorId.get(id)!).filter(Boolean),
          })
        }
        resultado.sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))
        const merged = new Map<string, DireccionConColas>()
        for (const row of resultado) {
          const canon = alias.canonPorId.get(row.unidadId)
          const unidadId = canon?.unidadId || row.unidadId
          const nombre = canon?.nombre || row.nombre
          const prev = merged.get(unidadId)
          if (!prev) {
            merged.set(unidadId, {
              ...row,
              unidadId,
              nombre,
              aliasUnidadIds: [row.unidadId],
            })
            continue
          }
          const colaIds = [...new Set([...prev.colaIds, ...row.colaIds])]
          merged.set(unidadId, {
            unidadId,
            nombre,
            colaIds,
            colas: colaIds.map((id) => colaPorId.get(id)!).filter(Boolean),
            aliasUnidadIds: [...new Set([...(prev.aliasUnidadIds || [prev.unidadId]), row.unidadId])],
          })
        }
        setDirecciones([...merged.values()].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')))
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Error al cargar direcciones')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [sedeId, epoch])

  return { direcciones, colas, loading, error }
}

/** Zona física de una sede: edificio + nivel, con las colas que se atienden ahí (doc 23 §9.3). */
export interface ZonaSede {
  /** `edificio|nivel`; cadena vacía = sede sin zonas (regionales: una sede ≈ una zona). */
  clave: string
  edificio?: string
  nivel?: string
  label: string
  colaIds: string[]
}

/**
 * Zonas de una sede derivadas de sus colas activas.
 *
 * Una TV se ubica por sede + edificio + nivel y anuncia **todas** las colas de esa zona
 * (doc 23 §9.4): no se vincula a una cola. En sedes regionales las colas no traen zona,
 * así que queda una sola zona con todas las colas de la sede.
 */
export function useZonasSede(sedeId: string): Estado & { zonas: ZonaSede[]; colas: Cola[] } {
  const { colas, loading, error } = useColasActivas(sedeId)

  const zonas = useMemo(() => {
    const porClave = new Map<string, ZonaSede>()
    for (const cola of colas) {
      const clave = cola.edificio || cola.nivel ? `${cola.edificio || ''}|${cola.nivel || ''}` : ''
      const existente = porClave.get(clave)
      if (existente) {
        existente.colaIds.push(cola.colaId)
        continue
      }
      porClave.set(clave, {
        clave,
        edificio: cola.edificio,
        nivel: cola.nivel,
        label:
          cola.zonaLabel ||
          (cola.edificio || cola.nivel
            ? `Edificio ${cola.edificio || '—'} · Nivel ${cola.nivel || '—'}`
            : 'Toda la sede'),
        colaIds: [cola.colaId],
      })
    }
    return [...porClave.values()].sort((a, b) => a.label.localeCompare(b.label, 'es'))
  }, [colas])

  return { zonas, colas, loading, error }
}

/** Servicio ofrecido en una sede, ya resuelto a la cola que lo atiende (doc 23 §4). */
export interface ServicioDisponible {
  servicioId: string
  nombre: string
  descripcion?: string
  /** Puente F1.2 → LIST_TRAM.codLista */
  tramiteCod?: string
  /** Campos visitante exigidos para emitir a este servicio. */
  camposRequeridos?: Array<'documento' | 'nombres' | 'apellidos' | 'sexo'>
  cola: Cola
}

/**
 * Oferta de la sede para el menú del kiosco: `sedeServicios` activos × catálogo de servicios,
 * descartando los que apunten a una cola inactiva o inexistente.
 */
export function useOfertaSede(sedeId: string): Estado & { oferta: ServicioDisponible[]; colas: Cola[] } {
  const [colas, setColas] = useState<Cola[]>([])
  const [oferta, setOferta] = useState<ServicioDisponible[]>([])
  const [loading, setLoading] = useState(Boolean(sedeId))
  const [error, setError] = useState<string | null>(null)
  const epoch = useCatalogEpoch()

  useEffect(() => {
    if (!sedeId) {
      setColas([])
      setOferta([])
      setLoading(false)
      return
    }
    let cancelled = false
    setLoading(true)
    setError(null)
    Promise.all([fetchColasBySede(sedeId, FRESH), fetchSedeServicios(sedeId, FRESH), fetchServicios(FRESH)])
      .then(([colasSede, disposicion, servicios]) => {
        if (cancelled) return
        const activas = colasSede.filter((c) => c.activo !== false)
        setColas(activas)
        const porId = new Map<string, Cola>(activas.map((c) => [c.colaId, c]))
        const catalogo = new Map<string, Servicio>(servicios.map((s) => [s.servicioId, s]))
        const disponibles: ServicioDisponible[] = []
        for (const d of disposicion) {
          if (!d.activo) continue
          const cola = porId.get(d.colaId)
          const servicio = catalogo.get(d.servicioId)
          if (!cola || !servicio || !servicio.activo) continue
          disponibles.push({
            servicioId: servicio.servicioId,
            nombre: servicio.nombre,
            descripcion: servicio.descripcion,
            tramiteCod: servicio.tramiteCod,
            camposRequeridos: servicio.camposRequeridos,
            cola,
          })
        }
        disponibles.sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))
        setOferta(disponibles)
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Error al cargar la oferta de la sede')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [sedeId, epoch])

  return { oferta, colas, loading, error }
}

/**
 * Recuerda la sede/cola elegida en el equipo mientras no haya vínculo de dispositivo
 * (`DEVICE_GATE_ENABLED=false`), para no re-seleccionar en cada recarga del kiosco/TV.
 */
export function useSeleccionRecordada(clave: string, inicial = ''): [string, (v: string) => void] {
  const storageKey = useMemo(() => `siac.presencial.${clave}`, [clave])
  const [valor, setValor] = useState<string>(() => {
    if (inicial) return inicial
    try {
      return window.localStorage.getItem(storageKey) || ''
    } catch {
      return ''
    }
  })

  // Claves por usuario (`…puesto.<uid>`) se resuelven después del primer render, cuando llega
  // el perfil: al cambiar la clave hay que releer para no arrastrar el valor de otra cuenta.
  const claveLeida = useRef(storageKey)
  useEffect(() => {
    if (claveLeida.current === storageKey) return
    claveLeida.current = storageKey
    try {
      setValor(window.localStorage.getItem(storageKey) || '')
    } catch {
      setValor('')
    }
  }, [storageKey])

  function guardar(next: string) {
    setValor(next)
    try {
      window.localStorage.setItem(storageKey, next)
    } catch {
      // modo privado / storage lleno — no es crítico
    }
  }

  return [valor, guardar]
}
