/**
 * Motor Calculadora Laboral MTPS (El Salvador).
 * Port de desktop.html / recalcular() — informativo, no dictamen legal.
 */

export const TASAS = {
  /** Ley Integral del Sistema de Pensiones, Art. 16: 7.25% el trabajador, 8.75% el empleador. */
  afpTrabajador: 7.25,
  afpEmpleador: 8.75,
  isssTrabajador: 3,
  isssEmpleador: 7.5,
  /**
   * Salario máximo de cotización ISSS (régimen de salud).
   * Acuerdo de Consejo Directivo #2015-0907JUL (27 de julio de 2015),
   * vigente desde las planillas de agosto de 2015. Documentado en INS-A-032.
   * El trabajador cotiza 3% sobre esa base (máx. $30) y el empleador 7.5% (máx. $75).
   */
  isssSalarioMaximo: 1000,
  /** Tope del salario nominal. Instructivo 01/2026, 4.6.b y 4.10.a; Art. 1 de la Ley Especial. */
  quincena25Tope: 1500,
  quincena25Pct: 50,
} as const

/** El instructivo 4.12.b divide el 50% entre 365 días, también en año bisiesto. */
export const Q25_DIAS_ANIO = 365

export type FechaCivil = { anio: number; mes: number; dia: number }

/** Día civil en El Salvador, sin depender de la zona horaria del navegador. */
export function fechaCivilSv(fecha = new Date()): FechaCivil {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/El_Salvador',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(fecha)
  const n = (tipo: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((p) => p.type === tipo)?.value)
  return { anio: n('year'), mes: n('month'), dia: n('day') }
}

/** El ciclo de Quincena 25 cierra el 14 de enero. Después de esa fecha, el corte es el del año siguiente. */
export function corteQuincena25(fecha = new Date()): FechaCivil {
  const hoy = fechaCivilSv(fecha)
  const yaPaso = hoy.mes > 1 || (hoy.mes === 1 && hoy.dia > 14)
  return { anio: yaPaso ? hoy.anio + 1 : hoy.anio, mes: 1, dia: 14 }
}

export function parseFechaCampo(iso: string): FechaCivil | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim())
  if (!m) return null
  const anio = Number(m[1])
  const mes = Number(m[2])
  const dia = Number(m[3])
  const marca = new Date(Date.UTC(anio, mes - 1, dia))
  if (
    marca.getUTCFullYear() !== anio ||
    marca.getUTCMonth() !== mes - 1 ||
    marca.getUTCDate() !== dia
  ) {
    return null
  }
  return { anio, mes, dia }
}

/** Días inclusivos. El día de ingreso y el día de corte cuentan. */
export function diasInclusivos(desde: FechaCivil, hasta: FechaCivil): number {
  const a = Date.UTC(desde.anio, desde.mes - 1, desde.dia)
  const b = Date.UTC(hasta.anio, hasta.mes - 1, hasta.dia)
  return Math.round((b - a) / 86_400_000) + 1
}

export type SectorLaboral = 'privado' | 'publico'

export type IngresoQuincena25 = {
  corte: FechaCivil
  dias: number
  monto: number
  integro: boolean
  /** Menos de un mes, o suspensión mayor de un mes / destitución por falta. */
  sinDerecho: boolean
}

export type PagoQuincena25Publica = {
  pagoAnio: number
  dias: number
  monto: number
  integro: boolean
  sinDerecho: boolean
  articulo: string
  motivo: string
}

/** Seis meses de 30 días. Umbral del sector público (D.L. 761, Art. 3; LEQ25, Art. 2). */
export const DIAS_SEIS_MESES = 180

/**
 * Privado: días reales hasta el 14 de enero, o hasta la salida si es anterior. El año completo es el 50%.
 * Público: desde 180 días el pago es el 50% íntegro. Con al menos 30 y menos de 180, esa cantidad sobre 180.
 */
export function calcularQuincena25PorIngreso(
  salarioMensual: number,
  ingresoIso: string,
  hoy = new Date(),
  sector: SectorLaboral = 'privado',
  salidaIso = '',
  diasExcluidos = 0,
  pierdeDerecho = false,
): IngresoQuincena25 | null {
  if (!parseFechaCampo(ingresoIso)) return null
  const corteAnual = corteQuincena25(hoy)
  if (sector === 'publico') {
    const pagos = pagosQuincena25Publica(
      salarioMensual,
      ingresoIso,
      hoy,
      salidaIso,
      diasExcluidos,
      pierdeDerecho,
    )
    const pago = pagos?.find((item) => item.pagoAnio === corteAnual.anio)
    if (!pago) return { corte: corteAnual, dias: 0, monto: 0, integro: false, sinDerecho: true }
    return {
      corte: corteAnual,
      dias: pago.dias,
      monto: pago.monto,
      integro: pago.integro,
      sinDerecho: pago.sinDerecho,
    }
  }
  const pagos = pagosQuincena25Privada(salarioMensual, ingresoIso, hoy, salidaIso)
  const pago = pagos?.find((item) => item.pagoAnio === corteAnual.anio)
  if (!pago) return { corte: corteAnual, dias: 0, monto: 0, integro: false, sinDerecho: true }
  return {
    corte: corteAnual,
    dias: pago.dias,
    monto: pago.monto,
    integro: pago.integro,
    sinDerecho: pago.sinDerecho,
  }
}

