/**
 * Motor Calculadora Laboral MTPS (El Salvador).
 * Port de desktop.html / recalcular() — informativo, no dictamen legal.
 */

export const TASAS = {
  afpTrabajador: 7.25,
  afpEmpleador: 8.75,
  isssTrabajador: 3,
  isssEmpleador: 7.5,
  /** Tope Quincena 25 (D.499) */
  quincena25Tope: 1500,
  quincena25Pct: 50,
} as const

export const ISR_TRAMOS = {
  t1Max: 472,
  t2Max: 895.24,
  t3Max: 2038.1,
  t2Base: 17.67,
  t3Base: 60,
  t4Base: 288.57,
} as const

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
  /**
   * (salario quincenal × días laborados) / días del año.
   * Cada mes cuenta 30 días. El año es 365, o 366 si es bisiesto.
   */
  aguinaldoProporcional: {
    meses: number
    diasLaborados: number
    monto365: number
    montoBisiesto: number
  }[]
  quincena25: {
    aplica: boolean
    monto: number
  }
  diaAsueto: number
  diaDescanso: number
}

/** Miles con coma, decimales con punto a 2 dígitos: $1,500.00 */
export function fmtMoney(v: number): string {
  if (!Number.isFinite(v)) return '$0.00'
  return `$${v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

function pct(base: number, p: number): number {
  return (base * p) / 100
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

  const q25Aplica = s > 0 && s <= TASAS.quincena25Tope
  const q25 = q25Aplica ? s * (TASAS.quincena25Pct / 100) : 0

  const quincena = q(s)
  const diasMes = 30
  const aguinaldoProporcional = Array.from({ length: 12 }, (_, i) => {
    const meses = i + 1
    const diasLaborados = meses * diasMes
    return {
      meses,
      diasLaborados,
      monto365: (quincena * diasLaborados) / 365,
      montoBisiesto: (quincena * diasLaborados) / 366,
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
    aguinaldoProporcional,
    quincena25: { aplica: q25Aplica, monto: q25 },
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
  { id: 'quincena25', title: 'Quincena 25', sub: 'Decreto No. 499 — 14 enero 2026' },
] as const

export type PanelId = (typeof PANEL_META)[number]['id']
