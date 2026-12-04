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
  {
    id: 'dl499',
    label: 'LEQ25',
    titulo: 'Ley Especial Quincena Veinticinco (LEQ25)',
    tab: 'institucional',
  },
  {
    id: 'inst012026',
    label: 'Inst. 01/2026',
    titulo: 'Instructivo 01/2026 — complemento de la LEQ25',
    tab: 'institucional',
  },
  {
    id: 'insA032',
    label: 'INS-A-032',
    titulo: 'Instructivo ISSS INS-A-032 — salario máximo cotizable ($1,000)',
    tab: 'institucional',
  },
  {
    id: 'lisp',
    label: 'Ley Integral Pensiones',
    titulo: 'Ley Integral del Sistema de Pensiones (D.L. 614)',
    tab: 'institucional',
  },
  {
    id: 'dl761',
    label: 'D.L. 761',
    titulo: 'Ley sobre la Compensación Adicional en Efectivo',
    tab: 'institucional',
  },
  {
    id: 'de11',
    label: 'D.E. 11',
    titulo: 'Tarifas de salarios mínimos (1 de junio de 2025)',
    tab: 'institucional',
  },
  {
    id: 'dl669',
    label: 'D.L. 669',
    titulo: 'Reforma del aguinaldo (12 de diciembre)',
    tab: 'institucional',
  },
  {
    id: 'isss2019',
    label: 'ISSS (todos)',
    titulo: 'Ley y Reglamentos del ISSS v.2019',
    tab: 'institucional',
  },
  {
    id: 'isssLey',
    label: 'Ley ISSS',
    titulo: 'Ley del Seguro Social',
    tab: 'institucional',
  },
  {
    id: 'isssInterp',
    label: 'Interp. auténtica',
    titulo: 'Interpretación auténtica (D.L. 55)',
    tab: 'institucional',
  },
  {
    id: 'isssRegAplic',
    label: 'Reg. aplicación',
    titulo: 'Reglamento de aplicación del régimen del Seguro Social',
    tab: 'institucional',
  },
  {
    id: 'isssRegAfil',
    label: 'Reg. afiliación',
    titulo: 'Reglamento de afiliación, inspección y estadística',
    tab: 'institucional',
  },
  {
    id: 'isssRegIncap',
    label: 'Reg. incapacidades',
    titulo: 'Reglamento de evaluación de incapacidades por riesgo profesional',
    tab: 'institucional',
  },
  {
    id: 'isssRegEleccion',
    label: 'Reg. elección CD',
    titulo: 'Reglamento de elección de representantes al Consejo Directivo',
    tab: 'institucional',
  },
  {
    id: 'isssRegInvert',
    label: 'Reg. inversiones',
    titulo: 'Reglamento de inversiones de las reservas técnicas',
    tab: 'institucional',
  },
  {
    id: 'isssNormasInvert',
    label: 'Normas comité inv.',
    titulo: 'Normas para la elección en el comité de inversiones',
    tab: 'institucional',
  },
  {
    id: 'isssRegIVM',
    label: 'Reg. IVM',
    titulo: 'Reglamento de aplicación de los seguros de invalidez, vejez y muerte',
    tab: 'institucional',
  },
  {
    id: 'isssRegIndep',
    label: 'Reg. independientes',
    titulo: 'Régimen especial de salud — trabajadores independientes',
    tab: 'institucional',
  },
  {
    id: 'isssRegExterior',
    label: 'Reg. exterior',
    titulo: 'Régimen especial de salud — salvadoreños en el exterior',
    tab: 'institucional',
  },
  {
    id: 'isssReg787',
    label: 'Reg. D.L. 787',
    titulo: 'Reglamento de aplicación del D.L. 787 (no pensionados SAP)',
    tab: 'institucional',
  },
  {
    id: 'isssRegDomest',
    label: 'Reg. doméstico',
    titulo: 'Régimen especial de salud y maternidad — sector doméstico',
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
