import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import {
  claveTelefonoLlamadaCc,
  emparejarLlamadasConGestionesCc,
  fmtDuracionLlamadaCc,
  fmtFechaHoraLlamadaCc,
  gestionEmparejableDesdeDocCc,
  prefillDesdeLlamadaCc,
} from '../src/modules/callcenter/lib/llamadasSinFormularioCc.ts'

const DIA = '2026-12-10'
const iso = (hhmm) => `${DIA}T${hhmm}:00.000Z`

function llamada(id, hhmm, extra = {}) {
  return {
    id,
    callId: '',
    telefono: '0000-0000',
    startedAt: iso(hhmm),
    endedAt: iso(hhmm.replace(/..$/, (m) => String(Number(m) + 5).padStart(2, '0'))),
    duracionSeg: 300,
    estadoLlamada: 'CONTESTADA',
    ...extra,
  }
}

function gestion(id, hhmm, extra = {}) {
  return {
    id,
    canal: 'LLAMADA ENTRANTE',
    telefono: '0000-0000',
    registradoEn: iso(hhmm),
    ...extra,
  }
}

const ids = (rows) => rows.map((r) => r.id)

describe('emparejarLlamadasConGestionesCc', () => {
  it('sin gestiones, todas las contestadas cerradas quedan pendientes (cronológico)', () => {
    const r = emparejarLlamadasConGestionesCc(
      [
        llamada('b', '15:00'),
        llamada('a', '14:00'),
        llamada('x', '14:30', { estadoLlamada: 'NO_CONTESTADA' }),
        llamada('y', '14:40', { endedAt: undefined }),
      ],
      []
    )
    assert.deepEqual(ids(r.sinFormulario), ['a', 'b'])
    assert.equal(r.conFormulario.length, 0)
  })

  it('vínculo explícito por callId de la planta', () => {
    const r = emparejarLlamadasConGestionesCc(
      [
        llamada('l1', '14:00', { callId: 'C-1', telefono: '0000-1111' }),
        llamada('l2', '14:30', { callId: 'C-2', telefono: '0000-2222' }),
      ],
      // El teléfono del formulario no coincide, pero el callId sí: cubre l2.
      [gestion('g1', '14:40', { callId: 'C-2', telefono: '0000-9999' })]
    )
    assert.deepEqual(ids(r.sinFormulario), ['l1'])
    assert.deepEqual(ids(r.conFormulario), ['l2'])
  })

  it('vínculo explícito por llamadaDiaId aunque no haya callId ni teléfono', () => {
    const r = emparejarLlamadasConGestionesCc(
      [llamada('l1', '14:00', { telefono: '' }), llamada('l2', '14:30', { telefono: '' })],
      [gestion('g1', '16:00', { telefono: undefined, llamadaDiaId: 'l1' })]
    )
    assert.deepEqual(ids(r.sinFormulario), ['l2'])
  })

  it('vínculo explícito por llamada.gestionId', () => {
    const r = emparejarLlamadasConGestionesCc(
      [
        llamada('l1', '14:00', { telefono: '0000-1111' }),
        llamada('l2', '14:30', { telefono: '0000-2222', gestionId: 'g1' }),
      ],
      [gestion('g1', '14:50', { telefono: '0000-1111' })]
    )
    // g1 queda gastada en l2 (vínculo explícito); l1 sigue pendiente.
    assert.deepEqual(ids(r.sinFormulario), ['l1'])
  })

  it('una gestión cubre una sola llamada aunque varias apunten a ella', () => {
    const r = emparejarLlamadasConGestionesCc(
      [
        llamada('l1', '14:00', { gestionId: 'g1' }),
        llamada('l2', '14:10', { gestionId: 'g1' }),
        llamada('l3', '14:20', { gestionId: 'g1' }),
      ],
      [gestion('g1', '14:40')]
    )
    assert.equal(r.conFormulario.length, 1)
    assert.equal(r.sinFormulario.length, 2)
  })

  it('respaldo por teléfono y hora: el formulario va con la llamada previa del mismo número', () => {
    const r = emparejarLlamadasConGestionesCc(
      [
        llamada('l1', '14:00', { telefono: '0000-1111' }),
        llamada('l2', '14:30', { telefono: '0000-2222' }),
        llamada('l3', '15:00', { telefono: '0000-1111' }),
      ],
      [gestion('g1', '15:20', { telefono: '0000-1111' })]
    )
    // La más cercana previa con ese número es l3.
    assert.deepEqual(ids(r.conFormulario), ['l3'])
    assert.deepEqual(ids(r.sinFormulario), ['l1', 'l2'])
  })

  it('respaldo por conteo: gestiones sin teléfono usable cubren las llamadas previas', () => {
    const r = emparejarLlamadasConGestionesCc(
      [llamada('l1', '14:00'), llamada('l2', '14:30'), llamada('l3', '15:00')],
      [gestion('g1', '14:20', { telefono: undefined }), gestion('g2', '15:30', { telefono: undefined })]
    )
    assert.equal(r.sinFormulario.length, 1)
  })

  it('el total pendiente coincide con contestadas − formularios cuando no hay vínculos', () => {
    const llamadas = Array.from({ length: 13 }, (_, i) =>
      llamada(`l${i}`, `${String(8 + i).padStart(2, '0')}:00`, {
        telefono: `0000-00${String(i).padStart(2, '0')}`,
      })
    )
    const gestiones = Array.from({ length: 12 }, (_, i) =>
      gestion(`g${i}`, `${String(8 + i).padStart(2, '0')}:30`, {
        telefono: `0000-00${String(i).padStart(2, '0')}`,
      })
    )
    const r = emparejarLlamadasConGestionesCc(llamadas, gestiones)
    assert.equal(r.sinFormulario.length, 1)
    assert.deepEqual(ids(r.sinFormulario), ['l12'])
  })

  it('las gestiones de correo no cubren llamadas', () => {
    const r = emparejarLlamadasConGestionesCc(
      [llamada('l1', '14:00')],
      [gestion('g1', '14:30', { canal: 'CORREOS' })]
    )
    assert.deepEqual(ids(r.sinFormulario), ['l1'])
  })

  it('más formularios que llamadas no da negativos ni falla', () => {
    const r = emparejarLlamadasConGestionesCc(
      [llamada('l1', '14:00')],
      [gestion('g1', '14:30'), gestion('g2', '14:40'), gestion('g3', '14:50')]
    )
    assert.equal(r.sinFormulario.length, 0)
  })

  it('una llamada recuperada cubierta por llamadaDiaId desaparece del pendiente', () => {
    const antes = emparejarLlamadasConGestionesCc([llamada('l1', '14:00')], [])
    assert.equal(antes.sinFormulario.length, 1)
    const despues = emparejarLlamadasConGestionesCc(
      [llamada('l1', '14:00')],
      [gestion('g1', '17:00', { telefono: '0000-5555', llamadaDiaId: 'l1' })]
    )
    assert.equal(despues.sinFormulario.length, 0)
  })
})

