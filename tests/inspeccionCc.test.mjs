import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import {
  esAsesoriaInspeccion,
  esMotivoInspeccionCc,
  filtrarMotivosInspeccionCc,
  filtrarMotivosJustificanInspeccionCc,
  modoDenuncianteInspeccion,
  partirMotivosInspeccion,
  tramiteSeleccionEsInspeccion,
  unirMotivosInspeccion,
} from '../src/modules/callcenter/lib/inspeccionCc.ts'
import { filtrarMotivosPorTramite } from '../src/modules/callcenter/lib/motivosCc.ts'
import { SEED_LISTAS_MOTIVOS_CC } from '../src/modules/mantenimiento/lib/seedListasMotivosCc.ts'

describe('inspeccionCc', () => {
  it('modoDenuncianteInspeccion según motivo de tipo', () => {
    assert.equal(modoDenuncianteInspeccion(['Denuncia anónima']), 'anonimo')
    assert.equal(modoDenuncianteInspeccion(['Solicitud de inspección especial']), 'identificado')
    assert.equal(
      modoDenuncianteInspeccion(['Denuncia anónima', 'Solicitud de inspección especial']),
      'anonimo'
    )
    assert.equal(modoDenuncianteInspeccion([]), 'indefinido')
  })

  it('esMotivoInspeccionCc reconoce los dos motivos SOL_INSPE', () => {
    assert.equal(esMotivoInspeccionCc('Denuncia anónima'), true)
    assert.equal(esMotivoInspeccionCc('Solicitud de inspección especial'), true)
    assert.equal(esMotivoInspeccionCc('Vacaciones'), false)
  })


  it('filtrarMotivosInspeccionCc deja solo dos filas', () => {
    const out = filtrarMotivosInspeccionCc(SEED_LISTAS_MOTIVOS_CC)
    assert.equal(out.length, 2)
  })

  it('filtrarMotivosJustificanInspeccionCc excluye los dos de tipo', () => {
    const out = filtrarMotivosJustificanInspeccionCc(SEED_LISTAS_MOTIVOS_CC)
    assert.ok(out.length > 10)
    assert.ok(out.every((m) => !esMotivoInspeccionCc(m.lista)))
    assert.ok(out.some((m) => /adeudo|despido|vacaciones/i.test(m.lista)))
  })

  it('partir/unir motivos conserva tipo y justificación', () => {
    const unidos = unirMotivosInspeccion(
      {
        motivos: ['Denuncia anónima'],
        motivosCod: ['MOT_145'],
      },
      {
        motivos: ['Adeudo de salarios', 'Despido injustificado'],
        motivosCod: ['MOT_X', 'MOT_Y'],
      }
    )
    assert.deepEqual(unidos.motivos, [
      'Denuncia anónima',
      'Adeudo de salarios',
      'Despido injustificado',
    ])
    assert.deepEqual(unidos.motivosJustifican, [
      'Adeudo de salarios',
      'Despido injustificado',
    ])
    const partidos = partirMotivosInspeccion(unidos.motivos, unidos.motivosCod)
    assert.deepEqual(partidos.tipo.motivos, ['Denuncia anónima'])
    assert.deepEqual(partidos.justifican.motivos, [
      'Adeudo de salarios',
      'Despido injustificado',
    ])
  })

  it('tramiteSeleccionEsInspeccion por código o nombre', () => {
    assert.equal(tramiteSeleccionEsInspeccion(['SOL_INSPE'], []), true)
    assert.equal(tramiteSeleccionEsInspeccion([], ['Solicitud de Inspección']), true)
    assert.equal(tramiteSeleccionEsInspeccion(['REN_VOL'], []), false)
  })

  it('esAsesoriaInspeccion cuando asesoría + SOL_INSPE', () => {
    assert.equal(
      esAsesoriaInspeccion('ASESORIA', ['SOL_INSPE'], ['Solicitud de Inspección']),
      true
    )
    assert.equal(esAsesoriaInspeccion('ASESORIA', ['REN_VOL'], ['Renuncia']), false)
  })

  it('tipo SOLICITUD DE INSPECCION sin trámite aún muestra solo 2 motivos de tipo', () => {
    const out = filtrarMotivosPorTramite(SEED_LISTAS_MOTIVOS_CC, [], {
      tipoServicio: 'SOLICITUD DE INSPECCION',
      tramites: [],
      tramitesCod: [],
    })
    assert.equal(out.length, 2)
  })
})