const MESES_LARGOS = [
  'enero',
  'febrero',
  'marzo',
  'abril',
  'mayo',
  'junio',
  'julio',
  'agosto',
  'septiembre',
  'octubre',
  'noviembre',
  'diciembre',
] as const

function textoFecha(fecha: FechaCivil): string {
  return `${fecha.dia} de ${MESES_LARGOS[fecha.mes - 1]} de ${fecha.anio}`
}

function periodosSeCruzan(inicioA: FechaCivil, finA: FechaCivil, inicioB: FechaCivil, finB: FechaCivil): boolean {
  return !fechaEsPosterior(inicioA, finB) && !fechaEsPosterior(inicioB, finA)
}

/**
 * Pagos de Quincena 25 del sector público que toca este ingreso.
 * El ciclo cierra el 14 de enero y el siguiente abre el 15. El pago es del 15 al 25 de enero.
 * Art. 2 LEQ25 exige los requisitos de la compensación y estar laborando cuando el pago se materializa.
 */
export function pagosQuincena25Publica(
  salarioMensual: number,
  ingresoIso: string,
  hoy = new Date(),
  salidaIso = '',
  diasExcluidos = 0,
  pierdeDerecho = false,
): PagoQuincena25Publica[] | null {
  const ingreso = parseFechaCampo(ingresoIso)
  if (!ingreso) return null
  const salida = parseFechaCampo(salidaIso)
  const base = calcularQuincena25(salarioMensual)
  const proximo = corteQuincena25(hoy).anio
  const pagos: PagoQuincena25Publica[] = []
  for (const pagoAnio of [proximo - 1, proximo]) {
    const inicioCiclo: FechaCivil = { anio: pagoAnio - 1, mes: 1, dia: 15 }
    const corte: FechaCivil = { anio: pagoAnio, mes: 1, dia: 14 }
    const finEmpleo = salida ?? corte
    if (!periodosSeCruzan(ingreso, finEmpleo, inicioCiclo, corte)) continue
    const desde = fechaMasTardia(ingreso, inicioCiclo)
    const hasta = salida && fechaEsPosterior(corte, salida) ? salida : corte
    const brutos = fechaEsPosterior(desde, hasta) ? 0 : diasInclusivos(desde, hasta)
    const exclusionesEnEsteCiclo =
      salida == null
        ? pagoAnio === proximo
        : !fechaEsPosterior(salida, corte) && !fechaEsPosterior(inicioCiclo, salida)
    const dias = Math.max(0, brutos - (exclusionesEnEsteCiclo ? Math.max(0, diasExcluidos) : 0))
    const diciembre: FechaCivil = { anio: pagoAnio - 1, mes: 12, dia: 1 }
    const finDiciembre: FechaCivil = { anio: pagoAnio - 1, mes: 12, dia: 31 }
    const enDiciembre = periodosSeCruzan(ingreso, finEmpleo, diciembre, finDiciembre)
    const inicioPago: FechaCivil = { anio: pagoAnio, mes: 1, dia: 15 }
    const finPago: FechaCivil = { anio: pagoAnio, mes: 1, dia: 25 }
    const laborandoAlPago =
      !fechaEsPosterior(ingreso, finPago) && (salida == null || !fechaEsPosterior(inicioPago, salida))
    pagos.push(
      falloOMontoPublico({
        pagoAnio,
        dias,
        base,
        enDiciembre,
        laborandoAlPago,
        pierdeDerecho,
        salida,
      }),
    )
  }
  return pagos
}

function falloOMontoPublico(datos: {
  pagoAnio: number
  dias: number
  base: Quincena25Result
  enDiciembre: boolean
  laborandoAlPago: boolean
  pierdeDerecho: boolean
  salida: FechaCivil | null
}): PagoQuincena25Publica {
  const { pagoAnio, dias, base, enDiciembre, laborandoAlPago, pierdeDerecho, salida } = datos
  const vacio = (articulo: string, motivo: string): PagoQuincena25Publica => ({
    pagoAnio,
    dias,
    monto: 0,
    integro: false,
    sinDerecho: true,
    articulo,
    motivo,
  })
  if (!base.aplica) {
    return vacio(
      'Art. 2 de la LEQ25',
      'El salario supera $1,500.00. La Quincena 25 no aplica.',
    )
  }
  if (pierdeDerecho) {
    return vacio(
      'Art. 3 del D.L. 761 y Art. 2 de la LEQ25',
      'La suspensión mayor de un mes por faltas en el servicio, o la destitución por esa causa, quita el derecho.',
    )
  }
  if (!enDiciembre || !laborandoAlPago) {
    const salidaTxt = salida ? ` La salida es el ${textoFecha(salida)}.` : ''
    const diciembreTxt = enDiciembre
      ? ''
      : ` No está en servicio en diciembre de ${pagoAnio - 1}.`
    const pagoTxt = laborandoAlPago
      ? ''
      : ` No labora del 15 al 25 de enero de ${pagoAnio}, cuando el pago se materializa.`
    const mesTxt =
      dias < DIAS_MES_COMPENSACION
        ? ` El período de este pago suma ${dias} días y no completa un mes.`
        : ''
    const art6 =
      pagoAnio === 2026 ? ' El Art. 6 de la LEQ25 sujeta el pago de 2026 a esas mismas condiciones.' : ''
    return vacio(
      'Art. 2 de la LEQ25 y Art. 3 del D.L. 761',
      `${salidaTxt}${diciembreTxt}${pagoTxt}${mesTxt} El Art. 3 de la LEQ25 no autoriza este caso: una fecha de salida no acredita terminación con responsabilidad del empleador ni despido de hecho sin causa legal, y el Art. 2 no se cumplió.${art6}`.trim(),
    )
  }
  if (dias < DIAS_MES_COMPENSACION) {
    return vacio(
      'Art. 3 del D.L. 761 y Art. 2 de la LEQ25',
      `Este pago suma ${dias} días y no completa un mes. Menos de un mes no genera la Quincena 25.`,
    )
  }
  const integro = dias >= DIAS_SEIS_MESES
  return {
    pagoAnio,
    dias,
    monto: integro ? base.monto : (base.monto * dias) / DIAS_SEIS_MESES,
    integro,
    sinDerecho: false,
    articulo: 'Art. 2 de la LEQ25 y Art. 3 del D.L. 761',
    motivo: integro
      ? `Tiene derecho al 50% íntegro. Completa seis meses, está en servicio en diciembre de ${pagoAnio - 1} y labora al momento del pago.`
      : `Tiene derecho a la parte proporcional del 50% sobre 180 días. Completa al menos un mes, está en servicio en diciembre de ${pagoAnio - 1} y labora al momento del pago.`,
  }
}

