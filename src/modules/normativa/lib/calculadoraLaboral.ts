/**
 * Motor Calculadora Laboral MTPS (El Salvador).
 * Port de desktop.html / recalcular() — informativo, no dictamen legal.
 */

export const TASAS = {
  afpTrabajador: 7.25,
  afpEmpleador: 8.75,
  isssTrabajador: 3,
  isssEmpleador: 7.5,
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

export type IngresoQuincena25 = {
  corte: FechaCivil
  dias: number
  monto: number
  integro: boolean
}

/** Días reales desde el ingreso hasta el 14 de enero. 25, 35 o 54 días no se redondean al mes. */
export function calcularQuincena25PorIngreso(
  salarioMensual: number,
  ingresoIso: string,
  hoy = new Date(),
): IngresoQuincena25 | null {
  const ingreso = parseFechaCampo(ingresoIso)
  if (!ingreso) return null
  const base = calcularQuincena25(salarioMensual)
  const corte = corteQuincena25(hoy)
  const dias = Math.max(0, diasInclusivos(ingreso, corte))
  const integro = dias >= Q25_DIAS_ANIO
  const monto = !base.aplica || dias <= 0 ? 0 : integro ? base.monto : base.diario * dias
  return { corte, dias, monto, integro }
}

/**
 * Último día que entra en el aguinaldo: 11 de diciembre.
 * El 12 de diciembre abre el ciclo siguiente. Después del 11, el corte pasa al año que viene.
 */
export function corteAguinaldo(fecha = new Date()): FechaCivil {
  const hoy = fechaCivilSv(fecha)
  const yaCerro = hoy.mes === 12 && hoy.dia > 11
  return { anio: yaCerro ? hoy.anio + 1 : hoy.anio, mes: 12, dia: 11 }
}

/** Días del ciclo 12 de diciembre (año anterior) al 11 de diciembre, inclusive. */
export function diasCicloAguinaldo(corte: FechaCivil): 365 | 366 {
  const n = diasInclusivos({ anio: corte.anio - 1, mes: 12, dia: 12 }, corte)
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
}

/**
 * Días reales desde el ingreso hasta el 11 de diciembre.
 * Menos de un año: (quincena × días) / días del ciclo. Un año o más: 15, 19 o 21 días de salario.
 */
export function calcularAguinaldoPorIngreso(
  salarioMensual: number,
  ingresoIso: string,
  hoy = new Date(),
): IngresoAguinaldo | null {
  const ingreso = parseFechaCampo(ingresoIso)
  if (!ingreso) return null
  const corte = corteAguinaldo(hoy)
  const diasCiclo = diasCicloAguinaldo(corte)
  const dias = Math.max(0, diasInclusivos(ingreso, corte))
  const salario = Math.max(0, Number(salarioMensual) || 0)
  const diario = salario / 30
  const anos = anosCumplidos(ingreso, corte)
  let diasPrima: IngresoAguinaldo['diasPrima'] = 0
  let tramo: IngresoAguinaldo['tramo'] = 'proporcional'
  if (anos >= 10) {
    diasPrima = 21
    tramo = 'diezMas'
  } else if (anos >= 3) {
    diasPrima = 19
    tramo = 'tresADiez'
  } else if (anos >= 1 || dias >= diasCiclo) {
    diasPrima = 15
    tramo = 'unoATres'
  }
  const monto =
    dias <= 0 ? 0 : diasPrima > 0 ? diario * diasPrima : (diario * 15 * Math.min(dias, diasCiclo)) / diasCiclo
  return { corte, dias, diasCiclo, anos, monto, diasPrima, tramo }
}

export const ISR_TRAMOS = {
  t1Max: 472,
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
  vacaciones: {
    unAno: number
    dosAnos: number
    tresAnos: number
  }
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
 * Público: desde seis meses de servicio efectivo el pago es íntegro; de 1 a 5 meses solo
 * en la licencia prolongada que impide llegar a seis (4.9.c.1).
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
    const cell = porMeses(meses)
    publico.push({
      id: `publico-${meses}`,
      titulo: `${meses} mes${meses > 1 ? 'es' : ''}`,
      dias: cell.dias,
      monto: cell.monto,
      articulo: ART_Q25_PROPORCIONAL_PUBLICO,
    })
  }
  publico.push({
    id: 'publico-seis',
    titulo: '6 meses o más',
    dias: Q25_DIAS_ANIO,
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
  const isssT = pct(s, TASAS.isssTrabajador)
  const descT = afpT + isssT
  const renta = calcRenta(s - descT)
  const totalDesc = descT + renta.monto
  const recibir = s - totalDesc

  const afpE = pct(s, TASAS.afpEmpleador)
  const isssE = pct(s, TASAS.isssEmpleador)
  const totalE = afpE + isssE
  const afpComb = pct(s, TASAS.afpTrabajador + TASAS.afpEmpleador)
  const isssComb = pct(s, TASAS.isssTrabajador + TASAS.isssEmpleador)
  const totalComb = afpComb + isssComb
  const costoReal = s + totalE

  const diario = s / 30
  const hora = diario / 8
  const horaNoc = hora * 1.25
  const horaExtra = hora * 2
  const horaExtraNoc = horaExtra * 1.25

  const vac1 = diario * 15
  const vac2 = diario * 20
  const vac3 = diario * 21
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
    vacaciones: { unAno: vac1, dosAnos: vac2, tresAnos: vac3 },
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
  { id: 'vacaciones', title: 'Vacaciones', sub: 'Art. 177–181 Código de Trabajo' },
  { id: 'aguinaldo', title: 'Aguinaldo', sub: 'Art. 196–202 Código de Trabajo' },
  { id: 'quincena25', title: 'Quincena 25', sub: 'LEQ25 · Instructivo 01/2026' },
] as const

export type PanelId = (typeof PANEL_META)[number]['id']
