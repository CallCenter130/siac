import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import {
  detectarDuplicadosListTramCc,
  foldNombreLista,
  LIST_TRAM_HIJOS_PARAGUAS_OBSOLETOS,
} from '../src/modules/mantenimiento/lib/homologacionListTramCc.ts'
import { SEED_LISTAS_TRAM_CC } from '../src/modules/mantenimiento/lib/seedListasTramCc.ts'

describe('homologacionListTramCc', () => {
  it('foldNombreLista ignora acentos y mayúsculas', () => {
    assert.equal(foldNombreLista('Orientación laboral'), foldNombreLista('ORIENTACIÓN LABORAL'))
  })

  it('detecta ORI_LABORAL duplicado de KB', () => {
    const kb = [
      {
        servicioId: 'kb-ori',
        nombre: 'Orientación laboral',
        estado: 'VIGENTE',
      },
    ]
    const dup = detectarDuplicadosListTramCc(SEED_LISTAS_TRAM_CC, kb)
    const ori = dup.find((d) => d.lista.codLista === 'ORI_LABORAL')
    assert.ok(ori)
    assert.equal(ori.tipo, 'duplicado_kb')
    assert.equal(ori.kbServicioId, 'kb-ori')
    assert.match(ori.accionDesactivar, /Desactivar LIST_TRAM ORI_LABORAL/)
    assert.match(ori.accionConservar, /Conservar Conocimiento kb-ori/)
  })

  it('no marca paraguas como duplicados', () => {
    const kb = [{ servicioId: 'kb-rv', nombre: 'Renuncia Voluntaria', estado: 'VIGENTE' }]
    const dup = detectarDuplicadosListTramCc(SEED_LISTAS_TRAM_CC, kb)
    assert.ok(!dup.some((d) => d.lista.codLista === 'REN_VOL'))
  })

  it('detecta hijos RNCAM obsoletos si están activos', () => {
    const listas = SEED_LISTAS_TRAM_CC.map((r) =>
      LIST_TRAM_HIJOS_PARAGUAS_OBSOLETOS.includes(r.codLista) ? { ...r, activo: true } : r
    )
    const kb = [
      { servicioId: 'kb-a', nombre: 'Asesoría RNCAM', estado: 'VIGENTE' },
      { servicioId: 'kb-c', nombre: 'Capacitación RNCAM', estado: 'VIGENTE' },
      { servicioId: 'kb-r', nombre: 'Registro RNCAM', estado: 'VIGENTE' },
    ]
    const dup = detectarDuplicadosListTramCc(listas, kb)
    assert.equal(dup.filter((d) => d.tipo === 'hijo_paraguas_obsoleto').length, 3)
  })

  it('ignora LIST_TRAM ya inactivos', () => {
    const dup = detectarDuplicadosListTramCc(SEED_LISTAS_TRAM_CC, [])
    assert.ok(!dup.some((d) => d.lista.codLista === 'A_RNCAM'))
  })
})
