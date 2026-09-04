/**
 * Carga Conocimiento para la matriz operativa CC 130.
 */
import type { KbFicha } from '@/types/conocimiento'
import { fetchKbFichas } from './kbFichas'
import { fetchKbPublicado, kbFichaDesdePublicado } from './kbPublicado'
import { publicarTodasKbFichas } from './kbWorkflow'
import type { KbCatalogoMatriz } from '../../mantenimiento/lib/matrizCc130'

export type { KbCatalogoMatriz } from '../../mantenimiento/lib/matrizCc130'
export { kbCatalogoDesdePublicados, kbCatalogoVacio } from '../../mantenimiento/lib/matrizCc130'

/** Catálogo misional acordado: operativo en CC salvo OBSOLETO. */
function normalizarFichaOperativa(f: KbFicha): KbFicha {
  if (f.estado === 'OBSOLETO') return f
  return { ...f, estado: 'VIGENTE', pendienteValidacion: false }
}

export function fichasPendientesPublicacionCc(catalog: KbCatalogoMatriz): KbFicha[] {
  return catalog.fichas.filter(
    (f) => f.estado !== 'OBSOLETO' && !catalog.publicadosCc.has(f.servicioId)
  )
}

export function fichasPendientesVigencia(catalog: KbCatalogoMatriz): KbFicha[] {
  return catalog.fichas.filter(
    (f) => f.estado !== 'OBSOLETO' && f.estado !== 'VIGENTE'
  )
}

/** Publica kbFichas → VIGENTE + kbPublicado (política catálogo activo CC 130). */
export async function sincronizarKbCatalogoConCc(input: {
  actorEmail?: string
  nacional?: boolean
  direccionIds?: string[]
}) {
  return publicarTodasKbFichas(input)
}

export async function fetchKbCatalogoMatriz(opts?: {
  nacional?: boolean
  direccionIds?: string[]
}): Promise<KbCatalogoMatriz> {
  const [fichasRaw, publicados] = await Promise.all([
    fetchKbFichas(opts).catch(() => [] as KbFicha[]),
    fetchKbPublicado().catch(() => []),
  ])

  const publicadosCc = new Set(publicados.map((p) => p.servicioId))
  const byId = new Map<string, KbFicha>()

  for (const f of fichasRaw) {
    if (f.estado === 'OBSOLETO') continue
    byId.set(f.servicioId, normalizarFichaOperativa(f))
  }

  for (const p of publicados) {
    if (!byId.has(p.servicioId)) {
      byId.set(p.servicioId, kbFichaDesdePublicado(p))
    }
  }

  const fichas = Array.from(byId.values()).sort((a, b) =>
    a.nombre.localeCompare(b.nombre, 'es', { sensitivity: 'base' })
  )

  return { fichas, publicadosCc }
}