/**
 * Pagos de Quincena 25 del sector privado que toca este ingreso.
 * El ciclo cierra el 14 de enero. En 2026 el pago es voluntario (Art. 6).
 * Desde 2027 es obligatorio si se cumplen los requisitos del aguinaldo (Art. 2 y Art. 197).
 * Una salida anterior al pago solo autoriza el Art. 3 cuando la causa es la de ese artículo.
 */
export function pagosQuincena25Privada(
  salarioMensual: number,
  ingresoIso: string,
  hoy = new Date(),
  salidaIso = '',
): PagoQuincena25Publica[] | null {
  const ingreso = parseFechaCampo(ingresoIso)
  if (!ingreso) return null
  const salida = parseFechaCampo(salidaIso)
  const base = calcularQuincena25(salarioMensual)
  const proximo = corteQuincena25(hoy).anio
  const pagos: PagoQuincena25Publica[] = []
  for (const pagoAnio of [proximo - 1, proximo]) {
    const inicioCiclo: FechaCivil = { anio: pagoAnio - 1, mes: 1, dia: 15 }
    const corte: FechaCivil = { anio: pagoAnio, mes: 1, dia: 14 }
    const finEmpleo = salida ?? corte
    if (!periodosSeCruzan(ingreso, finEmpleo, inicioCiclo, corte)) continue
    const desde = fechaMasTardia(ingreso, inicioCiclo)
    const hasta = salida && fechaEsPosterior(corte, salida) ? salida : corte
    const dias = fechaEsPosterior(desde, hasta) ? 0 : diasInclusivos(desde, hasta)
    const inicioPago: FechaCivil = { anio: pagoAnio, mes: 1, dia: 15 }
    const salioAntesDelPago = Boolean(salida && fechaEsPosterior(inicioPago, salida))
    pagos.push(falloOMontoPrivado({ pagoAnio, dias, base, salioAntesDelPago, salida }))
  }
  return pagos
}

function falloOMontoPrivado(datos: {
  pagoAnio: number
  dias: number
  base: Quincena25Result
  salioAntesDelPago: boolean
  salida: FechaCivil | null
}): PagoQuincena25Publica {
  const { pagoAnio, dias, base, salioAntesDelPago, salida } = datos
  const vacio = (articulo: string, motivo: string): PagoQuincena25Publica => ({
    pagoAnio,
    dias,
    monto: 0,
    integro: false,
    sinDerecho: true,
    articulo,
    motivo,
  })
  if (!base.aplica) {
    return vacio('Art. 2 de la LEQ25', 'El salario supera $1,500.00. La Quincena 25 no aplica.')
  }
  if (pagoAnio <= 2026) {
    return vacio(
      'Art. 6 de la LEQ25',
      `En el sector privado el pago de enero de ${pagoAnio} es voluntario para el patrono. No es un derecho exigible. Este ciclo suma ${dias} días.`,
    )
  }
  if (salioAntesDelPago) {
    const salidaTxt = salida ? `La salida es el ${textoFecha(salida)}. ` : ''
    return vacio(
      'Art. 3 de la LEQ25 y Art. 202 del Código de Trabajo',
      `${salidaTxt}El retiro es anterior al pago del 15 al 25 de enero de ${pagoAnio}. El Art. 3 de la LEQ25 autoriza el pago solo si el contrato termina con responsabilidad del empleador o hay despido de hecho sin causa legal, y se cumplió el Art. 2. Una fecha de retiro planeado no acredita esa causa. El Art. 202 del Código, según el D.L. 669, es el requisito equivalente del aguinaldo.`,
    )
  }
  if (dias <= 0) {
    return vacio(
      'Art. 2 de la LEQ25 y Art. 197 del Código de Trabajo',
      `No hay días de servicio en el ciclo que cierra el 14 de enero de ${pagoAnio}.`,
    )
  }
  const integro = dias >= Q25_DIAS_ANIO
  return {
    pagoAnio,
    dias,
    monto: integro ? base.monto : (base.monto * dias) / Q25_DIAS_ANIO,
    integro,
    sinDerecho: false,
    articulo: 'Art. 2 de la LEQ25 y Art. 197 del Código de Trabajo',
    motivo: integro
      ? `Tiene derecho al 50% íntegro. Completa el año al 14 de enero de ${pagoAnio}. Desde 2027 el pago es obligatorio.`
      : `Tiene derecho a la parte proporcional: (50% × días) / 365, hasta el 14 de enero de ${pagoAnio}. Art. 197, inciso segundo, para quien no completa el año.`,
  }
}

