import seed from '../src/modules/conocimiento/data/catalogoMisionalJulio2025.json' with { type: 'json' }
import { SEED_LISTAS_TRAM_CC } from '../src/modules/mantenimiento/lib/seedListasTramCc.ts'
import { SEED_LISTAS_MOTIVOS_CC } from '../src/modules/mantenimiento/lib/seedListasMotivosCc.ts'
import {
  resolverPadreKbFicha,
  esNombreCubiertoPorTramParaguas,
  metaOperativoTram,
} from '../src/modules/callcenter/lib/catalogoOperativo130.ts'
import { esTramiteCubiertoPorListTram } from '../src/modules/callcenter/lib/tramitesCatalogoCc.ts'
import { motivosDeTramite } from '../src/modules/callcenter/lib/catalogoOperativo130.ts'

const listas = [...SEED_LISTAS_TRAM_CC, ...SEED_LISTAS_MOTIVOS_CC]
const org = listas.find((l) => l.codLista === 'ORG_SOCIALES')

const fichas = seed.servicios.map((s) => ({
  servicioId: s.key || `SRV-${s.num}`,
  nombre: s.nombre,
  tramiteCod: String(s.tramiteCod || ''),
  estado: 'VIGENTE',
}))

let orgPatron = 0
let orgResolver = 0
const orgNombres = []

for (const f of fichas) {
  if (esTramiteCubiertoPorListTram(f.nombre, [org])) orgPatron++
  if (resolverPadreKbFicha(listas, f) === 'ORG_SOCIALES') {
    orgResolver++
    orgNombres.push(f.nombre)
  }
}

const listMotiv = motivosDeTramite(listas, 'ORG_SOCIALES').length

console.log('LIST_MOTIV ORG_SOCIALES:', listMotiv)
console.log('KB match patron ORG (old count):', orgPatron)
console.log('KB padre ORG (resolver):', orgResolver)
console.log('Total hijos old way:', listMotiv + orgPatron)
console.log('Total hijos new way:', listMotiv + orgResolver)
console.log('--- ORG resolver ---')
orgNombres.forEach((n) => console.log(' ', n))

// Simulate bloated Firestore patterns (user pasted many service keywords)
const bloatedPat =
  'personalidad juridica|constituir organizaciones|juntas directivas|contratos colectivos|renuncia sindical|descuento sindical|estatutos|libros sindicales|certificaciones de diligencias|Asesoría laboral|Acreditación de|Ampliación del|Autorización de|Cálculo de|Inscripción de|Aprobación de|Certificación de|Gestión de|Notificación de|Permiso de|Recepción de|Registro de|Mediación|Orientación|Atención a|Pagos diferidos|Preaviso|Hoja de|Procedimiento|Recursos|Seguimiento|Denuncia|Asesoría RNCAM|Capacitación RNCAM'
const orgRowInflado = {
  ...org,
  descripcion: `#OP130#${JSON.stringify({ paraguasMotivos: true, cubreKb: true, patronesKb: [bloatedPat] })}`,
}
const listasInfladas = listas.map((l) => (l.codLista === 'ORG_SOCIALES' ? orgRowInflado : l))

let infladoPatron = 0
let infladoResolver = 0
for (const f of fichas) {
  if (esTramiteCubiertoPorListTram(f.nombre, [orgRowInflado])) infladoPatron++
  if (resolverPadreKbFicha(listasInfladas, f) === 'ORG_SOCIALES') infladoResolver++
}
console.log('KB bloated patron match:', infladoPatron)
console.log('KB bloated resolver:', infladoResolver)
