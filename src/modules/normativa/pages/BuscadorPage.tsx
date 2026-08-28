import { BuscadorNormativaPanel } from '@/modules/normativa/components/BuscadorNormativaPanel'
import { NormativaStandalonePage } from './NormativaStandalonePage'

/** Ruta dedicada `/buscador` (estilo `/calculadora` / `/tv`): correo autorizado, sin menú SIAC. */
export function BuscadorPage() {
  return (
    <NormativaStandalonePage kicker="Buscador normativa · acceso autorizado">
      <BuscadorNormativaPanel />
    </NormativaStandalonePage>
  )
}
