/**
 * Catálogo misional julio 2025 — reglas de ingreso (sin tocar Firestore).
 * El Excel no se lee en runtime; el JSON ya viene filtrado.
 */
import { claveNombreDireccion, normalizarNombreUnidad } from '../../mantenimiento/lib/ids'
import { KB_SEDE_CASA_DEFAULT, type KbEstado, type KbFicha, type KbRequisito } from '../../../types/conocimiento'
import type { ListaMaestraDoc, OrgUnidad } from '../../../types/siac'
import type { CatalogoMisionalSeed, CatalogoMisionalServicio, CatalogoMisionalUnit } from './catalogoMisional.types'

export function foldClave(s: string): string {
  return normalizarNombreUnidad(s)
}

export function nombresEquivalentes(a: string, b: string): boolean {
  return foldClave(a) === foldClave(b)
}

export function resolverDireccionCatalogo(
  org: OrgUnidad[],
  listas: ListaMaestraDoc[],
  codigo: string,
  nombreCanon: string
): OrgUnidad | null {
  const lista = listas.find(
    (l) =>
      l.codCategoria === 'LIST_DIREC' &&
      l.activo !== false &&
      String(l.codLista).toUpperCase() === codigo.toUpperCase()
  )
  if (lista?.unidadId) {
    const byId = org.find((u) => u.unidadId === lista.unidadId && u.tipo === 'DIRECCION')
    if (byId) return byId
  }
  const clave = claveNombreDireccion(nombreCanon)
  const hit = org.find(
    (u) => u.tipo === 'DIRECCION' && u.activo !== false && claveNombreDireccion(u.nombre) === clave
  )
  return hit || null
}

export function buscarUnidadHija(
  org: OrgUnidad[],
  parentId: string,
  nombre: string
): OrgUnidad | undefined {
  return org.find(
    (u) => u.parentId === parentId && u.activo !== false && nombresEquivalentes(u.nombre, nombre)
  )
}

/** No pisar ficha ya trabajada o publicada. */
export function puedeRellenarFicha(existente: KbFicha | undefined): boolean {
  if (!existente) return true
  if (existente.estado !== 'BORRADOR') return false
  const tieneCuerpo =
    existente.requisitos.some((r) => r.texto.trim()) ||
    existente.legal.some((l) => l.instrumento.trim()) ||
    Boolean(existente.descripcionCiudadano.trim() && existente.descripcionCiudadano.trim().length > 40)
  return !tieneCuerpo
}

const MARCA_SEMILLA = /catálogo misional MTPS julio 2025/i

/** Borrador cargado del Excel, aún no validado por la DG. */
export function esSemillaCatalogoMisional(existente: KbFicha | undefined): boolean {
  if (!existente || existente.estado !== 'BORRADOR') return false
  return MARCA_SEMILLA.test(existente.notasInternas || '')
}

export function puedeActualizarFichaCatalogo(existente: KbFicha | undefined): boolean {
  return puedeRellenarFicha(existente) || esSemillaCatalogoMisional(existente)
}

export function nombresCandidatosFila(fila: CatalogoMisionalServicio): string[] {
  return [fila.nombre, fila.nombreCorto, ...(fila.aliasNombres || [])].filter(Boolean)
}

export function coincideNombreServicio(existente: string, candidatos: string[]): boolean {
  return candidatos.some(
    (n) => nombresEquivalentes(existente, n) || nombresEquivalentes(existente, cortarKb(n, 180))
  )
}

export function descripcionServicioCatalogo(fila: CatalogoMisionalServicio): string {
  return cortarKb(fila.descripcionCorta || fila.descripcion, 240)
}

export function cortarKb(s: string, max: number): string {
  const t = String(s || '').trim()
  if (t.length <= max) return t
  return `${t.slice(0, Math.max(1, max - 1)).trim()}…`
}

const KB_NOMBRE_MAX = 180
const KB_REQ_MAX = 40

export function requisitosDesdeTextos(textos: string[]): KbRequisito[] {
  return textos
    .map((t) => t.trim())
    .filter(Boolean)
    .slice(0, KB_REQ_MAX)
    .map((texto, i) => ({
      requisitoId: `req-${i + 1}`,
      texto,
      clase: 'OBLIGATORIO' as const,
      orden: i,
      visibilidad: 'PUBLICO' as const,
    }))
}