/**
 * Fecha de referencia del aguinaldo: 12 de diciembre. D.L. 669, Arts. 197, 200 y 202.
 * Después del 12, la referencia pasa al año siguiente.
 */
export function corteAguinaldo(fecha = new Date()): FechaCivil {
  const hoy = fechaCivilSv(fecha)
  const yaCerro = hoy.mes === 12 && hoy.dia > 12
  return { anio: yaCerro ? hoy.anio + 1 : hoy.anio, mes: 12, dia: 12 }
}

/** Días del 13 de diciembre del año anterior al 12 de diciembre, inclusive. */
export function diasCicloAguinaldo(corte: FechaCivil): 365 | 366 {
  const n = diasInclusivos({ anio: corte.anio - 1, mes: 12, dia: 13 }, corte)
  return n === 366 ? 366 : 365
}

function anosCumplidos(desde: FechaCivil, hasta: FechaCivil): number {
  let anos = hasta.anio - desde.anio
  if (hasta.mes < desde.mes || (hasta.mes === desde.mes && hasta.dia < desde.dia)) anos -= 1
  return Math.max(0, anos)
}

export type IngresoAguinaldo = {
  corte: FechaCivil
  dias: number
  diasCiclo: 365 | 366
  anos: number
  monto: number
  /** 15, 19 o 21 si el corte ya alcanza ese tramo. 0 si el pago es proporcional. */
  diasPrima: 0 | 15 | 19 | 21
  tramo: 'proporcional' | 'unoATres' | 'tresADiez' | 'diezMas'
  /** Art. 202: la salida es anterior al 12 de diciembre y el pago es proporcional. */
  cortado: boolean
}

/**
 * Días reales desde el ingreso hasta el 12 de diciembre, o hasta la salida si es anterior.
 * Menos de un año: (quincena × días del ciclo) / días del ciclo. Un año o más, sin salida previa: 15, 19 o 21 días.
 * Si salió antes del 12 de diciembre, la escala se proporciona por los días de este ciclo (Art. 202).
 */
export function calcularAguinaldoPorIngreso(
  salarioMensual: number,
  ingresoIso: string,
  hoy = new Date(),
  salidaIso = '',
  diarioOverride?: number,
): IngresoAguinaldo | null {
  const ingreso = parseFechaCampo(ingresoIso)
  if (!ingreso) return null
  const corteAnual = corteAguinaldo(hoy)
  const salida = parseFechaCampo(salidaIso)
  const cortado = Boolean(salida && fechaEsPosterior(corteAnual, salida))
  const corte = cortado && salida ? salida : corteAnual
  const diasCiclo = diasCicloAguinaldo(corteAnual)
  const inicioCiclo: FechaCivil = { anio: corteAnual.anio - 1, mes: 12, dia: 13 }
  const desde = cortado ? fechaMasTardia(ingreso, inicioCiclo) : ingreso
  const dias = fechaEsPosterior(desde, corte) ? 0 : Math.max(0, diasInclusivos(desde, corte))
  const salario = Math.max(0, Number(salarioMensual) || 0)
  const diario = diarioOverride ?? salario / 30
  const anos = anosCumplidos(ingreso, corte)
  let diasPrima: IngresoAguinaldo['diasPrima'] = 0
  let tramo: IngresoAguinaldo['tramo'] = 'proporcional'
  if (anos >= 10) {
    diasPrima = 21
    tramo = cortado ? 'proporcional' : 'diezMas'
  } else if (anos >= 3) {
    diasPrima = 19
    tramo = cortado ? 'proporcional' : 'tresADiez'
  } else if (anos >= 1 || (!cortado && dias >= diasCiclo)) {
    diasPrima = 15
    tramo = cortado ? 'proporcional' : 'unoATres'
  }
  const monto =
    dias <= 0
      ? 0
      : cortado || diasPrima === 0
        ? (diario * (diasPrima || 15) * Math.min(dias, diasCiclo)) / diasCiclo
        : diario * diasPrima
  return { corte, dias, diasCiclo, anos, monto, diasPrima, tramo, cortado }
}

/** D.E. 11, Art. 2. Comercio, industria y servicios. Vigente desde el 1 de junio de 2025. */
export const SALARIO_MINIMO_COMERCIO_INDUSTRIA_SERVICIOS = 408.8

/** Art. 8 D.L. 761: 150% del salario mínimo vigente al 30 de junio del año anterior. */
export const FACTOR_TOPE_COMPENSACION = 1.5

export const DIAS_MES_COMPENSACION = 30
export const MESES_COMPENSACION_INTEGRA = 6

function fechaEsPosterior(a: FechaCivil, b: FechaCivil): boolean {
  if (a.anio !== b.anio) return a.anio > b.anio
  if (a.mes !== b.mes) return a.mes > b.mes
  return a.dia > b.dia
}

function fechaMasTardia(a: FechaCivil, b: FechaCivil): FechaCivil {
  return fechaEsPosterior(a, b) ? a : b
}

/** El pago es antes del 23 de diciembre. Después de esa fecha, el año de la compensación es el siguiente. */
export function anioCompensacionPublica(fecha = new Date()): number {
  const hoy = fechaCivilSv(fecha)
  const yaPago = hoy.mes === 12 && hoy.dia > 23
  return yaPago ? hoy.anio + 1 : hoy.anio
}

