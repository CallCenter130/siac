import { loadCodigoTrabajo } from '../lib/codigoTrabajo'
import { entradasIndice } from '../lib/catalogoNormativa'
import { NormativaLector } from './NormativaLector'

export function CodigoTrabajoPanel() {
  return (
    <NormativaLector
      cargar={() => loadCodigoTrabajo()}
      indiceCorto={entradasIndice('codigo')}
      kicker="Decreto N° 15 · Asamblea Legislativa"
      titulo="Código de Trabajo"
      disclaimer="Texto oficial consolidado 2025. Herramienta de consulta; no sustituye el Diario Oficial."
      buscarId="codigo-buscar"
      buscarLabel="Buscar en el Código"
      placeholder="Artículo, palabra o frase…"
      ejemplos="Ej. 177, vacaciones, aguinaldo, despido"
    />
  )
}
