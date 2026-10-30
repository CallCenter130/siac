/**
 * Borrador de Cálculo en sessionStorage: sobrevive navegación interna
 * y se borra al cerrar la pestaña/navegador.
 */

import {
  datosLiquidacionVacios,
  mesesComisionVacios,
  MESES_COMISION,
  type DatosLiquidacion,
  type MesComision,
  type MotivoLiquidacion,
  type PreavisoDias,
  type TipoPatrono,
} from './calculoLiquidacion'
import type { RubroMinimoId } from './calculadoraLaboral'

export const CALCULO_DRAFT_KEY = 'siac.normativa.calculoLiquidacion.draft'

const MOTIVOS: MotivoLiquidacion[] = [
  'despido_58',
  'renuncia_592',
  'renuncia_593',
  'renuncia_594',
  'renuncia_54',
]

function esMotivo(v: unknown): v is MotivoLiquidacion {
  return typeof v === 'string' && (MOTIVOS as string[]).includes(v)
}

function normalizarComisiones(raw: unknown): MesComision[] {
  const vacios = mesesComisionVacios()
  if (!Array.isArray(raw)) return vacios
  return vacios.map((base, i) => {
    const c = raw[i] as Partial<MesComision> | undefined
    if (!c || typeof c !== 'object') return base
    return {
      mes: typeof c.mes === 'string' ? c.mes : '',
      monto: Math.max(0, Number(c.monto) || 0),
      diasLaborados: Math.max(0, Number(c.diasLaborados) || 0) || 30,
    }
  }).slice(0, MESES_COMISION)
}

/** Fusiona un JSON guardado con defaults para tolerar campos nuevos. */
export function hidratarDatosLiquidacion(
  raw: unknown,
  fallbacks?: { salarioMensual?: number; rubroId?: RubroMinimoId },
): DatosLiquidacion {
  const base = {
    ...datosLiquidacionVacios(),
    ...(fallbacks?.salarioMensual != null
      ? { salarioMensual: Math.max(0, Number(fallbacks.salarioMensual) || 0) }
      : {}),
    ...(fallbacks?.rubroId ? { rubroId: fallbacks.rubroId } : {}),
  }
  if (!raw || typeof raw !== 'object') return base
  const o = raw as Record<string, unknown>
  const preaviso = Number(o.preavisoDias)
  return {
    ...base,
    tipoPatrono: o.tipoPatrono === 'PN' ? 'PN' : ('PJ' as TipoPatrono),
    empresa: typeof o.empresa === 'string' ? o.empresa : base.empresa,
    rubroId: (typeof o.rubroId === 'string' ? o.rubroId : base.rubroId) as RubroMinimoId,
    nombre: typeof o.nombre === 'string' ? o.nombre : base.nombre,
    dui: typeof o.dui === 'string' ? o.dui : base.dui,
    cargo: typeof o.cargo === 'string' ? o.cargo : base.cargo,
    genero:
      o.genero === 'Masculino' || o.genero === 'Femenino' || o.genero === ''
        ? o.genero
        : base.genero,
    salarioMensual: Math.max(0, Number(o.salarioMensual) || base.salarioMensual),
    comisiones: normalizarComisiones(o.comisiones),
    ingresoIso: typeof o.ingresoIso === 'string' ? o.ingresoIso : base.ingresoIso,
    salidaIso: typeof o.salidaIso === 'string' ? o.salidaIso : base.salidaIso,
    motivo: esMotivo(o.motivo) ? o.motivo : base.motivo,
    preavisoDias: (preaviso === 30 ? 30 : 15) as PreavisoDias,
    contratoAPlazo: Boolean(o.contratoAPlazo),
    plazoFinIso: typeof o.plazoFinIso === 'string' ? o.plazoFinIso : base.plazoFinIso,
    vacacionPeriodoAnteriorAdeudada: Boolean(o.vacacionPeriodoAnteriorAdeudada),
    aguinaldoCicloAdeudado: Boolean(o.aguinaldoCicloAdeudado),
  }
}

export function leerBorradorCalculo(fallbacks?: {
  salarioMensual?: number
  rubroId?: RubroMinimoId
}): DatosLiquidacion | null {
  try {
    if (typeof sessionStorage === 'undefined') return null
    const raw = sessionStorage.getItem(CALCULO_DRAFT_KEY)
    if (!raw) return null
    return hidratarDatosLiquidacion(JSON.parse(raw), fallbacks)
  } catch {
    return null
  }
}

export function guardarBorradorCalculo(datos: DatosLiquidacion): void {
  try {
    if (typeof sessionStorage === 'undefined') return
    sessionStorage.setItem(CALCULO_DRAFT_KEY, JSON.stringify(datos))
  } catch {
    /* cuota / modo privado */
  }
}

export function borrarBorradorCalculo(): void {
  try {
    if (typeof sessionStorage === 'undefined') return
    sessionStorage.removeItem(CALCULO_DRAFT_KEY)
  } catch {
    /* ignore */
  }
}
