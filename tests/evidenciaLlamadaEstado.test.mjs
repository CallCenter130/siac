import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  clasificarEstadoPlanta,
  debeRegistrarEvidencia,
  duracionEnEstado,
  esReenvioDeLaMismaLlamada,
  estadoAgenteDesdePayload,
  idEvidenciaEstable,
  resolverEstadoAlEntrar,
  idEvidenciaLlamada,
  marcaTiempoElSalvador,
  textoAvisoLlamada,
} from '../src/modules/callcenter/lib/evidenciaLlamadaEstado.ts'

describe('evidencia de llamada fuera de turno', () => {
  it('reconoce pausa (con tipo) y calificando en el texto de la planta', () => {
    assert.deepEqual(clasificarEstadoPlanta('Pausa activa'), {
      estado: 'pausa',
      tipoPausa: null,
    })
    assert.deepEqual(clasificarEstadoPlanta('Pausa alimenticia'), {
      estado: 'pausa',
      tipoPausa: 'PAUSA_ALIMENTICIA',
    })
    assert.deepEqual(clasificarEstadoPlanta('Calificando'), {
      estado: 'calificando',
      tipoPausa: null,
    })
    assert.equal(clasificarEstadoPlanta('Disponible'), null)
    assert.equal(clasificarEstadoPlanta(''), null)
  })

  it('no registra un reenvío del mismo ANI y sí una llamada nueva en calificación', () => {
    const prev = { enCurso: true, telefono: '7012-3456', callId: '' }
    assert.equal(
      esReenvioDeLaMismaLlamada(prev, { telefono: '70123456', callId: '99' }),
      true
    )
    assert.equal(
      debeRegistrarEvidencia({
        wrapDesdeMs: 1_000,
        mismaLlamada: true,
        estadoPlanta: 'pausa',
      }),
      null
    )
    assert.deepEqual(
      debeRegistrarEvidencia({
        wrapDesdeMs: 5_000,
        mismaLlamada: false,
      }),
      { estado: 'calificando', tipoPausa: null, desdeMs: 5_000 }
    )
    assert.equal(
      debeRegistrarEvidencia({ wrapDesdeMs: null, mismaLlamada: false }),
      null
    )
    assert.deepEqual(
      debeRegistrarEvidencia({
        estadoPlanta: 'en pausa',
        wrapDesdeMs: null,
        mismaLlamada: false,
      }),
      { estado: 'pausa', tipoPausa: null, desdeMs: null }
    )
  })

  it('usa el mismo id si el código llega después del teléfono', () => {
    const primero = idEvidenciaLlamada('uidA', '', '70123456')
    const estable = idEvidenciaEstable(
      { id: primero, telefono: '70123456', at: 1_000 },
      { uid: 'uidA', telefono: '70123456', callId: 'ABC', at: 4_000 }
    )
    assert.equal(estable, primero)
    assert.notEqual(idEvidenciaLlamada('uidA', 'ABC', '70123456'), primero)
  })

  it('marca la hora de El Salvador con -06:00 y arma el aviso', () => {
    assert.equal(
      marcaTiempoElSalvador(Date.parse('2026-10-21T15:00:00.000Z')),
      '2026-10-21T09:00:00-06:00'
    )
    assert.equal(duracionEnEstado(null, 10_000), 'sin marca de inicio')
    assert.equal(duracionEnEstado(1_000, 1_000 + 4 * 60_000 + 12_000), '4 min 12 s')
    const texto = textoAvisoLlamada({
      nombre: 'Joaquín Serpas',
      email: 'joaquin.serpas@mtps.gob.sv',
      estado: 'calificando',
      tipoPausa: null,
      desde: '2026-10-21T09:00:00-06:00',
      duracion: '4 min 12 s',
      telefono: '70123456',
      callId: '99',
      extension: '3801',
      cola: '',
      ts: '2026-10-21T09:04:12-06:00',
      ruta: '/callcenter',
    })
    assert.match(texto, /⚠️ Llamada entrante en pausa\/calificando/)
    assert.match(texto, /Calificando/)
    assert.match(texto, /70123456/)
    assert.match(texto, /-06:00/)
    assert.match(texto, /no expuesta por la planta/)
  })

  it('usa la pausa recordada y la marca de inicio que manda el bridge', () => {
    const recordada = {
      estadoAgente: 'Pausa activa',
      tipoPausa: 'PAUSA_ALIMENTICIA',
      desdeMs: 8_000,
    }
    assert.deepEqual(resolverEstadoAlEntrar({}, recordada), {
      estadoAgente: 'Pausa activa',
      tipoPausa: 'PAUSA_ALIMENTICIA',
      pausaDesdeMs: 8_000,
    })
    assert.deepEqual(
      resolverEstadoAlEntrar({ estadoAgente: 'Disponible' }, recordada),
      { estadoAgente: 'Disponible', tipoPausa: '', pausaDesdeMs: null }
    )
    assert.deepEqual(
      resolverEstadoAlEntrar({ estadoAgente: 'En llamada' }, recordada),
      { estadoAgente: 'En llamada', tipoPausa: '', pausaDesdeMs: null }
    )
    assert.deepEqual(
      resolverEstadoAlEntrar({ estadoAgente: 'Pausa activa', estadoDesdeMs: 9_000 }, recordada),
      { estadoAgente: 'Pausa activa', tipoPausa: 'PAUSA_ALIMENTICIA', pausaDesdeMs: 9_000 }
    )
    assert.deepEqual(
      debeRegistrarEvidencia({
        estadoPlanta: 'Pausa activa',
        tipoPausaPlanta: 'Alimenticia',
        pausaDesdeMs: 9_000,
        wrapDesdeMs: null,
        mismaLlamada: false,
      }),
      { estado: 'pausa', tipoPausa: 'PAUSA_ALIMENTICIA', desdeMs: 9_000 }
    )
    assert.deepEqual(
      debeRegistrarEvidencia({
        tipoPausaPlanta: 'Pausa médica',
        pausaDesdeMs: 4_000,
        wrapDesdeMs: null,
        mismaLlamada: false,
      }),
      { estado: 'pausa', tipoPausa: 'PAUSA_MEDICA', desdeMs: 4_000 }
    )
    assert.equal(
      debeRegistrarEvidencia({
        estadoPlanta: 'Disponible',
        tipoPausaPlanta: 'Alimenticia',
        pausaDesdeMs: 9_000,
        wrapDesdeMs: null,
        mismaLlamada: false,
      }),
      null
    )
  })

  it('lee estado y cola solo si el mensaje los trae', () => {
    assert.equal(estadoAgenteDesdePayload({ estadoAgente: ' Pausa activa ' }), 'Pausa activa')
    assert.equal(estadoAgenteDesdePayload({ telefono: '70123456' }), '')
  })
})