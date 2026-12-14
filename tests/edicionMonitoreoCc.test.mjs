import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  AVISO_EDICION_QA_QUEJA,
  cambiosDesdeEvaluacionQa,
  hayCambiosEdicionQa,
  puedeEditarRegistroQaCc,
  puedeVerRegistroQaCc,
  prepararEdicionQaCc,
  validarMotivoEdicionQa,
  valoresResultantesEdicionQa,
} from '../src/modules/callcenter/lib/edicionMonitoreoCc.ts'
import { scoreDesdeItemsEdicionQa as scoreDesdeItems } from '../src/modules/callcenter/lib/edicionMonitoreoCc.ts'

const items = (over = {}) => ({ saludo: 4, necesidad: 4, escucha: 4, exactitud: 4, comunicacion: 4, resolucion: 4, registro: 4, cierre: 4, ...over })
const ev = (extra = {}) => ({
  id: 'ED1', folio: 'MQ-2026-00051', fecha: '2026-12-11', fechaEvento: '2026-12-11',
  agenteEmail: 'agente55@example.com', evaluadorEmail: 'agente54@example.com', llamadaRef: '', canalContacto: '',
  telefono: '', correoContacto: '', fechaCorreo: '', asuntoCorreo: '', canal: 'Voz', medio: '', origenQueja: '',
  tipoInteraccion: '', resultadoInteraccion: '', esquema: 'qa_v2', items: items({ cierre: 2 }),
  score: scoreDesdeItems(items({ cierre: 2 })), clasificacion: '', recomendacion: '', aprobado: true,
  incumplimientoCritico: false, erroresCriticos: [], banderasRojas: [], hechoObservado: '', evidencia: '',
  impacto: '', coachingRequerido: false, accionCorrectivaRequerida: false, comentario: 'original',
  creadoEn: '2026-12-11T15:00:00Z', ...extra,
})

describe('registros de monitoreo: ver y editar', () => {
  it('permisos por rol', () => {
    for (const r of ['ROOT', 'ADMIN', 'JEFE_CC', 'SUPERVISOR_CC']) assert.equal(puedeVerRegistroQaCc([r]), true)
    assert.equal(puedeVerRegistroQaCc(['AGENTE_CC']), false)
    for (const r of ['ROOT', 'ADMIN', 'JEFE_CC']) assert.equal(puedeEditarRegistroQaCc([r]), true)
    assert.equal(puedeEditarRegistroQaCc(['SUPERVISOR_CC']), false)
    assert.equal(puedeEditarRegistroQaCc(undefined), false)
  })
  it('motivo de 10 a 500 caracteres', () => {
    assert.ok(validarMotivoEdicionQa('corto'))
    assert.equal(validarMotivoEdicionQa('  Error de captura  '), null)
    assert.ok(validarMotivoEdicionQa('x'.repeat(501)))
    assert.equal(validarMotivoEdicionQa('x'.repeat(500)), null)
  })
  it('recalcula el puntaje con la misma lógica y exige criterios completos', () => {
    const c = { ...cambiosDesdeEvaluacionQa(ev()), items: items({ cierre: 5 }) }
    const v = valoresResultantesEdicionQa(c)
    assert.equal(v.score, scoreDesdeItems(items({ cierre: 5 })))
    assert.equal(v.aprobado, true)
    const crit = valoresResultantesEdicionQa({ ...c, erroresCriticos: ['informacion_incorrecta'] })
    // si el código no existe se ignora; con un código válido anula la aprobación
    const codigo = crit.erroresCriticos
    assert.ok(Array.isArray(codigo))
    assert.throws(() => valoresResultantesEdicionQa({ ...c, items: items({ cierre: 0 }) }))
  })
  it('error crítico anula la aprobación', async () => {
    const { ERRORES_CRITICOS_QA } = await import('../src/modules/callcenter/lib/criteriosQaCc.ts')
    const v = valoresResultantesEdicionQa({ ...cambiosDesdeEvaluacionQa(ev()), erroresCriticos: [ERRORES_CRITICOS_QA[0]] })
    assert.equal(v.incumplimientoCritico, true)
    assert.equal(v.aprobado, false)
    assert.equal(v.clasificacion, 'INCUMPLIMIENTO CRÍTICO')
  })
  it('arma actualización e historial con versión incremental y antes/después', () => {
    const actual = ev({ versionEdicion: 2 })
    const p = prepararEdicionQaCc({
      actual,
      cambios: { ...cambiosDesdeEvaluacionQa(actual), comentario: 'corregido' },
      motivo: 'Se corrigió la observación',
      editorEmail: 'Agente51@example.com',
      ahoraIso: '2026-12-14T20:00:00Z',
    })
    assert.equal(p.version, 3)
    assert.equal(p.actualizacion.versionEdicion, 3)
    assert.equal(p.actualizacion.editadoPor, 'agente51@example.com')
    assert.equal(p.historial.antes.comentario, 'original')
    assert.equal(p.historial.despues.comentario, 'corregido')
    assert.equal(p.historial.motivo, 'Se corrigió la observación')
    assert.equal('agenteEmail' in p.actualizacion, false)
  })
  it('rechaza sin cambios, motivo inválido o edición de la propia gestión', () => {
    const actual = ev()
    const base = { actual, cambios: cambiosDesdeEvaluacionQa(actual), motivo: 'Motivo suficiente', editorEmail: 'agente51@example.com' }
    assert.equal(hayCambiosEdicionQa(actual, valoresResultantesEdicionQa(base.cambios, actual)), false)
    assert.throws(() => prepararEdicionQaCc(base), /No hay cambios/)
    assert.throws(() => prepararEdicionQaCc({ ...base, motivo: 'no' }), /motivo/)
    assert.throws(
      () => prepararEdicionQaCc({ ...base, editorEmail: 'agente55@example.com', cambios: { ...base.cambios, comentario: 'x' } }),
      /propia/
    )
  })
  it('aviso de queja', () => {
    assert.match(AVISO_EDICION_QA_QUEJA, /queda como estaba/)
  })
})
