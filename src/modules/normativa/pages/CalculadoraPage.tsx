import { CalculadoraLaboralSection } from '@/modules/normativa/components/CalculadoraLaboralSection'
import { NormativaStandalonePage } from './NormativaStandalonePage'

/** Ruta dedicada `/calculadora` (estilo `/tv`): correo autorizado, sin menú SIAC. */
export function CalculadoraPage() {
  return (
    <NormativaStandalonePage kicker="Calculadora Laboral · acceso autorizado">
      <CalculadoraLaboralSection />
    </NormativaStandalonePage>
  )
}