export function techoCompensacionPublica(): number {
  return SALARIO_MINIMO_COMERCIO_INDUSTRIA_SERVICIOS * FACTOR_TOPE_COMPENSACION
}

export type TarjetaCompensacion = {
  meses: number
  dias: number
  monto: number
  integro: boolean
}

export type CompensacionPublica = {
  anio: number
  referenciaAnio: number
  salarioMinimo: number
  techo: number
  integro: number
  topeAplicado: boolean
  meses: TarjetaCompensacion[]
}

/** Seis meses o más: el menor entre el salario de diciembre y el tope. De 1 a 5 meses: esa cantidad por el tiempo. */
export function calcularCompensacionPublica(
  salarioMensual: number,
  hoy = new Date(),
): CompensacionPublica {
  const salario = Math.max(0, Number(salarioMensual) || 0)
  const anio = anioCompensacionPublica(hoy)
  const techo = techoCompensacionPublica()
  const integro = Math.min(salario, techo)
  const diasIntegro = MESES_COMPENSACION_INTEGRA * DIAS_MES_COMPENSACION
  const meses: TarjetaCompensacion[] = Array.from({ length: 5 }, (_, i) => {
    const n = i + 1
    const dias = n * DIAS_MES_COMPENSACION
    return { meses: n, dias, monto: (integro * dias) / diasIntegro, integro: false }
  })
  meses.push({ meses: 6, dias: diasIntegro, monto: integro, integro: true })
  return {
    anio,
    referenciaAnio: anio - 1,
    salarioMinimo: SALARIO_MINIMO_COMERCIO_INDUSTRIA_SERVICIOS,
    techo,
    integro,
    topeAplicado: salario > techo,
    meses,
  }
}

export type IngresoCompensacion = {
  anio: number
  corte: FechaCivil
  dias: number
  monto: number
  tramo: 'sinDerecho' | 'proporcional' | 'integro'
  techo: number
  integro: number
}

/**
 * Días del 1 de enero al 31 de diciembre del año de la compensación.
 * Menos de 30 días no genera pago. De 30 a 179 días, proporcional sobre 180. Desde 180, el monto íntegro.
 */
export function calcularCompensacionPublicaPorIngreso(
  salarioMensual: number,
  ingresoIso: string,
  hoy = new Date(),
  salidaIso = '',
  diasExcluidos = 0,
  pierdeDerecho = false,
): IngresoCompensacion | null {
  const ingreso = parseFechaCampo(ingresoIso)
  if (!ingreso) return null
  const base = calcularCompensacionPublica(salarioMensual, hoy)
  const finAnio: FechaCivil = { anio: base.anio, mes: 12, dia: 31 }
  const salida = parseFechaCampo(salidaIso)
  const corte = salida && fechaEsPosterior(finAnio, salida) ? salida : finAnio
  const inicio: FechaCivil = { anio: base.anio, mes: 1, dia: 1 }
  const enDiciembre = corte.anio === base.anio && corte.mes === 12
  const brutos =
    !enDiciembre || fechaEsPosterior(ingreso, corte)
      ? 0
      : diasInclusivos(fechaMasTardia(ingreso, inicio), corte)
  const dias = Math.max(0, brutos - Math.max(0, diasExcluidos))
  const diasIntegro = MESES_COMPENSACION_INTEGRA * DIAS_MES_COMPENSACION
  let tramo: IngresoCompensacion['tramo'] = 'sinDerecho'
  let monto = 0
  if (!pierdeDerecho && enDiciembre && dias >= diasIntegro) {
    tramo = 'integro'
    monto = base.integro
  } else if (!pierdeDerecho && enDiciembre && dias >= DIAS_MES_COMPENSACION) {
    tramo = 'proporcional'
    monto = (base.integro * dias) / diasIntegro
  }
  return { anio: base.anio, corte, dias, monto, tramo, techo: base.techo, integro: base.integro }
}

/** D.E. 11, Art. 2. El diario es el de la tabla, no el mensual dividido entre 30. */
export const RUBROS_SALARIO_MINIMO = [
  { id: 'comercio', label: 'Comercio y servicios', mensual: 408.8, diario: 13.44 },
  { id: 'maquila', label: 'Maquila textil y confección', mensual: 402.32, diario: 13.227 },
  { id: 'industria', label: 'Industria', mensual: 408.8, diario: 13.44 },
  { id: 'ingenios', label: 'Ingenios azucareros', mensual: 408.8, diario: 13.44 },
  { id: 'agroindustria', label: 'Industria agroindustria', mensual: 408.8, diario: 13.44 },
  { id: 'beneficioCafe', label: 'Beneficios de café', mensual: 305.23, diario: 10.035 },
  { id: 'agropecuario', label: 'Agropecuario, pesca y agrícolas', mensual: 272.53, diario: 8.96 },
  { id: 'cana', label: 'Recolección de caña', mensual: 305.23, diario: 10.035 },
  { id: 'cafe', label: 'Recolección de café', mensual: 272.53, diario: 8.96 },
] as const

export type RubroMinimoId = (typeof RUBROS_SALARIO_MINIMO)[number]['id']

