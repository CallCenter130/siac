import { entradasIndice } from '../lib/catalogoNormativa'
import { RENUNCIA_FILTROS, loadRenuncias } from '../lib/normasLabor'
import { NormativaLector } from './NormativaLector'

export function RenunciasPanel() {
  return (
    <NormativaLector
      cargar={(filtro) => loadRenuncias(filtro === 'todos' ? 'todos' : filtro)}
      filtros={RENUNCIA_FILTROS}
      indiceCorto={entradasIndice('renuncias')}
      kicker="Prestación económica por renuncia"
      titulo="Renuncias"
      disclaimer="D.L. 592 (privado), 593 (público) y 594 (municipal). Consulta; no sustituye el Diario Oficial."
      buscarId="renuncias-buscar"
      buscarLabel="Buscar en renuncias"
      placeholder="Artículo, palabra o frase…"
      ejemplos="Ej. art. 2, art. 30-A, preaviso, prestación"
    />
  )
}
