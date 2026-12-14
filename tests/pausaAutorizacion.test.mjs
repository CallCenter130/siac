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
    'Autorizada por S'
  )
  assert.equal(
    etiquetaAutorizacionPausaCc(mk({ authEstado: 'RECHAZADA', autorizadoPorEmail: 's@x.y' })),
    'Rechazada por S'
  )
})

// Nombres registrados en pausas (PanelAdminPausas, etiqueta de autorización).
import { construirDirectorioNombres } from '../src/core/colaboradores/nombreColaboradorRegistrado.ts'
import { nombreAutorizadorPausaCc, nombreColaboradorPausaCc } from '../src/modules/callcenter/lib/pausasCc'

const dirPausas = construirDirectorioNombres([
  { uid: 'u1', email: 'agente01@mtps.gob.sv', nombres: 'María Elena', apellidos: 'Torres' },
  { uid: 'u2', email: 'agente02@mtps.gob.sv', nombres: 'José Luis', apellidos: 'Pérez' },
])

test('Etiqueta de autorización muestra el nombre registrado de quien autorizó o rechazó', () => {
  assert.equal(
    etiquetaAutorizacionPausaCc(mk({ authEstado: 'AUTORIZADA', autorizadoPorEmail: 'agente01@mtps.gob.sv' }), dirPausas),
    'Autorizada por MARÍA ELENA TORRES'
  )
  assert.equal(
    etiquetaAutorizacionPausaCc(mk({ authEstado: 'RECHAZADA', autorizadoPorEmail: 'agente02@mtps.gob.sv' }), dirPausas),
    'Rechazada por JOSÉ LUIS PÉREZ'
  )
  // Sin directorio (p. ej. AGENTE_CC no puede listar users): usuario del correo, nunca el correo.
  assert.equal(
    etiquetaAutorizacionPausaCc(mk({ authEstado: 'AUTORIZADA', autorizadoPorEmail: 'agente01@mtps.gob.sv' })),
    'Autorizada por AGENTE01'
  )
  assert.equal(etiquetaAutorizacionPausaCc(mk({ authEstado: 'AUTORIZADA' }), dirPausas), 'Autorizada por —')
  assert.equal(etiquetaAutorizacionPausaCc(mk({ authEstado: 'PENDIENTE' }), dirPausas), 'Pendiente de autorización')
})

test('Nombre del colaborador de una pausa según registro (admin y auditoría de pausas)', () => {
  assert.equal(nombreColaboradorPausaCc('agente01@mtps.gob.sv', dirPausas), 'MARÍA ELENA TORRES')
  assert.equal(nombreColaboradorPausaCc('AGENTE02@MTPS.GOB.SV', dirPausas), 'JOSÉ LUIS PÉREZ')
  assert.equal(nombreColaboradorPausaCc('agente03@example.com', dirPausas), 'AGENTE03')
  assert.equal(nombreColaboradorPausaCc('', dirPausas), '—')
  assert.equal(nombreAutorizadorPausaCc(undefined, dirPausas), '—')
})

test('PanelAdminPausas y pantallas de pausas ya no muestran el correo como nombre', () => {
  const admin = readFileSync(new URL('../src/modules/pausas/components/PanelAdminPausas.tsx', import.meta.url), 'utf8')
  assert.ok(!admin.includes('nombreColaboradorDesdeEmail'))
  assert.ok(admin.includes('useDirectorioNombresColaboradores'))
  assert.ok(!/\$\{f\.agenteEmail\}/.test(admin))
  assert.ok(!admin.includes('{r.actorEmail}</td>'))
  assert.ok(!admin.includes('{cerrando.agenteEmail}'))
  for (const f of [
    '../src/modules/callcenter/components/ControlPausasCc.tsx',
    '../src/modules/callcenter/components/ModalMisPausasCc.tsx',
    '../src/modules/supervision/components/PanelReportePausasCc.tsx',
  ]) {
    const src = readFileSync(new URL(f, import.meta.url), 'utf8')
    assert.ok(!/etiquetaAutorizacionPausaCc\(r\)/.test(src), f)
    assert.ok(/etiquetaAutorizacionPausaCc\(r, (dirNombres|directorioNombres)\)/.test(src), f)
  }
  const xls = readFileSync(new URL('../src/modules/callcenter/lib/exportarReportePausasCc.ts', import.meta.url), 'utf8')
  assert.ok(xls.includes('etiquetaAutorizacionPausaCc(r, opts.directorioNombres)'))
  const activos = readFileSync(
    new URL('../src/modules/supervision/components/PanelAgentesActivosCc.tsx', import.meta.url),
    'utf8'
  )
  assert.ok(!/>\{p\.agenteEmail\}</.test(activos))
  assert.ok(!/>\{l\.agenteEmail\}</.test(activos))
})

import { textoAlertaQuitadaSup } from '../src/modules/supervision/lib/alertasQuitadasSupCc.ts'

test('«Alerta quitada por» usa el nombre registrado', () => {
  const base = {
    fecha: '2026-12-07',
    tareaId: 'apertura',
    supervisorEmail: '',
    quitadaPorEmail: 'agente02@mtps.gob.sv',
    quitadaEn: '2026-12-09T15:40:00.000Z',
    motivo: 'OTRO',
    comentario: '',
  }
  const conDir = textoAlertaQuitadaSup(base, (e) => (e === 'agente02@mtps.gob.sv' ? 'JOSÉ LUIS PÉREZ' : e))
  assert.ok(conDir.startsWith('Alerta quitada por JOSÉ LUIS PÉREZ el '), conDir)
  const sinDir = textoAlertaQuitadaSup(base)
  assert.ok(sinDir.startsWith('Alerta quitada por AGENTE02 el '), sinDir)
})

test('Otras pantallas muestran el nombre registrado y no el correo', () => {
  const casos = [
    ['../src/app/pages/HomePage.tsx', /split\('@'\)\[0\]/],
    ['../src/modules/supervision/components/PanelAgentesActivosCc.tsx', /para \$\{p\.agenteEmail\}/],
    ['../src/modules/supervision/components/PanelCoachingCc.tsx', /· \{r\.agenteEmail\}/],
    ['../src/modules/supervision/components/PanelPipCc.tsx', /· \{p\.agenteEmail\}/],
    ['../src/modules/supervision/components/PanelMonitoreoCc.tsx', />\{r\.agenteEmail\}</],
    ['../src/modules/supervision/components/PanelKpiSemanalCc.tsx', />· \{h\.aplicadoPorEmail\}/],
    ['../src/modules/supervision/pages/SupervisionPage.tsx', /\{r\.email \|\| r\.uid\}/],
    ['../src/modules/mantenimiento/components/AuditLogPanel.tsx', /\{e\.actorEmail \|\| '—'}/],
  ]
  for (const [f, re] of casos) {
    const src = readFileSync(new URL(f, import.meta.url), 'utf8')
    assert.ok(!re.test(src), f)
  }
})
