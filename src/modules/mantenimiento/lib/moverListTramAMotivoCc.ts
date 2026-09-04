/**
 * Convertir LIST_TRAM suelto → LIST_MOTIV bajo un trámite paraguas.
 * Crea MOT_NNN y deja el LIST_TRAM origen inactivo (no borra el doc).
 */
import type { ListaMaestraDoc } from '../../../types/siac'
import {
  CC_CAT_TRAMITE,
  fichaYaVinculadaComoMotivo,
  serializeOperativoDescripcion,
  tramiteEsParaguasMotivos,
  tramitesParaguasMotivos,
} from '../../callcenter/lib/catalogoOperativo130'
import { CC_CAT_MOTIVO } from '../../callcenter/lib/motivosCc'
import { normalizarTramiteCod } from './catalogoUnificado'
import { LIST_TRAM_HIJOS_PARAGUAS_OBSOLETOS } from './homologacionListTramCc'

export type MoverListTramAMotivoInput = {
  origen: ListaMaestraDoc
  padreCod: string
  listas: ListaMaestraDoc[]
  /** servicioId KB opcional (p.ej. desde homologación). */
  servicioIdKb?: string
}

export type MoverListTramAMotivoPlan = {
  motivoNuevo: ListaMaestraDoc
  origenDesactivar: ListaMaestraDoc
  padreCod: string
  motivoCod: string
}

export type MoverListTramAMotivoError =
  | 'no_es_list_tram'
  | 'origen_inactivo'
  | 'origen_es_paraguas'
  | 'padre_invalido'
  | 'padre_no_paraguas'
  | 'ya_vinculado'

export class MoverListTramAMotivoValidationError extends Error {
  readonly code: MoverListTramAMotivoError
  constructor(code: MoverListTramAMotivoError, message: string) {
    super(message)
    this.name = 'MoverListTramAMotivoValidationError'
    this.code = code
  }
}

/** Padre sugerido para sub-trámites RNCAM obsoletos. */
export function padreSugeridoParaListTram(codLista: string): string | undefined {
  const c = normalizarTramiteCod(codLista)
  if (
    LIST_TRAM_HIJOS_PARAGUAS_OBSOLETOS.includes(
      c as (typeof LIST_TRAM_HIJOS_PARAGUAS_OBSOLETOS)[number]
    )
  ) {
    return 'RNCAM'
  }
  return undefined
}

export function nextCodMotivoDesdeListas(listas: ListaMaestraDoc[]): string {
  let max = 0
  for (const l of listas) {
    if (l.codCategoria !== CC_CAT_MOTIVO) continue
    const m = l.codLista.match(/^MOT_(\d+)$/i)
    if (m) max = Math.max(max, parseInt(m[1], 10))
  }
  return `MOT_${String(max + 1).padStart(3, '0')}`
}

/** Indica si una fila LIST_TRAM puede ofrecerse al flujo «Mover a Motivo». */
export function listTramPuedeMoverseAMotivo(
  row: ListaMaestraDoc | undefined,
  listas: ListaMaestraDoc[]
): boolean {
  if (!row || row.codCategoria !== CC_CAT_TRAMITE) return false
  if (row.activo === false) return false
  if (tramiteEsParaguasMotivos(listas, row.codLista)) return false
  return tramitesParaguasMotivos(listas).length > 0
}

/**
 * Valida y arma el payload: LIST_MOTIV nuevo + LIST_TRAM origen a desactivar.
 */
export function planearMoverListTramAMotivo(
  input: MoverListTramAMotivoInput
): MoverListTramAMotivoPlan {
  const origen = input.origen
  const padreCod = normalizarTramiteCod(input.padreCod)

  if (origen.codCategoria !== CC_CAT_TRAMITE) {
    throw new MoverListTramAMotivoValidationError(
      'no_es_list_tram',
      'Solo se pueden mover filas LIST_TRAM a LIST_MOTIV'
    )
  }
  if (origen.activo === false) {
    throw new MoverListTramAMotivoValidationError(
      'origen_inactivo',
      'El LIST_TRAM origen ya está inactivo'
    )
  }
  if (tramiteEsParaguasMotivos(input.listas, origen.codLista)) {
    throw new MoverListTramAMotivoValidationError(
      'origen_es_paraguas',
      'No se puede mover un trámite paraguas; desactive o edite el paraguas por separado'
    )
  }
  if (!padreCod) {
    throw new MoverListTramAMotivoValidationError(
      'padre_invalido',
      'Seleccione el trámite padre (paraguas)'
    )
  }

  const paraguas = new Set(tramitesParaguasMotivos(input.listas))
  if (!paraguas.has(padreCod)) {
    throw new MoverListTramAMotivoValidationError(
      'padre_no_paraguas',
      `«${padreCod}» no es un trámite paraguas activo`
    )
  }

  const sid = String(input.servicioIdKb || '').trim()
  if (fichaYaVinculadaComoMotivo(input.listas, padreCod, sid, origen.lista)) {
    throw new MoverListTramAMotivoValidationError(
      'ya_vinculado',
      `Ya existe un LIST_MOTIV bajo ${padreCod} con el mismo nombre o servicioIdKb`
    )
  }

  const padreRow = input.listas.find(
    (l) =>
      l.codCategoria === CC_CAT_TRAMITE && normalizarTramiteCod(l.codLista) === padreCod
  )

  const motivoCod = nextCodMotivoDesdeListas(input.listas)
  const desc = serializeOperativoDescripcion(
    {
      tramitePadre: padreCod,
      ...(sid ? { servicioIdKb: sid } : {}),
    },
    `Movido desde LIST_TRAM ${normalizarTramiteCod(origen.codLista)}`
  )

  const motivoNuevo: ListaMaestraDoc = {
    codCategoria: CC_CAT_MOTIVO,
    categoria: 'MOTIVO CONSULTA',
    codLista: motivoCod,
    lista: origen.lista.trim(),
    descripcion: desc,
    valorExtra: padreCod,
    direccionVinculada: padreRow?.direccionVinculada || origen.direccionVinculada || '',
    unidadId: padreRow?.unidadId || origen.unidadId || '',
    orden: Number.isFinite(origen.orden) ? origen.orden : 0,
    activo: true,
    sedeId: origen.sedeId || '',
  }

  const origenDesactivar: ListaMaestraDoc = {
    ...origen,
    activo: false,
  }

  return { motivoNuevo, origenDesactivar, padreCod, motivoCod }
}
