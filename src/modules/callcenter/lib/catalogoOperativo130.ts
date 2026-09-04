/**
 * Metadatos operativos Call Center 130 en `listasMaestras.descripcion`.
 * Prefijo `#OP130#` + JSON; permite administrar trámites paraguas sin tocar código.
 *
 * @see docs/35-catalogo-conocimiento-callcenter.md (M6)
 */
import type { KbFicha } from '../../../types/conocimiento'
import type { ListaMaestraDoc } from '../../../types/siac'
import { listasPorCategoria, normalizarTramiteCod } from '../../mantenimiento/lib/catalogoUnificado'

/** Orden al resolver paraguas: el más específico gana (evita que ORG_SOCIALES absorba renuncia/RNCAM). */
export const PARAGUAS_MOTIVO_PRIORIDAD = ['REN_VOL', 'RNCAM', 'SOL_INSPE', 'ORG_SOCIALES'] as const

export const CC_CAT_TRAMITE = 'LIST_TRAM'
export const OP130_PREFIX = '#OP130#'

export type Operativo130Meta = {
  /** Trámite general: motivos propios vía valorExtra / tramitePadre (REN_VOL, RNCAM…). */
  paraguasMotivos?: boolean
  /** Ocultar fichas KB duplicadas en el selector de trámites. */
  cubreKb?: boolean
  /** Patrones regex (fold) para ocultar fichas KB por nombre. */
  patronesKb?: string[]
  /** servicioId de fichas KB vinculadas al trámite (modal Trámite/Normativa). */
  servicioIdsKb?: string[]
  /** LIST_MOTIV: trámite padre (alternativa a valorExtra). */
  tramitePadre?: string
  /** LIST_MOTIV: ficha KB concreta para este motivo. */
  servicioIdKb?: string
}

/** Valores por defecto (compatibilidad si Firestore no tiene #OP130#). */
export const LEGACY_OPERATIVO_TRAM: Record<string, Operativo130Meta> = {
  REN_VOL: {
    paraguasMotivos: true,
    cubreKb: true,
    patronesKb: [
      'renuncia voluntaria|preaviso.*renuncia|pagos diferidos.*renuncia|notificacion de renuncia',
    ],
  },
  RNCAM: { paraguasMotivos: true, cubreKb: true, patronesKb: ['rncam'] },
  ORG_SOCIALES: {
    paraguasMotivos: true,
    cubreKb: true,
    patronesKb: [
      'personalidad juridica|constituir organizaciones|juntas? directivas?|contratos? colectivos?|renuncia sindical|descuento sindical|estatutos|libros sindicales|certificaciones de diligencias',
    ],
  },
  SOL_INSPE: {
    paraguasMotivos: true,
    cubreKb: true,
    patronesKb: ['denuncia anonima|solicitud de inspeccion especial'],
  },
}

