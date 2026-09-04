import seed from '../src/modules/conocimiento/data/catalogoMisionalJulio2025.json' with { type: 'json' }
import { SEED_LISTAS_TRAM_CC } from '../src/modules/mantenimiento/lib/seedListasTramCc.ts'
import { SEED_LISTAS_MOTIVOS_CC } from '../src/modules/mantenimiento/lib/seedListasMotivosCc.ts'
import { buildMatrizCc130 } from '../src/modules/mantenimiento/lib/matrizCc130.ts'
import { esTramiteCubiertoPorListTram } from '../src/modules/callcenter/lib/tramitesCatalogoCc.ts'
import { tramiteEsParaguasMotivos } from '../src/modules/callcenter/lib/catalogoOperativo130.ts'

import { patronesCubreKbDesdeListas } from '../src/modules/callcenter/lib/catalogoOperativo130.ts'

const listas = [...SEED_LISTAS_TRAM_CC, ...SEED_LISTAS_MOTIVOS_CC]
const org = listas.filter((l) => l.codLista === 'ORG_SOCIALES')
const ren = 'Cálculo de prestación por renuncia voluntaria (D.L. 592)'

console.log('patrones ORG only:', patronesCubreKbDesdeListas(org).map((r) => r.source))
console.log('REN test global:', esTramiteCubiertoPorListTram(ren, listas))
for (const t of listas.filter((x) => tramiteEsParaguasMotivos(listas, x.codLista))) {
  console.log('REN vs', t.codLista, esTramiteCubiertoPorListTram(ren, [t]))
}
const fichas = seed.servicios.map((s) => ({
  servicioId: s.key,
  codigo: '',
  nombre: s.nombre,
  nombreCorto: s.nombre,
  descripcion: '',
  descripcionCiudadano: '',
  direccionId: s.direccionId || '',
  unidadResponsableId: '',
  sedeCasaId: 'SS-CENTRAL',
  enlaceCentralNombre: '',
  enlaceCentralTelefono: '',
  enlaceCentralCelular: '',
  enlaceCentralCorreo: '',
  enlaceCentralExtension: '',
  publicoObjetivo: '',
  canales: ['TELEFONO'],
  tipoContactoCc: '',
  taxonomiaInspeccion: '',
  estado: 'VIGENTE',
  visibilidadDefault: 'INTERNO',
  servicioSttId: s.key,
  tramiteCod: String(s.tramiteCod || ''),
  calculadoraKey: '',
  keywords: [],
  version: 1,
  pendienteValidacion: false,
  notasInternas: '',
  createdAt: '',
  createdBy: '',
  updatedAt: '',
  updatedBy: '',
  requisitos: [],
  legal: [],
  tiempoRespuesta: '',
  plazoLegal: '',
  documentos: [],
  procesoTexto: '',
  sistemas: [],
  faq: [],
  escalamiento: [],
}))

const kb = { fichas, publicadosCc: new Set(fichas.map((f) => f.servicioId)) }
const filas = buildMatrizCc130(listas, kb, { origen: 'kb' })

const wrong = filas.filter(
  (f) =>
    f.visibleCampoMotivo &&
    f.padreCod === 'ORG_SOCIALES' &&
    !/sindical|organizaciones|personalidad|contratos colectivos|juntas|estatutos|libros sindicales|certificaciones|constituir org/i.test(
      f.nombre
    )
)
const wrongPadre = filas.filter(
  (f) =>
    f.padreCod &&
    f.padreCod !== 'REN_VOL' &&
    f.padreCod !== 'RNCAM' &&
    f.padreCod !== 'SOL_INSPE' &&
    /renuncia|592|593|594|rncam|inspeccion|denuncia anonima/i.test(f.nombre)
)

console.log('Wrong ORG_SOCIALES motivo:', wrong.length)
wrong.forEach((f) => console.log('  ORG wrong:', f.nombre, '|', f.tramiteCodKb || '—'))
console.log('Wrong padre (renuncia/rncam/inspe bajo otro):', wrongPadre.length)
wrongPadre.forEach((f) => console.log('  padre', f.padreCod, ':', f.nombre))

const dup = filas.filter((f) => /Cálculo de prestación por renuncia voluntaria \(D\.L\. 592\)/.test(f.nombre))
console.log('Filas renuncia 592:', dup.length)
dup.forEach((f) =>
  console.log(' ', f.origen, f.codCategoria, f.codLista, 'padre', f.padreCod, 'motivo', f.visibleCampoMotivo)
)

if (renFicha) {
  const row = filas.find((f) => f.codLista === renFicha.servicioId)
  console.log('Renuncia 592 padreCod:', row?.padreCod, 'motivo:', row?.visibleCampoMotivo, 'tramite:', row?.visibleCampoTramite)
}

const motivoOnly = filas.filter((f) => f.visibleCampoMotivo && !f.visibleCampoTramite)
console.log('Campo Tramite:', tramiteOnly.length, 'Campo Motivo:', motivoOnly.length)
