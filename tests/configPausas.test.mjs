import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  CATALOGO_PAUSAS_CC,
  ROLES_AUTORIZA_PAUSA_CC,
  aplicarCatalogoPausasCc,
  catalogoActivoPausasCc,
  esTipoPausaCcValido,
  getDefinicionPausaCc,
  puedeAutorizarPausaCc,
  puedeIniciarPausaCc,
  requiereAutorizacionPausaCc,
} from '../src/modules/callcenter/lib/pausasCc'
import {
  ROLES_AUTORIZA_ELEGIBLES,
  ROLES_EDITAN_PAUSAS,
  areasVisiblesPausas,
  configPausasParaGuardar,
  defaultsConfigPausas,
  definicionesDesdeConfig,
  enAlertaExceso,
  normalizarConfigPausas,
  nuevoTipoPausa,
  puedeEditarPausas,
  tiposConAutorizacion,
  validarConfigPausas,
} from '../src/modules/pausas/lib/configPausas'
import {
  areaPausaPresencial,
  pausaVigentePresencial,
  puedeIniciarPausaPresencial,
  sincronizacionDisponibilidad,
} from '../src/modules/pausas/lib/pausasPresencial'

test('Sin documento: Call Center usa exactamente el catálogo de fábrica', () => {
  const cfg = defaultsConfigPausas('CC')
  assert.deepEqual(cfg.tipos.map((t) => t.codigo), CATALOGO_PAUSAS_CC.map((d) => d.codigo))
  assert.deepEqual(tiposConAutorizacion(cfg), ['DESCANSO'])
  assert.deepEqual(cfg.autorizanRoles, [...ROLES_AUTORIZA_PAUSA_CC])
  const defs = definicionesDesdeConfig(cfg)
  for (const d of CATALOGO_PAUSAS_CC) {
    const x = defs.find((y) => y.codigo === d.codigo)
    assert.equal(x.maxPorDia, d.maxPorDia, d.codigo)
    assert.equal(x.duracionMaxMin, d.duracionMaxMin, d.codigo)
    assert.equal(x.modoFormulario, d.modoFormulario, d.codigo)
    assert.equal(x.descripcion, d.descripcion, d.codigo)
  }
  // Normalizar «nada» = fábrica.
  assert.deepEqual(normalizarConfigPausas('CC', null), cfg)
})

test('Ventanilla / Toma Turno parten de las pausas operativas (sin calificaciones)', () => {
  for (const area of ['VENTANILLA', 'TOMA_TURNO']) {
    const cfg = defaultsConfigPausas(area)
    assert.ok(cfg.tipos.every((t) => t.categoria === 'PAUSA'))
    assert.ok(cfg.tipos.some((t) => t.codigo === 'DESCANSO' && t.requiereAutorizacion))
    assert.deepEqual(cfg.autorizanRoles, ['ROOT', 'ADMIN', 'ADMIN_SEDE', 'SUPERVISOR'])
  }
})

test('El área de pausa sale de la cola/modo de atención, no del nombre de la cola', () => {
  // Atención directa en ventanilla propia (o mixta): Ventanilla.
  assert.equal(areaPausaPresencial({ multiCola: false, modoAtencion: 'VENTANILLA' }), 'VENTANILLA')
  assert.equal(areaPausaPresencial({ multiCola: false, modoAtencion: 'MIXTO' }), 'VENTANILLA')
  assert.equal(areaPausaPresencial({ multiCola: false, modoAtencion: '' }), 'VENTANILLA')
  // Cola solo integral / toma de turno, o vista multicola: Toma Turno.
  assert.equal(areaPausaPresencial({ multiCola: false, modoAtencion: 'COLAB_INTEGRAL' }), 'TOMA_TURNO')
  assert.equal(areaPausaPresencial({ multiCola: true, modoAtencion: 'VENTANILLA' }), 'TOMA_TURNO')
  // Sin información de la cola: Toma Turno (nunca se mezcla con Ventanilla por defecto).
  assert.equal(areaPausaPresencial({ multiCola: false, modoAtencion: null }), 'TOMA_TURNO')
  assert.equal(areaPausaPresencial({ multiCola: false, modoAtencion: undefined }), 'TOMA_TURNO')
})

test('El cupo diario de una pausa se cuenta por área (Ventanilla no gasta el de Toma Turno)', () => {
  const hoy = (area) => ({
    area, tipo: 'BANO', limiteMin: 7, maxPorDia: 1, startedAt: '2026-12-04T15:00:00.000Z',
    endedAt: '2026-12-04T15:05:00.000Z', impuesta: false,
  })
  const rows = [hoy('VENTANILLA')]
  assert.equal(puedeIniciarPausaPresencial(rows, { codigo: 'BANO', label: 'Baño', maxPorDia: 1, activo: true }, 'VENTANILLA').ok, false)
  assert.equal(puedeIniciarPausaPresencial(rows, { codigo: 'BANO', label: 'Baño', maxPorDia: 1, activo: true }, 'TOMA_TURNO').ok, true)
})

