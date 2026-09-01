/** Normativa — Código de Trabajo y Calculadora Laboral */
export { NormativaPage } from './pages/NormativaPage'
export { NormativaLinkPage } from './pages/NormativaLinkPage'
export { CalculadoraPage } from './pages/CalculadoraPage'
export { BuscadorPage } from './pages/BuscadorPage'
export { CalculadoraLaboralSection } from './components/CalculadoraLaboralSection'
export {
  calcularPrestaciones,
  calcRenta,
  fmtMoney,
  TASAS,
} from './lib/calculadoraLaboral'
export { calculadoraAbsoluteLink, calculadoraPath } from './lib/calculadoraLink'
export { buscadorAbsoluteLink, buscadorPath } from './lib/buscadorLink'
export { normativaAbsoluteLink, normativaPath } from './lib/normativaLink'
export type { PrestacionesResult, RentaResult } from './lib/calculadoraLaboral'