function fold(s: string): string {
  return String(s || '')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

function compactMeta(meta: Operativo130Meta): Operativo130Meta {
  const out: Operativo130Meta = {}
  if (meta.paraguasMotivos) out.paraguasMotivos = true
  if (meta.cubreKb) out.cubreKb = true
  if (meta.patronesKb?.length) out.patronesKb = meta.patronesKb.filter(Boolean)
  if (meta.servicioIdsKb?.length) out.servicioIdsKb = meta.servicioIdsKb.filter(Boolean)
  if (meta.tramitePadre) out.tramitePadre = meta.tramitePadre
  if (meta.servicioIdKb) out.servicioIdKb = meta.servicioIdKb
  return out
}

/** Parsea descripcion con prefijo #OP130#{...} y nota humana opcional debajo. */
export function parseOperativoDescripcion(descripcion?: string): {
  meta: Operativo130Meta
  notaHumana: string
} {
  const raw = String(descripcion || '')
  const m = raw.match(/^#OP130#(\{[\s\S]*?\})(?:\r?\n([\s\S]*))?$/)
  if (m) {
    try {
      const meta = JSON.parse(m[1]) as Operativo130Meta
      return { meta: meta || {}, notaHumana: (m[2] || '').trim() }
    } catch {
      return { meta: {}, notaHumana: raw.trim() }
    }
  }
  return { meta: {}, notaHumana: raw.trim() }
}

/** Serializa metadatos operativos en descripcion (Firestore). */
export function serializeOperativoDescripcion(
  meta: Operativo130Meta,
  notaHumana?: string
): string {
  const c = compactMeta(meta)
  if (!Object.keys(c).length) return (notaHumana || '').trim()
  const prefix = `${OP130_PREFIX}${JSON.stringify(c)}`
  const nota = (notaHumana || '').trim()
  return nota ? `${prefix}\n${nota}` : prefix
}

export function metaOperativoTram(row: ListaMaestraDoc): Operativo130Meta {
  const parsed = parseOperativoDescripcion(row.descripcion)
  const legacy = LEGACY_OPERATIVO_TRAM[normalizarTramiteCod(row.codLista)] || {}
  return { ...legacy, ...parsed.meta }
}

export function metaOperativoMotivo(row: ListaMaestraDoc): Operativo130Meta {
  return parseOperativoDescripcion(row.descripcion).meta
}

export function tramitesListTram(listas: ListaMaestraDoc[] | undefined): ListaMaestraDoc[] {
  return listasPorCategoria(listas || [], CC_CAT_TRAMITE).filter((t) => t.activo !== false)
}

export function tramiteEsParaguasMotivos(
  listas: ListaMaestraDoc[] | undefined,
  cod: string
): boolean {
  const c = normalizarTramiteCod(cod)
  if (!c) return false
  const row = tramitesListTram(listas).find((t) => normalizarTramiteCod(t.codLista) === c)
  if (row) return metaOperativoTram(row).paraguasMotivos === true
  return Boolean(LEGACY_OPERATIVO_TRAM[c]?.paraguasMotivos)
}

export function tramitesParaguasMotivos(listas: ListaMaestraDoc[] | undefined): string[] {
  const codes = new Set<string>()
  for (const t of tramitesListTram(listas)) {
    if (metaOperativoTram(t).paraguasMotivos) codes.add(normalizarTramiteCod(t.codLista))
  }
  for (const [cod, meta] of Object.entries(LEGACY_OPERATIVO_TRAM)) {
    if (meta.paraguasMotivos) codes.add(cod)
  }
  return Array.from(codes)
}

function patronesRegex(meta: Operativo130Meta): RegExp[] {
  const out: RegExp[] = []
  for (const p of meta.patronesKb || []) {
    const s = String(p || '').trim()
    if (!s) continue
    try {
      out.push(new RegExp(s, 'i'))
    } catch {
      /* patrón inválido — omitir */
    }
  }
  return out
}

/** Patrones globales para ocultar fichas KB cubiertas por trámites paraguas. */
export function patronesCubreKbDesdeListas(listas: ListaMaestraDoc[] | undefined): RegExp[] {
  const out: RegExp[] = []
  const seen = new Set<string>()
  for (const t of tramitesListTram(listas)) {
    const meta = metaOperativoTram(t)
    if (!meta.cubreKb) continue
    for (const re of patronesRegex(meta)) {
      const k = re.source
      if (seen.has(k)) continue
      seen.add(k)
      out.push(re)
    }
  }
  // Solo legacy global si no hay contexto de listas (runtime sin Firestore).
  if (!out.length && listas === undefined) {
    for (const meta of Object.values(LEGACY_OPERATIVO_TRAM)) {
      if (!meta.cubreKb) continue
      for (const re of patronesRegex(meta)) {
        const k = re.source
        if (seen.has(k)) continue
        seen.add(k)
        out.push(re)
      }
    }
  }
  return out
}

function foldNombreOperativo(s: string): string {
  return String(s || '')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .trim()
}

/** servicioIdKb y nombres ya cubiertos por LIST_MOTIV bajo un paraguas. */
export function indicesMotivosParaguas(
  listas: ListaMaestraDoc[] | undefined,
  tramiteCod: string
): { servicioIds: Set<string>; nombres: Set<string> } {
  const servicioIds = new Set<string>()
  const nombres = new Set<string>()
  for (const m of motivosDeTramite(listas, tramiteCod)) {
    const sid = String(metaOperativoMotivo(m).servicioIdKb || '').trim()
    if (sid) servicioIds.add(sid)
    const fn = foldNombreOperativo(m.lista)
    if (fn) nombres.add(fn)
  }
  return { servicioIds, nombres }
}

/** Ficha KB ya representada como LIST_MOTIV bajo el paraguas (por id o nombre exacto). */
export function fichaYaVinculadaComoMotivo(
  listas: ListaMaestraDoc[] | undefined,
  tramiteCod: string,
  servicioId: string,
  nombre?: string
): boolean {
  const { servicioIds, nombres } = indicesMotivosParaguas(listas, tramiteCod)
  const sid = String(servicioId || '').trim()
  if (sid && servicioIds.has(sid)) return true
  const fn = foldNombreOperativo(nombre || '')
  return Boolean(fn && nombres.has(fn))
}

/** Quita de servicioIdsKb las fichas que ya son motivo LIST_MOTIV del paraguas. */
export function sanitizarServicioIdsKbParaguas(
  listas: ListaMaestraDoc[] | undefined,
  tramiteCod: string,
  ids: string[],
  nombresPorId?: Map<string, string>
): string[] {
  const { servicioIds, nombres } = indicesMotivosParaguas(listas, tramiteCod)
  return ids.filter((id) => {
    const sid = String(id || '').trim()
    if (!sid) return false
    if (servicioIds.has(sid)) return false
    const nom = nombresPorId?.get(sid)
    if (nom) {
      const fn = foldNombreOperativo(nom)
      if (fn && nombres.has(fn)) return false
    }
    return true
  })
}

/** Índice precalculado para resolver padre KB sin escanear LIST_MOTIV en cada ficha. */
export type PadreKbIndice = {
  tramitesListTram: ListaMaestraDoc[]
  tramitesParaguas: Set<string>
  /** servicioIdKb en LIST_MOTIV → trámite paraguas padre (vínculo explícito). */
  motivoServicioIdPadre: Map<string, string>
  motivoNombrePadre: Map<string, string>
  motivosPorTramite: Map<string, ListaMaestraDoc[]>
}

export function construirPadreKbIndice(
  listas: ListaMaestraDoc[] | undefined
): PadreKbIndice {
  const tramites = tramitesListTram(listas)
  const tramitesParaguas = new Set<string>()
  const motivoServicioIdPadre = new Map<string, string>()
  const motivoNombrePadre = new Map<string, string>()
  const motivosPorTramite = new Map<string, ListaMaestraDoc[]>()

  for (const cod of PARAGUAS_MOTIVO_PRIORIDAD) {
    const row = tramites.find((t) => normalizarTramiteCod(t.codLista) === cod)
    if (!row || !tramiteEsParaguasMotivos(listas, cod)) continue
    tramitesParaguas.add(cod)

    const motivos = motivosDeTramite(listas, cod)
    motivosPorTramite.set(cod, motivos)
    for (const m of motivos) {
      const link = String(metaOperativoMotivo(m).servicioIdKb || '').trim()
      if (link && !motivoServicioIdPadre.has(link)) motivoServicioIdPadre.set(link, cod)

      const fn = foldNombreOperativo(m.lista)
      if (fn && !motivoNombrePadre.has(fn)) motivoNombrePadre.set(fn, cod)
    }
  }

  for (const t of tramites) {
    const cod = normalizarTramiteCod(t.codLista)
    if (!motivosPorTramite.has(cod)) {
      motivosPorTramite.set(cod, motivosDeTramite(listas, cod))
    }
  }

  return {
    tramitesListTram: tramites,
    tramitesParaguas,
    motivoServicioIdPadre,
    motivoNombrePadre,
    motivosPorTramite,
  }
}

/**
 * Trámite paraguas padre de una ficha KB (Campo Motivo del CC 130).
 * Solo vínculos explícitos — no usa regex (regex oculta duplicados en Campo Trámite).
 */
export function resolverPadreKbFicha(
  listas: ListaMaestraDoc[] | undefined,
  ficha: KbFicha,
  indice?: PadreKbIndice
): string | undefined {
  const idx = indice ?? construirPadreKbIndice(listas)

  const op = ficha.operativo130
  if (op?.tramitePadreCod) return normalizarTramiteCod(op.tramitePadreCod)
  if (op?.esMotivoConsulta && ficha.tramiteCod) {
    const tc = normalizarTramiteCod(ficha.tramiteCod)
    if (idx.tramitesParaguas.has(tc)) return tc
  }

  const sid = String(ficha.servicioId || '').trim()
  if (sid) {
    const porMotivo = idx.motivoServicioIdPadre.get(sid)
    if (porMotivo) return porMotivo
  }

  const fn = foldNombreOperativo(ficha.nombre)
  if (fn) {
    const porNombre = idx.motivoNombrePadre.get(fn)
    if (porNombre) return porNombre
  }

  return undefined
}

export function esKbMotivoParaguas(
  listas: ListaMaestraDoc[] | undefined,
  ficha: KbFicha
): boolean {
  return Boolean(resolverPadreKbFicha(listas, ficha))
}

/** Patrones #OP130# oficiales (seed) por código paraguas. */
export function patronesKbOficialesParaguas(cod: string): string[] {
  return LEGACY_OPERATIVO_TRAM[normalizarTramiteCod(cod)]?.patronesKb || []
}

/** Regex demasiado amplio (p. ej. nombres de servicios pegados con |). */
export function patronesKbParaguasInflados(meta: Operativo130Meta): boolean {
  const joined = (meta.patronesKb || []).join('|')
  if (!joined) return false
  if (joined.length > 420) return true
  const pipes = (joined.match(/\|/g) || []).length
  return pipes > 12
}

export function paraguasConPatronesInflados(listas: ListaMaestraDoc[] | undefined): string[] {
  const out: string[] = []
  for (const cod of PARAGUAS_MOTIVO_PRIORIDAD) {
    const row = tramitesListTram(listas).find((t) => normalizarTramiteCod(t.codLista) === cod)
    if (!row) continue
    if (patronesKbParaguasInflados(metaOperativoTram(row))) out.push(cod)
  }
  return out
}

export function esNombreCubiertoPorTramParaguas(
  nombre: string,
  listas?: ListaMaestraDoc[]
): boolean {
  const f = fold(nombre)
  if (!f) return false
  if (/sindical/.test(f) && !/renuncia sindical|descuento sindical/.test(f)) return false
  const patrones = patronesCubreKbDesdeListas(listas)
  return patrones.some((re) => re.test(f))
}

export function tramitePadreDeMotivo(row: ListaMaestraDoc): string {
  const meta = metaOperativoMotivo(row)
  if (meta.tramitePadre) return normalizarTramiteCod(meta.tramitePadre)
  const extra = String(row.valorExtra || '')
    .split(/[,\s]+/)
    .map(normalizarTramiteCod)
    .filter(Boolean)
  return extra[0] || ''
}

export function motivosDeTramite(
  listas: ListaMaestraDoc[] | undefined,
  tramiteCod: string
): ListaMaestraDoc[] {
  const c = normalizarTramiteCod(tramiteCod)
  if (!c) return []
  return listasPorCategoria(listas || [], 'LIST_MOTIV')
    .filter((m) => m.activo !== false)
    .filter((m) => tramitePadreDeMotivo(m) === c)
}

export function resumenOperativoTram(row: ListaMaestraDoc): string {
  const meta = metaOperativoTram(row)
  const bits: string[] = []
  if (meta.paraguasMotivos) bits.push('Paraguas')
  if (meta.cubreKb) bits.push(`Cubre KB (${meta.patronesKb?.length || 0} patr.)`)
  if (meta.servicioIdsKb?.length) bits.push(`${meta.servicioIdsKb.length} ficha(s) KB`)
  return bits.join(' · ') || '—'
}

/** Título LIST_TRAM.lista al sincronizar desde ficha KB. */
export function tituloOperativoDesdeFicha(ficha: {
  nombre?: string
  tramiteCod?: string
  operativo130?: { tituloListTram?: string }
}): string {
  return (
    ficha.operativo130?.tituloListTram?.trim() ||
    ficha.nombre?.trim() ||
    ficha.tramiteCod?.trim() ||
    ''
  )
}
