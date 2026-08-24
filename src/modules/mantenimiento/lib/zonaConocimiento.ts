import type { KbOfertaSede } from '@/types/conocimiento'
import type { Cola, OrgUnidad, SedeServicio, Servicio } from '@/types/siac'
import { zonaLabelOf, zonaPredominante } from './tvAnuncio'

export type ZonaSugerida = {
  edificio: string
  nivel: string
  zonaLabel: string
  origen: 'cola_servicio' | 'cola_direccion' | 'zona_predominante' | ''
  colaId?: string
  colaNombre?: string
  hint: string
}

export type ColaDisposicionSugerida = {
  colaId: string
  colaNombre: string
  hint: string
}

const VACIA: ZonaSugerida = { edificio: '', nivel: '', zonaLabel: '', origen: '', hint: '' }

/** Sube el árbol orgánico hasta la Dirección (DG). */
export function direccionIdDeUnidad(
  unidadId: string | undefined,
  unidades: OrgUnidad[]
): string {
  const map = new Map(unidades.map((u) => [u.unidadId, u]))
  let cur = unidadId ? map.get(unidadId) : undefined
  const guard = new Set<string>()
  while (cur && !guard.has(cur.unidadId)) {
    guard.add(cur.unidadId)
    if (cur.tipo === 'DIRECCION') return cur.unidadId
    cur = cur.parentId ? map.get(cur.parentId) : undefined
  }
  return ''
}

function zonaDesdeCola(c: Cola): ZonaSugerida | null {
  const edificio = (c.edificio || '').trim()
  const nivel = (c.nivel || '').trim()
  if (!edificio || !nivel) return null
  return {
    edificio,
    nivel,
    zonaLabel: zonaLabelOf(edificio, nivel, c.zonaLabel),
    origen: 'cola_servicio',
    colaId: c.colaId,
    colaNombre: c.nombre,
    hint: `Cola «${c.nombre}» (${zonaLabelOf(edificio, nivel, c.zonaLabel)})`,
  }
}

/**
 * Sugiere edificio/nivel al crear cola o disposición.
 * Prioridad: cola del mismo servicio → colas de la misma dirección (Conocimiento/org) → zona predominante.
 */
export function sugerirZonaServicio(opts: {
  servicioId: string
  sedeId: string
  servicios: Servicio[]
  colas: Cola[]
  disposicion: SedeServicio[]
  unidades: OrgUnidad[]
  oferta?: KbOfertaSede | null
}): ZonaSugerida {
  const { servicioId, sedeId, servicios, colas, disposicion, unidades, oferta } = opts
  const servicio = servicios.find((s) => s.servicioId === servicioId)
  if (!servicio || !sedeId) return VACIA

  const colasSede = colas.filter((c) => c.sedeId === sedeId && c.activo !== false)
  const dispSede = disposicion.filter((d) => d.sedeId === sedeId && d.activo !== false)

  const dispServicio = dispSede.find((d) => d.servicioId === servicioId)
  if (dispServicio) {
    const cola = colasSede.find((c) => c.colaId === dispServicio.colaId)
    if (cola) {
      const z = zonaDesdeCola(cola)
      if (z) {
        return {
          ...z,
          origen: 'cola_servicio',
          hint: `Disposición actual: ${z.hint}`,
        }
      }
    }
  }

  const dirId =
    (oferta?.sedeId === sedeId && oferta.direccionId) ||
    direccionIdDeUnidad(servicio.unidadId, unidades)

  if (dirId) {
    const serviciosDir = new Set(
      servicios
        .filter((s) => direccionIdDeUnidad(s.unidadId, unidades) === dirId)
        .map((s) => s.servicioId)
    )
    const colaIdsDir = new Set(
      dispSede.filter((d) => serviciosDir.has(d.servicioId)).map((d) => d.colaId)
    )
    const colasDir = colasSede.filter(
      (c) => colaIdsDir.has(c.colaId) && (c.edificio || '').trim() && (c.nivel || '').trim()
    )
    if (colasDir.length) {
      const pred = zonaPredominante(colasDir)
      const ej =
        colasDir.find((c) => c.edificio === pred.edificio && c.nivel === pred.nivel) || colasDir[0]
      return {
        edificio: pred.edificio,
        nivel: pred.nivel,
        zonaLabel: zonaLabelOf(pred.edificio, pred.nivel, ej.zonaLabel),
        origen: 'cola_direccion',
        colaId: ej.colaId,
        colaNombre: ej.nombre,
        hint: `Misma dirección que «${ej.nombre}» (${zonaLabelOf(pred.edificio, pred.nivel, ej.zonaLabel)})`,
      }
    }
  }

  const pred = zonaPredominante(colasSede)
  if (pred.edificio && pred.nivel) {
    return {
      edificio: pred.edificio,
      nivel: pred.nivel,
      zonaLabel: zonaLabelOf(pred.edificio, pred.nivel),
      origen: 'zona_predominante',
      hint: `Zona más usada en la sede (${zonaLabelOf(pred.edificio, pred.nivel)})`,
    }
  }

  return VACIA
}

