import { NormativaPage } from './NormativaPage'
import { NormativaStandalonePage } from './NormativaStandalonePage'

/** Ruta dedicada `/normativa` (estilo `/calculadora` / `/tv`): correo autorizado, sin menú SIAC. */
export function NormativaLinkPage() {
  return (
    <NormativaStandalonePage kicker="Normativa · acceso autorizado">
      <NormativaPage />
    </NormativaStandalonePage>
  )
}