/** Art. 7 D.E. 11: asueto, vacación y aguinaldo usan el mínimo diario si el salario pactado es menor. */
export function diarioParaPrestacion(
  salarioMensual: number,
  rubroId: RubroMinimoId,
): { diario: number; piso: boolean; minimo: number; etiqueta: string } {
  const rubro = RUBROS_SALARIO_MINIMO.find((r) => r.id === rubroId) ?? RUBROS_SALARIO_MINIMO[0]
  const salario = Math.max(0, Number(salarioMensual) || 0)
  if (salario + 1e-9 >= rubro.mensual) {
    return { diario: salario / 30, piso: false, minimo: rubro.mensual, etiqueta: rubro.label }
  }
  return { diario: rubro.diario, piso: true, minimo: rubro.mensual, etiqueta: rubro.label }
}

/**
 * Tabla mensual de retención del ISR. Decreto Ejecutivo N.º 10 (30/04/2025, vigente desde mayo de 2025),
 * Art. 1, literal a). Deroga el D.E. N.º 95 de 2015, cuyo tramo exento era $472.00.
 * El tramo I subió a $550.00 por la reforma al Art. 37 de la Ley de Impuesto sobre la Renta (D.L. N.º 293).
 * Base: remuneración gravada = remuneraciones − no gravadas − cotizaciones laborales (literal d).
 */
export const ISR_TRAMOS = {
  t1Max: 550,
  t2Max: 895.24,
  t3Max: 2038.1,
  t2Base: 17.67,
  t3Base: 60,
  t4Base: 288.57,
} as const

export type TarjetaQuincena25 = {
  id: string
  titulo: string
  dias: number
  monto: number
  articulo: string
  destacado?: boolean
}

/** Cálculo del Instructivo 01/2026. El pago íntegro es el 50% del salario nominal. */
export type Quincena25Result = {
  aplica: boolean
  /** 50% del salario nominal, si el salario no pasa de $1,500. */
  monto: number
  diario: number
  privado: TarjetaQuincena25[]
  publico: TarjetaQuincena25[]
}

/** Art. 177 Código de Trabajo: quince días de vacación anual. */
export const DIAS_VACACION_ANUAL = 15
/** Art. 177 Código de Trabajo: recargo del 30% sobre el salario ordinario de esos días. */
export const RECARGO_VACACION_PCT = 30

export type VacacionAnual = {
  salarioMensual: number
  /** Salario mensual / 30. O el diario mínimo del D.E. 11, Art. 7, si el salario está por debajo. */
  diario: number
  dias: number
  /** Salario ordinario de los 15 días (diario × 15). */
  salarioDias: number
  recargoPct: number
  /** 30% del salario de los 15 días. */
  recargo: number
  /** Total a recibir antes de descuentos: salario de 15 días + 30%. */
  total: number
  /** AFP del trabajador (7.25%) sobre el total. Ley Integral Arts. 14 y 16; no hay salario máximo cotizable. */
  afp: number
  /** ISSS del trabajador (3%) sobre la porción de la vacación que cabe bajo el tope mensual. */
  isss: number
  /** Base ISSS de la vacación: min(total, max(0, tope − salario del mes)). */
  isssBase: number
  /** Salario máximo de cotización del mes ($1,000). */
  isssTope: number
  /** Saldo del tope mensual luego de descontar el salario ordinario. */
  isssSaldoTope: number
  /** true si el tope redujo la base ISSS de la vacación. */
  isssTopeAplicado: boolean
  /** Total menos AFP e ISSS. El ISR no se calcula: depende de lo gravado en el mes. */
  netoSinRenta: number
}

/**
 * Vacación anual. Art. 177 CT: 15 días con salario ordinario más 30% de ese salario.
 * Art. 183 CT: salario básico a la fecha en que se gozan, si el salario es por unidad de tiempo.
 * No hay escala por antigüedad: son 15 días desde el primer año hasta el último.
 */
export function calcularVacacionAnual(
  salarioMensual: number,
  diarioOverride?: number,
): VacacionAnual {
  const s = Math.max(0, Number(salarioMensual) || 0)
  const diario = diarioOverride ?? s / 30
  const salarioDias = diario * DIAS_VACACION_ANUAL
  const recargo = pct(salarioDias, RECARGO_VACACION_PCT)
  const total = salarioDias + recargo
  const afp = pct(total, TASAS.afpTrabajador)
  // El tope ISSS es mensual (planilla del mes). Si en el mismo mes se reportan
  // el salario ordinario y el pago de vacaciones (Art. 185: se paga antes de gozarlas),
  // la remuneración afecta se suma y solo se cotiza hasta $1,000.
  const isssTope = TASAS.isssSalarioMaximo
  const isssSaldoTope = Math.max(0, isssTope - s)
  const isssBase = Math.min(total, isssSaldoTope)
  const isss = pct(isssBase, TASAS.isssTrabajador)
  return {
    salarioMensual: s,
    diario,
    dias: DIAS_VACACION_ANUAL,
    salarioDias,
    recargoPct: RECARGO_VACACION_PCT,
    recargo,
    total,
    afp,
    isss,
    isssBase,
    isssTope,
    isssSaldoTope,
    isssTopeAplicado: isssBase < total,
    netoSinRenta: total - afp - isss,
  }
}

export type RentaResult = {
  monto: number
  tramo: 1 | 2 | 3 | 4
  aplica: boolean
}