test('normalizarConfigPausas descarta lo inválido y conserva los tipos de fábrica', () => {
  const cfg = normalizarConfigPausas('CC', {
    tipos: [
      { codigo: 'BANO', label: 'Baño', duracionMaxMin: 10, maxPorDia: 4, requiereAutorizacion: true },
      { codigo: 'bad code', label: 'x' },
      { codigo: 'PAUSA_ACTIVA', label: 'Pausa activa', duracionMaxMin: 5, maxPorDia: 2 },
      { codigo: 'CALIFICACION_CORREO', label: 'Correo', requiereAutorizacion: true },
      { codigo: 'BANO', label: 'Duplicado' },
    ],
    autorizanRoles: ['ADMIN', 'AGENTE_CC'],
    alertaExcesoMin: 3,
    _rev: 4,
  })
  const codigos = cfg.tipos.map((t) => t.codigo)
  assert.equal(codigos.filter((c) => c === 'BANO').length, 1)
  assert.ok(!codigos.includes('BAD CODE'))
  assert.ok(codigos.includes('PAUSA_ACTIVA'))
  // Faltaban en el documento: siguen existiendo.
  for (const d of CATALOGO_PAUSAS_CC) assert.ok(codigos.includes(d.codigo), d.codigo)
  const bano = cfg.tipos.find((t) => t.codigo === 'BANO')
  assert.equal(bano.duracionMaxMin, 10)
  assert.equal(bano.requiereAutorizacion, true)
  // Una calificación nunca pide autorización ni cambia de categoría.
  const correo = cfg.tipos.find((t) => t.codigo === 'CALIFICACION_CORREO')
  assert.equal(correo.requiereAutorizacion, false)
  assert.equal(correo.categoria, 'CALIFICACION')
  // ROOT siempre; solo roles elegibles del área.
  assert.deepEqual(cfg.autorizanRoles, ['ROOT', 'ADMIN'])
  assert.equal(cfg.alertaExcesoMin, 3)
  assert.equal(cfg.rev, 4)
  assert.deepEqual(configPausasParaGuardar(cfg).tiposAutorizacion.sort(), ['BANO', 'DESCANSO'])
})

test('validarConfigPausas', () => {
  const cfg = defaultsConfigPausas('TOMA_TURNO')
  assert.deepEqual(validarConfigPausas(cfg), [])
  const t = nuevoTipoPausa('pausa activa', 9)
  assert.equal(t.codigo, 'PAUSA_ACTIVA')
  assert.ok(validarConfigPausas({ ...cfg, tipos: [...cfg.tipos, t] }).some((e) => e.includes('nombre')))
  assert.ok(validarConfigPausas({ ...cfg, tipos: cfg.tipos.map((x) => ({ ...x, activo: false })) }).length > 0)
  assert.ok(validarConfigPausas({ ...cfg, autorizanRoles: ['ADMIN'] }).includes('ROOT siempre autoriza.'))
})

test('El catálogo del Administrador cambia límites, autorización y tipos de Call Center', () => {
  const cfg = normalizarConfigPausas('CC', {
    tipos: [
      { codigo: 'BANO', label: 'Baño', duracionMaxMin: 10, maxPorDia: 3, requiereAutorizacion: true },
      { codigo: 'ALIMENTACION', label: 'Alimentación', duracionMaxMin: 40, maxPorDia: 1, activo: false },
      { codigo: 'PAUSA_ACTIVA', label: 'Pausa activa', duracionMaxMin: 5, maxPorDia: 2 },
    ],
    autorizanRoles: ['ROOT', 'JEFE_CC'],
  })
  try {
    aplicarCatalogoPausasCc(definicionesDesdeConfig(cfg), cfg.autorizanRoles)
    assert.equal(getDefinicionPausaCc('BANO').duracionMaxMin, 10)
    assert.equal(requiereAutorizacionPausaCc('BANO'), true)
    assert.equal(esTipoPausaCcValido('PAUSA_ACTIVA'), true)
    assert.equal(getDefinicionPausaCc('PAUSA_ACTIVA').modoFormulario, 'BLOQUEA')
    assert.ok(!catalogoActivoPausasCc().some((d) => d.codigo === 'ALIMENTACION'))
    const usos = [1, 2, 3].map((i) => ({ id: `b${i}`, tipo: 'BANO', agenteEmail: 'ana@dominio.test' }))
    assert.equal(puedeIniciarPausaCc(usos, 'BANO').ok, false)
    assert.equal(puedeAutorizarPausaCc(['SUPERVISOR_CC']), false)
    assert.equal(puedeAutorizarPausaCc(['JEFE_CC']), true)
  } finally {
    aplicarCatalogoPausasCc(null)
  }
  assert.equal(getDefinicionPausaCc('BANO').duracionMaxMin, 7)
  assert.equal(puedeAutorizarPausaCc(['SUPERVISOR_CC']), true)
  assert.equal(esTipoPausaCcValido('PAUSA_ACTIVA'), false)
})

