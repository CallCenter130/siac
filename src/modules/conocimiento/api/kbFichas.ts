import {
  collection,
  doc,
  getDocs,
  query,
  setDoc,
  where,
  type Firestore,
} from 'firebase/firestore'
import { getSiacFirestore, logAdminAction } from '@/core'
import { invalidateCatalogCache } from '@/core/catalogCache'
import { fetchOrgUnidades, fetchServicios, upsertOrgUnidad } from '@/modules/mantenimiento/api/catalog'
import { nextServicioId, nextUnidadId } from '@/modules/mantenimiento/lib/ids'
import type { OrgUnidad } from '@/types/siac'
import {
  KB_SEDE_CASA_DEFAULT,
  type KbBaseLegal,
  type KbCanal,
  type KbDocumento,
  type KbEscalamiento,
  type KbEstado,
  type KbFaq,
  type KbFicha,
  type KbOperativo130,
  type KbRequisito,
  type KbSistema,
  type KbTipoArea,
  type KbVisibilidad,
} from '@/types/conocimiento'

function db(): Firestore {
  return getSiacFirestore()
}

function str(v: unknown): string {
  return v == null ? '' : String(v)
}

function strArr(v: unknown): string[] {
  return Array.isArray(v) ? v.map(String).filter(Boolean) : []
}

function vis(v: unknown): KbVisibilidad {
  return str(v) === 'PUBLICO' ? 'PUBLICO' : 'INTERNO'
}

function mapRequisitos(raw: unknown): KbRequisito[] {
  if (!Array.isArray(raw)) return []
  return raw.map((item, i) => {
    const o = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>
    const claseRaw = str(o.clase)
    const clase =
      claseRaw === 'OPCIONAL' || claseRaw === 'SUBSANABLE' ? claseRaw : 'OBLIGATORIO'
    return {
      requisitoId: str(o.requisitoId) || `req-${i}`,
      texto: str(o.texto),
      clase,
      orden: typeof o.orden === 'number' ? o.orden : i,
      visibilidad: vis(o.visibilidad),
    }
  })
}

function mapLegal(raw: unknown): KbBaseLegal[] {
  if (!Array.isArray(raw)) return []
  return raw.map((item, i) => {
    const o = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>
    return {
      legalId: str(o.legalId) || `leg-${i}`,
      instrumento: str(o.instrumento),
      articulo: str(o.articulo),
      disposicion: str(o.disposicion),
      corpusFuente: str(o.corpusFuente),
      relacionServicio: str(o.relacionServicio),
      driveFileId: str(o.driveFileId),
      visibilidad: vis(o.visibilidad),
    }
  })
}

function mapDocumentos(raw: unknown): KbDocumento[] {
  if (!Array.isArray(raw)) return []
  return raw.map((item, i) => {
    const o = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>
    return {
      documentoId: str(o.documentoId) || `doc-${i}`,
      tipo: str(o.tipo) === 'EMITIDO' ? 'EMITIDO' : 'REQUERIDO',
      nombre: str(o.nombre),
      notas: str(o.notas),
      visibilidad: vis(o.visibilidad),
    }
  })
}

function mapSistemas(raw: unknown): KbSistema[] {
  if (!Array.isArray(raw)) return []
  return raw.map((item, i) => {
    const o = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>
    return {
      sistemaId: str(o.sistemaId) || `sis-${i}`,
      nombre: str(o.nombre),
      puedeCallCenter: Boolean(o.puedeCallCenter),
      noPuedeCallCenter: str(o.noPuedeCallCenter),
      notas: str(o.notas),
      visibilidad: vis(o.visibilidad),
    }
  })
}

function mapFaq(raw: unknown): KbFaq[] {
  if (!Array.isArray(raw)) return []
  return raw.map((item, i) => {
    const o = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>
    return {
      faqId: str(o.faqId) || `faq-${i}`,
      pregunta: str(o.pregunta),
      respuesta: str(o.respuesta),
      audiencia: str(o.audiencia) === 'CIUDADANA' ? 'CIUDADANA' : 'INTERNA',
      visibilidad: vis(o.visibilidad),
    }
  })
}