export type PrestacionesResult = {
  salario: number
  quincenal: number
  semanal: number
  diario: number
  hora: number
  horaNocturna: number
  horaExtra: number
  horaExtraNocturna: number
  afpTrabajador: number
  isssTrabajador: number
  /** min(salario, $1,000). Base sobre la que se calcula la cuota ISSS del mes. */
  isssBase: number
  /** true si el salario supera el salario máximo de cotización. */
  isssTopeAplicado: boolean
  descAfpIsss: number
  renta: RentaResult
  totalDescuentos: number
  netoRecibir: number
  afpEmpleador: number
  isssEmpleador: number
  totalEmpleador: number
  afpCombinado: number
  isssCombinado: number
  totalCombinado: number
  costoReal: number
  asueto: number
  descanso: number
  vacaciones: VacacionAnual
  aguinaldo: {
    unoATres: number
    tresADiez: number
    diezMas: number
  }
  /** Año de la consulta (El Salvador): 365, o 366 si ese año es bisiesto. */
  aguinaldoAnio: { anio: number; esBisiesto: boolean; diasAnio: 365 | 366 }
  /** (salario quincenal × días laborados) / días de ese año. Cada mes cuenta 30 días. */
  aguinaldoProporcional: {
    meses: number
    diasLaborados: number
    monto: number
  }[]
  quincena25: Quincena25Result
  diaAsueto: number
  diaDescanso: number
}

/** Año civil en El Salvador. Bisiesto: divisible entre 4, salvo los de siglo que no lo son entre 400. */
export function anioCalendarioSv(fecha = new Date()): {
  anio: number
  esBisiesto: boolean
  diasAnio: 365 | 366
} {
  const anio = Number(
    new Intl.DateTimeFormat('en-US', {
      timeZone: 'America/El_Salvador',
      year: 'numeric',
    }).format(fecha)
  )
  const esBisiesto = (anio % 4 === 0 && anio % 100 !== 0) || anio % 400 === 0
  return { anio, esBisiesto, diasAnio: esBisiesto ? 366 : 365 }
}

