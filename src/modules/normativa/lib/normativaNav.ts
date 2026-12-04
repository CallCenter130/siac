import { CATALOGO_NORMATIVA, tituloFuente } from './catalogoNormativa'
import type { FuenteFiltro, NormaFuente } from './parseCodigoTrabajo'

/** Secciones del módulo Normativa. Sin `?seccion=` se muestra el menú. */
export const SECCIONES_NORMATIVA = [
  { id: 'buscador', tab: 'Buscador', titulo: 'Buscador', sub: 'Todas las normas vigentes' },
  { id: 'codigo', tab: 'Código', titulo: 'Código de Trabajo', sub: 'Vacación anual, aguinaldo, jornada y despido' },
  { id: 'lgprlt', tab: 'LGPRLT', titulo: 'LGPRLT', sub: 'Prevención de riesgos y reglamentos' },
  { id: 'crecer', tab: 'Crecer Juntos', titulo: 'Crecer Juntos', sub: 'Nacer con Cariño, lactancia y niñez' },
  { id: 'renuncias', tab: 'Renuncias', titulo: 'Renuncias', sub: 'D.L. 592, 593 y 594' },
  { id: 'lsc', tab: 'Servicio Civil', titulo: 'Servicio Civil', sub: 'Ley de Servicio Civil' },
  {
    id: 'institucional',
    tab: 'Institucional',
    titulo: 'Marco institucional',
    sub: 'Constitución, ISSS, Ley Integral de Pensiones, LPA, Quincena 25 e INS-A-032',
  },
  { id: 'calculadora', tab: 'Calculadora Laboral', titulo: 'Calculadora Laboral', sub: 'Vacaciones, aguinaldo, ISSS, AFP e ISR' },
] as const

export type SeccionNormativa = (typeof SECCIONES_NORMATIVA)[number]['id']

const SECCION_IDS = new Set<string>(SECCIONES_NORMATIVA.map((s) => s.id))
const FUENTE_IDS = new Set<string>(['todos', ...CATALOGO_NORMATIVA.map((c) => c.id)])

export function esSeccionNormativa(valor: string | null | undefined): valor is SeccionNormativa {
  return Boolean(valor && SECCION_IDS.has(valor))
}

export function esFuenteNormativa(valor: string | null | undefined): valor is FuenteFiltro {
  return Boolean(valor && FUENTE_IDS.has(valor))
}

export type NormativaSearch = {
  seccion: SeccionNormativa | null
  fuente: FuenteFiltro | null
}

function toSearchParams(search: string | URLSearchParams): URLSearchParams {
  if (typeof search !== 'string') return search
  const recorte = search.includes('?') ? search.slice(search.indexOf('?') + 1) : search
  return new URLSearchParams(recorte)
}

export function parseNormativaSearch(search: string | URLSearchParams): NormativaSearch {
  const params = toSearchParams(search)
  const seccionRaw = params.get('seccion')
  const fuenteRaw = params.get('fuente')
  return {
    seccion: esSeccionNormativa(seccionRaw) ? seccionRaw : null,
    fuente: esFuenteNormativa(fuenteRaw) && fuenteRaw !== 'todos' ? fuenteRaw : null,
  }
}

export function normativaMenuPath(): string {
  return '/normativa'
}

export function normativaSeccionPath(seccion: SeccionNormativa, fuente?: FuenteFiltro | null): string {
  const params = new URLSearchParams()
  params.set('seccion', seccion)
  if (fuente && fuente !== 'todos') params.set('fuente', fuente)
  return `/normativa?${params.toString()}`
}

export function etiquetaSeccion(id: SeccionNormativa): string {
  return SECCIONES_NORMATIVA.find((s) => s.id === id)?.titulo ?? id
}

export function etiquetaFuenteRuta(fuente?: FuenteFiltro | null): string {
  if (!fuente || fuente === 'todos') return ''
  return tituloFuente(fuente as NormaFuente) || String(fuente)
}
