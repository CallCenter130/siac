/**
 * Liquidación Call Center (Sección Cálculo).
 * Despido Art. 58/59 · Renuncia D.L. 592/593/594 · Forma Art. 54.
 *
 * Art. 54: sin prestación de decreto; solo salario del mes en curso.
 * Vacación proporcional (Art. 187) y aguinaldo Art. 202 exigen responsabilidad
 * del patrono o despido ilegal. En Art. 54 solo se pagan si el período ya
 * cerrado quedó adeudado (casillas del formulario).
 */

import {
  calcularAguinaldoPorIngreso,
  calcularQuincena25,
  diasInclusivos,
  diarioParaPrestacion,
  parseFechaCampo,
  pagosQuincena25Publica,
  RUBROS_SALARIO_MINIMO,
  SALARIO_MINIMO_COMERCIO_INDUSTRIA_SERVICIOS,
  Q25_DIAS_ANIO,
  type FechaCivil,
  type RubroMinimoId,
} from './calculadoraLaboral'

export const FACTOR_TOPE_DESPIDO = 4
export const FACTOR_TOPE_RENUNCIA = 2
export const DIAS_INDEMNIZACION_ANIO = 30
export const DIAS_MIN_INDEMNIZACION = 15
export const DIAS_PRESTACION_RENUNCIA = 15
export const DIAS_MIN_SERVICIO_592 = 730
export const FACTOR_VACACION = 1.3
export const DIAS_VACACION_ANIO = 15
export const MESES_COMISION = 6

export type MotivoLiquidacion =
  | 'despido_58'
  | 'renuncia_592'
  | 'renuncia_593'
  | 'renuncia_594'
  | 'renuncia_54'

export type GeneroLiquidacion = 'Masculino' | 'Femenino' | ''

export type TipoPatrono = 'PJ' | 'PN'

export type PreavisoDias = 15 | 30

/** Una de las últimas 6 comisiones documentadas (Excel: v/com. × mes y días laborados). */
export type MesComision = {
  /** Etiqueta mes/año, ej. 2026-05 */
  mes: string
  monto: number
  /** Días laborados en el mes. Si hay monto y días=0, se asume 30. */
  diasLaborados: number
}

export type DatosLiquidacion = {
  /** Personería Jurídica o Persona Natural. */
  tipoPatrono: TipoPatrono
  /** Razón social (PJ) o nombre del dueño (PN). */
  empresa: string
  rubroId: RubroMinimoId
  nombre: string
  dui: string
  cargo: string
  genero: GeneroLiquidacion
  salarioMensual: number
  /** Últimas 6 comisiones documentadas. */
  comisiones: MesComision[]
  ingresoIso: string
  salidaIso: string
  motivo: MotivoLiquidacion
  preavisoDias: PreavisoDias
  contratoAPlazo: boolean
  plazoFinIso: string
  /**
   * Art. 54 / Art. 187 in fine: el año continuo ya cerró y la vacación de ese
   * período no se pagó.
   */
  vacacionPeriodoAnteriorAdeudada: boolean
  /**
   * Art. 54: el ciclo de aguinaldo ya cerró el 12 de diciembre y quedó sin pagar.
   */
  aguinaldoCicloAdeudado: boolean
}

export function etiquetaEmpresaPatrono(tipo: TipoPatrono): string {
  return tipo === 'PN' ? 'Nombre del Dueño' : 'Razón Social'
}

export type ConceptoLiquidacion = {
  id: string
  concepto: string
  dias: number
  monto: number
  articulo: string
  detalle: string
}

export type ResultadoLiquidacion = {
  ok: boolean
  diasServicio: number
  anosServicio: number
  diarioBase: number
  diarioComision: number
  diarioPrestacion: number
  diarioTope: number
  topeFactor: number
  minimoDiarioRubro: number
  etiquetaRubro: string
  comisionesTotal: number
  comisionesDias: number
  /** Art. 54: montos de comisión pendientes (adeudo), no promedio diario. */
  comisionesAdeudo: ConceptoLiquidacion | null
  salarioMes: ConceptoLiquidacion | null
  prestacion: ConceptoLiquidacion | null
  vacaciones: ConceptoLiquidacion | null
  aguinaldo: ConceptoLiquidacion | null
  quincena25: ConceptoLiquidacion | null
  total: number
  avisos: string[]
  articulos: string[]
  documentos: Array<'liquidacion' | 'preaviso' | 'renuncia' | 'constancia60' | 'recepcion'>
  motivoLabel: string
}

