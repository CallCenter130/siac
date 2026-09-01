/**
 * Resolución oficina / correo para notificar gestiones ABIERTA.
 */
import { CC_CORREO_RNCAM } from './catalogosCc'
import { doc, getDoc } from 'firebase/firestore'
import { getSiacFirestore } from '@/core/firebase'
import type { ListaMaestraDoc, OrgUnidad } from '@/types/siac'
import { loadSiacOperativo } from '@/modules/mantenimiento/api/siacOperativo'

export type OficinaResueltaCc = {
  oficinaCod: string
  oficinaNombre: string
  unidadId: string
  correoOficina: string
  fuente: 'LIST_TRAM' | 'TIPO_SERVICIO' | 'NINGUNA'
}

function db() {
  return getSiacFirestore()
}

function norm(s: string): string {
  return String(s || '')
    .trim()
    .toUpperCase()
}

/** Busca LIST_TRAM por código o nombre de lista. */
export function findListaTram(
  listas: ListaMaestraDoc[],
  tramiteRef: string
): ListaMaestraDoc | undefined {
  const n = norm(tramiteRef)
  if (!n) return undefined
  const tram = listas.filter((l) => l.codCategoria === 'LIST_TRAM' && l.activo !== false)
  return (
    tram.find((l) => norm(l.codLista) === n) ||
    tram.find((l) => norm(l.lista) === n) ||
    undefined
  )
}

export async function resolverOficinaDesdeTramite(
  listas: ListaMaestraDoc[],
  tramiteRef: string
): Promise<OficinaResueltaCc | null> {
  const tram = findListaTram(listas, tramiteRef)
  if (!tram?.direccionVinculada) return null
  const dirCod = norm(tram.direccionVinculada)
  const dir = listas.find(
    (l) => l.codCategoria === 'LIST_DIREC' && l.activo !== false && norm(l.codLista) === dirCod
  )
  if (!dir) {
    return {
      oficinaCod: dirCod,
      oficinaNombre: dirCod,
      unidadId: '',
      correoOficina: '',
      fuente: 'LIST_TRAM',
    }
  }
  let correo = ''
  const unidadId = String(dir.unidadId || '').trim()
  if (unidadId) {
    try {
      const snap = await getDoc(doc(db(), 'orgUnidades', unidadId))
      if (snap.exists()) {
        const u = snap.data() as OrgUnidad
        correo = String(u.correoOficina || u.encargadoCorreo || u.enlaceCorreo || '')
          .trim()
          .toLowerCase()
      }
    } catch {
      /* ignore */
    }
  }
  return {
    oficinaCod: dirCod,
    oficinaNombre: dir.lista || dirCod,
    unidadId,
    correoOficina: correo,
    fuente: 'LIST_TRAM',
  }
}

/** Fallback por tipo de servicio (CR / alcaldía) desde config operativa. */
export async function resolverOficinaPorTipoServicio(
  tipoServicio: string,
  opts?: { solicitaInfo?: boolean }
): Promise<OficinaResueltaCc | null> {
  const t = norm(tipoServicio)
  const solicitaInfo = Boolean(opts?.solicitaInfo)
  try {
    const cfg = await loadSiacOperativo()
    if (t === 'CENTROS DE RECREACION' && cfg.correoCr) {
      return {
        oficinaCod: 'CR',
        oficinaNombre: 'Centros de recreación',
        unidadId: '',
        correoOficina: cfg.correoCr,
        fuente: 'TIPO_SERVICIO',
      }
    }
    if (t === 'ALCALDIA MUNICIPAL') {
      if (solicitaInfo) {
        return {
          oficinaCod: 'RNCAM',
          oficinaNombre: 'RNCAM',
          unidadId: '',
          correoOficina: CC_CORREO_RNCAM,
          fuente: 'TIPO_SERVICIO',
        }
      }
      if (cfg.correoAlcaldia) {
        return {
          oficinaCod: 'ALCALDIA',
          oficinaNombre: 'Alcaldía municipal',
          unidadId: '',
          correoOficina: cfg.correoAlcaldia,
          fuente: 'TIPO_SERVICIO',
        }
      }
    }
  } catch {
    /* ignore */
  }
  return null
}

/**
 * Resuelve oficina: primer trámite con dirección vinculada, luego tipo servicio.
 */
export async function resolverOficinaCc(opts: {
  listas: ListaMaestraDoc[]
  tramites?: string[]
  tramitesCod?: string[]
  tipoServicio: string
  solicitaInfo?: boolean
}): Promise<OficinaResueltaCc | null> {
  const refs = [
    ...(opts.tramitesCod || []),
    ...(opts.tramites || []),
  ]
  for (const ref of refs) {
    const r = await resolverOficinaDesdeTramite(opts.listas, ref)
    if (r?.correoOficina || r?.oficinaCod) {
      if (r.correoOficina) return r
      // sin correo aún: seguir buscando; guardar último con código
    }
  }
  for (const ref of refs) {
    const r = await resolverOficinaDesdeTramite(opts.listas, ref)
    if (r) return r
  }
  return resolverOficinaPorTipoServicio(opts.tipoServicio, {
    solicitaInfo: opts.solicitaInfo,
  })
}
