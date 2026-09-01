import { entradasIndice } from '../lib/catalogoNormativa'
import { loadLsc } from '../lib/normasLabor'
import { NormativaLector } from './NormativaLector'

const LSC_FILTROS = [{ id: 'lsc' as const, label: 'LSC' }]

export function ServicioCivilPanel() {
  return (
    <NormativaLector
      cargar={() => loadLsc()}
      filtros={LSC_FILTROS}
      indiceCorto={entradasIndice('lsc')}
      kicker="Sector público"
      titulo="Servicio Civil"
      disclaimer="Ley de Servicio Civil (D.L. 507, compendio CNJ 2025). Consulta; no sustituye el Diario Oficial."
      buscarId="lsc-buscar"
      buscarLabel="Buscar en LSC"
      placeholder="Artículo, palabra o frase…"
      ejemplos="Ej. art. 30-A, sindicación, carrera administrativa"
    />
  )
}
