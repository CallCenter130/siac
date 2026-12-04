import type { FuenteFiltro } from '../lib/parseCodigoTrabajo'
import { entradasIndice } from '../lib/catalogoNormativa'
import { loadConstitucion } from '../lib/constitucion'
import { loadLcam } from '../lib/lcam'
import { ISSS_FILTROS, esFuenteIsss, loadIsss2019 } from '../lib/isss2019'
import { loadLeyYInstructivoQuincena25 } from '../lib/dl499'
import { loadInstructivo012026 } from '../lib/instructivo012026'
import { loadInsA032 } from '../lib/insA032'
import { loadLisp } from '../lib/lisp'
import { loadLof682 } from '../lib/lof682'
import { loadLpa } from '../lib/lpa'
import { loadDe11, loadDl209, loadDl669, loadDl761, loadLem286 } from '../lib/normasLabor'
import { NormativaLector } from './NormativaLector'

const INSTITUCIONAL_BASE = [
  { id: 'constitucion' as const, label: 'Constitución' },
  { id: 'lof682' as const, label: 'LOF D.L. 682' },
  { id: 'lpa' as const, label: 'LPA' },
  { id: 'lem286' as const, label: 'LEM 286' },
  { id: 'lcam' as const, label: 'LCAM' },
  { id: 'dl209' as const, label: 'D.L. 209' },
  { id: 'dl499' as const, label: 'LEQ25' },
  { id: 'inst012026' as const, label: 'Inst. 01/2026' },
  { id: 'insA032' as const, label: 'INS-A-032' },
  { id: 'lisp' as const, label: 'Ley Integral Pensiones' },
  { id: 'dl761' as const, label: 'D.L. 761' },
  { id: 'de11' as const, label: 'D.E. 11' },
  { id: 'dl669' as const, label: 'D.L. 669' },
]

/** Viñetas: marco general + índice ISSS (compilación multi-instrumento). */
const INSTITUCIONAL_FILTROS = [...INSTITUCIONAL_BASE, ...ISSS_FILTROS]

async function cargarInstitucional(filtro: FuenteFiltro) {
  if (esFuenteIsss(filtro)) {
    return loadIsss2019(filtro)
  }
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
    case 'dl499':
      return loadLeyYInstructivoQuincena25()
    case 'inst012026':
      return loadInstructivo012026()
    case 'insA032':
      return loadInsA032()
    case 'lisp':
      return loadLisp()
    case 'dl761':
      return loadDl761()
    case 'de11':
      return loadDe11()
    case 'dl669':
      return loadDl669()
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
      titulo="Constitución, LOF, ISSS, Ley Integral de Pensiones, LPA, migración, CAM municipal, Quincena Veinticinco, compensación adicional y tope ISSS"
      disclaimer="Constitución (D.L. 38), LOF sector Trabajo (D.L. 682), Ley y Reglamentos del ISSS v.2019, Instructivo ISSS INS-A-032 (salario máximo cotizable $1,000; Acuerdo CD #2015-0907JUL), Ley Integral del Sistema de Pensiones (D.L. 614, consolidado con D.L. 461/2025 y D.L. 672/2026), LPA (D.L. 856), LEM 286, LCAM (D.L. 1039), D.L. 209, Ley Especial Quincena Veinticinco (LEQ25), compensación adicional (D.L. 761), salarios mínimos (D.E. 11) y reforma del aguinaldo (D.L. 669). El Instructivo 01/2026 es complemento del Art. 7 de la LEQ25; si discrepa, prevalece la ley (Art. 8). Consulta; no sustituye el Diario Oficial."
      buscarId="institucional-buscar"
      buscarLabel="Buscar en marco institucional"
      placeholder="Artículo, palabra o frase…"
      ejemplos="Ej. art. 47, cotización, incapacidad, doméstico, D.L. 787"
    />
  )
}
