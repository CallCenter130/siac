import { CRECER_FILTROS } from '../lib/parseCodigoTrabajo'
import { entradasIndice } from '../lib/catalogoNormativa'
import { loadCrecerJuntos } from '../lib/crecerJuntos'
import { NormativaLector } from './NormativaLector'

export function CrecerJuntosPanel() {
  return (
    <NormativaLector
      cargar={(filtro) => loadCrecerJuntos(filtro)}
      filtros={CRECER_FILTROS}
      indiceCorto={entradasIndice('crecer')}
      kicker="Marco Crecer Juntos · Nacer con Cariño, lactancia y protección de la niñez"
      titulo="Crecer Juntos"
      disclaimer="Ley Nacer con Cariño, guía de salas de lactancia, Ley Amor Convertido en Alimento y Ley Crecer Juntos. Consulta; no sustituye el Diario Oficial."
      buscarId="crecer-buscar"
      buscarLabel="Buscar en Crecer Juntos"
      placeholder="Artículo, palabra o frase…"
      ejemplos="Ej. lactancia, parto respetado, sala de lactancia"
    />
  )
}
