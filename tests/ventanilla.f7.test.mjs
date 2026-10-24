/**
 * F7 — reporte «Atención al Usuario» de Supervisión.
 * Funciones puras. Datos sintéticos: DUI 00000000-0, agentes @dominio.test.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'

import {
  agregarReporteAtencionUsuario,
  celdaCsv,
  csvReporteAtencionUsuario,
  esGestionAtus,
  fechasDelRango,
  limitesRangoSvUtc,
  normalizarRangoReporte,
  resumirColasRu,
  tipoDocDeKey,
} from '../src/modules/atus/lib/reporteAtencionUsuario.ts'

const RANGO = { desde: '2026-10-19', hasta: '2026-10-20' }

function gestion(extra = {}) {
  return {
    keyAtus: 'DUI-000000000',
    tramiteCod: 'CONSULTA',
    tramiteNombre: 'Consulta general',
    oficinaNombre: 'Dirección de Prueba',
    proviene: 'Institución de prueba',
    agenteEmail: 'Agente1@dominio.test',
    sedeId: 'SEDE-PRUEBA',
    registradoEn: '2026-10-19T15:00:00.000Z',
    ...extra,
  }
}

describe('F7 rango en hora de El Salvador', () => {
  it('el día SV arranca 06:00Z y termina 06:00Z del día siguiente', () => {
    assert.deepEqual(limitesRangoSvUtc(RANGO), {
      desdeIso: '2026-10-19T06:00:00.000Z',
      hastaIso: '2026-10-21T06:00:00.000Z',
    })
  })

  it('una gestión a las 23:30 SV pertenece a ese día y no al siguiente', () => {
    const r = agregarReporteAtencionUsuario(
      [gestion({ registradoEn: '2026-10-20T05:30:00.000Z' })],
      new Map(),
      RANGO
    )
    assert.deepEqual(
      r.porDia.map((d) => [d.clave, d.n]),
      [
        ['2026-10-19', 1],
        ['2026-10-20', 0],
      ]
    )
  })

  it('normaliza: no pasa de hoy, ordena y limita a 31 días', () => {
    assert.deepEqual(normalizarRangoReporte('2026-10-25', '2026-10-01', '2026-10-24'), {
      desde: '2026-10-01',
      hasta: '2026-10-24',
    })
    const largo = normalizarRangoReporte('2026-01-01', '2026-10-24', '2026-10-24')
    assert.equal(fechasDelRango(largo.desde, largo.hasta).length, 31)
    assert.equal(largo.hasta, '2026-10-24')
    assert.deepEqual(normalizarRangoReporte('', 'x', '2026-10-24'), {
      desde: '2026-10-24',
      hasta: '2026-10-24',
    })
  })

  it('rechaza fechas mal formadas y rango invertido en fechasDelRango', () => {
    assert.throws(() => fechasDelRango('2026-1-1', '2026-10-24'))
    assert.throws(() => fechasDelRango('2026-10-24', '2026-10-01'))
  })
})

describe('F7 agregación', () => {
  const fichas = new Map([
    ['DUI-000000000', { tipoDoc: 'DUI-', sexo: 'M', caracteristica: 'AMAY', paisId: 'SV', creadoEn: '2026-10-19T14:00:00.000Z', origen: 'SIAC' }],
    ['PAS-ABCDE', { sexo: 'H', caracteristica: 'NINGUNA', paisId: 'GT', creadoEn: '2026-01-01T00:00:00.000Z', origen: 'SIAC' }],
    ['DUI-111111111', { sexo: 'H', creadoEn: '2026-10-19T14:00:00.000Z', origen: 'ATUS_LEGACY' }],
  ])

  const gestiones = [
    gestion(),
    gestion({ registradoEn: '2026-10-20T15:00:00.000Z', tramiteCod: 'AUDIENCIA', tramiteNombre: 'Audiencia', valorExtra: 'AUDIENCIA', tipoAudienciaNombre: 'Con jefatura' }),
    gestion({ keyAtus: 'PAS-ABCDE', valorExtra: 'CORRESPONDENCIA', tipoCorrespondenciaNombre: 'Oficio' }),
    gestion({ keyAtus: 'DUI-111111111' }),
    gestion({ keyAtus: 'DUI-222222222' }),
    gestion({ origen: 'CALLCENTER', tramiteCod: 'LLAMADA' }),
  ]

  const r = agregarReporteAtencionUsuario(gestiones, fichas, RANGO)

  it('excluye las gestiones del Call Center', () => {
    assert.equal(esGestionAtus({ origen: 'CALLCENTER' }), false)
    assert.equal(esGestionAtus({}), true)
    assert.equal(esGestionAtus({ origen: 'ATUS' }), true)
    assert.equal(r.totalGestiones, 5)
    assert.equal(r.porTramite.some((t) => t.clave === 'LLAMADA'), false)
  })

  it('cuenta visitantes únicos, nuevos, recurrentes y sin ficha', () => {
    assert.equal(r.visitantesUnicos, 4)
    assert.equal(r.visitantesNuevos, 1)
    assert.equal(r.sinFicha, 1)
    assert.equal(r.visitantesRecurrentes, 2)
  })

  it('una ficha importada del legado no cuenta como alta del rango', () => {
    const solo = agregarReporteAtencionUsuario(
      [gestion({ keyAtus: 'DUI-111111111' })],
      new Map([['DUI-111111111', fichas.get('DUI-111111111')]]),
      RANGO
    )
    assert.equal(solo.visitantesNuevos, 0)
    assert.equal(solo.visitantesRecurrentes, 1)
  })

  it('audiencia y correspondencia solo cuentan su valorExtra', () => {
    assert.deepEqual(r.porAudiencia.map((x) => [x.etiqueta, x.n]), [['Con jefatura', 1]])
    assert.deepEqual(r.porCorrespondencia.map((x) => [x.etiqueta, x.n]), [['Oficio', 1]])
  })

  it('clasifica sexo, característica, país y documento por visitante, con «Sin dato»', () => {
    const mapa = (rows) => Object.fromEntries(rows.map((x) => [x.etiqueta, x.n]))
    assert.deepEqual(mapa(r.porSexo), { Hombre: 2, Mujer: 1, 'Sin dato': 1 })
    assert.equal(mapa(r.porCaracteristica)['Adulto mayor'], 1)
    assert.equal(mapa(r.porPais).SV, 1)
    assert.equal(mapa(r.porPais).GT, 1)
    assert.equal(mapa(r.porTipoDoc).DUI, 3)
    assert.equal(mapa(r.porTipoDoc)['Pasaporte'], 1)
  })

  it('el agente se normaliza a minúsculas', () => {
    assert.deepEqual(r.porAgente.map((x) => x.etiqueta), ['agente1@dominio.test'])
    assert.equal(r.porAgente[0].n, 5)
  })

  it('el tipo de documento se saca del prefijo de la llave sin leer la ficha', () => {
    assert.equal(tipoDocDeKey('DCA-ABC12'), 'DCA')
    assert.equal(tipoDocDeKey('SINGUION'), '')
  })

  it('sin gestiones devuelve ceros y los días del rango', () => {
    const v = agregarReporteAtencionUsuario([], new Map(), RANGO)
    assert.equal(v.totalGestiones, 0)
    assert.equal(v.visitantesUnicos, 0)
    assert.equal(v.porDia.length, 2)
    assert.equal(v.porTramite.length, 0)
  })
})

describe('F7 cola Registro de Usuario', () => {
  const cola = (n) => ({ emitidos: n, iniciados: n, finalizados: n - 1, reencolados: 1, noPresentados: 0, esperaMsSuma: 60000 * n, esperaMsN: n, atencionMsSuma: 120000 * n, atencionMsN: n })

  it('suma solo colas de registro y promedia AWT/AST ponderado', () => {
    const filas = resumirColasRu(
      [
        { porCola: { 'SEDE-REG': cola(2), 'SEDE-OTRA': cola(9) } },
        { porCola: { 'SEDE-REG': cola(4) } },
      ],
      [
        { colaId: 'SEDE-REG', nombre: 'Registro de Usuario' },
        { colaId: 'SEDE-OTRA', nombre: 'Otra cola' },
      ]
    )
    assert.equal(filas.length, 1)
    assert.equal(filas[0].emitidos, 6)
    assert.equal(filas[0].finalizados, 4)
    assert.equal(filas[0].reencolados, 2)
    assert.equal(filas[0].awtMs, 60000)
    assert.equal(filas[0].astMs, 120000)
  })

  it('sin muestras deja AWT/AST en null', () => {
    const filas = resumirColasRu([{ porCola: { 'SEDE-RU': { emitidos: 1, iniciados: 0, finalizados: 0, reencolados: 0, noPresentados: 0 } } }])
    assert.equal(filas[0].awtMs, null)
    assert.equal(filas[0].astMs, null)
  })
})

describe('F7 CSV sin datos personales', () => {
  it('escapa comas, comillas y neutraliza fórmulas', () => {
    assert.equal(celdaCsv('a,b'), '"a,b"')
    assert.equal(celdaCsv('di"jo'), '"di""jo"')
    assert.equal(celdaCsv('=1+1'), "'=1+1")
    assert.equal(celdaCsv('-5'), '-5')
    assert.equal(celdaCsv(12), '12')
  })

  it('el CSV no contiene llaves, documentos ni nombres de visitantes', () => {
    const fichas = new Map([['DUI-000000000', { sexo: 'M', creadoEn: '2026-10-19T14:00:00.000Z' }]])
    const rep = agregarReporteAtencionUsuario([gestion(), gestion({ keyAtus: 'PAS-ABCDE' })], fichas, RANGO)
    const csv = csvReporteAtencionUsuario(rep, RANGO, 'Sede de prueba', [
      { colaId: 'SEDE-REG', emitidos: 3, iniciados: 3, finalizados: 2, reencolados: 1, noPresentados: 0, awtMs: 61000, astMs: null },
    ])
    assert.equal(csv.includes('000000000'), false)
    assert.equal(csv.includes('PAS-'), false)
    assert.equal(csv.includes('ABCDE'), false)
    assert.ok(csv.startsWith('seccion,clave,valor'))
    assert.ok(csv.includes('GESTION,total,2'))
    assert.ok(csv.includes('COLA_RU,SEDE-REG:awt_seg,61'))
    assert.ok(csv.includes('COLA_RU,SEDE-REG:ast_seg,'))
  })
})

describe('F7 contrato de lectura (fuente)', () => {
  const api = readFileSync(new URL('../src/modules/supervision/api/reporteAtencionUsuario.ts', import.meta.url), 'utf8')
  const panel = readFileSync(new URL('../src/modules/supervision/components/PanelAtencionUsuario.tsx', import.meta.url), 'utf8')
  const pagina = readFileSync(new URL('../src/modules/supervision/pages/SupervisionPage.tsx', import.meta.url), 'utf8')
  const indices = JSON.parse(readFileSync(new URL('../firestore.indexes.json', import.meta.url), 'utf8'))

  it('la consulta de gestiones filtra por sede y rango y no escribe nada', () => {
    assert.match(api, /where\('sedeId', '==', sedeId\)/)
    assert.match(api, /where\('registradoEn', '>=', desdeIso\)/)
    assert.match(api, /where\('registradoEn', '<', hastaIso\)/)
    assert.equal(/setDoc|addDoc|updateDoc|deleteDoc|writeBatch|runTransaction/.test(api), false)
  })

  it('ni la API ni el panel escriben a la consola', () => {
    assert.equal(/console\./.test(api), false)
    assert.equal(/console\./.test(panel), false)
  })

  it('el panel no pinta llaves, nombres ni contactos', () => {
    assert.equal(/keyAtus|nombreCompleto|telefono|correo|docNorm/.test(panel), false)
  })

  it('la pestaña vive en Toma Turno, que ya exige ROOT, ADMIN, ADMIN_SEDE o SUPERVISOR', () => {
    assert.match(pagina, /id: 'atencion-usuario', label: 'Atención al Usuario'/)
    assert.match(pagina, /<PanelAtencionUsuario\s+sedeId=\{sedeId\}/)
    assert.match(
      pagina,
      /const puedeTomaTurno = hasAnyRole\(roles, \[\s*'ROOT',\s*'ADMIN',\s*'ADMIN_SEDE',\s*'SUPERVISOR',\s*\]\)/
    )
  })

  it('existe el índice gestiones(sedeId, registradoEn)', () => {
    const hit = indices.indexes.some(
      (i) =>
        i.collectionGroup === 'gestiones' &&
        i.fields.length === 2 &&
        i.fields[0].fieldPath === 'sedeId' &&
        i.fields[1].fieldPath === 'registradoEn'
    )
    assert.equal(hit, true)
  })
})
