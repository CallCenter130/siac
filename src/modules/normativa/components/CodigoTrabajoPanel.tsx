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
      disclaimer="Texto consolidado. Los Arts. 197, 200 y 202 del aguinaldo quedaron reformados por el D.L. 669, del 24 de septiembre de 2026. Consulta; no sustituye el Diario Oficial."
      buscarId="codigo-buscar"
      buscarLabel="Buscar en el Código"
      placeholder="Artículo, palabra o frase…"
      ejemplos="Ej. 177, vacaciones, aguinaldo, despido"
    />
  )
}
