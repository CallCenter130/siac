import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { cargarPermitidos, revisarTexto, revisarVersionados } from '../scripts/checks/anti-datos-personales.mjs'

const permitidos = cargarPermitidos()

describe('escáner anti-datos', () => {
  it('acepta el DUI ficticio y dominios de ejemplo', () => {
    const texto = 'DUI 00000000-0 agente1@dominio.test cita@example.com'
    assert.deepEqual(revisarTexto(texto, 'fijo.txt', permitidos), [])
  })

  it('rechaza otro DUI sin devolver el valor', () => {
    const dui = ['12345678', '9'].join('-')
    const hallazgos = revisarTexto(`referencia ${dui}`, 'fijo.txt', permitidos)
    assert.equal(hallazgos.length, 1)
    assert.equal(hallazgos[0].ruta, 'fijo.txt')
    assert.equal(hallazgos[0].linea, 1)
    assert.equal(hallazgos[0].tipo, 'dui')
    assert.equal(JSON.stringify(hallazgos).includes(dui), false)
  })

  it('rechaza un correo fuera de la lista blanca sin devolver el valor', () => {
    const correo = ['alguien', 'gmail.com'].join('@')
    const hallazgos = revisarTexto(`aviso ${correo}`, 'fijo.txt', permitidos)
    assert.equal(hallazgos.length, 1)
    assert.equal(hallazgos[0].tipo, 'correo')
    assert.equal(JSON.stringify(hallazgos).includes(correo), false)
  })

  it('acepta un buzón de la lista blanca', () => {
    assert.deepEqual(
      revisarTexto('buzón callcenter@mtps.gob.sv', 'fijo.txt', permitidos),
      [],
    )
  })

  it('rechaza un subdominio que no es example.com ni dominio.test', () => {
    const correo = 'agente1@' + 'sub.example.com'
    const hallazgos = revisarTexto(correo, 'fijo.txt', permitidos)
    assert.equal(hallazgos.length, 1)
    assert.equal(hallazgos[0].tipo, 'correo')
  })

  it('en el árbol versionado una línea de licencia también cuenta', () => {
    const correo = ['autor', 'gmail.com'].join('@')
    const texto = ` * @author Ejemplo <${correo}>`
    assert.equal(revisarTexto(texto, 'fijo.txt', permitidos).length, 1)
    assert.deepEqual(
      revisarTexto(texto, 'dist/x.js', permitidos, { ignorarLicencia: true }),
      [],
    )
  })

  it('el árbol versionado no tiene hallazgos', () => {
    const hallazgos = revisarVersionados()
    assert.deepEqual(
      hallazgos.map((h) => `${h.ruta}:${h.linea} ${h.tipo}`),
      [],
    )
  })
})