export const MOTIVOS_LIQUIDACION: Array<{
  id: MotivoLiquidacion
  label: string
  corto: string
}> = [
  { id: 'despido_58', label: 'Despido injustificado (Art. 58 Código de Trabajo)', corto: 'Despido Art. 58' },
  {
    id: 'renuncia_592',
    label: 'Renuncia Voluntaria D.L. 592 (sector privado)',
    corto: 'Renuncia Voluntaria D.L. 592',
  },
  {
    id: 'renuncia_593',
    label: 'Renuncia Voluntaria D.L. 593 (empleados públicos)',
    corto: 'Renuncia Voluntaria D.L. 593',
  },
  {
    id: 'renuncia_594',
    label: 'Renuncia Voluntaria D.L. 594 (empleados municipales)',
    corto: 'Renuncia Voluntaria D.L. 594',
  },
  {
    id: 'renuncia_54',
    label: 'Renuncia Voluntaria Art. 54 CT — sin prestación de decreto',
    corto: 'Renuncia Voluntaria Art. 54 CT',
  },
]

function posterior(a: FechaCivil, b: FechaCivil): boolean {
  if (a.anio !== b.anio) return a.anio > b.anio
  if (a.mes !== b.mes) return a.mes > b.mes
  return a.dia > b.dia
}

function anosCumplidos(desde: FechaCivil, hasta: FechaCivil): number {
  let anos = hasta.anio - desde.anio
  if (hasta.mes < desde.mes || (hasta.mes === desde.mes && hasta.dia < desde.dia)) anos -= 1
  return Math.max(0, anos)
}

export function ultimoAniversario(ingreso: FechaCivil, hasta: FechaCivil): FechaCivil {
  let anio = hasta.anio
  let cand: FechaCivil = { anio, mes: ingreso.mes, dia: ingreso.dia }
  if (posterior(cand, hasta)) {
    anio -= 1
    cand = { anio, mes: ingreso.mes, dia: ingreso.dia }
  }
  if (posterior(ingreso, cand)) return ingreso
  return cand
}

function rubroDiario(rubroId: RubroMinimoId): { diario: number; label: string } {
  const rubro = RUBROS_SALARIO_MINIMO.find((r) => r.id === rubroId) ?? RUBROS_SALARIO_MINIMO[0]
  return { diario: rubro.diario, label: rubro.label }
}

export function diarioTopeLiquidacion(
  motivo: MotivoLiquidacion,
  rubroId: RubroMinimoId,
): { diario: number; factor: number; minimoDiario: number; etiqueta: string } {
  if (motivo === 'renuncia_593' || motivo === 'renuncia_594') {
    const minimoDiario = SALARIO_MINIMO_COMERCIO_INDUSTRIA_SERVICIOS / 30
    return {
      diario: minimoDiario * FACTOR_TOPE_RENUNCIA,
      factor: FACTOR_TOPE_RENUNCIA,
      minimoDiario,
      etiqueta: 'Comercio y servicios',
    }
  }
  const { diario: minimoDiario, label } = rubroDiario(rubroId)
  const factor = motivo === 'despido_58' ? FACTOR_TOPE_DESPIDO : FACTOR_TOPE_RENUNCIA
  return {
    diario: minimoDiario * factor,
    factor,
    minimoDiario,
    etiqueta: label,
  }
}

/**
 * Promedio diario de comisiones: suma montos / suma días laborados (Excel D20 = C20/G25).
 * Solo para despido / renuncia con decreto (entra al diario de prestación).
 */
