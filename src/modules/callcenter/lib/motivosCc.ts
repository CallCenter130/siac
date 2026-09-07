/**
 * Motivos de consulta 130 (LIST_MOTIV).
 * No son servicios STT: clasifican la llamada y, salvo denuncia /
 * inspección / orientación laboral, se recortan por la Dirección del trámite.
 */
import type { ListaMaestraDoc } from '../../../types/siac'
import {
  compararListaPorNombre,
  listasPorCategoria,
  normalizarTramiteCod,
} from '../../mantenimiento/lib/catalogoUnificado'
import { tramiteEsParaguasMotivos } from './catalogoOperativo130'
import {
  filtrarMotivosInspeccionCc,
  tipoServicioEsInspeccionFormal,
  tramiteSeleccionEsInspeccion,
} from './inspeccionCc'

export const CC_CAT_MOTIVO = 'LIST_MOTIV'

const AMPLIO_COD = new Set(['AUDI_INSPE', 'ORI_LABORAL'])

/** @deprecated usar tramiteEsParaguasMotivos(listas, cod) — fallback sin Firestore */
const MOTIVOS_PROPIOS_COD = new Set(['REN_VOL', 'RNCAM', 'ORG_SOCIALES', 'SOL_INSPE'])

function fold(s: string): string {
  return String(s || '')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

/** Motivo «Renuncia art. 54» (variantes de nombre en catálogo). */
export function esMotivoRenunciaArt54(m: Pick<ListaMaestraDoc, 'lista' | 'descripcion'>): boolean {
  const f = fold(`${m.lista || ''} ${m.descripcion || ''}`)
  return f.includes('renuncia') && /\bart\s*54\b/.test(f)
}

/** En Renuncia voluntaria, Art. 54 va primero; el resto conserva su orden. */
export function priorizarMotivoRenunciaArt54(motivos: ListaMaestraDoc[]): ListaMaestraDoc[] {
  if (motivos.length < 2) return motivos
  const first: ListaMaestraDoc[] = []
  const rest: ListaMaestraDoc[] = []
  for (const m of motivos) {
    ;(esMotivoRenunciaArt54(m) ? first : rest).push(m)
  }
  return first.length ? [...first, ...rest] : motivos
}

function seleccionIncluyeRenunciaVoluntaria(opts: {
  tramites?: string[]
  tramitesCod?: string[]
}): boolean {
  const codes = (opts.tramitesCod || []).map(normalizarTramiteCod)
  if (codes.includes('REN_VOL')) return true
  return (opts.tramites || []).some((t) => {
    const f = fold(t)
    return f.includes('renuncia voluntaria') || f === 'renuncia voluntaria'
  })
}

/** Denuncia, inspección u orientación: el agente ve todos los motivos.
 *  Excepción: trámites paraguas (paraguasMotivos en #OP130# o legacy). */
export function tramiteEsAmplioMotivo(
  cod: string,
  nombre = '',
  listasTram?: ListaMaestraDoc[]
): boolean {
  const c = normalizarTramiteCod(cod)
  if (listasTram?.length) {
    if (tramiteEsParaguasMotivos(listasTram, c)) return false
  } else if (MOTIVOS_PROPIOS_COD.has(c)) {
    return false
  }
  if (AMPLIO_COD.has(c)) return true
  const f = `${fold(c)} ${fold(nombre)}`
  return /denuncia|inspeccion|orientacion laboral/.test(f)
}

export function tipoServicioEsAmplioMotivo(tipoServicio: string): boolean {
  const f = fold(tipoServicio)
  return (
    f.includes('solicitud de inspeccion') ||
    f.includes('inspeccion') ||
    f.includes('denuncia') ||
    f.includes('orientacion laboral')
  )
}

export function seleccionEsAmpliaMotivo(opts: {
  tipoServicio: string
  tramites?: string[]
  tramitesCod?: string[]
  listasTram?: ListaMaestraDoc[]
}): boolean {
  if (tipoServicioEsAmplioMotivo(opts.tipoServicio)) return true
  const nombres = opts.tramites || []
  const codes = opts.tramitesCod || []
  const n = Math.max(nombres.length, codes.length)
  for (let i = 0; i < n; i++) {
    if (tramiteEsAmplioMotivo(codes[i] || '', nombres[i] || '', opts.listasTram)) return true
  }
  return false
}

function dirsDeTramites(
  tramites: ListaMaestraDoc[],
  tramitesCod: string[],
  tramitesNombres: string[]
): Set<string> {
  const codes = new Set(tramitesCod.map(normalizarTramiteCod).filter(Boolean))
  const names = new Set(tramitesNombres.map((t) => fold(t)).filter(Boolean))
  const dirs = new Set<string>()
  for (const t of tramites) {
    if (t.activo === false) continue
    const hitCod = codes.has(normalizarTramiteCod(t.codLista))
    const hitNom = names.has(fold(t.lista))
    if (!hitCod && !hitNom) continue
    const d = normalizarTramiteCod(t.direccionVinculada)
    if (d) dirs.add(d)
  }
  return dirs
}

/**
 * Recorta LIST_MOTIV a la Dirección del trámite, salvo lista amplia.
 * Trámite sin dirección: motivos con `valorExtra` = codLista del trámite (p. ej. REN_VOL).
 */
export function filtrarMotivosPorTramite(
  motivos: ListaMaestraDoc[],
  tramites: ListaMaestraDoc[],
  opts: { tipoServicio: string; tramites?: string[]; tramitesCod?: string[] }
): ListaMaestraDoc[] {
  const activos = motivos
    .filter((m) => m.activo !== false && m.codCategoria === CC_CAT_MOTIVO)
    .slice()
    .sort(compararListaPorNombre)
  if (!activos.length) return []
  const nombres = (opts.tramites || []).filter((t) => t.trim())
  const codes = (opts.tramitesCod || []).filter((t) => t.trim())

  let out: ListaMaestraDoc[] = activos

  if (
    tramiteSeleccionEsInspeccion(codes, nombres) ||
    (tipoServicioEsInspeccionFormal(opts.tipoServicio) && !nombres.length && !codes.length)
  ) {
    const insp = filtrarMotivosInspeccionCc(activos)
    if (insp.length) out = insp
  } else if (seleccionEsAmpliaMotivo({ ...opts, listasTram: tramites })) {
    out = activos
  } else if (!nombres.length && !codes.length) {
    out = activos
  } else {
    const dirs = dirsDeTramites(tramites, codes, nombres)
    const codesN = new Set(codes.map(normalizarTramiteCod))
    function motivoVinculado(m: ListaMaestraDoc): boolean {
      const extra = String(m.valorExtra || '')
        .split(/[,\s]+/)
        .map(normalizarTramiteCod)
        .filter(Boolean)
      if (extra.some((c) => codesN.has(c))) return true
      const d = normalizarTramiteCod(m.direccionVinculada)
      return Boolean(d && dirs.has(d))
    }
    if (!dirs.size) {
      if (codesN.size) {
        const porCodigo = activos.filter(motivoVinculado)
        out = porCodigo.length ? porCodigo : activos
      } else {
        out = activos
      }
    } else {
      const filtrados = activos.filter(motivoVinculado)
      out = filtrados.length ? filtrados : activos
    }
  }

  if (seleccionIncluyeRenunciaVoluntaria(opts)) {
    out = priorizarMotivoRenunciaArt54(out)
  }
  return out
}

export function motivosDesdeListas(
  listas: ListaMaestraDoc[],
  fallback: ListaMaestraDoc[]
): ListaMaestraDoc[] {
  const fromDb = listasPorCategoria(listas, CC_CAT_MOTIVO)
  if (fromDb.length) return fromDb
  return fallback
    .filter((m) => m.activo !== false)
    .slice()
    .sort(compararListaPorNombre)
}

/** Quita motivos que ya no aplican al recortar la lista por trámite. */
export function recortarMotivosSeleccionados(
  nombres: string[],
  codes: string[],
  visibles: ListaMaestraDoc[]
): { motivos: string[]; motivosCod: string[] } {
  const byNom = new Set(visibles.map((m) => m.lista.trim().toUpperCase()))
  const byCod = new Set(
    visibles.map((m) => normalizarTramiteCod(m.codLista)).filter(Boolean)
  )
  const motivos: string[] = []
  const motivosCod: string[] = []
  for (let i = 0; i < nombres.length; i++) {
    const n = nombres[i]
    const c = normalizarTramiteCod(codes[i])
    if ((c && byCod.has(c)) || byNom.has(String(n || '').trim().toUpperCase())) {
      motivos.push(n)
      motivosCod.push(codes[i] || '')
    }
  }
  return { motivos, motivosCod }
}