function mapEscalamiento(raw: unknown): KbEscalamiento[] {
  if (!Array.isArray(raw)) return []
  return raw.map((item, i) => {
    const o = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>
    return {
      escalamientoId: str(o.escalamientoId) || `esc-${i}`,
      cuando: str(o.cuando),
      hacia: str(o.hacia),
      visibilidad: vis(o.visibilidad),
    }
  })
}

function mapOperativo130(raw: unknown): KbOperativo130 | undefined {
  if (!raw || typeof raw !== 'object') return undefined
  const o = raw as Record<string, unknown>
  const patrones = strArr(o.patronesKb)
  const out: KbOperativo130 = {}
  if (o.esTramiteParaguas === true) out.esTramiteParaguas = true
  if (o.esMotivoConsulta === true) out.esMotivoConsulta = true
  if (str(o.tituloListTram)) out.tituloListTram = str(o.tituloListTram)
  if (str(o.motivoCod)) out.motivoCod = str(o.motivoCod).toUpperCase()
  if (str(o.tramitePadreCod)) out.tramitePadreCod = str(o.tramitePadreCod).toUpperCase()
  if (str(o.direccionVinculada)) out.direccionVinculada = str(o.direccionVinculada).toUpperCase()
  if (o.cubreKb === false) out.cubreKb = false
  else if (o.cubreKb === true) out.cubreKb = true
  if (patrones.length) out.patronesKb = patrones
  return Object.keys(out).length ? out : undefined
}

export function mapKbFicha(id: string, data: Record<string, unknown>): KbFicha {
  const canales = strArr(data.canales).filter((c): c is KbCanal =>
    ['PRESENCIAL', 'TELEFONO', 'CORREO', 'WEB'].includes(c)
  )
  const estadoRaw = str(data.estado) || 'BORRADOR'
  const estado = (
    ['BORRADOR', 'EN_REVISION', 'OBSERVADO', 'APROBADO', 'VIGENTE', 'OBSOLETO'].includes(estadoRaw)
      ? estadoRaw
      : 'BORRADOR'
  ) as KbEstado
  return {
    servicioId: str(data.servicioId) || id,
    codigo: str(data.codigo),
    nombre: str(data.nombre) || id,
    nombreCorto: str(data.nombreCorto),
    descripcion: str(data.descripcion),
    descripcionCiudadano: str(data.descripcionCiudadano),
    direccionId: str(data.direccionId),
    unidadResponsableId: str(data.unidadResponsableId),
    sedeCasaId: str(data.sedeCasaId) || KB_SEDE_CASA_DEFAULT,
    enlaceCentralNombre: str(data.enlaceCentralNombre),
    enlaceCentralTelefono: str(data.enlaceCentralTelefono),
    enlaceCentralCelular: str(data.enlaceCentralCelular),
    enlaceCentralCorreo: str(data.enlaceCentralCorreo),
    enlaceCentralExtension: str(data.enlaceCentralExtension),
    publicoObjetivo: str(data.publicoObjetivo),
    canales,
    tipoContactoCc: str(data.tipoContactoCc),
    taxonomiaInspeccion: str(data.taxonomiaInspeccion),
    estado,
    visibilidadDefault: vis(data.visibilidadDefault),
    servicioSttId: str(data.servicioSttId) || str(data.servicioId) || id,
    tramiteCod: str(data.tramiteCod),
    operativo130: mapOperativo130(data.operativo130),
    calculadoraKey: str(data.calculadoraKey),
    keywords: strArr(data.keywords),
    version: typeof data.version === 'number' ? data.version : 1,
    pendienteValidacion: Boolean(data.pendienteValidacion),
    notasInternas: str(data.notasInternas),
    createdAt: str(data.createdAt),
    createdBy: str(data.createdBy),
    updatedAt: str(data.updatedAt),
    updatedBy: str(data.updatedBy),
    requisitos: mapRequisitos(data.requisitos),
    legal: mapLegal(data.legal),
    tiempoRespuesta: str(data.tiempoRespuesta),
    plazoLegal: str(data.plazoLegal),
    documentos: mapDocumentos(data.documentos),
    procesoTexto: str(data.procesoTexto),
    sistemas: mapSistemas(data.sistemas),
    faq: mapFaq(data.faq),
    escalamiento: mapEscalamiento(data.escalamiento),
  }
}

