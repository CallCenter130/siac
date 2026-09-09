/**
 * Vínculo trámite/motivo → ficha KB publicada (prioridad sobre catálogo estático julio 2025).
 */
import type { KbFicha } from '../../../types/conocimiento'
import type { ListaMaestraDoc } from '../../../types/siac'
import { normalizarTramiteCod } from '../../mantenimiento/lib/catalogoUnificado'
import {
  metaOperativoMotivo,
  metaOperativoTram,
  tramitesListTram,
} from './catalogoOperativo130'
import { CATALOGO_NORMATIVA } from '../../normativa/lib/catalogoNormativa'
import type { NormaFuente } from '../../normativa/lib/parseCodigoTrabajo'
import {
  extraerCitasLegales,
  type CitaLegalTramite,
  type IndicacionServicio,
  type VinculoTramite,
} from './vinculoTramiteNormativa'

function fold(s: string): string {
  return String(s || '')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

function esCodigoMotivo(c: string): boolean {
  return /^MOT_\d+$/.test(String(c || '').trim().toUpperCase())
}

function fichaPublicada(f: KbFicha): boolean {
  return f.estado === 'VIGENTE' || f.estado === 'APROBADO'
}

function fichaToIndicacion(f: KbFicha): IndicacionServicio {
  return {
    dir: f.direccionId || '',
    num: 0,
    nombre: f.nombre,
    descripcion: f.descripcion || f.descripcionCiudadano || '',
    procesoTexto: f.procesoTexto || '',
    requisitos: (f.requisitos || []).map((r) => String(r.texto || '').trim()).filter(Boolean),
    tiempoRespuesta: f.tiempoRespuesta || f.plazoLegal || '',
    usuario: f.publicoObjetivo || '',
    modalidad: (f.canales || []).join(', '),
    telefono: f.enlaceCentralTelefono || f.enlaceCentralCelular || '',
    correo: f.enlaceCentralCorreo || '',
  }
}

function citasDeFicha(f: KbFicha): CitaLegalTramite[] {
  const fromTyped: CitaLegalTramite[] = []
  for (const l of f.legal || []) {
    const fuente = String(l.corpusFuente || '').trim() as NormaFuente
    const art = String(l.articulo || '').trim()
    if (fuente) {
      const cat = CATALOGO_NORMATIVA.find((c) => c.id === fuente)
      fromTyped.push({
        instrumento: cat?.titulo || l.instrumento || fuente,
        articulo: art,
        fuente,
        enCorpus: Boolean(cat),
        motivo: l.relacionServicio || l.disposicion || undefined,
      })
    }
  }
  const blobs: string[] = []
  for (const l of f.legal || []) {
    if (l.corpusFuente) continue
    blobs.push(
      [l.instrumento, l.articulo, l.disposicion, l.relacionServicio].filter(Boolean).join(' ')
    )
  }
  blobs.push(f.descripcion, f.procesoTexto)
  return [...fromTyped, ...extraerCitasLegales(blobs.join('\n'))]
}

function metaMotivoRow(codigo: string, listas?: ListaMaestraDoc[]): OperativoMotivoCtx {
  const c = String(codigo || '').trim().toUpperCase()
  if (!esCodigoMotivo(c)) return {}
  const row = (listas || []).find(
    (l) => l.codCategoria === 'LIST_MOTIV' && l.codLista.toUpperCase() === c
  )
  if (!row) return {}
  const meta = metaOperativoMotivo(row)
  return {
    servicioIdKb: meta.servicioIdKb,
    tramitePadre: meta.tramitePadre || String(row.valorExtra || '').split(/[,\s]+/)[0],
    nombreMotivo: row.lista,
  }
}

type OperativoMotivoCtx = {
  servicioIdKb?: string
  tramitePadre?: string
  nombreMotivo?: string
}

function metaTramRow(codigo: string, listasTram?: ListaMaestraDoc[]): Operativo130TramCtx {
  const c = normalizarTramiteCod(codigo)
  const row = tramitesListTram(listasTram).find((t) => normalizarTramiteCod(t.codLista) === c)
  if (!row) return {}
  return metaOperativoTram(row)
}

type Operativo130TramCtx = {
  servicioIdsKb?: string[]
  patronesKb?: string[]
}

/** Fichas KB que aplican al trámite o motivo seleccionado. */
export function fichasKbParaVinculo(
  codigo: string,
  nombre: string,
  fichas: KbFicha[],
  listas?: ListaMaestraDoc[]
): KbFicha[] {
  const c = String(codigo || '').trim().toUpperCase()
  const n = fold(nombre)
  const listasAll = listas
  const motivoCtx = esCodigoMotivo(c) ? metaMotivoRow(c, listasAll) : null
  const tramCtx = !esCodigoMotivo(c) ? metaTramRow(c, listas) : null
  const vigentes = fichas.filter(fichaPublicada)
  if (!vigentes.length) return []

  const seen = new Set<string>()
  const out: KbFicha[] = []
  function add(f: KbFicha) {
    if (seen.has(f.servicioId)) return
    seen.add(f.servicioId)
    out.push(f)
  }

  if (motivoCtx?.servicioIdKb) {
    const hit = vigentes.find((f) => f.servicioId === motivoCtx.servicioIdKb)
    if (hit) add(hit)
  }

  for (const f of vigentes) {
    if (n && fold(f.nombre) === n) add(f)
    if (motivoCtx?.nombreMotivo && fold(f.nombre) === fold(motivoCtx.nombreMotivo)) add(f)
    if (!esCodigoMotivo(c) && f.tramiteCod && normalizarTramiteCod(f.tramiteCod) === normalizarTramiteCod(c)) {
      add(f)
    }
    if (motivoCtx?.tramitePadre && f.tramiteCod === normalizarTramiteCod(motivoCtx.tramitePadre)) {
      if (n && fold(f.nombre).includes(n)) add(f)
    }
    if (tramCtx?.servicioIdsKb?.includes(f.servicioId)) add(f)
    for (const p of tramCtx?.patronesKb || []) {
      try {
        if (new RegExp(p, 'i').test(fold(f.nombre))) add(f)
      } catch {
        /* omitir */
      }
    }
  }

  return out
}

export function vinculoDesdeKbFichas(
  codigo: string,
  nombre: string,
  fichas: KbFicha[],
  listas?: ListaMaestraDoc[]
): VinculoTramite | null {
  const matched = fichasKbParaVinculo(codigo, nombre, fichas, listas)
  if (!matched.length) return null

  const servicios = matched.map(fichaToIndicacion)
  const citasRaw = matched.flatMap(citasDeFicha)
  const seen = new Set<string>()
  const citas: CitaLegalTramite[] = []
  for (const c of citasRaw) {
    const k = `${c.instrumento}|${c.articulo}|${c.fuente || ''}`
    if (seen.has(k)) continue
    seen.add(k)
    citas.push(c)
  }

  return {
    codigo: String(codigo || '').trim().toUpperCase(),
    nombre: nombre || codigo,
    servicios,
    citas,
    citasEnCorpus: citas.filter((x) => x.enCorpus),
    citasFuera: citas.filter((x) => !x.enCorpus),
    fuenteKb: true,
    fichasKbIds: matched.map((f) => f.servicioId),
  }
}

/**
 * Fusiona vínculo KB con el estático julio 2025 (servicios KB + citas unificadas).
 * `vinculoDeTramite` ya usa ruta KB-first; conservar para usos explícitos fuera del modal CC.
 */
export function fusionarVinculoTramite(base: VinculoTramite, kb: VinculoTramite | null): VinculoTramite {
  if (!kb?.servicios.length) return base
  const servicios = kb.servicios.length ? kb.servicios : base.servicios
  const citasSeen = new Set<string>()
  const citas: CitaLegalTramite[] = []
  for (const c of [...kb.citas, ...base.citas]) {
    const k = `${c.instrumento}|${c.articulo}|${c.fuente || ''}`
    if (citasSeen.has(k)) continue
    citasSeen.add(k)
    citas.push(c)
  }
  return {
    ...base,
    servicios,
    citas,
    citasEnCorpus: citas.filter((x) => x.enCorpus),
    citasFuera: citas.filter((x) => !x.enCorpus),
    sinFichaMotivo: servicios.length ? undefined : base.sinFichaMotivo,
    fuenteKb: kb.fuenteKb,
    fichasKbIds: kb.fichasKbIds,
  }
}
