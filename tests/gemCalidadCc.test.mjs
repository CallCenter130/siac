import test from 'node:test'
import assert from 'node:assert/strict'
import {
  GEM_CALIDAD_URL_DEFAULT,
  normalizarGemCalidadUrl,
  construirTextoGemCalidadCc,
  tipoTramiteGemCc,
  ESTADO_USO_GEM_INICIAL,
  registrarAperturaGemCc,
  trazabilidadGemAlGuardarCc,
  leerTrazabilidadGemCc,
  etiquetaUsoGemCc,
} from '../src/modules/callcenter/lib/gemCalidadCc.ts'

test('texto del Gem: formato exacto y sin datos personales', () => {
  const t = construirTextoGemCalidadCc({
    comentarioUsuario: 'Consulta sobre vacaciones',
    comentarioAgente: 'Se explicó el cálculo',
    tipoServicio: 'ASESORIA',
    tramites: [],
    motivos: [],
  })
  assert.equal(
    t,
    'COMENTARIO DE USUARIO: "Consulta sobre vacaciones"\nCOMENTARIO DE AGENTE: "Se explicó el cálculo"\nTIPO DE TRAMITE : "ASESORIA"'
  )
  const conListas = construirTextoGemCalidadCc({
    comentarioUsuario: 'Pide inspección',
    comentarioAgente: 'Se registró',
    tipoServicio: 'SOLICITUD DE INSPECCION',
    tramites: ['Inspección', ''],
    motivos: ['Salarios', 'Horas extra'],
  })
  assert.equal(
    conListas,
    'COMENTARIO DE USUARIO: "Pide inspección"\nCOMENTARIO DE AGENTE: "Se registró"\nTIPO DE TRAMITE : "SOLICITUD"\nTRAMITES: Inspección\nMOTIVOS DE CONSULTA: Salarios; Horas extra'
  )
  assert.equal(tipoTramiteGemCc('BUZON DE QUEJAS'), 'QUEJA')
  // Campos personales ajenos no forman parte de la entrada; el texto solo trae las líneas previstas.
  const lineas = conListas.split('\n').map((l) => l.split(':')[0])
  assert.deepEqual(lineas, ['COMENTARIO DE USUARIO', 'COMENTARIO DE AGENTE', 'TIPO DE TRAMITE ', 'TRAMITES', 'MOTIVOS DE CONSULTA'])
  assert.doesNotMatch(conListas, /DUI|tel[eé]fono|@|nombre/i)
})

test('enlace del Gem: solo https de gemini.google.com', () => {
  assert.equal(normalizarGemCalidadUrl(''), GEM_CALIDAD_URL_DEFAULT)
  assert.equal(normalizarGemCalidadUrl('http://gemini.google.com/x'), GEM_CALIDAD_URL_DEFAULT)
  assert.equal(normalizarGemCalidadUrl('https://otro.example/x'), GEM_CALIDAD_URL_DEFAULT)
  assert.equal(normalizarGemCalidadUrl(GEM_CALIDAD_URL_DEFAULT), GEM_CALIDAD_URL_DEFAULT)
})

test('trazabilidad: sin Gem, con Gem sin cambios y con edición posterior', () => {
  assert.deepEqual(trazabilidadGemAlGuardarCc(ESTADO_USO_GEM_INICIAL, { comentarioUsuario: 'a', comentarioAgente: 'b' }), {
    usoGemCalidad: false,
    usoGemCalidadVeces: 0,
    editoTrasGem: false,
  })
  let e = registrarAperturaGemCc(ESTADO_USO_GEM_INICIAL, { comentarioUsuario: 'a', comentarioAgente: 'b' }, new Date('2026-12-17T16:00:00Z'))
  e = registrarAperturaGemCc(e, { comentarioUsuario: 'a2', comentarioAgente: 'b' }, new Date('2026-12-17T16:05:00Z'))
  assert.equal(e.veces, 2)
  const sin = trazabilidadGemAlGuardarCc(e, { comentarioUsuario: 'a2 ', comentarioAgente: 'b' })
  assert.deepEqual(sin, { usoGemCalidad: true, usoGemCalidadAt: '2026-12-17T16:05:00.000Z', usoGemCalidadVeces: 2, editoTrasGem: false })
  assert.equal(trazabilidadGemAlGuardarCc(e, { comentarioUsuario: 'a3', comentarioAgente: 'b' }).editoTrasGem, true)
  assert.equal(trazabilidadGemAlGuardarCc(e, { comentarioUsuario: 'a2', comentarioAgente: 'b2' }).editoTrasGem, true)
})

test('etiqueta: no acusa gestiones anteriores y distingue los casos', () => {
  assert.deepEqual(leerTrazabilidadGemCc({}), {})
  assert.equal(etiquetaUsoGemCc(leerTrazabilidadGemCc({})), null)
  assert.equal(etiquetaUsoGemCc({ usoGemCalidad: false }).texto, 'No consultó Gem')
  const ed = etiquetaUsoGemCc({ usoGemCalidad: true, editoTrasGem: true, usoGemCalidadAt: '2026-12-17T16:05:00.000Z', usoGemCalidadVeces: 2 })
  assert.equal(ed.texto, 'Consultó Gem · editó después')
  assert.match(ed.detalle, /10:05/)
  assert.match(ed.detalle, /2 veces/)
  assert.equal(etiquetaUsoGemCc({ usoGemCalidad: true, editoTrasGem: false }).texto, 'Consultó Gem · sin cambios')
})