export function promedioDiarioComisiones(comisiones: MesComision[]): {
  total: number
  dias: number
  diario: number
} {
  let total = 0
  let dias = 0
  for (const m of comisiones.slice(0, MESES_COMISION)) {
    const monto = Math.max(0, Number(m.monto) || 0)
    if (monto <= 0) continue
    const d = Math.max(0, Number(m.diasLaborados) || 0) || 30
    total += monto
    dias += d
  }
  return { total, dias, diario: dias > 0 ? total / dias : 0 }
}

/** Art. 54: suma de montos de comisión pendientes de pago (adeudo), sin promedio. */
export function totalComisionesAdeudadas(comisiones: MesComision[]): number {
  let total = 0
  for (const m of comisiones.slice(0, MESES_COMISION)) {
    total += Math.max(0, Number(m.monto) || 0)
  }
  return total
}

export function mesesComisionVacios(): MesComision[] {
  return Array.from({ length: MESES_COMISION }, () => ({
    mes: '',
    monto: 0,
    diasLaborados: 30,
  }))
}

/** Salario del mes en curso hasta la salida (días 1…día de salida). */
export function montoSalarioMesEnCurso(
  salarioMensual: number,
  salida: FechaCivil,
): { dias: number; monto: number } {
  const dias = Math.min(30, Math.max(0, salida.dia))
  const diario = Math.max(0, salarioMensual) / 30
  return { dias, monto: diario * dias }
}

export function montoDespido58(diasServicio: number, diarioTope: number): number {
  if (diasServicio <= 0) return 0
  const baseDias = Math.max(diasServicio, 182.5)
  return (baseDias * DIAS_INDEMNIZACION_ANIO * diarioTope) / 365
}

export function montoDespido59(
  diasFaltantes: number,
  diarioBase: number,
  tope58: number,
): number {
  if (diasFaltantes <= 0) return 0
  return Math.min(diasFaltantes * diarioBase, tope58)
}

export function montoPrestacionRenuncia(
  motivo: MotivoLiquidacion,
  diasServicio: number,
  diarioTope: number,
): { monto: number; elegible: boolean; aviso: string } {
  if (motivo === 'renuncia_54') {
    return {
      monto: 0,
      elegible: false,
      aviso:
        'El Art. 54 regula la forma de la renuncia o el mutuo consentimiento. No crea por sí solo la prestación económica de los decretos.',
    }
  }
  if (motivo === 'renuncia_592' && diasServicio < DIAS_MIN_SERVICIO_592) {
    return {
      monto: 0,
      elegible: false,
      aviso: `El Art. 5 del D.L. 592 exige al menos dos años de servicio continuo. Este caso suma ${diasServicio} días.`,
    }
  }
  if (diasServicio <= 0) {
    return { monto: 0, elegible: false, aviso: 'No hay días de servicio para la prestación.' }
  }
  const monto = (diasServicio * DIAS_PRESTACION_RENUNCIA * diarioTope) / 365
  const art =
    motivo === 'renuncia_592'
      ? 'Art. 8 del D.L. 592'
      : motivo === 'renuncia_593'
        ? 'Art. 30-B de la LSC (D.L. 593)'
        : 'Art. 53-B de la LCAM (D.L. 594)'
  return {
    monto,
    elegible: true,
    aviso: `${art}: quince días de salario básico por cada año de servicio, con tope de dos veces el salario mínimo diario.`,
  }
}

export function montoVacacionProporcional(
  ingreso: FechaCivil,
  salida: FechaCivil,
  diario: number,
): { dias: number; monto: number } {
  const desde = ultimoAniversario(ingreso, salida)
  const dias = Math.max(0, diasInclusivos(desde, salida))
  const monto = (DIAS_VACACION_ANIO / 365) * dias * diario * FACTOR_VACACION
  return { dias, monto }
}

/** Vacación íntegra de un período ya cerrado (15 días + 30%). */
export function montoVacacionIntegra(diario: number): { dias: number; monto: number } {
  return {
    dias: DIAS_VACACION_ANIO,
    monto: DIAS_VACACION_ANIO * diario * FACTOR_VACACION,
  }
}

