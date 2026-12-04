import { CalculadoraLaboralSection } from '@/modules/normativa/components/CalculadoraLaboralSection'
import { VolverNormativa } from '@/modules/normativa/components/VolverNormativa'
import { NormativaStandalonePage } from './NormativaStandalonePage'

/** Ruta dedicada `/calculadora` (estilo `/tv`): correo autorizado, sin menú SIAC. */
export function CalculadoraPage() {
  return (
    <NormativaStandalonePage kicker="Calculadora Laboral · acceso autorizado">
      <div className="flex min-h-0 flex-1 flex-col gap-2">
        <VolverNormativa crumbs={['Calculadora Laboral']} />
        <div data-normativa-scroll className="min-h-0 flex-1 overflow-y-auto">
          <CalculadoraLaboralSection />
        </div>
      </div>
    </NormativaStandalonePage>
  )
}
