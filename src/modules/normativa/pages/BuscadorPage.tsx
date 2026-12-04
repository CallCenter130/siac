import { BuscadorNormativaPanel } from '@/modules/normativa/components/BuscadorNormativaPanel'
import { VolverNormativa } from '@/modules/normativa/components/VolverNormativa'
import { NormativaStandalonePage } from './NormativaStandalonePage'

/** Ruta dedicada `/buscador` (estilo `/calculadora` / `/tv`): correo autorizado, sin menú SIAC. */
export function BuscadorPage() {
  return (
    <NormativaStandalonePage kicker="Buscador normativa · acceso autorizado">
      <div className="flex min-h-0 flex-1 flex-col gap-2">
        <VolverNormativa crumbs={['Buscador']} />
        <div data-normativa-scroll className="min-h-0 flex-1 overflow-y-auto">
          <BuscadorNormativaPanel syncUrl />
        </div>
      </div>
    </NormativaStandalonePage>
  )
}