describe('helpers de llamadas sin formulario', () => {
  it('claveTelefonoLlamadaCc usa los últimos 8 dígitos', () => {
    assert.equal(claveTelefonoLlamadaCc('+503 0000-0000'), '00000000')
    assert.equal(claveTelefonoLlamadaCc('0000'), '')
    assert.equal(claveTelefonoLlamadaCc(undefined), '')
  })

  it('gestionEmparejableDesdeDocCc filtra por colaborador y origen', () => {
    const data = {
      origen: 'CALLCENTER',
      agenteEmail: 'Agente01@mtps.gob.sv',
      canal: 'LLAMADA ENTRANTE',
      callId: 'C-9',
      telefonoLlamada: '0000-0000',
      llamadaDiaId: 'l9',
      registradoEn: iso('10:00'),
    }
    assert.deepEqual(gestionEmparejableDesdeDocCc('g9', data, 'agente01@mtps.gob.sv'), {
      id: 'g9',
      canal: 'LLAMADA ENTRANTE',
      callId: 'C-9',
      telefono: '0000-0000',
      llamadaDiaId: 'l9',
      registradoEn: iso('10:00'),
    })
    assert.equal(gestionEmparejableDesdeDocCc('g9', data, 'agente02@mtps.gob.sv'), null)
    assert.equal(
      gestionEmparejableDesdeDocCc('g9', { ...data, origen: 'ATUS' }, 'agente01@mtps.gob.sv'),
      null
    )
  })

  it('prefillDesdeLlamadaCc conserva los datos de la llamada', () => {
    const p = prefillDesdeLlamadaCc(llamada('l1', '14:00', { callId: ' C-1 ', extension: '000' }))
    assert.equal(p.llamadaId, 'l1')
    assert.equal(p.callId, 'C-1')
    assert.equal(p.telefono, '0000-0000')
    assert.equal(p.duracionSeg, 300)
    assert.equal(p.extension, '000')
  })

  it('formatea fecha en hora de El Salvador y duración', () => {
    // 15:00 UTC = 09:00 en El Salvador (UTC-6).
    assert.equal(fmtFechaHoraLlamadaCc('2026-12-10T15:00:00.000Z'), '10/12/2026 09:00')
    assert.equal(fmtFechaHoraLlamadaCc('basura'), '—')
    assert.equal(fmtDuracionLlamadaCc(185), '3 min 05 s')
    assert.equal(fmtDuracionLlamadaCc(45), '45 s')
    assert.equal(fmtDuracionLlamadaCc(undefined), '—')
  })
})