/**
 * Quincena 25 en liquidación.
 * Despido: Art. 3 LEQ25 (proporcional privado / reglas públicas).
 * Renuncia 592: Art. 9 D.L. 592 + Instructivo 4.12 (proporcional al egreso).
 * 593/594: solo si las reglas públicas lo permiten (servicio en diciembre / al pago).
 * Art. 54: no genera Quincena 25.
 */
export function montoQuincena25Liquidacion(
  motivo: MotivoLiquidacion,
  salarioMensual: number,
  ingresoIso: string,
  salidaIso: string,
): ConceptoLiquidacion | null {
  if (motivo === 'renuncia_54') return null
  const base = calcularQuincena25(salarioMensual)
  if (!base.aplica) {
    return {
      id: 'quincena25',
      concepto: 'Quincena 25',
      dias: 0,
      monto: 0,
      articulo: 'Art. 2 de la LEQ25',
      detalle: 'El salario supera $1,500.00. No aplica.',
    }
  }
  const ingreso = parseFechaCampo(ingresoIso)
  const salida = parseFechaCampo(salidaIso)
  if (!ingreso || !salida) return null

  if (motivo === 'renuncia_593' || motivo === 'renuncia_594') {
    const pagos = pagosQuincena25Publica(
      salarioMensual,
      ingresoIso,
      new Date(`${salidaIso}T18:00:00Z`),
      salidaIso,
    )
    const pago = pagos?.find((p) => !p.sinDerecho) ?? pagos?.[pagos.length - 1]
    if (!pago || pago.sinDerecho) {
      return {
        id: 'quincena25',
        concepto: 'Quincena 25',
        dias: pago?.dias ?? 0,
        monto: 0,
        articulo: 'Art. 2 de la LEQ25 y Art. 3 del D.L. 761',
        detalle: pago?.motivo || 'Sin derecho a Quincena 25 en el sector público con esta salida.',
      }
    }
    return {
      id: 'quincena25',
      concepto: 'Quincena 25',
      dias: pago.dias,
      monto: pago.monto,
      articulo: pago.articulo,
      detalle: pago.motivo,
    }
  }

  // Privado: despido Art. 3 LEQ25 o renuncia 592 (Instructivo 4.12 / Art. 9 D.L. 592).
  // Art. 6 LEQ25: en empresa privada el pago es voluntario en 2026; obligatorio desde 2027.
  const inicioCiclo: FechaCivil =
    salida.mes === 1 && salida.dia <= 14
      ? { anio: salida.anio - 1, mes: 1, dia: 15 }
      : { anio: salida.anio, mes: 1, dia: 15 }
  const desde = posterior(ingreso, inicioCiclo) ? ingreso : inicioCiclo
  const dias = posterior(desde, salida) ? 0 : diasInclusivos(desde, salida)
  const notaVoluntarioPrivado =
    'Empresa privada: el pago es voluntario para el patrono en 2026 (Art. 6 de la LEQ25); obligatorio desde enero de 2027.'
  if (dias <= 0) {
    return {
      id: 'quincena25',
      concepto: 'Quincena 25 — Empresa Privada',
      dias: 0,
      monto: 0,
      articulo: 'Art. 2 de la LEQ25',
      detalle: `No hay días en el ciclo de Quincena 25. ${notaVoluntarioPrivado}`,
    }
  }
  const integro = dias >= Q25_DIAS_ANIO
  const monto = integro ? base.monto : (base.monto * dias) / Q25_DIAS_ANIO
  return {
    id: 'quincena25',
    concepto: 'Quincena 25 — Empresa Privada',
    dias,
    monto,
    articulo:
      motivo === 'despido_58'
        ? 'Art. 3 de la LEQ25'
        : 'Art. 2 de la LEQ25 · Art. 9 D.L. 592',
    detalle: integro
      ? `50% íntegro del salario nominal. ${notaVoluntarioPrivado}`
      : `Parte proporcional: (50% × ${dias} días) / 365. ${notaVoluntarioPrivado}`,
  }
}

