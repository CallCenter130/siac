import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'

import {
  calcularLlamadasSinFormularioSupCc,
  filtrarPorColaboradorSupCc,
  puedeVerLlamadasSinFormularioSupCc,
  rangoConsultaLlamadasSinFormSup,
} from '../src/modules/supervision/lib/llamadasSinFormularioSupCc.ts'
import { emparejarLlamadasConGestionesCc } from '../src/modules/callcenter/lib/llamadasSinFormularioCc.ts'

// Lunes 2026-12-14. Ciclo en curso: jue 10/12 → lun 14/12. Anterior: jue 03/12 → mié 09/12.
const HOY = '2026-12-14'
const A = 'agente01@mtps.gob.sv'
const B = 'agente02@mtps.gob.sv'

function llamada(id, fecha, email, hhmm, extra = {}) {
  const startedAt = fecha + 'T' + hhmm + ':00.000-06:00'
  const fin = new Date(Date.parse(startedAt) + 5 * 60 * 1000).toISOString()
  return {
    id,
    fecha,
    agenteEmail: email,
    callId: '',
    telefono: '0000-0000',
    startedAt,
    endedAt: fin,
    duracionSeg: 300,
    estadoLlamada: 'CONTESTADA',
    ...extra,
  }
}

function gestion(id, fechaSv, email, hhmm, extra = {}) {
  return {
    id,
    fechaSv,
    agenteEmail: email,
    canal: 'LLAMADA ENTRANTE',
    telefono: '0000-0000',
    registradoEn: fechaSv + 'T' + hhmm + ':00.000-06:00',
    ...extra,
  }
}

const ids = (rows) => rows.map((r) => r.id).sort()

describe('permisos: Llamadas sin formulario (supervisión)', () => {
  it('supervisores CC y jefatura sí; colaboradores y otros roles no', () => {
    for (const r of ['SUPERVISOR_CC', 'JEFE_CC', 'ADMIN', 'ROOT']) {
      assert.equal(puedeVerLlamadasSinFormularioSupCc([r]), true, r)
    }
    for (const r of ['AGENTE_CC', 'CORREO_CC', 'SUPERVISOR', 'ADMIN_SEDE', 'AUDITOR', 'VENTANILLA']) {
      assert.equal(puedeVerLlamadasSinFormularioSupCc([r]), false, r)
    }
    assert.equal(puedeVerLlamadasSinFormularioSupCc(undefined), false)
  })

  it('la pestaña vive dentro del área Call Center de Supervisión, protegida por puedeCallCenter', () => {
    const page = readFileSync('src/modules/supervision/pages/SupervisionPage.tsx', 'utf8')
    assert.ok(page.includes("{ id: 'llamadas-sin-formulario', label: 'Llamadas sin formulario' }"))
    assert.ok(page.includes('esCallCenter && puedeCallCenter ? ('))
    assert.ok(page.includes('const puedeCallCenter = canAccessTableroCc(roles)'))
  })
})

describe('períodos (ciclo jueves a miércoles)', () => {
  it('ciclo en curso: jueves 10 a hoy lunes 14', () => {
    const r = rangoConsultaLlamadasSinFormSup('ciclo-actual', HOY)
    assert.equal(r.ok, true)
    assert.deepEqual([r.desde, r.hasta], ['2026-12-10', '2026-12-14'])
    assert.equal(r.fechas.length, 5)
  })

  it('si hoy es jueves, el ciclo en curso es solo hoy y el anterior es jue–mié previo', () => {
    const a = rangoConsultaLlamadasSinFormSup('ciclo-actual', '2026-12-10')
    assert.deepEqual([a.desde, a.hasta], ['2026-12-10', '2026-12-10'])
    const b = rangoConsultaLlamadasSinFormSup('ciclo-anterior', '2026-12-10')
    assert.deepEqual([b.desde, b.hasta], ['2026-12-03', '2026-12-09'])
  })

  it('ciclo anterior desde un lunes: jue 03/12 a mié 09/12 (7 días)', () => {
    const r = rangoConsultaLlamadasSinFormSup('ciclo-anterior', HOY)
    assert.deepEqual([r.desde, r.hasta], ['2026-12-03', '2026-12-09'])
    assert.equal(r.fechas.length, 7)
    assert.equal(new Date(r.desde + 'T12:00:00Z').getUTCDay(), 4)
    assert.equal(new Date(r.hasta + 'T12:00:00Z').getUTCDay(), 3)
  })

  it('hoy y rango libre con validaciones', () => {
    const h = rangoConsultaLlamadasSinFormSup('hoy', HOY)
    assert.deepEqual([h.desde, h.hasta], [HOY, HOY])
    const ok = rangoConsultaLlamadasSinFormSup('rango', HOY, '2026-12-01', '2026-12-20')
    assert.deepEqual([ok.desde, ok.hasta], ['2026-12-01', HOY], 'hasta se recorta a hoy')
    assert.equal(rangoConsultaLlamadasSinFormSup('rango', HOY, '2026-12-05', '2026-12-01').ok, false)
    assert.equal(rangoConsultaLlamadasSinFormSup('rango', HOY, '', '2026-12-01').ok, false)
    assert.equal(rangoConsultaLlamadasSinFormSup('rango', HOY, '2026-02-30', '2026-12-01').ok, false)
    assert.equal(rangoConsultaLlamadasSinFormSup('rango', HOY, '2026-11-01', '2026-12-10').ok, false, 'más de 31 días')
  })
})

