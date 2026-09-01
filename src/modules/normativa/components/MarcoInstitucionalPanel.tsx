import type { FuenteFiltro } from '../lib/parseCodigoTrabajo'
import { entradasIndice } from '../lib/catalogoNormativa'
import { loadConstitucion } from '../lib/constitucion'
import { loadLcam } from '../lib/lcam'
import { loadLof682 } from '../lib/lof682'
import { loadLpa } from '../lib/lpa'
import { loadDl209, loadLem286 } from '../lib/normasLabor'
import { NormativaLector } from './NormativaLector'

const INSTITUCIONAL_FILTROS = [
  { id: 'constitucion' as const, label: 'Constitución' },
  { id: 'lof682' as const, label: 'LOF D.L. 682' },
  { id: 'lpa' as const, label: 'LPA' },
  { id: 'lem286' as const, label: 'LEM 286' },
  { id: 'lcam' as const, label: 'LCAM' },
  { id: 'dl209' as const, label: 'D.L. 209' },
]

async function cargarInstitucional(filtro: FuenteFiltro) {
  switch (filtro) {
    case 'lof682':
      return loadLof682()
    case 'lpa':
      return loadLpa()
    case 'lem286':
      return loadLem286()
    case 'lcam':
      return loadLcam()
    case 'dl209':
      return loadDl209()
    case 'constitucion':
    case 'todos':
    default:
      return loadConstitucion()
  }
}

export function MarcoInstitucionalPanel() {
  return (
    <NormativaLector
      cargar={cargarInstitucional}
      filtros={INSTITUCIONAL_FILTROS}
      indiceCorto={entradasIndice('institucional')}
      kicker="Marco institucional"
      titulo="Constitución, LOF, LPA, migración y CAM municipal"
      disclaimer="Constitución (D.L. 38), LOF sector Trabajo (D.L. 682), LPA (D.L. 856), LEM 286, LCAM (D.L. 1039) y D.L. 209. Consulta; no sustituye el Diario Oficial."
      buscarId="institucional-buscar"
      buscarLabel="Buscar en marco institucional"
      placeholder="Artículo, palabra o frase…"
      ejemplos="Ej. art. 47, art. 71, art. 119, RNCAM, permiso de trabajo"
    />
  )
}
