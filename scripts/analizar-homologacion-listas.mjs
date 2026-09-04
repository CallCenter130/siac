import seed from '../src/modules/conocimiento/data/catalogoMisionalJulio2025.json' with { type: 'json' }
import { SEED_LISTAS_TRAM_CC } from '../src/modules/mantenimiento/lib/seedListasTramCc.ts'
import { SEED_LISTAS_MOTIVOS_CC } from '../src/modules/mantenimiento/lib/seedListasMotivosCc.ts'
import { LEGACY_OPERATIVO_TRAM } from '../src/modules/callcenter/lib/catalogoOperativo130.ts'
import { esTramiteCubiertoPorListTram } from '../src/modules/callcenter/lib/tramitesCatalogoCc.ts'

function fold(s) {
  return String(s || '')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

const tramActivos = SEED_LISTAS_TRAM_CC.filter((t) => t.activo !== false)
const tramByCod = new Map(SEED_LISTAS_TRAM_CC.map((t) => [t.codLista, t]))
const tramByNombre = new Map(tramActivos.map((t) => [fold(t.lista), t]))
const paraguas = new Set(Object.keys(LEGACY_OPERATIVO_TRAM))

const servicios = seed.servicios || []
const dupNombre = []
const padreParaguas = { REN_VOL: [], ORG_SOCIALES: [], RNCAM: [], SOL_INSPE: [] }
const campoTramiteKb = []
const campoMotivoKb = []

for (const s of servicios) {
  const nombre = s.nombre
  const tc = String(s.tramiteCod || '').trim().toUpperCase()
  const fn = fold(nombre)

  const hit = tramByNombre.get(fn)
  if (hit) {
    dupNombre.push({ kb: nombre, listTram: hit.codLista, key: s.key })
  }

  let padre = ''
  if (tc && paraguas.has(tc)) padre = tc
  else if (esTramiteCubiertoPorListTram(nombre, tramActivos)) {
    if (/renuncia|preaviso|592|593|594|402/.test(fn)) padre = 'REN_VOL'
    else if (/rncam|lcam|carrera administrativa/.test(fn)) padre = 'RNCAM'
    else if (/denuncia anonima|inspeccion especial|solicitud de inspeccion/.test(fn)) padre = 'SOL_INSPE'
    else if (/sindical|organizaciones sociales|personalidad juridica|contratos? colectivos|estatutos|libros sindicales/.test(fn))
      padre = 'ORG_SOCIALES'
  }

  if (padre) {
    padreParaguas[padre].push(nombre)
    campoMotivoKb.push({ nombre, padre, tramiteCod: tc || '—' })
  } else if (tc && tramByCod.has(tc) && !paraguas.has(tc)) {
    campoTramiteKb.push({ nombre, tramiteCod: tc, tipo: 'KB enlazado a puente LIST_TRAM' })
  } else {
    campoTramiteKb.push({ nombre, tramiteCod: tc || '—', tipo: 'KB → Campo Trámite' })
  }
}

const motivosPorPadre = {}
for (const m of SEED_LISTAS_MOTIVOS_CC) {
  const extras = String(m.valorExtra || '')
    .split(/[,\s]+/)
    .map((x) => x.trim())
    .filter(Boolean)
  for (const p of extras) {
    if (!paraguas.has(p)) continue
    if (!motivosPorPadre[p]) motivosPorPadre[p] = []
    motivosPorPadre[p].push(m.lista)
  }
}

const clasificacionCompleta = servicios.map((s) => {
  const nombre = s.nombre
  const tc = String(s.tramiteCod || '').trim().toUpperCase()
  const fn = fold(nombre)
  const hit = tramByNombre.get(fn)
  let padre = ''
  if (tc && paraguas.has(tc)) padre = tc
  else if (esTramiteCubiertoPorListTram(nombre, tramActivos)) {
    if (/renuncia|preaviso|592|593|594|402/.test(fn)) padre = 'REN_VOL'
    else if (/rncam|lcam|carrera administrativa/.test(fn)) padre = 'RNCAM'
    else if (/denuncia anonima|inspeccion especial|solicitud de inspeccion/.test(fn)) padre = 'SOL_INSPE'
    else if (/sindical|organizaciones sociales|personalidad juridica|contratos? colectivos|estatutos|libros sindicales/.test(fn))
      padre = 'ORG_SOCIALES'
  }
  const campo = padre ? 'Campo Motivo' : 'Campo Trámite'
  return { nombre, key: s.key, tramiteCod: tc || '—', campo, padre: padre || '—', dupListTram: hit?.codLista || null }
})

console.log(JSON.stringify({
  resumen: {
    serviciosKb: servicios.length,
    listTramActivos: tramActivos.length,
    listMotivSeed: SEED_LISTAS_MOTIVOS_CC.length,
    duplicadosNombreKbListTram: dupNombre.length,
    kbCampoTramite: campoTramiteKb.length,
    kbCampoMotivo: campoMotivoKb.length,
  },
  clasificacionCompleta,
  padresListTram: tramActivos.map((t) => ({
    cod: t.codLista,
    nombre: t.lista,
    rol: paraguas.has(t.codLista) ? 'PARAGUAS (Campo Trámite)' : 'PUENTE (Campo Trámite)',
    dir: t.direccionVinculada || '',
  })),
  hijosParaguasKb: Object.fromEntries(
    Object.entries(padreParaguas).map(([k, v]) => [k, [...new Set(v)].length])
  ),
  listTramDesactivar: [
    { cod: 'A_RNCAM', razon: 'Hijo RNCAM → Campo Motivo bajo RNCAM' },
    { cod: 'C_RNCAM', razon: 'Hijo RNCAM → Campo Motivo bajo RNCAM' },
    { cod: 'R_RNCAM', razon: 'Hijo RNCAM → Campo Motivo bajo RNCAM' },
    ...dupNombre.map((d) => ({
      cod: d.listTram,
      razon: `Duplicado KB: ${d.kb}`,
    })),
  ].slice(0, 40),
  ejemplosCampoMotivo: campoMotivoKb.slice(0, 15),
  ejemplosCampoTramite: campoTramiteKb.filter((x) => !campoMotivoKb.find((m) => m.nombre === x.nombre)).slice(0, 15),
  motivosListMotivPorParaguas: motivosPorPadre,
}, null, 2))