function payloadIdentidad(ficha: KbFicha): Record<string, unknown> {
  const base: Record<string, unknown> = {
    servicioId: ficha.servicioId,
    codigo: ficha.codigo,
    nombre: ficha.nombre,
    nombreCorto: ficha.nombreCorto,
    descripcion: ficha.descripcion,
    descripcionCiudadano: ficha.descripcionCiudadano,
    direccionId: ficha.direccionId,
    unidadResponsableId: ficha.unidadResponsableId,
    sedeCasaId: ficha.sedeCasaId || KB_SEDE_CASA_DEFAULT,
    enlaceCentralNombre: ficha.enlaceCentralNombre,
    enlaceCentralTelefono: ficha.enlaceCentralTelefono,
    enlaceCentralCelular: ficha.enlaceCentralCelular,
    enlaceCentralCorreo: ficha.enlaceCentralCorreo,
    enlaceCentralExtension: ficha.enlaceCentralExtension,
    publicoObjetivo: ficha.publicoObjetivo,
    canales: ficha.canales,
    tipoContactoCc: ficha.tipoContactoCc,
    taxonomiaInspeccion: ficha.taxonomiaInspeccion,
    estado: ficha.estado,
    visibilidadDefault: ficha.visibilidadDefault,
    servicioSttId: ficha.servicioSttId || ficha.servicioId,
    tramiteCod: ficha.tramiteCod,
    calculadoraKey: ficha.calculadoraKey,
    keywords: ficha.keywords,
    version: ficha.version,
    pendienteValidacion: ficha.pendienteValidacion,
    notasInternas: ficha.notasInternas,
    createdAt: ficha.createdAt,
    createdBy: ficha.createdBy,
    updatedAt: ficha.updatedAt,
    updatedBy: ficha.updatedBy,
    requisitos: ficha.requisitos,
    legal: ficha.legal,
    tiempoRespuesta: ficha.tiempoRespuesta,
    plazoLegal: ficha.plazoLegal,
    documentos: ficha.documentos,
    procesoTexto: ficha.procesoTexto,
    sistemas: ficha.sistemas,
    faq: ficha.faq,
    escalamiento: ficha.escalamiento,
  }
  if (ficha.operativo130 && Object.keys(ficha.operativo130).length) {
    base.operativo130 = ficha.operativo130
  }
  return base
}

/**
 * Lista fichas visibles. EDITOR/REVISOR deben filtrar por `direccionId`
 * (rules niegan un listado nacional si hay fichas de otra DG).
 */
export async function fetchKbFichas(opts?: {
  direccionIds?: string[]
  nacional?: boolean
}): Promise<KbFicha[]> {
  const col = collection(db(), 'kbFichas')
  if (!opts?.nacional) {
    const dirs = (opts?.direccionIds || []).filter(Boolean)
    if (!dirs.length) return []
    const chunks: string[][] = []
    for (let i = 0; i < dirs.length; i += 10) chunks.push(dirs.slice(i, i + 10))
    const parts = await Promise.all(
      chunks.map(async (ids) => {
        const snap = await getDocs(query(col, where('direccionId', 'in', ids)))
        return snap.docs.map((d) => mapKbFicha(d.id, d.data() as Record<string, unknown>))
      })
    )
    return parts.flat().sort((a, b) => a.nombre.localeCompare(b.nombre))
  }
  const snap = await getDocs(col)
  return snap.docs
    .map((d) => mapKbFicha(d.id, d.data() as Record<string, unknown>))
    .sort((a, b) => a.nombre.localeCompare(b.nombre))
}

