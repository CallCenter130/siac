import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import {
  listTramPuedeMoverseAMotivo,
  nextCodMotivoDesdeListas,
  padreSugeridoParaListTram,
  planearMoverListTramAMotivo,
  MoverListTramAMotivoValidationError,
} from '../src/modules/mantenimiento/lib/moverListTramAMotivoCc.ts'
import { SEED_LISTAS_TRAM_CC } from '../src/modules/mantenimiento/lib/seedListasTramCc.ts'
import { SEED_LISTAS_MOTIVOS_CC } from '../src/modules/mantenimiento/lib/seedListasMotivosCc.ts'

const listas = [...SEED_LISTAS_TRAM_CC, ...SEED_LISTAS_MOTIVOS_CC]

function tram(cod) {
  return listas.find((l) => l.codCategoria === 'LIST_TRAM' && l.codLista === cod)
}

describe('moverListTramAMotivoCc', () => {
  it('padreSugeridoParaListTram: RNCAM para hijos obsoletos', () => {
    assert.equal(padreSugeridoParaListTram('A_RNCAM'), 'RNCAM')
    assert.equal(padreSugeridoParaListTram('ORI_LABORAL'), undefined)
  })

  it('nextCodMotivoDesdeListas incrementa MOT_NNN', () => {
    const cod = nextCodMotivoDesdeListas(listas)
    assert.match(cod, /^MOT_\d{3}$/)
    const n = parseInt(cod.slice(4), 10)
    assert.ok(n >= 1)
  })

  it('listTramPuedeMoverseAMotivo: rechaza paraguas y acepta suelto', () => {
    assert.equal(listTramPuedeMoverseAMotivo(tram('REN_VOL'), listas), false)
    const ori = tram('ORI_LABORAL')
    assert.ok(ori)
    assert.equal(listTramPuedeMoverseAMotivo({ ...ori, activo: true }, listas), true)
  })

  it('planearMoverListTramAMotivo crea MOT y desactiva origen', () => {
    const origen = { ...tram('ORI_LABORAL'), activo: true }
    const plan = planearMoverListTramAMotivo({
      origen,
      padreCod: 'REN_VOL',
      listas,
      servicioIdKb: 'kb-ori',
    })
    assert.equal(plan.padreCod, 'REN_VOL')
    assert.equal(plan.motivoNuevo.codCategoria, 'LIST_MOTIV')
    assert.equal(plan.motivoNuevo.valorExtra, 'REN_VOL')
    assert.equal(plan.motivoNuevo.lista, origen.lista)
    assert.match(plan.motivoNuevo.descripcion || '', /#OP130#/)
    assert.match(plan.motivoNuevo.descripcion || '', /REN_VOL/)
    assert.equal(plan.origenDesactivar.activo, false)
  })

  it('rechaza origen paraguas', () => {
    assert.throws(
      () =>
        planearMoverListTramAMotivo({
          origen: { ...tram('REN_VOL'), activo: true },
          padreCod: 'RNCAM',
          listas,
        }),
      (e) => e instanceof MoverListTramAMotivoValidationError && e.code === 'origen_es_paraguas'
    )
  })

  it('rechaza padre que no es paraguas', () => {
    assert.throws(
      () =>
        planearMoverListTramAMotivo({
          origen: { ...tram('ORI_LABORAL'), activo: true },
          padreCod: 'ORI_LABORAL',
          listas,
        }),
      (e) => e instanceof MoverListTramAMotivoValidationError && e.code === 'padre_no_paraguas'
    )
  })

  it('rechaza LIST_MOTIV como origen', () => {
    const mot = listas.find((l) => l.codCategoria === 'LIST_MOTIV')
    assert.ok(mot)
    assert.throws(
      () =>
        planearMoverListTramAMotivo({
          origen: mot,
          padreCod: 'REN_VOL',
          listas,
        }),
      (e) => e instanceof MoverListTramAMotivoValidationError && e.code === 'no_es_list_tram'
    )
  })
})
