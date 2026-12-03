import test from 'node:test'
import assert from 'node:assert/strict'
import { getDefinicionPausaCc } from '../src/modules/callcenter/lib/pausasCc'
import {
  RUTA_SUPERVISION_AGENTES_CC,
  conteoCampanita,
  nombreAgenteSolicitudPausa,
  solicitudesPausaParaCampanita,
  textoEsperaSolicitudPausa,
} from '../src/modules/alertas/lib/solicitudesPausaCampanita.ts'

function mk(over = {}) {
  const def = getDefinicionPausaCc(over.tipo || 'DESCANSO')
  return {
    id: over.id || 'p1',
    fecha: '2026-12-03',
    agenteEmail: over.agenteEmail || 'ana.lopez@dominio.test',
    tipo: def.codigo,
    label: def.label,
    categoria: def.categoria,
    modoFormulario: def.modoFormulario,
    bloqueaFormulario: def.bloqueaFormulario,
    estadoAgenteActivo: def.estadoAgenteActivo,
    startedAt: over.startedAt || '2026-12-03T15:00:00.000Z',
    solicitadoEn: over.solicitadoEn || '2026-12-03T15:00:00.000Z',
    authEstado: over.authEstado || 'PENDIENTE',
    limiteMin: def.duracionMaxMin,
    maxPorDia: def.maxPorDia,
    ...over,
  }
}

test('La campanita solo lista pendientes para supervisor, jefe, admin o root', () => {
  const pend = mk({ id: 'a' })
  const rows = [pend]
  assert.equal(solicitudesPausaParaCampanita(rows, ['AGENTE_CC']).length, 0)
  assert.equal(solicitudesPausaParaCampanita(rows, []).length, 0)
  assert.equal(solicitudesPausaParaCampanita(rows, undefined).length, 0)
  for (const rol of ['SUPERVISOR_CC', 'JEFE_CC', 'ADMIN', 'ROOT']) {
    const out = solicitudesPausaParaCampanita(rows, [rol])
    assert.equal(out.length, 1, rol)
    assert.equal(out[0].id, 'a')
  }
})

test('El listado omite autorizadas, rechazadas, canceladas y vigentes; desaparece al resolverse', () => {
  const rows = [
    mk({ id: 'pend', authEstado: 'PENDIENTE' }),
    mk({ id: 'aut', authEstado: 'AUTORIZADA' }),
    mk({ id: 'rec', authEstado: 'RECHAZADA', endedAt: '2026-12-03T15:02:00.000Z' }),
    mk({ id: 'can', authEstado: 'CANCELADA', endedAt: '2026-12-03T15:02:00.000Z' }),
    mk({
      id: 'bano',
      tipo: 'BANO',
      authEstado: undefined,
      startedAt: '2026-12-03T14:00:00.000Z',
    }),
    mk({
      id: 'pend-cerrada',
      authEstado: 'PENDIENTE',
      endedAt: '2026-12-03T15:03:00.000Z',
    }),
  ]
  const roles = ['SUPERVISOR_CC']
  assert.deepEqual(
    solicitudesPausaParaCampanita(rows, roles).map((p) => p.id),
    ['pend']
  )
  const yaNo = rows.map((r) => (r.id === 'pend' ? { ...r, authEstado: 'AUTORIZADA' } : r))
  assert.deepEqual(solicitudesPausaParaCampanita(yaNo, roles), [])
})

test('Varias solicitudes se ordenan por antigüedad (la que más espera primero)', () => {
  const rows = [
    mk({ id: 'nueva', solicitadoEn: '2026-12-03T15:10:00.000Z' }),
    mk({ id: 'vieja', solicitadoEn: '2026-12-03T15:00:00.000Z' }),
    mk({ id: 'media', solicitadoEn: '2026-12-03T15:05:00.000Z' }),
  ]
  assert.deepEqual(
    solicitudesPausaParaCampanita(rows, ['JEFE_CC']).map((p) => p.id),
    ['vieja', 'media', 'nueva']
  )
})

test('El badge suma alertas no leídas y solicitudes pendientes (estas no se ocultan al marcar leídas)', () => {
  assert.equal(conteoCampanita(0, 0), 0)
  assert.equal(conteoCampanita(2, 0), 2)
  assert.equal(conteoCampanita(0, 3), 3)
  assert.equal(conteoCampanita(2, 3), 5)
  // "Marcar leídas" deja noVistas en 0, pero las solicitudes siguen en el badge.
  assert.equal(conteoCampanita(0, 3), 3)
  assert.equal(conteoCampanita(-1, 1.9), 1)
})

test('Nombre del agente, tiempo de espera y atajo a Supervisión → Agente activo', () => {
  const p = mk({ agenteEmail: 'ana.lopez@dominio.test' })
  assert.equal(nombreAgenteSolicitudPausa(p), 'ANA LOPEZ')
  const now = Date.parse('2026-12-03T15:03:42.000Z')
  assert.equal(textoEsperaSolicitudPausa(p.solicitadoEn, now), 'hace 03:42')
  assert.equal(textoEsperaSolicitudPausa('', now), '')
  assert.equal(RUTA_SUPERVISION_AGENTES_CC, '/supervision?area=call-center&tab=agentes')
})