export function labelMotivo(motivo: MotivoLiquidacion): string {
  return MOTIVOS_LIQUIDACION.find((m) => m.id === motivo)?.label ?? motivo
}

export function calcularLiquidacion(datos: DatosLiquidacion): ResultadoLiquidacion | null {
  const ingreso = parseFechaCampo(datos.ingresoIso)
  const salida = parseFechaCampo(datos.salidaIso)
  if (!ingreso || !salida) return null
  if (posterior(ingreso, salida)) return null

  const salario = Math.max(0, Number(datos.salarioMensual) || 0)
  const esArt54 = datos.motivo === 'renuncia_54'
  const esDespido58 = datos.motivo === 'despido_58'
  /** 593/594 (público/municipal): no aplica cálculo de comisiones. */
  const sinComisiones =
    datos.motivo === 'renuncia_593' || datos.motivo === 'renuncia_594'
  /**
   * Art. 54 y despido Art. 58: comisiones solo como montos adeudados (no promedio diario).
   * D.L. 592: promedio Excel (suma montos ÷ días).
   */
  const comisionesComoAdeudo = esArt54 || esDespido58
  const comi = sinComisiones
    ? { total: 0, dias: 0, diario: 0 }
    : comisionesComoAdeudo
      ? { total: totalComisionesAdeudadas(datos.comisiones || []), dias: 0, diario: 0 }
      : promedioDiarioComisiones(datos.comisiones || [])
  const prestacionBase = diarioParaPrestacion(salario, datos.rubroId)
  const diarioSalario = prestacionBase.diario
  const diarioPrestacion =
    sinComisiones || comisionesComoAdeudo ? diarioSalario : diarioSalario + comi.diario
  const topeInfo = diarioTopeLiquidacion(datos.motivo, datos.rubroId)
  const diarioTope = Math.min(diarioSalario, topeInfo.diario)
  const diasServicio = diasInclusivos(ingreso, salida)
  const anosServicio = anosCumplidos(ingreso, salida)
  const avisos: string[] = []
  const articulos: string[] = ['Art. 60 del Código de Trabajo']
  const documentos: ResultadoLiquidacion['documentos'] = ['liquidacion', 'constancia60']

  if (prestacionBase.piso) {
    avisos.push(
      `El salario está bajo el mínimo de ${prestacionBase.etiqueta}. El diario de vacación y aguinaldo usa el D.E. 11, Art. 7: $${prestacionBase.diario.toFixed(4)}.`,
    )
  }
  if (sinComisiones) {
    avisos.push(
      'Comisiones: no aplican en renuncia D.L. 593 / D.L. 594 (empleados públicos y municipales).',
    )
  } else if (!comisionesComoAdeudo && comi.total > 0) {
    avisos.push(
      `Comisiones documentadas: ${fmtShort(comi.total)} en ${comi.dias} días laborados. Diario de comisión: $${comi.diario.toFixed(4)} (suma / días, como en el Excel).`,
    )
  }

  let prestacion: ConceptoLiquidacion | null = null
  let salarioMes: ConceptoLiquidacion | null = null
  let vacaciones: ConceptoLiquidacion | null = null
  let aguinaldo: ConceptoLiquidacion | null = null
  let comisionesAdeudo: ConceptoLiquidacion | null = null

  if (datos.motivo === 'despido_58') {
    articulos.push('Art. 58 del Código de Trabajo', 'Art. 55 del Código de Trabajo', 'Art. 187 del Código de Trabajo')
    const tope58 = montoDespido58(diasServicio, diarioTope)
    let monto = tope58
    let detalle = `Treinta días de salario por cada año (proporcional). Tope diario: ${FACTOR_TOPE_DESPIDO}× el mínimo de ${topeInfo.etiqueta}.`
    let articulo = 'Art. 58 del Código de Trabajo'
    if (datos.contratoAPlazo) {
      const finPlazo = parseFechaCampo(datos.plazoFinIso)
      if (finPlazo && posterior(finPlazo, salida)) {
        const faltantes = diasInclusivos(salida, finPlazo) - 1
        monto = montoDespido59(faltantes, diarioSalario, tope58)
        detalle = `Contrato a plazo: salarios del tiempo faltante (${faltantes} días), sin superar el Art. 58.`
        articulo = 'Art. 59 del Código de Trabajo'
        articulos.push('Art. 59 del Código de Trabajo')
      } else {
        avisos.push('Contrato a plazo marcado, pero la fecha de vencimiento no es posterior a la salida. Se aplica el Art. 58.')
      }
    }
    prestacion = {
      id: 'indemnizacion',
      concepto: 'Indemnización por despido injustificado',
      dias: diasServicio,
      monto,
      articulo,
      detalle,
    }
    const vac = montoVacacionProporcional(ingreso, salida, diarioPrestacion)
    vacaciones = {
      id: 'vacaciones',
      concepto: 'Vacaciones proporcionales',
      dias: vac.dias,
      monto: vac.monto,
      articulo: 'Art. 187 del Código de Trabajo',
      detalle: `Proporcional al tiempo trabajado + 30% (${vac.dias} días del período).`,
    }
    const agui = calcularAguinaldoPorIngreso(
      salario,
      datos.ingresoIso,
      new Date(`${datos.salidaIso}T18:00:00Z`),
      datos.salidaIso,
      diarioPrestacion,
    )
    articulos.push('Art. 202 del Código de Trabajo (D.L. 669)')
    aguinaldo = {
      id: 'aguinaldo',
      concepto: agui?.cortado ? 'Aguinaldo proporcional' : 'Aguinaldo',
      dias: agui?.dias ?? 0,
      monto: agui?.monto ?? 0,
      articulo: 'Art. 202 del Código de Trabajo',
      detalle: agui?.cortado
        ? `Despido antes del 12 de diciembre: proporcional de ${agui.diasPrima || 15} días.`
        : `Escala ${agui?.diasPrima ?? 15} días (${agui?.tramo}).`,
    }
    if (comi.total > 0) {
      comisionesAdeudo = {
        id: 'comisiones_adeudo',
        concepto: 'Comisiones adeudadas',
        dias: 0,
        monto: comi.total,
        articulo: 'Art. 58 del Código de Trabajo · Art. 119 del Código de Trabajo',
        detalle:
          'Montos de comisión pendientes de pago al egreso. En despido Art. 58 se reflejan como adeudo; no se promedian ni entran al diario de indemnización, vacación o aguinaldo.',
      }
      avisos.push(
        `Comisiones adeudadas: ${fmtShort(comi.total)}. En Art. 58 se listan como pendiente, igual que en Art. 54 (no promedio diario).`,
      )
    }
  } else if (
    datos.motivo === 'renuncia_592' ||
    datos.motivo === 'renuncia_593' ||
    datos.motivo === 'renuncia_594'
  ) {
    documentos.push('renuncia')
    if (datos.motivo === 'renuncia_592') {
      documentos.push('preaviso', 'recepcion')
      articulos.push('Art. 2, 3, 4, 5, 8 y 9 del D.L. 592', 'Art. 54 del Código de Trabajo')
      avisos.push(
        `Preaviso: ${datos.preavisoDias} días (Art. 2 del D.L. 592).`,
      )
    } else if (datos.motivo === 'renuncia_593') {
      articulos.push('Art. 30-A y 30-B de la LSC (D.L. 593)', 'Art. 54 del Código de Trabajo')
      avisos.push(
        'D.L. 593: interponer la renuncia a más tardar el último día hábil de agosto para el siguiente ejercicio.',
      )
    } else {
      articulos.push('Art. 53-A y 53-B de la LCAM (D.L. 594)', 'Art. 54 del Código de Trabajo')
      avisos.push(
        'D.L. 594: interponer la renuncia a más tardar el último día hábil de septiembre para el siguiente ejercicio.',
      )
    }
    const r = montoPrestacionRenuncia(datos.motivo, diasServicio, diarioTope)
    avisos.push(r.aviso)
    prestacion = {
      id: 'prestacion_renuncia',
      concepto: 'Prestación económica por renuncia voluntaria',
      dias: diasServicio,
      monto: r.elegible ? r.monto : 0,
      articulo:
        datos.motivo === 'renuncia_592'
          ? r.elegible
            ? 'Art. 8 del D.L. 592'
            : 'Art. 5 y 8 del D.L. 592'
          : datos.motivo === 'renuncia_593'
            ? 'Art. 30-B LSC (D.L. 593)'
            : 'Art. 53-B LCAM (D.L. 594)',
      detalle: r.elegible
        ? `Quince días de salario por año, tope ${FACTOR_TOPE_RENUNCIA}× mínimo de ${topeInfo.etiqueta}.`
        : r.aviso,
    }
    // Art. 9 D.L. 592: vacación y aguinaldo al renunciar.
    const vac = montoVacacionProporcional(ingreso, salida, diarioPrestacion)
    vacaciones = {
      id: 'vacaciones',
      concepto: 'Vacaciones proporcionales',
      dias: vac.dias,
      monto: vac.monto,
      articulo: datos.motivo === 'renuncia_592' ? 'Art. 9 del D.L. 592' : 'Art. 177 del Código de Trabajo',
      detalle: `Quince días + 30% sobre el período en curso (${vac.dias} días).`,
    }
    const agui = calcularAguinaldoPorIngreso(
      salario,
      datos.ingresoIso,
      new Date(`${datos.salidaIso}T18:00:00Z`),
      datos.salidaIso,
      diarioPrestacion,
    )
    articulos.push('Art. 196–202 del Código de Trabajo')
    aguinaldo = {
      id: 'aguinaldo',
      concepto: agui?.cortado ? 'Aguinaldo proporcional' : 'Aguinaldo',
      dias: agui?.dias ?? 0,
      monto: agui?.monto ?? 0,
      articulo: datos.motivo === 'renuncia_592' ? 'Art. 9 del D.L. 592' : 'Art. 197 del Código de Trabajo',
      detalle: agui?.cortado
        ? `Proporcional de ${agui.diasPrima || 15} días hasta la salida.`
        : `Escala ${agui?.diasPrima ?? 15} días.`,
    }
  } else {
    // ——— Art. 54 ———
    documentos.push('renuncia')
    articulos.push('Art. 54 del Código de Trabajo', 'Art. 187 del Código de Trabajo')
    avisos.push(
      'El Art. 54 solo regula la forma de la renuncia o el mutuo consentimiento. No crea prestación económica de los decretos.',
    )
    avisos.push(
      'Art. 187: la vacación proporcional exige terminación con responsabilidad del patrono o despido ilegal. En renuncia Art. 54 no se calcula proporcional del período en curso.',
    )
    avisos.push(
      'Art. 202: el aguinaldo proporcional por egreso anticipado aplica en despido ilegal o con responsabilidad del patrono, no en renuncia Art. 54.',
    )

    const mes = montoSalarioMesEnCurso(salario, salida)
    salarioMes = {
      id: 'salario_mes',
      concepto: 'Salario del mes en curso',
      dias: mes.dias,
      monto: mes.monto,
      articulo: 'Art. 54 del Código de Trabajo',
      detalle: `Días 1 al ${salida.dia} del mes de salida (${mes.dias} días × salario/30).`,
    }

    if (datos.vacacionPeriodoAnteriorAdeudada) {
      const vac = montoVacacionIntegra(diarioSalario)
      vacaciones = {
        id: 'vacaciones',
        concepto: 'Vacaciones del período anterior (adeudadas)',
        dias: vac.dias,
        monto: vac.monto,
        articulo: 'Art. 187, inciso final, del Código de Trabajo',
        detalle:
          'El año continuo ya se completó y la vacación de ese período no se había pagado. No es la proporcional del período en curso.',
      }
    } else {
      avisos.push(
        'Vacaciones del período en curso: $0.00. Marque la casilla solo si el período anterior ya cerrado quedó sin pagar.',
      )
    }

    if (datos.aguinaldoCicloAdeudado) {
      const agui = calcularAguinaldoPorIngreso(
        salario,
        datos.ingresoIso,
        new Date(`${salida.anio}-12-12T18:00:00Z`),
        '',
        diarioSalario,
      )
      aguinaldo = {
        id: 'aguinaldo',
        concepto: 'Aguinaldo del ciclo cerrado (adeudado)',
        dias: agui?.diasPrima || 15,
        monto: agui?.monto ?? 0,
        articulo: 'Art. 197–198 del Código de Trabajo',
        detalle:
          'Ciclo al 12 de diciembre ya cerrado y sin pagar. Si la salida es anterior al 12 de diciembre y no hay adeudo, el Art. 54 no genera aguinaldo proporcional.',
      }
    } else {
      avisos.push(
        'Aguinaldo: $0.00. Sin llegada al 12 de diciembre con derecho cerrado, o sin adeudo marcado, el Art. 54 no paga aguinaldo proporcional (Art. 202).',
      )
    }

    if (comi.total > 0) {
      comisionesAdeudo = {
        id: 'comisiones_adeudo',
        concepto: 'Comisiones adeudadas',
        dias: 0,
        monto: comi.total,
        articulo: 'Art. 54 del Código de Trabajo · Art. 119 del Código de Trabajo',
        detalle:
          'Montos de comisión pendientes de pago al egreso. No se promedian ni entran al diario de prestación; solo se reflejan como adeudo.',
      }
      avisos.push(
        `Comisiones adeudadas: ${fmtShort(comi.total)}. En Art. 54 se listan como pendiente, no como promedio diario.`,
      )
    }
  }

  const quincena25 = montoQuincena25Liquidacion(
    datos.motivo,
    salario,
    datos.ingresoIso,
    datos.salidaIso,
  )
  if (quincena25) {
    articulos.push('LEQ25 Arts. 2, 3 y 6')
    if (datos.motivo === 'despido_58' || datos.motivo === 'renuncia_592') {
      avisos.push(
        'Quincena 25 (empresa privada): el pago es voluntario para el patrono en 2026, conforme al Art. 6 de la LEQ25. Desde enero de 2027 es obligatorio si se cumplen los requisitos del Art. 2.',
      )
    }
  } else if (esArt54) {
    avisos.push('Quincena 25: no aplica en renuncia o mutuo consentimiento solo por Art. 54.')
  }

  const total =
    (salarioMes?.monto ?? 0) +
    (prestacion?.monto ?? 0) +
    (vacaciones?.monto ?? 0) +
    (aguinaldo?.monto ?? 0) +
    (quincena25?.monto ?? 0) +
    (comisionesAdeudo?.monto ?? 0)

  return {
    ok: true,
    diasServicio,
    anosServicio,
    diarioBase: diarioSalario,
    diarioComision: comi.diario,
    diarioPrestacion,
    diarioTope,
    topeFactor: topeInfo.factor,
    minimoDiarioRubro: topeInfo.minimoDiario,
    etiquetaRubro: topeInfo.etiqueta,
    comisionesTotal: comi.total,
    comisionesDias: comi.dias,
    comisionesAdeudo,
    salarioMes,
    prestacion,
    vacaciones,
    aguinaldo,
    quincena25,
    total,
    avisos,
    articulos: [...new Set(articulos)],
    documentos: [...new Set(documentos)],
    motivoLabel: labelMotivo(datos.motivo),
  }
}

function fmtShort(n: number): string {
  return `$${n.toFixed(2)}`
}

export function datosLiquidacionVacios(): DatosLiquidacion {
  return {
    tipoPatrono: 'PJ',
    empresa: '',
    rubroId: 'comercio',
    nombre: '',
    dui: '',
    cargo: '',
    genero: '',
    salarioMensual: 0,
    comisiones: mesesComisionVacios(),
    ingresoIso: '',
    salidaIso: '',
    motivo: 'renuncia_592',
    preavisoDias: 15,
    contratoAPlazo: false,
    plazoFinIso: '',
    vacacionPeriodoAnteriorAdeudada: false,
    aguinaldoCicloAdeudado: false,
  }
}
