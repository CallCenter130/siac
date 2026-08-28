/** Normativa — Código de Trabajo y Calculadora Laboral */
export { NormativaPage } from './pages/NormativaPage'
export { CalculadoraPage } from './pages/CalculadoraPage'
export { CalculadoraLaboralSection } from './components/CalculadoraLaboralSection'
export {
  calcularPrestaciones,
  calcRenta,
  fmtMoney,
  TASAS,
} from './lib/calculadoraLaboral'
export { calculadoraAbsoluteLink, calculadoraPath } from './lib/calculadoraLink'
export type { PrestacionesResult, RentaResult } from './lib/calculadoraLaboral'
