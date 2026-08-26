/**
 * CMS Documento — plantillas PDF institucionales.
 */
import { doc, getDoc } from 'firebase/firestore'
import type { DocumentoCmsDoc, DocumentoPlantilla, InformePdfId } from '@/types/documento'
import { getSiacFirestore } from '../firebase'
import { DEFAULT_DOCUMENTO_CMS, DEFAULT_DOCUMENTO_PLANTILLA_MTPS } from './defaults'

let cache: DocumentoCmsDoc | null = null
let inflight: Promise<DocumentoCmsDoc> | null = null

export function invalidateDocumentoCache() {
  cache = null
  inflight = null
}

export function mergeDocumentoWithDefaults(partial?: Partial<DocumentoCmsDoc> | null): DocumentoCmsDoc {
  if (!partial) return structuredClone(DEFAULT_DOCUMENTO_CMS)
  const plantillasRaw = Array.isArray(partial.plantillas) ? partial.plantillas : []
  const plantillas =
    plantillasRaw.length > 0
      ? plantillasRaw.map((p) => ({
          ...DEFAULT_DOCUMENTO_PLANTILLA_MTPS,
          ...p,
          plantillaId: String(p.plantillaId || '').trim() || DEFAULT_DOCUMENTO_PLANTILLA_MTPS.plantillaId,
        }))
      : structuredClone(DEFAULT_DOCUMENTO_CMS.plantillas)
  return {
    ...DEFAULT_DOCUMENTO_CMS,
    ...partial,
    plantillas,
    usos: { ...DEFAULT_DOCUMENTO_CMS.usos, ...(partial.usos || {}) },
    especificacionesDisenador:
      typeof partial.especificacionesDisenador === 'string' && partial.especificacionesDisenador.trim()
        ? partial.especificacionesDisenador
        : DEFAULT_DOCUMENTO_CMS.especificacionesDisenador,
    version: Number(partial.version || DEFAULT_DOCUMENTO_CMS.version),
  }
}

export async function fetchDocumentoCms(): Promise<DocumentoCmsDoc> {
  if (cache) return cache
  if (inflight) return inflight
  inflight = (async () => {
    try {
      const snap = await getDoc(doc(getSiacFirestore(), 'documento', 'current'))
      cache = snap.exists()
        ? mergeDocumentoWithDefaults(snap.data() as Partial<DocumentoCmsDoc>)
        : structuredClone(DEFAULT_DOCUMENTO_CMS)
    } catch {
      cache = structuredClone(DEFAULT_DOCUMENTO_CMS)
    }
    return cache
  })()
  return inflight
}

export function resolverPlantillaInforme(
  cms: DocumentoCmsDoc,
  informeId: InformePdfId
): DocumentoPlantilla {
  const id = cms.usos[informeId]
  const encontrada = cms.plantillas.find((p) => p.plantillaId === id && p.activo !== false)
  if (encontrada) return encontrada
  const activa = cms.plantillas.find((p) => p.activo !== false)
  return activa || DEFAULT_DOCUMENTO_PLANTILLA_MTPS
}
