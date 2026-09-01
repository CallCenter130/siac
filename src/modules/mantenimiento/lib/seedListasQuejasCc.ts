/**
 * Buzón de quejas (Form 130) — sedes MTPS y direcciones denunciadas.
 * Alineado al CRM: BaseLista SEDE + DIRECCION_DENUNCIADA (fallback LIST_DIREC).
 */
import type { ListaMaestraDoc } from '@/types/siac'
import { SEED_SEDES } from '@/core/seed/seedMinimo'
import { CC_CAT_DIRECCION_DENUNCIADA, CC_CAT_SEDE } from '../../callcenter/lib/catalogosCc'

/** Direcciones institucionales (misma fuente que LIST_DIREC / atus-listas-org.json). */
const DIRECCIONES: Array<[string, string]> = [
  ['VDES', 'VICE DESPACHO'],
  ['IET', 'INSTITUTO DE ESTUDIO DEL TRABAJO'],
  ['DA', 'DIRECCIÓN ADMINISTRATIVA'],
  ['DE', 'DIRECCIÓN EJECUTIVA'],
  ['DES', 'DESPACHO'],
  ['DFI', 'DIRECCIÓN FINANCIERA'],
  ['DGE', 'DIRECCIÓN GENERAL DE EMPLEO'],
  ['DGT', 'DIRECCIÓN GENERAL DE TRABAJO'],
  ['DGIT', 'DIRECCIÓN GENERAL DE INSPECCIÓN DE TRABAJO'],
  ['DGPS', 'DIRECCIÓN GENERAL DE PREVISIÓN SOCIAL'],
  ['DL', 'DIRECCIÓN LEGAL'],
  ['DTIC', 'DIRECCIÓN DE TECNOLOGÍAS DE LA INFORMACIÓN Y COMUNICACIÓN'],
  ['RNCAM', 'REGISTRO NACIONAL DE LA CARRERA ADMINISTRATIVA MUNICIPAL'],
  ['UCP', 'UNIDAD DE COMPRA PÚBLICAS'],
]

export const CC_SEDES_QUEJAS_FALLBACK = SEED_SEDES.filter((s) => s.activo !== false).map(
  (s) => s.nombre
)

export const CC_DIRECCIONES_DENUNCIADAS_FALLBACK = DIRECCIONES.map(([, nombre]) => nombre)

export const SEED_LISTAS_QUEJAS_CC: ListaMaestraDoc[] = [
  ...SEED_SEDES.filter((s) => s.activo !== false).map((s, i) => ({
    codCategoria: CC_CAT_SEDE,
    categoria: 'SEDE DENUNCIADA',
    codLista: s.sedeId,
    lista: s.nombre,
    orden: i + 1,
    activo: true,
  })),
  ...DIRECCIONES.map(([cod, nombre], i) => ({
    codCategoria: CC_CAT_DIRECCION_DENUNCIADA,
    categoria: 'DIRECCIÓN DENUNCIADA',
    codLista: cod,
    lista: nombre,
    orden: i + 1,
    activo: true,
  })),
]

export const CC_LISTAS_QUEJAS_CATEGORIAS = [CC_CAT_SEDE, CC_CAT_DIRECCION_DENUNCIADA] as const