test('firestore.rules y .e2: roles que autorizan y editores sincronizados con configPausas.ts', () => {
  for (const f of ['firestore.rules', 'firestore.rules.e2']) {
    const txt = readFileSync(new URL(`../${f}`, import.meta.url), 'utf8')
    const m = txt.match(/function rolesAutorizaPausaBase\(area\) \{\s*return area == 'CC'\s*\? \[([^\]]*)\]\s*: \[([^\]]*)\];/)
    assert.ok(m, `${f}: falta rolesAutorizaPausaBase`)
    const lista = (x) => [...x.matchAll(/'([A-Z_]+)'/g)].map((y) => y[1])
    assert.deepEqual(lista(m[1]), [...ROLES_AUTORIZA_ELEGIBLES.CC], f)
    assert.deepEqual(lista(m[2]), [...ROLES_AUTORIZA_ELEGIBLES.TOMA_TURNO], f)
    assert.deepEqual([...ROLES_AUTORIZA_ELEGIBLES.VENTANILLA], [...ROLES_AUTORIZA_ELEGIBLES.TOMA_TURNO])
    const e = txt.match(/function editorPausas\(area\) \{[\s\S]*?hasAny\(\[([^\]]*)\]\)[\s\S]*?area == 'CC' && userDoc\(\)\.roles\.hasAny\(\[([^\]]*)\]\)/)
    assert.ok(e, `${f}: falta editorPausas`)
    assert.deepEqual(lista(e[1]), [...ROLES_EDITAN_PAUSAS.TOMA_TURNO], f)
    assert.deepEqual([...lista(e[1]), ...lista(e[2])], [...ROLES_EDITAN_PAUSAS.CC], f)
    for (const col of ['configPausas', 'pausasPresencial', 'pausasAuditoria']) {
      assert.ok(txt.includes(`match /${col}/`), `${f}: falta ${col}`)
    }
  }
  assert.equal(puedeEditarPausas(['JEFE_CC'], 'CC'), true)
  assert.equal(puedeEditarPausas(['JEFE_CC'], 'VENTANILLA'), false)
  assert.equal(puedeEditarPausas(['SUPERVISOR_CC'], 'CC'), false)
  assert.deepEqual(areasVisiblesPausas(['SUPERVISOR']), ['VENTANILLA', 'TOMA_TURNO'])
  assert.deepEqual(areasVisiblesPausas(['SUPERVISOR_CC']), ['CC'])
  assert.deepEqual(areasVisiblesPausas(['AGENTE_CC']), [])
})

test('Pausas presenciales: cupo, impuesta y sincronía con la asignación', () => {
  const tipo = { codigo: 'BANO', label: 'Baño', maxPorDia: 2, activo: true }
  const p = (id, extra = {}) => ({ id, tipo: 'BANO', startedAt: '2026-12-04T15:00:00.000Z', impuesta: false, ...extra })
  assert.equal(puedeIniciarPausaPresencial([], tipo).ok, true)
  assert.equal(puedeIniciarPausaPresencial([p('a', { endedAt: 'x' }), p('b', { endedAt: 'y' })], tipo).ok, false)
  // Rechazadas no consumen cupo.
  assert.equal(puedeIniciarPausaPresencial([p('a', { authEstado: 'RECHAZADA', endedAt: 'x' })], tipo).usados, 0)
  assert.equal(puedeIniciarPausaPresencial([p('i', { tipo: 'IMPUESTA', impuesta: true })], tipo).ok, false)
  assert.equal(puedeIniciarPausaPresencial([], { ...tipo, activo: false }).ok, false)
  assert.equal(pausaVigentePresencial([p('pend', { authEstado: 'PENDIENTE' })]), null)

  const asig = { sedeId: 's1', disponibilidad: 'ACTIVO' }
  assert.equal(sincronizacionDisponibilidad('u1', { id: 'a', impuesta: false }, asig), 'PAUSAR')
  assert.equal(sincronizacionDisponibilidad('u1', null, { ...asig, disponibilidad: 'PAUSADO', disponibilidadPorUid: 'u1' }), 'ACTIVAR')
  // Nunca levanta una pausa de Supervisión.
  assert.equal(sincronizacionDisponibilidad('u1', null, { ...asig, disponibilidad: 'PAUSADO', disponibilidadPorUid: 'sup' }), null)
  assert.equal(sincronizacionDisponibilidad('u1', { id: 'i', impuesta: true }, asig), null)
  // Sin asignación remota no hay nada que escribir (el bloqueo es local).
  assert.equal(sincronizacionDisponibilidad('u1', { id: 'a', impuesta: false }, null), null)
})

test('Alerta de exceso con tolerancia', () => {
  assert.equal(enAlertaExceso(0, 0), false)
  assert.equal(enAlertaExceso(1, 0), true)
  assert.equal(enAlertaExceso(120, 2), false)
  assert.equal(enAlertaExceso(121, 2), true)
})
