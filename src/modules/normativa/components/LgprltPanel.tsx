import { LGPRLT_FILTROS } from '../lib/parseCodigoTrabajo'
import { entradasIndice } from '../lib/catalogoNormativa'
import { loadLgprlt } from '../lib/lgprlt'
import { NormativaLector } from './NormativaLector'

export function LgprltPanel() {
  return (
    <NormativaLector
      cargar={(filtro) => loadLgprlt(filtro)}
      filtros={LGPRLT_FILTROS}
      indiceCorto={entradasIndice('lgprlt')}
      kicker="Ley General y reglamentos de prevención de riesgos"
      titulo="LGPRLT"
      disclaimer="Ley General de Prevención de Riesgos en los Lugares de Trabajo, Decreto 86 (gestión) y Decreto 89 (reglamento general). Consulta; no sustituye el Diario Oficial."
      buscarId="lgprlt-buscar"
      buscarLabel="Buscar en LGPRLT"
      placeholder="Artículo, palabra o frase…"
      ejemplos="Ej. comité, delegado, ruido, EPP"
    />
  )
}
