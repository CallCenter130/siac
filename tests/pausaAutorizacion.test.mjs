import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  CATALOGO_PAUSAS_CC,
  ROLES_AUTORIZA_PAUSA_CC,
  esPausaEfectivaCc,
  esPausaPendienteCc,
  etiquetaAutorizacionPausaCc,
  getDefinicionPausaCc,
  pausaPendienteCc,
  pausaVigenteCc,
  puedeAutorizarPausaCc,
  puedeIniciarPausaCc,
  requiereAutorizacionPausaCc,
  resumirPausasCc,
} from '../src/modules/callcenter/lib/pausasCc'

function mk(over) {
  const def = getDefinicionPausaCc(over.tipo || 'DESCANSO')
  return {
    id: 'p1',
    fecha: '2026-12-03',
    agenteEmail: 'ana@dominio.test',
    tipo: def.codigo,
    label: def.label,
    categoria: def.categoria,
    modoFormulario: def.modoFormulario,
    bloqueaFormulario: def.bloqueaFormulario,
    estadoAgenteActivo: def.estadoAgenteActivo,
    startedAt: '2026-12-03T15:00:00.000Z',
    limiteMin: def.duracionMaxMin,
    maxPorDia: def.maxPorDia,
    ...over,
  }
}

test('Solo Descanso requiere autorización (configurable por catálogo)', () => {
  const lista = CATALOGO_PAUSAS_CC.filter((d) => d.requiereAutorizacion).map((d) => d.codigo)
  assert.deepEqual(lista, ['DESCANSO'])
  assert.equal(requiereAutorizacionPausaCc('DESCANSO'), true)
  assert.equal(requiereAutorizacionPausaCc('BANO'), false)
  assert.equal(requiereAutorizacionPausaCc('NO_EXISTE'), false)
})

test('firestore.rules y .e2 exigen autorización para los mismos tipos del catálogo', () => {
  const tipos = CATALOGO_PAUSAS_CC.filter((d) => d.requiereAutorizacion).map((d) => d.codigo)
  for (const f of ['firestore.rules', 'firestore.rules.e2']) {
    const txt = readFileSync(new URL(`../${f}`, import.meta.url), 'utf8')
    // Sin configPausas/CC rige la lista de fábrica de `tiposAuthPausa` (rama «:» del ternario).
    const m = txt.match(/function tiposAuthPausa\(area\) \{[\s\S]*?:\s*\[([^\]]*)\];/)
    assert.ok(m, `${f}: falta tiposAuthPausa`)
    assert.ok(txt.includes("!(d.get('pausaTipo', '') in tiposAuthPausa('CC'))"), `${f}: pausaAuthCreateOk`)
    const enRules = [...m[1].matchAll(/'([A-Z_]+)'/g)].map((x) => x[1])
    assert.deepEqual(enRules, tipos, f)
    assert.ok(txt.includes('pausaAuthAgenteOk()') && txt.includes('pausaAuthSupervisorOk()'), f)
  }
})

test('Los roles que autorizan coinciden con quienes cierran pausas del equipo en las reglas', () => {
  const txt = readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8')
  const m = txt.match(/function supervisorPausaCc\(\) \{[\s\S]*?hasAny\(\[([^\]]*)\]/)
  assert.ok(m)
  const enRules = [...m[1].matchAll(/'([A-Z_]+)'/g)].map((x) => x[1])
  assert.deepEqual(enRules, [...ROLES_AUTORIZA_PAUSA_CC])
  assert.equal(puedeAutorizarPausaCc(['AGENTE_CC']), false)
  assert.equal(puedeAutorizarPausaCc(['AGENTE_CC', 'SUPERVISOR_CC']), true)
  assert.equal(puedeAutorizarPausaCc(['JEFE_CC']), true)
  assert.equal(puedeAutorizarPausaCc(undefined), false)
})

test('Solicitud pendiente no es pausa vigente ni bloquea; la autorizada sí', () => {
  const pend = mk({ id: 'a', authEstado: 'PENDIENTE', solicitadoEn: '2026-12-03T15:00:00.000Z' })
  const baño = mk({ id: 'b', tipo: 'BANO', startedAt: '2026-12-03T14:00:00.000Z' })
  assert.equal(esPausaPendienteCc(pend), true)
  assert.equal(pausaVigenteCc([pend]), null)
  assert.equal(pausaPendienteCc([pend])?.id, 'a')
  // El agente sigue en su estado actual mientras espera la autorización.
  assert.equal(pausaVigenteCc([pend, baño])?.id, 'b')
  const aut = { ...pend, authEstado: 'AUTORIZADA', autorizadoPorEmail: 'sup@dominio.test' }
  assert.equal(pausaVigenteCc([aut])?.id, 'a')
  assert.equal(pausaPendienteCc([aut]), null)
  // Cancelada (con endedAt) deja de ser pendiente.
  assert.equal(esPausaPendienteCc({ ...pend, endedAt: '2026-12-03T15:01:00.000Z' }), false)
})

test('Rechazadas, canceladas y pendientes no consumen cupo ni cuentan en reportes', () => {
  const fin = '2026-12-03T15:01:00.000Z'
  const rech = mk({ id: 'r', authEstado: 'RECHAZADA', endedAt: fin, duracionSeg: 0 })
  const canc = mk({ id: 'c', authEstado: 'CANCELADA', endedAt: fin, duracionSeg: 0 })
  assert.equal(puedeIniciarPausaCc([rech, canc], 'DESCANSO').usados, 0)
  const ok = mk({ id: 'o', authEstado: 'AUTORIZADA', endedAt: '2026-12-03T15:10:00.000Z', duracionSeg: 600 })
  const pend = mk({ id: 'p', authEstado: 'PENDIENTE' })
  assert.equal(puedeIniciarPausaCc([ok, pend], 'DESCANSO').ok, false) // 2/2: usada + pendiente
  assert.equal(esPausaEfectivaCc(ok), true)
  assert.equal(esPausaEfectivaCc(rech), false)
  const r = resumirPausasCc([ok, pend, rech, canc], Date.parse('2026-12-03T16:00:00.000Z'))
  assert.equal(r.total, 1)
  assert.equal(r.tiempoTotalSeg, 600)
  assert.equal(r.enCurso, 0)
})

test('Etiquetas de autorización para tablas y Excel', () => {
  assert.equal(etiquetaAutorizacionPausaCc(mk({})), '')
  assert.equal(
    etiquetaAutorizacionPausaCc(mk({ authEstado: 'PENDIENTE' })),
    'Pendiente de autorización'
  )
  assert.equal(
    etiquetaAutorizacionPausaCc(mk({ authEstado: 'AUTORIZADA', autorizadoPorEmail: 's@x.y' })),
    'Autorizada por s@x.y'
  )
  assert.equal(
    etiquetaAutorizacionPausaCc(mk({ authEstado: 'RECHAZADA', autorizadoPorEmail: 's@x.y' })),
    'Rechazada por s@x.y'
  )
})