/** Cola sugerida al vincular servicio → cola en Disposición. */
export function sugerirColaDisposicion(opts: {
  servicioId: string
  sedeId: string
  servicios: Servicio[]
  colas: Cola[]
  disposicion: SedeServicio[]
  unidades: OrgUnidad[]
  oferta?: KbOfertaSede | null
}): ColaDisposicionSugerida | null {
  const { servicioId, sedeId, servicios, colas, disposicion, unidades, oferta } = opts
  const servicio = servicios.find((s) => s.servicioId === servicioId)
  if (!servicio || !sedeId) return null

  const colasSede = colas.filter((c) => c.sedeId === sedeId && c.activo !== false)
  const dispSede = disposicion.filter((d) => d.sedeId === sedeId && d.activo !== false)

  const prev = dispSede.find((d) => d.servicioId === servicioId)
  if (prev) {
    const c = colasSede.find((x) => x.colaId === prev.colaId)
    if (c) {
      return {
        colaId: c.colaId,
        colaNombre: c.nombre,
        hint: 'Disposición existente para este servicio',
      }
    }
  }

  const zona = sugerirZonaServicio(opts)
  if (zona.colaId && zona.origen !== 'zona_predominante') {
    const c = colasSede.find((x) => x.colaId === zona.colaId)
    if (c) {
      return {
        colaId: c.colaId,
        colaNombre: c.nombre,
        hint: zona.hint,
      }
    }
  }

  if (zona.edificio && zona.nivel) {
    const enZona = colasSede.filter(
      (c) => c.edificio === zona.edificio && c.nivel === zona.nivel
    )
    if (enZona.length === 1) {
      return {
        colaId: enZona[0].colaId,
        colaNombre: enZona[0].nombre,
        hint: `Única cola en ${zona.zonaLabel}`,
      }
    }
    const pref = (servicio.nombre || '').trim().slice(0, 3).toUpperCase()
    const porPrefijo = enZona.find(
      (c) =>
        (c.prefijoTicket || c.codigo || '').toUpperCase() === pref ||
        c.nombre.toUpperCase().includes(pref)
    )
    if (porPrefijo) {
      return {
        colaId: porPrefijo.colaId,
        colaNombre: porPrefijo.nombre,
        hint: `Cola en ${zona.zonaLabel} (${porPrefijo.nombre})`,
      }
    }
  }

  const dirId =
    (oferta?.sedeId === sedeId && oferta.direccionId) ||
    direccionIdDeUnidad(servicio.unidadId, unidades)
  if (dirId) {
    const serviciosDir = new Set(
      servicios
        .filter((s) => direccionIdDeUnidad(s.unidadId, unidades) === dirId)
        .map((s) => s.servicioId)
    )
    const colaIdsDir = new Set(
      dispSede.filter((d) => serviciosDir.has(d.servicioId)).map((d) => d.colaId)
    )
    const candidatas = colasSede.filter((c) => colaIdsDir.has(c.colaId))
    if (candidatas.length === 1) {
      return {
        colaId: candidatas[0].colaId,
        colaNombre: candidatas[0].nombre,
        hint: 'Única cola usada por trámites de la misma dirección',
      }
    }
  }

  return null
}
