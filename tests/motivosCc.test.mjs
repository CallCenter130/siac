import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import {
  CC_CAT_MOTIVO,
  filtrarMotivosPorTramite,
  recortarMotivosSeleccionados,
  seleccionEsAmpliaMotivo,
  tramiteEsAmplioMotivo,
  tipoServicioEsAmplioMotivo,
} from '../src/modules/callcenter/lib/motivosCc.ts'
import { SEED_LISTAS_MOTIVOS_CC } from '../src/modules/mantenimiento/lib/seedListasMotivosCc.ts'

function tram(cod, lista, dir) {
  return {
    codCategoria: 'LIST_TRAM',
    categoria: 'TRAMITE',
    codLista: cod,
    lista,
    direccionVinculada: dir,
    orden: 1,
    activo: true,
  }
}

describe('motivosCc', () => {
  it('la semilla LIST_MOTIV no duplica nombres y tiene Dirección', () => {
    const names = SEED_LISTAS_MOTIVOS_CC.map((m) => m.lista.trim().toUpperCase())
    assert.equal(new Set(names).size, names.length)
    assert.ok(SEED_LISTAS_MOTIVOS_CC.length >= 140)
    assert.ok(SEED_LISTAS_MOTIVOS_CC.every((m) => m.codCategoria === CC_CAT_MOTIVO))
    assert.ok(SEED_LISTAS_MOTIVOS_CC.every((m) => String(m.direccionVinculada || '').length > 0))
  })

  it('denuncia, inspección u orientación laboral son lista amplia', () => {
    assert.equal(tipoServicioEsAmplioMotivo('SOLICITUD DE INSPECCION'), true)
    assert.equal(tipoServicioEsAmplioMotivo('ASESORIA'), false)
    assert.equal(tramiteEsAmplioMotivo('AUDI_INSPE', 'Audiencia de inspección'), true)
    assert.equal(tramiteEsAmplioMotivo('ORI_LABORAL', 'Orientación laboral'), true)
    assert.equal(tramiteEsAmplioMotivo('REG_INTERNO', 'Reglamento interno'), false)
    assert.equal(tramiteEsAmplioMotivo('SOL_INSPE', 'Solicitud de Inspección'), false)
    assert.equal(tramiteEsAmplioMotivo('REN_VOL', 'Renuncia Voluntaria'), false)
    assert.equal(
      seleccionEsAmpliaMotivo({
        tipoServicio: 'ASESORIA',
        tramites: ['Denuncia laboral'],
        tramitesCod: ['DEN_LAB'],
      }),
      true
    )
  })

  it('sin trámite muestra todos; reglamento interno recorta a DGT', () => {
    const tramites = [
      tram('REG_INTERNO', 'Reglamento interno de trabajo', 'DGT'),
      tram('AUDI_INSPE', 'Audiencia de inspección', 'DGIT'),
    ]
    const todos = filtrarMotivosPorTramite(SEED_LISTAS_MOTIVOS_CC, tramites, {
      tipoServicio: 'ASESORIA',
      tramites: [],
      tramitesCod: [],
    })
    assert.equal(todos.length, SEED_LISTAS_MOTIVOS_CC.length)

    const dgt = filtrarMotivosPorTramite(SEED_LISTAS_MOTIVOS_CC, tramites, {
      tipoServicio: 'ASESORIA',
      tramites: ['Reglamento interno de trabajo'],
      tramitesCod: ['REG_INTERNO'],
    })
    assert.ok(dgt.length > 0)
    assert.ok(dgt.length < SEED_LISTAS_MOTIVOS_CC.length)
    assert.ok(dgt.every((m) => m.direccionVinculada === 'DGT'))
    assert.ok(dgt.some((m) => /contrato individual/i.test(m.lista)))
    assert.ok(!dgt.some((m) => /vacaciones/i.test(m.lista)))
  })

  it('inspección u orientación muestran todos aunque el trámite tenga Dirección', () => {
    const tramites = [tram('AUDI_INSPE', 'Audiencia de inspección', 'DGIT')]
    const insp = filtrarMotivosPorTramite(SEED_LISTAS_MOTIVOS_CC, tramites, {
      tipoServicio: 'SOLICITUD DE INSPECCION',
      tramites: ['Audiencia de inspección'],
      tramitesCod: ['AUDI_INSPE'],
    })
    assert.equal(insp.length, SEED_LISTAS_MOTIVOS_CC.length)

    const ori = filtrarMotivosPorTramite(SEED_LISTAS_MOTIVOS_CC, tramites, {
      tipoServicio: 'ASESORIA',
      tramites: ['Orientación laboral'],
      tramitesCod: ['ORI_LABORAL'],
    })
    assert.equal(ori.length, SEED_LISTAS_MOTIVOS_CC.length)
  })

  it('REN_VOL recorta motivos por decreto y enlaza pagos diferidos', () => {
    const tramites = [
      tram('REN_VOL', 'Renuncia voluntaria (D.L. 592, 593 y 594)', ''),
    ]
    const visibles = filtrarMotivosPorTramite(SEED_LISTAS_MOTIVOS_CC, tramites, {
      tipoServicio: 'ASESORIA',
      tramites: ['Renuncia voluntaria (D.L. 592, 593 y 594)'],
      tramitesCod: ['REN_VOL'],
    })
    assert.ok(visibles.some((m) => /592.*privado/i.test(m.lista)))
    assert.ok(visibles.some((m) => /593.*públicos|593.*publicos/i.test(m.lista)))
    assert.ok(visibles.some((m) => /594.*municipales/i.test(m.lista)))
    assert.ok(visibles.some((m) => /preaviso de renuncia/i.test(m.lista)))
    assert.ok(visibles.some((m) => /pago por cuotas/i.test(m.lista)))
    assert.ok(visibles.some((m) => /cálculo de prestación.*592/i.test(m.lista)))
    assert.ok(visibles.some((m) => /hoja de renuncia.*593/i.test(m.lista)))
    assert.ok(visibles.some((m) => /notificación de renuncia/i.test(m.lista)))
    assert.ok(visibles.some((m) => /asesoria renuncia voluntaria d\.l\. 594/i.test(m.lista)))
    assert.ok(visibles.some((m) => /renuncia \(art\.?\s*54/i.test(m.lista)))
    assert.equal(visibles.length, 15)
    assert.match(visibles[0].lista, /renuncia \(art\.?\s*54/i)
  })

  it('RNCAM recorta motivos a los tres servicios del catálogo', () => {
    const tramites = [
      tram('RNCAM', 'Registro de la carrera administrativa municipal', 'RNCAM'),
    ]
    const rncam = filtrarMotivosPorTramite(SEED_LISTAS_MOTIVOS_CC, tramites, {
      tipoServicio: 'ASESORIA',
      tramites: ['Registro de la carrera administrativa municipal'],
      tramitesCod: ['RNCAM'],
    })
    assert.equal(rncam.length, 3)
    assert.ok(rncam.every((m) => m.direccionVinculada === 'RNCAM'))
    assert.ok(rncam.some((m) => /asesor/i.test(m.lista)))
    assert.ok(rncam.some((m) => /capacit/i.test(m.lista)))
    assert.ok(rncam.some((m) => /^registro rncam/i.test(m.lista)))
  })

  it('ORG_SOCIALES recorta motivos del Departamento de Organizaciones Sociales', () => {
    const tramites = [
      tram(
        'ORG_SOCIALES',
        'Organizaciones sociales (sindicatos, federaciones y confederaciones)',
        ''
      ),
    ]
    const visibles = filtrarMotivosPorTramite(SEED_LISTAS_MOTIVOS_CC, tramites, {
      tipoServicio: 'ASESORIA',
      tramites: ['Organizaciones sociales (sindicatos, federaciones y confederaciones)'],
      tramitesCod: ['ORG_SOCIALES'],
    })
    assert.equal(visibles.length, 7)
    assert.ok(visibles.every((m) => m.valorExtra === 'ORG_SOCIALES'))
    assert.ok(visibles.some((m) => /personalidad jur/i.test(m.lista)))
    assert.ok(visibles.some((m) => /junta directiva/i.test(m.lista)))
    assert.ok(!visibles.some((m) => /vacaciones/i.test(m.lista)))
  })

  it('SOL_INSPE recorta a Denuncia anónima y Solicitud de inspección especial', () => {
    const tramites = [tram('SOL_INSPE', 'Solicitud de Inspección', '')]
    const visibles = filtrarMotivosPorTramite(SEED_LISTAS_MOTIVOS_CC, tramites, {
      tipoServicio: 'ASESORIA',
      tramites: ['Solicitud de Inspección'],
      tramitesCod: ['SOL_INSPE'],
    })
    assert.equal(visibles.length, 2)
    assert.ok(visibles.every((m) => m.valorExtra === 'SOL_INSPE'))
    assert.ok(visibles.some((m) => /denuncia an/i.test(m.lista)))
    assert.ok(visibles.some((m) => /especial/i.test(m.lista)))
  })

  it('al cambiar a un trámite estrecho se quitan motivos de otra Dirección', () => {
    const visiblesDgt = SEED_LISTAS_MOTIVOS_CC.filter((m) => m.direccionVinculada === 'DGT')
    const recorte = recortarMotivosSeleccionados(
      ['Vacaciones', 'Contrato individual de trabajo'],
      ['MOT_999', visiblesDgt[0]?.codLista || ''],
      visiblesDgt
    )
    assert.ok(!recorte.motivos.some((n) => /vacaciones/i.test(n)))
    assert.ok(recorte.motivos.some((n) => /contrato individual/i.test(n)))
  })
})