export async function nextKbServicioId(
  nombre: string,
  opts?: { direccionIds?: string[]; nacional?: boolean }
): Promise<string> {
  const [fichas, servicios] = await Promise.all([
    fetchKbFichas(opts).catch(() => [] as KbFicha[]),
    fetchServicios().catch(() => []),
  ])
  const existing = [...fichas.map((f) => f.servicioId), ...servicios.map((s) => s.servicioId)]
  return nextServicioId(nombre, existing)
}

export async function upsertKbFichaIdentidad(
  ficha: KbFicha,
  actorEmail?: string,
  esAlta = false
): Promise<void> {
  const now = new Date().toISOString()
  const email = (actorEmail || '').trim().toLowerCase()
  const docData: KbFicha = {
    ...ficha,
    sedeCasaId: ficha.sedeCasaId || KB_SEDE_CASA_DEFAULT,
    servicioSttId: ficha.servicioSttId || ficha.servicioId,
    updatedAt: now,
    updatedBy: email,
    createdAt: ficha.createdAt || now,
    createdBy: ficha.createdBy || email,
    version: ficha.version || 1,
  }
  await setDoc(doc(db(), 'kbFichas', docData.servicioId), payloadIdentidad(docData))
  if (email) {
    void logAdminAction({
      actorEmail: email,
      modulo: 'conocimiento',
      accion: esAlta ? 'crear' : 'actualizar',
      entidad: 'kbFicha',
      entidadId: docData.servicioId,
      detalle: docData.nombre,
    })
  }
}

export function emptyKbFicha(defaults?: Partial<KbFicha>): KbFicha {
  return {
    servicioId: '',
    codigo: '',
    nombre: '',
    nombreCorto: '',
    descripcion: '',
    descripcionCiudadano: '',
    direccionId: defaults?.direccionId || '',
    unidadResponsableId: '',
    sedeCasaId: KB_SEDE_CASA_DEFAULT,
    enlaceCentralNombre: '',
    enlaceCentralTelefono: '',
    enlaceCentralCelular: '',
    enlaceCentralCorreo: '',
    enlaceCentralExtension: '',
    publicoObjetivo: '',
    canales: ['TELEFONO'],
    tipoContactoCc: '',
    taxonomiaInspeccion: '',
    estado: 'BORRADOR',
    visibilidadDefault: 'INTERNO',
    servicioSttId: '',
    tramiteCod: '',
    calculadoraKey: '',
    keywords: [],
    version: 1,
    pendienteValidacion: true,
    notasInternas: '',
    createdAt: '',
    createdBy: '',
    updatedAt: '',
    updatedBy: '',
    requisitos: [],
    legal: [],
    tiempoRespuesta: '',
    plazoLegal: '',
    documentos: [],
    procesoTexto: '',
    sistemas: [],
    faq: [],
    escalamiento: [],
    ...defaults,
  }
}

export async function crearAreaDesdeFicha(input: {
  tipo: KbTipoArea
  nombre: string
  parentId: string
  actorEmail?: string
}): Promise<OrgUnidad> {
  const nombre = input.nombre.trim()
  if (!nombre) throw new Error('Indica el nombre del área.')
  if (!input.parentId) throw new Error('Elige bajo qué Dirección o departamento cuelga el área.')
  invalidateCatalogCache('orgUnidades')
  const existing = await fetchOrgUnidades()
  const unidadId = nextUnidadId(
    input.tipo,
    nombre,
    existing.map((u) => u.unidadId)
  )
  const unidad: OrgUnidad = {
    unidadId,
    tipo: input.tipo,
    parentId: input.parentId,
    nombre,
    activo: true,
  }
  await upsertOrgUnidad(unidad, input.actorEmail)
  invalidateCatalogCache('orgUnidades')
  return unidad
}
