import assert from 'node:assert/strict'
import test from 'node:test'
import {
  SECCIONES_NORMATIVA,
  esFuenteNormativa,
  esSeccionNormativa,
  etiquetaFuenteRuta,
  etiquetaSeccion,
  normativaMenuPath,
  normativaSeccionPath,
  parseNormativaSearch,
} from '../src/modules/normativa/lib/normativaNav.ts'

test('el menú de Normativa es /normativa sin query', () => {
  assert.equal(normativaMenuPath(), '/normativa')
})

test('las secciones conocidas se reconocen y las demás no', () => {
  for (const item of SECCIONES_NORMATIVA) {
    assert.equal(esSeccionNormativa(item.id), true)
  }
  assert.equal(esSeccionNormativa('institucional'), true)
  assert.equal(esSeccionNormativa(null), false)
  assert.equal(esSeccionNormativa('no-existe'), false)
})

test('parseNormativaSearch lee seccion y fuente; ignora valores inválidos', () => {
  assert.deepEqual(parseNormativaSearch(''), { seccion: null, fuente: null })
  assert.deepEqual(parseNormativaSearch('?seccion=institucional'), {
    seccion: 'institucional',
    fuente: null,
  })
  assert.deepEqual(parseNormativaSearch('seccion=institucional&fuente=insA032'), {
    seccion: 'institucional',
    fuente: 'insA032',
  })
  assert.deepEqual(parseNormativaSearch('?seccion=no-existe&fuente=todos'), {
    seccion: null,
    fuente: null,
  })
  assert.deepEqual(parseNormativaSearch('?seccion=buscador&fuente=inventado'), {
    seccion: 'buscador',
    fuente: null,
  })
})

test('normativaSeccionPath arma un deep link y omite fuente=todos', () => {
  assert.equal(normativaSeccionPath('institucional'), '/normativa?seccion=institucional')
  assert.equal(
    normativaSeccionPath('institucional', 'insA032'),
    '/normativa?seccion=institucional&fuente=insA032',
  )
  assert.equal(normativaSeccionPath('codigo', 'todos'), '/normativa?seccion=codigo')
  const parsed = parseNormativaSearch(normativaSeccionPath('institucional', 'isssReg787'))
  assert.deepEqual(parsed, { seccion: 'institucional', fuente: 'isssReg787' })
})

test('etiquetas de ruta para la miga de pan', () => {
  assert.equal(etiquetaSeccion('institucional'), 'Marco institucional')
  assert.match(etiquetaFuenteRuta('insA032'), /INS-A-032/)
  assert.equal(etiquetaFuenteRuta(null), '')
  assert.equal(esFuenteNormativa('insA032'), true)
  assert.equal(esFuenteNormativa('todos'), true)
  assert.equal(esFuenteNormativa('nope'), false)
})