/** Miles con coma, decimales con punto a 2 dígitos: $1,500.00 */
export function fmtMoney(v: number): string {
  if (!Number.isFinite(v)) return '$0.00'
  return `$${v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

function pct(base: number, p: number): number {
  return (base * p) / 100
}

/** Remuneración afecta al ISSS, limitada al salario máximo de cotización del mes. */
export function baseCotizableIsss(remuneracionAfecta: number): number {
  const r = Math.max(0, Number(remuneracionAfecta) || 0)
  return Math.min(r, TASAS.isssSalarioMaximo)
}

const ART_Q25_PROPORCIONAL_PRIVADO =
  'Art. 3 LEQ25; Instructivo 4.5 y 4.12.b; Art. 197 inc. 2.º Código de Trabajo'
const ART_Q25_INTEGRO_PRIVADO = 'Art. 2 LEQ25; Instructivo 3.1 y 4.6'
const ART_Q25_PROPORCIONAL_PUBLICO =
  'Art. 2 LEQ25; Instructivo 4.9.c.1; Art. 3 Ley de Compensación Adicional en Efectivo'
const ART_Q25_INTEGRO_PUBLICO = 'Art. 2 LEQ25; Instructivo 4.6.b y 4.9'

/**
 * Quincena 25 según Instructivo 01/2026.
 * Pago íntegro = 50% del salario nominal (3.1).
 * Proporcional = (ese 50% × días) / 365 (4.12.b). Cada mes de la tarjeta cuenta 30 días.
 * Privado: el año cumplido al 14 de enero es el 50% íntegro (4.6).
 * Público: desde 180 días el pago es el 50% íntegro. De 30 a 179 días, ese 50% sobre 180
 * (D.L. 761, Art. 3; LEQ25, Art. 2 y 3).
 */
export function calcularQuincena25(salarioMensual: number): Quincena25Result {
  const s = Math.max(0, Number(salarioMensual) || 0)
  const aplica = s > 0 && s <= TASAS.quincena25Tope
  const monto = aplica ? s * (TASAS.quincena25Pct / 100) : 0
  const diario = monto / Q25_DIAS_ANIO
  const porMeses = (meses: number) => {
    const dias = meses * 30
    return { dias, monto: diario * dias }
  }

  const privado: TarjetaQuincena25[] = []
  for (let meses = 1; meses <= 11; meses += 1) {
    const cell = porMeses(meses)
    privado.push({
      id: `privado-${meses}`,
      titulo: `${meses} mes${meses > 1 ? 'es' : ''}`,
      dias: cell.dias,
      monto: cell.monto,
      articulo: ART_Q25_PROPORCIONAL_PRIVADO,
    })
  }
  privado.push({
    id: 'privado-anio',
    titulo: '1 año o más',
    dias: Q25_DIAS_ANIO,
    monto,
    articulo: ART_Q25_INTEGRO_PRIVADO,
    destacado: true,
  })

  const publico: TarjetaQuincena25[] = []
  for (let meses = 1; meses <= 5; meses += 1) {
    const dias = meses * 30
    publico.push({
      id: `publico-${meses}`,
      titulo: `${meses} mes${meses > 1 ? 'es' : ''}`,
      dias,
      monto: (monto * dias) / DIAS_SEIS_MESES,
      articulo: ART_Q25_PROPORCIONAL_PUBLICO,
    })
  }
  publico.push({
    id: 'publico-seis',
    titulo: '6 meses o más',
    dias: DIAS_SEIS_MESES,
    monto,
    articulo: ART_Q25_INTEGRO_PUBLICO,
    destacado: true,
  })

  return { aplica, monto, diario, privado, publico }
}

export function calcRenta(baseGravable: number): RentaResult {
  const b = Math.max(0, baseGravable)
  if (b <= ISR_TRAMOS.t1Max) return { monto: 0, tramo: 1, aplica: false }
  if (b <= ISR_TRAMOS.t2Max) {
    return {
      monto: (b - ISR_TRAMOS.t1Max) * 0.1 + ISR_TRAMOS.t2Base,
      tramo: 2,
      aplica: true,
    }
  }
  if (b <= ISR_TRAMOS.t3Max) {
    return {
      monto: (b - ISR_TRAMOS.t2Max) * 0.2 + ISR_TRAMOS.t3Base,
      tramo: 3,
      aplica: true,
    }
  }
  return {
    monto: (b - ISR_TRAMOS.t3Max) * 0.3 + ISR_TRAMOS.t4Base,
    tramo: 4,
    aplica: true,
  }
}

export function calcularPrestaciones(salarioMensual: number): PrestacionesResult {
  const s = Math.max(0, Number(salarioMensual) || 0)
  const q = (v: number) => v / 2

  const afpT = pct(s, TASAS.afpTrabajador)
  const isssBase = baseCotizableIsss(s)
  const isssTopeAplicado = isssBase < s
  const isssT = pct(isssBase, TASAS.isssTrabajador)
  const descT = afpT + isssT
  const renta = calcRenta(s - descT)
  const totalDesc = descT + renta.monto
  const recibir = s - totalDesc

  const afpE = pct(s, TASAS.afpEmpleador)
  const isssE = pct(isssBase, TASAS.isssEmpleador)
  const totalE = afpE + isssE
  const afpComb = pct(s, TASAS.afpTrabajador + TASAS.afpEmpleador)
  const isssComb = pct(isssBase, TASAS.isssTrabajador + TASAS.isssEmpleador)
  const totalComb = afpComb + isssComb
  const costoReal = s + totalE

  const diario = s / 30
  const hora = diario / 8
  const horaNoc = hora * 1.25
  const horaExtra = hora * 2
  const horaExtraNoc = horaExtra * 1.25

  const vacaciones = calcularVacacionAnual(s)
  const ag1 = diario * 15
  const ag2 = diario * 19
  const ag3 = diario * 21

  const quincena25 = calcularQuincena25(s)

  const quincena = q(s)
  const diasMes = 30
  const corteAg = corteAguinaldo()
  const diasCicloAg = diasCicloAguinaldo(corteAg)
  const aguinaldoAnio = {
    anio: corteAg.anio,
    esBisiesto: diasCicloAg === 366,
    diasAnio: diasCicloAg,
  }
  const aguinaldoProporcional = Array.from({ length: 12 }, (_, i) => {
    const meses = i + 1
    const diasLaborados = meses * diasMes
    return {
      meses,
      diasLaborados,
      monto: (quincena * diasLaborados) / aguinaldoAnio.diasAnio,
    }
  })

  return {
    salario: s,
    quincenal: q(s),
    semanal: s / 4.33,
    diario,
    hora,
    horaNocturna: horaNoc,
    horaExtra,
    horaExtraNocturna: horaExtraNoc,
    afpTrabajador: afpT,
    isssTrabajador: isssT,
    isssBase,
    isssTopeAplicado,
    descAfpIsss: descT,
    renta,
    totalDescuentos: totalDesc,
    netoRecibir: recibir,
    afpEmpleador: afpE,
    isssEmpleador: isssE,
    totalEmpleador: totalE,
    afpCombinado: afpComb,
    isssCombinado: isssComb,
    totalCombinado: totalComb,
    costoReal,
    asueto: diario,
    descanso: diario * 1.5,
    vacaciones,
    aguinaldo: { unoATres: ag1, tresADiez: ag2, diezMas: ag3 },
    aguinaldoAnio,
    aguinaldoProporcional,
    quincena25,
    diaAsueto: diario,
    diaDescanso: diario * 1.5,
  }
}

export function labelTramo(tramo: 1 | 2 | 3 | 4): string {
  return (['', 'I', 'II', 'III', 'IV'] as const)[tramo]
}

export function rentaPctLabel(r: RentaResult): string {
  if (!r.aplica) return '0%'
  return (['', '-', '10%', '20%', '30%'] as const)[r.tramo]
}

export const PANEL_META = [
  { id: 'resumen', title: 'Resumen', sub: 'Descuentos, aportaciones y Quincena 25' },
  { id: 'salarios', title: 'Salarios', sub: 'Mensual, quincenal, diario y por hora' },
  { id: 'aportaciones', title: 'Aportaciones', sub: 'AFP, ISSS e Impuesto sobre la Renta' },
  { id: 'empleador', title: 'Empleador', sub: 'Contribuciones patronales' },
  { id: 'extras', title: 'Horas extra', sub: 'Extras, nocturnas y días especiales' },
  { id: 'vacaciones', title: 'Vacaciones', sub: 'Art. 177 y 183 Código de Trabajo' },
  { id: 'aguinaldo', title: 'Aguinaldo', sub: 'Art. 196–202 Código de Trabajo' },
  { id: 'quincena25', title: 'Quincena 25', sub: 'LEQ25 · Instructivo 01/2026' },
  {
    id: 'calculo',
    title: 'Cálculo',
    sub: 'Liquidación · despido Art. 58 · renuncia D.L. 592/593/594 y Art. 54',
  },
] as const

export type PanelId = (typeof PANEL_META)[number]['id']
