/**
 * Detección de LIST_TRAM duplicados respecto al catálogo Conocimiento (CC 130).
 * Solo desactiva puentes redundantes; nunca fichas KB ni paraguas.
 */
import type { KbFicha } from '../../../types/conocimiento'
import type { ListaMaestraDoc } from '../../../types/siac'
import { CC_CAT_TRAMITE, tramitesParaguasMotivos } from '../../callcenter/lib/catalogoOperativo130'
import { normalizarTramiteCod } from './catalogoUnificado'

/** Sub-trámites RNCAM obsoletos (deben ser LIST_MOTIV bajo paraguas RNCAM). */
export const LIST_TRAM_HIJOS_PARAGUAS_OBSOLETOS = ['A_RNCAM', 'C_RNCAM', 'R_RNCAM'] as const

export type HomologacionDuplicadoTipo = 'duplicado_kb' | 'hijo_paraguas_obsoleto'

export type HomologacionDuplicado = {
  tipo: HomologacionDuplicadoTipo
  lista: ListaMaestraDoc
  /** Qué fila LIST_TRAM se desactiva (puente redundante). */
  accionDesactivar: string
  /** Qué ficha Conocimiento permanece (fuente de verdad). */
  accionConservar: string
  razon: string
  kbServicioId?: string
  kbNombre?: string
}

export function etiquetaTipoHomolog(tipo: HomologacionDuplicadoTipo): string {
  if (tipo === 'hijo_paraguas_obsoleto') return 'Sub-trámite RNCAM obsoleto'
  return 'Puente LIST_TRAM redundante'
}

export function foldNombreLista(s: string): string {
  return String(s || '')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

function listasTram(listas: ListaMaestraDoc[]): ListaMaestraDoc[] {
  return listas.filter((l) => l.codCategoria === CC_CAT_TRAMITE)
}

function kbActivas(kbFichas: KbFicha[]): KbFicha[] {
  return kbFichas.filter((f) => f.estado !== 'OBSOLETO')
}

function mapKbPorNombre(kbFichas: KbFicha[]): Map<string, KbFicha> {
  const m = new Map<string, KbFicha>()
  for (const f of kbActivas(kbFichas)) {
    const k = foldNombreLista(f.nombre)
    if (k && !m.has(k)) m.set(k, f)
  }
  return m
}

/**
 * LIST_TRAM activos que duplican Conocimiento o están mal clasificados como trámite.
 */
export function detectarDuplicadosListTramCc(
  listas: ListaMaestraDoc[],
  kbFichas: Array<Pick<KbFicha, 'servicioId' | 'nombre' | 'estado'>>
): HomologacionDuplicado[] {
  const kbPorNombre = mapKbPorNombre(kbFichas as KbFicha[])
  const paraguas = new Set(tramitesParaguasMotivos(listas))
  const out: HomologacionDuplicado[] = []
  const vistos = new Set<string>()

  for (const row of listasTram(listas)) {
    if (row.activo === false) continue
    const cod = normalizarTramiteCod(row.codLista)
    if (!cod || vistos.has(cod)) continue

    if (LIST_TRAM_HIJOS_PARAGUAS_OBSOLETOS.includes(cod as (typeof LIST_TRAM_HIJOS_PARAGUAS_OBSOLETOS)[number])) {
      vistos.add(cod)
      const kb = kbPorNombre.get(foldNombreLista(row.lista))
      out.push({
        tipo: 'hijo_paraguas_obsoleto',
        lista: row,
        accionDesactivar: `Desactivar LIST_TRAM ${cod} («${row.lista}»)`,
        accionConservar: kb
          ? `Usar como LIST_MOTIV bajo RNCAM + Conocimiento ${kb.servicioId}`
          : 'Reclasificar como LIST_MOTIV bajo paraguas RNCAM',
        razon:
          'Sub-trámite suelto obsoleto: debe ser motivo bajo el paraguas RNCAM, no un LIST_TRAM independiente.',
        kbServicioId: kb?.servicioId,
        kbNombre: kb?.nombre,
      })
      continue
    }

    if (paraguas.has(cod)) continue

    const fn = foldNombreLista(row.lista)
    const kb = fn ? kbPorNombre.get(fn) : undefined
    if (!kb) continue

    vistos.add(cod)
    out.push({
      tipo: 'duplicado_kb',
      lista: row,
      accionDesactivar: `Desactivar LIST_TRAM ${cod} («${row.lista}»)`,
      accionConservar: `Conservar Conocimiento ${kb.servicioId} («${kb.nombre}»)`,
      razon:
        'El LIST_TRAM es un puente duplicado: mismo nombre que la ficha Conocimiento. Desactive solo el LIST_TRAM.',
      kbServicioId: kb.servicioId,
      kbNombre: kb.nombre,
    })
  }

  return out.sort(
    (a, b) =>
      a.tipo.localeCompare(b.tipo) ||
      a.lista.codLista.localeCompare(b.lista.codLista, 'es')
  )
}