export function keywordsDesdeNombre(nombre: string): string[] {
  const stop = new Set(['DE', 'DEL', 'LA', 'LAS', 'LOS', 'Y', 'O', 'A', 'EN', 'PARA', 'POR', 'CON'])
  return foldClave(nombre)
    .split(' ')
    .filter((w) => w.length > 3 && !stop.has(w))
    .slice(0, 12)
}

export function primerCorreo(lista: string): string {
  return String(lista || '')
    .split(/[;,\s]+/)
    .map((x) => x.trim().toLowerCase())
    .find((x) => x.includes('@')) || ''
}

export function construirFichaMisional(opts: {
  servicioId: string
  direccionId: string
  unidadId: string
  fila: CatalogoMisionalServicio
  actorEmail: string
}): KbFicha {
  const { servicioId, direccionId, unidadId, fila, actorEmail } = opts
  const nombre = cortarKb(fila.nombre, KB_NOMBRE_MAX)
  const extraNombre = fila.nombre.length > KB_NOMBRE_MAX ? `Nombre original: ${fila.nombre}` : ''
  const urlNota = fila.url ? `Portal: ${fila.url}` : ''
  const notas = [
    fila.notasInternas,
    extraNombre,
    urlNota,
    'Fuente: catálogo misional MTPS julio 2025. Pendiente validación DG.',
  ]
    .filter(Boolean)
    .join('\n')
  const now = new Date().toISOString()
  return {
    servicioId,
    codigo: servicioId,
    nombre,
    nombreCorto: cortarKb(fila.nombreCorto || fila.nombre, 72),
    descripcion: fila.descripcion,
    descripcionCiudadano: fila.descripcion,
    direccionId,
    unidadResponsableId: unidadId,
    sedeCasaId: KB_SEDE_CASA_DEFAULT,
    enlaceCentralNombre: '',
    enlaceCentralTelefono: fila.telefono,
    enlaceCentralCelular: '',
    enlaceCentralCorreo: primerCorreo(fila.correo),
    enlaceCentralExtension: '',
    publicoObjetivo: fila.publicoObjetivo || 'AMBOS',
    canales: fila.interno ? [] : fila.canales.length ? fila.canales : ['TELEFONO'],
    tipoContactoCc: fila.interno ? '' : 'ASESORIA',
    taxonomiaInspeccion: fila.taxonomiaInspeccion || '',
    estado: 'BORRADOR' as KbEstado,
    visibilidadDefault: 'INTERNO',
    servicioSttId: servicioId,
    tramiteCod: fila.tramiteCod || '',
    calculadoraKey: '',
    keywords: keywordsDesdeNombre(fila.nombre),
    version: 1,
    pendienteValidacion: true,
    notasInternas: notas,
    createdAt: now,
    createdBy: actorEmail,
    updatedAt: now,
    updatedBy: actorEmail,
    requisitos: requisitosDesdeTextos(fila.requisitos),
    legal: [],
    tiempoRespuesta: fila.tiempoRespuesta,
    plazoLegal: '',
    documentos: [],
    procesoTexto: fila.procesoTexto || '',
    sistemas: fila.url
      ? [
          {
            sistemaId: 'sis-1',
            nombre: fila.url.replace(/^https?:\/\//, '').split('/')[0] || 'Portal MTPS',
            puedeCallCenter: false,
            noPuedeCallCenter: 'El 130 orienta; el trámite en línea lo hace el ciudadano o la empresa.',
            notas: fila.url,
            visibilidad: 'INTERNO',
          },
        ]
      : [],
    faq: [],
    escalamiento: [],
  }
}

export function mensajePermisoCatalogo(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err)
  if (/permission|insufficient/i.test(raw)) {
    return (
      'Firestore rechazó una escritura (permiso). La carga pide ROOT o ADMIN, ' +
      'y las fichas no pueden tener nombre de más de 180 caracteres. ' +
      'Repetí la carga: es idempotente y no pisa fichas ya llenas.'
    )
  }
  return raw
}

export function ordenUnidades(units: CatalogoMisionalUnit[]): CatalogoMisionalUnit[] {
  const roots = units.filter((u) => !u.parentKey)
  const kids = units.filter((u) => u.parentKey)
  return [...roots, ...kids]
}

export type { CatalogoMisionalSeed, CatalogoMisionalServicio, CatalogoMisionalUnit }
