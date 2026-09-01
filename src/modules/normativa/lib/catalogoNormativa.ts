import type { FuenteFiltro, NormaFuente } from './parseCodigoTrabajo'
import { CRECER_FILTROS, FILTROS_BUSCADOR, LGPRLT_FILTROS } from './parseCodigoTrabajo'

/**
 * Catálogo de instrumentos en Normativa.
 *
 * Para incorporar una norma futura:
 * 1. Guardar el markdown en `src/modules/normativa/data/`.
 * 2. Añadir el `id` a `NormaFuente` y una fila aquí.
 * 3. Cargarla en `loadCorpusNormativa()` (y en su tab de lectura si aplica).
 * 4. El tab Buscador y las viñetas toman este listado.
 */
export type NormaCatalogoItem = {
  id: NormaFuente
  label: string
  titulo: string
  tab: 'codigo' | 'lgprlt' | 'crecer' | 'renuncias' | 'lsc' | 'institucional'
}

export const CATALOGO_NORMATIVA: NormaCatalogoItem[] = [
  {
    id: 'codigo',
    label: 'Código',
    titulo: 'Código de Trabajo',
    tab: 'codigo',
  },
  {
    id: 'lpa',
    label: 'LPA',
    titulo: 'Ley de Procedimientos Administrativos',
    tab: 'institucional',
  },
  {
    id: 'lgprlt',
    label: 'LGPRLT',
    titulo: 'Ley Previsión',
    tab: 'lgprlt',
  },
  {
    id: 'dec86',
    label: 'Dec. 86',
    titulo: 'Reglamento Dec. 86',
    tab: 'lgprlt',
  },
  {
    id: 'dec89',
    label: 'Dec. 89',
    titulo: 'Reglamento Dec. 89',
    tab: 'lgprlt',
  },
  {
    id: 'cj01',
    label: 'Ley NCC',
    titulo: 'Ley Nacer con Cariño',
    tab: 'crecer',
  },
  {
    id: 'cj05',
    label: 'Guía Lact.',
    titulo: 'Guía Salas Lactancia',
    tab: 'crecer',
  },
  {
    id: 'cj06',
    label: 'Ley Amor',
    titulo: 'Ley Amor Convertido en Alimento',
    tab: 'crecer',
  },
  {
    id: 'cj07',
    label: 'Ley CJ',
    titulo: 'Ley Crecer Juntos',
    tab: 'crecer',
  },
  {
    id: 'dl592',
    label: 'D.L. 592',
    titulo: 'Renuncia voluntaria (sector privado)',
    tab: 'renuncias',
  },
  {
    id: 'dl593',
    label: 'D.L. 593',
    titulo: 'Renuncia voluntaria (empleados públicos)',
    tab: 'renuncias',
  },
  {
    id: 'dl594',
    label: 'D.L. 594',
    titulo: 'Renuncia voluntaria (empleados municipales)',
    tab: 'renuncias',
  },
  {
    id: 'lsc',
    label: 'LSC',
    titulo: 'Ley de Servicio Civil',
    tab: 'lsc',
  },
  {
    id: 'lem286',
    label: 'LEM 286',
    titulo: 'Ley Especial de Migración y Extranjería',
    tab: 'institucional',
  },
  {
    id: 'lcam',
    label: 'LCAM',
    titulo: 'Ley de la Carrera Administrativa Municipal',
    tab: 'institucional',
  },
  {
    id: 'dl209',
    label: 'D.L. 209',
    titulo: 'Disolución ISDEM / RNCAM en MTPS',
    tab: 'institucional',
  },
  {
    id: 'constitucion',
    label: 'Constitución',
    titulo: 'Constitución de la República',
    tab: 'institucional',
  },
  {
    id: 'lof682',
    label: 'LOF D.L. 682',
    titulo: 'Organización y Funciones del Sector Trabajo',
    tab: 'institucional',
  },
]

export function tituloFuente(id?: NormaFuente): string {
  return CATALOGO_NORMATIVA.find((c) => c.id === id)?.titulo ?? ''
}

export function entradasIndice(tab?: NormaCatalogoItem['tab']): { id: NormaFuente; label: string }[] {
  return CATALOGO_NORMATIVA.filter((c) => !tab || c.tab === tab).map((c) => ({
    id: c.id,
    label: c.titulo,
  }))
}

export { CRECER_FILTROS, FILTROS_BUSCADOR, LGPRLT_FILTROS }
export type { FuenteFiltro, NormaFuente }