describe('cálculo por colaborador y día', () => {
  const ahora = Date.parse('2026-12-14T23:00:00-06:00')

  it('no mezcla colaboradores: la gestión de B no cubre la llamada de A', () => {
    const r = calcularLlamadasSinFormularioSupCc(
      [llamada('a1', '2026-12-10', A, '09:00'), llamada('b1', '2026-12-10', B, '09:05')],
      [gestion('gb', '2026-12-10', B, '09:10')],
      { ahoraMs: ahora }
    )
    assert.deepEqual(ids(r.filas), ['a1'])
    const porA = r.porColaborador.find((c) => c.agenteEmail === A)
    const porB = r.porColaborador.find((c) => c.agenteEmail === B)
    assert.equal(porA.sinFormulario, 1)
    assert.equal(porB.sinFormulario, 0)
    assert.equal(porB.conFormulario, 1)
  })

  it('no mezcla días: una gestión del día siguiente no cubre la llamada', () => {
    const r = calcularLlamadasSinFormularioSupCc(
      [llamada('a1', '2026-12-10', A, '16:00')],
      [gestion('g1', '2026-12-11', A, '08:00')],
      { ahoraMs: ahora }
    )
    assert.deepEqual(ids(r.filas), ['a1'])
  })

  it('coincide con el emparejamiento del colaborador (vínculo explícito y respaldo por conteo)', () => {
    const ls = [
      llamada('a1', '2026-12-10', A, '09:00', { telefono: '0000-1111' }),
      llamada('a2', '2026-12-10', A, '10:00', { telefono: '0000-2222' }),
      llamada('a3', '2026-12-10', A, '11:00', { telefono: '0000-3333' }),
      llamada('a4', '2026-12-11', A, '09:00'),
      llamada('x', '2026-12-11', A, '09:30', { estadoLlamada: 'PERDIDA' }),
      llamada('y', '2026-12-11', A, '09:40', { endedAt: undefined }),
    ]
    const gs = [
      gestion('g2', '2026-12-10', A, '10:05', { llamadaDiaId: 'a2', telefono: undefined }),
      gestion('g3', '2026-12-10', A, '11:30', { telefono: '0000-9999' }),
    ]
    const r = calcularLlamadasSinFormularioSupCc(ls, gs, { ahoraMs: ahora })
    const esperado = [
      ...emparejarLlamadasConGestionesCc(
        ls.filter((l) => l.fecha === '2026-12-10'),
        gs.filter((g) => g.fechaSv === '2026-12-10')
      ).sinFormulario,
      ...emparejarLlamadasConGestionesCc(ls.filter((l) => l.fecha === '2026-12-11'), []).sinFormulario,
    ]
    assert.deepEqual(ids(r.filas), ids(esperado))
    assert.deepEqual(ids(r.filas), ['a1', 'a4'])
    const c = r.porColaborador[0]
    assert.deepEqual([c.contestadas, c.conFormulario, c.sinFormulario], [4, 2, 2], 'perdidas y abiertas no cuentan')
    assert.equal(r.totalSinFormulario, 2)
  })

  it('ordena el resumen por más pendientes y permite filtrar por colaborador', () => {
    const r = calcularLlamadasSinFormularioSupCc(
      [
        llamada('a1', '2026-12-10', A, '09:00'),
        llamada('b1', '2026-12-10', B, '09:00'),
        llamada('b2', '2026-12-10', B, '10:00'),
      ],
      [],
      { ahoraMs: ahora }
    )
    assert.deepEqual(r.porColaborador.map((c) => c.agenteEmail), [B, A])
    const f = filtrarPorColaboradorSupCc(r, A.toUpperCase())
    assert.deepEqual(ids(f.filas), ['a1'])
    assert.equal(f.totalSinFormulario, 1)
    assert.equal(filtrarPorColaboradorSupCc(r, '').filas.length, 3)
  })

  it('marca «en captura» las que terminaron hace menos de 7 minutos, sin quitarlas del total', () => {
    const l = llamada('a1', HOY, A, '10:00')
    const fin = Date.parse(l.endedAt)
    const reciente = calcularLlamadasSinFormularioSupCc([l], [], { ahoraMs: fin + 3 * 60 * 1000 })
    assert.equal(reciente.filas[0].enCaptura, true)
    assert.equal(reciente.porColaborador[0].enCaptura, 1)
    assert.equal(reciente.totalSinFormulario, 1)
    const vieja = calcularLlamadasSinFormularioSupCc([l], [], { ahoraMs: fin + 8 * 60 * 1000 })
    assert.equal(vieja.filas[0].enCaptura, false)
  })

  it('respeta las fechas del rango consultado', () => {
    const r = calcularLlamadasSinFormularioSupCc(
      [llamada('a1', '2026-12-10', A, '09:00'), llamada('a2', '2026-12-09', A, '09:00')],
      [],
      { ahoraMs: ahora, fechas: ['2026-12-10'] }
    )
    assert.deepEqual(ids(r.filas), ['a1'])
  })
})

describe('solo lectura', () => {
  it('la carga y el panel no escriben en Firestore', () => {
    for (const f of [
      'src/modules/supervision/api/llamadasSinFormularioSupCc.ts',
      'src/modules/supervision/components/PanelLlamadasSinFormularioSupCc.tsx',
    ]) {
      const src = readFileSync(f, 'utf8')
      assert.doesNotMatch(src, /\b(setDoc|updateDoc|addDoc|deleteDoc|writeBatch|runTransaction)\b/, f)
    }
    const panel = readFileSync('src/modules/supervision/components/PanelLlamadasSinFormularioSupCc.tsx', 'utf8')
    assert.ok(panel.includes('useDirectorioNombresColaboradores'), 'usa nombres registrados')
  })
})
