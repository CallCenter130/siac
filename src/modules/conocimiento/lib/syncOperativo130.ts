/**
 * Sincroniza ficha KB publicada → LIST_TRAM / LIST_MOTIV (M6 doc 35).
 */
import type { KbFicha } from '../../../types/conocimiento'
import type { ListaMaestraDoc } from '../../../types/siac'
import { fetchListasMaestras, upsertListaMaestra } from '../../mantenimiento/api/catalog'
import {
  CC_CAT_TRAMITE,
  metaOperativoMotivo,
  parseOperativoDescripcion,
  serializeOperativoDescripcion,
  tituloOperativoDesdeFicha,
  type Operativo130Meta,
} from '../../callcenter/lib/catalogoOperativo130'
import { CC_CAT_MOTIVO } from '../../callcenter/lib/motivosCc'

export type SyncOperativo130Result = {
  tramiteCod?: string
  motivoCod?: string
}

function nextCodMotivo(listas: ListaMaestraDoc[]): string {
  let max = 0
  for (const l of listas) {
    if (l.codCategoria !== CC_CAT_MOTIVO) continue
    const m = l.codLista.match(/^MOT_(\d+)$/i)
    if (m) max = Math.max(max, parseInt(m[1], 10))
  }
  return `MOT_${String(max + 1).padStart(3, '0')}`
}

function motivoCodPorServicioId(listas: ListaMaestraDoc[], servicioId: string): string {
  const sid = servicioId.trim()
  if (!sid) return ''
  for (const m of listas) {
    if (m.codCategoria !== CC_CAT_MOTIVO) continue
    const meta = metaOperativoMotivo(m)
    if (meta.servicioIdKb === sid) return m.codLista
    const parsed = parseOperativoDescripcion(m.descripcion)
    if (parsed.meta.servicioIdKb === sid) return m.codLista
  }
  return ''
}

function mergeServicioIdsKb(
  prev: Operativo130Meta | undefined,
  servicioId: string
): string[] {
  const ids = new Set<string>(prev?.servicioIdsKb || [])
  ids.add(servicioId)
  return Array.from(ids)
}

/** Emite/actualiza listas operativas 130 según flags de la ficha. */
export async function syncOperativo130DesdeFicha(
  ficha: KbFicha,
  actorEmail?: string,
  listasPrecargadas?: ListaMaestraDoc[]
): Promise<SyncOperativo130Result> {
  const op = ficha.operativo130
  if (!op?.esTramiteParaguas && !op?.esMotivoConsulta) return {}

  const listas = listasPrecargadas ?? (await fetchListasMaestras().catch(() => []))
  const out: SyncOperativo130Result = {}

  if (op.esTramiteParaguas) {
    const cod = String(ficha.tramiteCod || ficha.codigo || '').trim().toUpperCase()
    if (!cod) {
      throw new Error(
        `Ficha ${ficha.servicioId}: trámite paraguas requiere tramiteCod (LIST_TRAM).`
      )
    }
    const prev = listas.find((l) => l.codCategoria === CC_CAT_TRAMITE && l.codLista === cod)
    const prevMeta = prev ? parseOperativoDescripcion(prev.descripcion).meta : {}
    const meta: Operativo130Meta = {
      paraguasMotivos: true,
      cubreKb: op.cubreKb !== false,
      patronesKb: op.patronesKb?.length ? op.patronesKb : prevMeta.patronesKb,
      servicioIdsKb: mergeServicioIdsKb(prevMeta, ficha.servicioId),
    }
    const titulo = tituloOperativoDesdeFicha(ficha) || cod
    await upsertListaMaestra(
      {
        codCategoria: CC_CAT_TRAMITE,
        categoria: prev?.categoria || 'LISTA TRAMITE',
        codLista: cod,
        lista: titulo,
        descripcion: serializeOperativoDescripcion(meta),
        valorExtra: prev?.valorExtra || 'VISITA',
        direccionVinculada: op.direccionVinculada || prev?.direccionVinculada,
        orden: prev?.orden ?? 50,
        activo: true,
      },
      actorEmail
    )
    out.tramiteCod = cod
  }

  if (op.esMotivoConsulta) {
    const padre = String(op.tramitePadreCod || ficha.tramiteCod || '').trim().toUpperCase()
    if (!padre) {
      throw new Error(
        `Ficha ${ficha.servicioId}: motivo 130 requiere tramitePadreCod o tramiteCod padre.`
      )
    }
    const motivoCod =
      String(op.motivoCod || '').trim().toUpperCase() ||
      motivoCodPorServicioId(listas, ficha.servicioId) ||
      nextCodMotivo(listas)
    const prev = listas.find((l) => l.codCategoria === CC_CAT_MOTIVO && l.codLista === motivoCod)
    const meta: Operativo130Meta = {
      tramitePadre: padre,
      servicioIdKb: ficha.servicioId,
    }
    await upsertListaMaestra(
      {
        codCategoria: CC_CAT_MOTIVO,
        categoria: prev?.categoria || 'MOTIVO CONSULTA',
        codLista: motivoCod,
        lista: ficha.nombre.trim(),
        descripcion: serializeOperativoDescripcion(meta),
        valorExtra: padre,
        direccionVinculada: op.direccionVinculada || prev?.direccionVinculada || '',
        orden: prev?.orden ?? 50,
        activo: true,
      },
      actorEmail
    )
    out.motivoCod = motivoCod
  }

  return out
}
