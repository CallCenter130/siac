import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { METAS_SUPERVISION_DEFAULTS as M } from '../src/modules/supervision/lib/gestionSupervisionCc.ts'
import {
  ID_TAREA_REVISION_JEFATURA,
  idRevisionJefaturaSup,
  revisionesVerificadasSup,
  tareasRevisionJefaturaSup,
  ultimoJuevesSup,
  calcularAlertasJefaturaSup,
  periodoCerradoJueMieSup,
} from '../src/modules/supervision/lib/alertasJefaturaSupCc.ts'
import { calcularEficienciaSupervisoresSup } from '../src/modules/supervision/lib/eficienciaSupervisorCc.ts'

const SUP = 'sup1@dominio.test'
const SUP2 = 'sup2@dominio.test'
const A1 = 'agente1@dominio.test'
const HOY = '2026-12-08' // martes
const sv = (hhmm, dia = HOY) => Date.parse(`${dia}T${hhmm}:00-06:00`)
const iso = (hhmm, dia = HOY) => new Date(sv(hhmm, dia)).toISOString()
const P = [{ email: SUP, nombre: 'Sup Uno' }, { email: SUP2, nombre: 'Sup Dos' }]

function datos(extra = {}) {
  return {
    hoy: HOY,
    ahoraMs: sv('13:00'),
    metas: M,
    supervisores: P,
    checklists: [],
    huddles: [],
    qa: [],
    coachings: [],
    flashes: [],
    marcas: [],
    gestionesLargasPorDia: {},
    ...extra,
  }
}
const chk = (email, dia, fase, creado, actualizado = creado) => ({ fecha: dia, supervisorEmail: email, fase, creadoEn: iso(creado, dia), actualizadoEn: iso(actualizado, dia) })

describe('alertas de jefatura: periodo cerrado', () => {
  it('el último ciclo jue–mié cerrado', () => {
    assert.deepEqual(periodoCerradoJueMieSup('2026-12-08'), { desde: '2026-11-26', hasta: '2026-12-02' }) // martes
    assert.deepEqual(periodoCerradoJueMieSup('2026-12-10'), { desde: '2026-12-03', hasta: '2026-12-09' }) // jueves
    assert.deepEqual(periodoCerradoJueMieSup('2026-12-09'), { desde: '2026-11-26', hasta: '2026-12-02' }) // miércoles: el ciclo en curso cierra hoy
    assert.deepEqual(periodoCerradoJueMieSup('2026-12-13'), { desde: '2026-12-03', hasta: '2026-12-09' }) // domingo
  })
})

describe('alertas de jefatura: hoy en vivo', () => {
  it('lista al supervisor con tareas propias vencidas hoy y omite al que va al día', () => {
    const r = calcularAlertasJefaturaSup(
      datos({
        checklists: [chk(SUP, HOY, 'apertura', '06:50'), chk(SUP2, HOY, 'apertura', '06:55')],
        huddles: [{ fecha: HOY, supervisorEmail: SUP2, creadoEn: iso('07:05') }],
      })
    )
    const v = r.vencidasHoy
    assert.deepEqual([...v.map((x) => x.email)].sort(), [SUP, SUP2].sort())
    const sup1 = v.find((x) => x.email === SUP)
    const sup2 = v.find((x) => x.email === SUP2)
    assert.ok(sup1.tareas.some((t) => t.startsWith('Huddle')))
    assert.ok(!sup2.tareas.some((t) => t.startsWith('Huddle')))
    assert.ok(sup1.tareas.length > sup2.tareas.length)
    assert.equal(v[0].sinRegistro, false)
  })

  it('un supervisor sin ningún registro hoy solo se avisa desde el corte de la mañana (12:00)', () => {
    const antes = calcularAlertasJefaturaSup(datos({ ahoraMs: sv('09:00') }))
    assert.equal(antes.vencidasHoy.length, 0)
    const despues = calcularAlertasJefaturaSup(datos({ ahoraMs: sv('12:30') }))
    assert.equal(despues.vencidasHoy.length, 2)
    assert.ok(despues.vencidasHoy.every((x) => x.sinRegistro))
  })

  it('en fin de semana no hay alertas de hoy', () => {
    const sab = '2026-12-12'
    const r = calcularAlertasJefaturaSup(datos({ hoy: sab, ahoraMs: sv('15:00', sab) }))
    assert.equal(r.vencidasHoy.length, 0)
  })
})

describe('alertas de jefatura: eficiencia del periodo cerrado', () => {
  it('marca rojo y amarillo con las metas y no repite supervisores en el total', () => {
    // Ciclo cerrado: 2026-11-26 a 2026-12-02. SUP2 con apertura y cierre tardíos todos los días.
    const dias = ['2026-11-26', '2026-11-27', '2026-11-30', '2026-12-01', '2026-12-02']
    const checklists = dias.flatMap((d) => [
      chk(SUP2, d, 'completo', '08:30', '19:00'),
      chk(SUP, d, 'completo', '06:50', '17:40'),
    ])
    const huddles = dias.flatMap((d) => [
      { fecha: d, supervisorEmail: SUP2, creadoEn: iso('08:40', d) },
      { fecha: d, supervisorEmail: SUP, creadoEn: iso('07:00', d) },
    ])
    const qa = dias.flatMap((d, i) =>
      ['08:00', '09:00', '10:00', '13:00', '14:00', '15:00'].map((h, j) => ({
        id: `q${i}-${j}`, folio: `q${i}-${j}`, fecha: d, agenteEmail: A1, evaluadorEmail: SUP, score: 90, aprobado: true, creadoEn: iso(h, d),
      }))
    )
    const r = calcularAlertasJefaturaSup(datos({ checklists, huddles, qa }))
    const sup2 = r.periodoAlertas.find((x) => x.email === SUP2)
    assert.ok(sup2, 'SUP2 debería requerir atención')
    assert.equal(sup2.semaforo, 'rojo')
    assert.equal(r.periodoAlertas.find((x) => x.email === SUP), undefined)
    const ids = new Set([...r.vencidasHoy.map((x) => x.email), ...r.periodoAlertas.map((x) => x.email)])
    assert.equal(r.total, ids.size)
  })
})

describe('revisión semanal de la jefatura (vence el jueves 15:00, no desaparece)', () => {
  it('el último jueves', () => {
    assert.equal(ultimoJuevesSup('2026-12-10'), '2026-12-10')
    assert.equal(ultimoJuevesSup('2026-12-08'), '2026-12-03')
    assert.equal(ultimoJuevesSup('2026-12-13'), '2026-12-10')
  })

  it('el jueves antes de las 15:00 está pendiente o próxima; después de las 15:00 está vencida y con hora límite 15:00', () => {
    const antes = tareasRevisionJefaturaSup({ hoy: '2026-12-10', ahoraMs: sv('10:00', '2026-12-10'), verificadas: {} })
    assert.equal(antes.length, 1)
    assert.ok(['pendiente', 'proxima'].includes(antes[0].estado))
    assert.equal(antes[0].horaLimite, '15:00')
    const despues = tareasRevisionJefaturaSup({ hoy: '2026-12-10', ahoraMs: sv('15:30', '2026-12-10'), verificadas: {} })
    assert.equal(despues[0].estado, 'vencida')
    assert.match(despues[0].detalle, /Vencida desde el jueves 10\/12\/2026 a las 15:00/)
  })

  it('sigue visible en rojo los días y semanas siguientes mientras no se verifique', () => {
    const viernes = tareasRevisionJefaturaSup({ hoy: '2026-12-11', ahoraMs: sv('09:00', '2026-12-11'), verificadas: {} })
    assert.deepEqual(viernes.map((t) => t.id), [idRevisionJefaturaSup('2026-12-10')])
    assert.equal(viernes[0].estado, 'vencida')
    const dosSemanas = tareasRevisionJefaturaSup({ hoy: '2026-12-24', ahoraMs: sv('09:00', '2026-12-24'), verificadas: {} })
    assert.deepEqual(dosSemanas.map((t) => t.id), [
      idRevisionJefaturaSup('2026-12-24'),
      idRevisionJefaturaSup('2026-12-17'),
      idRevisionJefaturaSup('2026-12-10'),
    ])
    assert.equal(dosSemanas[0].estado, 'pendiente') // el jueves 24 a las 09:00 aún no vence
    assert.equal(dosSemanas[1].estado, 'vencida')
    assert.equal(dosSemanas[2].estado, 'vencida')
  })

  it('al verificarla desaparece; la de esta semana verificada se muestra como hecha', () => {
    const r = tareasRevisionJefaturaSup({ hoy: '2026-12-24', ahoraMs: sv('18:00', '2026-12-24'), verificadas: { '2026-12-10': 'x', '2026-12-17': 'y' } })
    assert.deepEqual(r.map((t) => t.id), [idRevisionJefaturaSup('2026-12-24')])
    const hecha = tareasRevisionJefaturaSup({ hoy: '2026-12-24', ahoraMs: sv('18:00', '2026-12-24'), verificadas: { '2026-12-10': 'x', '2026-12-17': 'y', '2026-12-24': 'z' } })
    assert.equal(hecha.length, 1)
    assert.equal(hecha[0].estado, 'hecha')
  })

  it('solo cuentan las marcas del propio jefe', () => {
    const marcas = [
      { supervisorEmail: 'jefe@dominio.test', marcas: { 'revision-jefatura:2026-12-10': { en: 'a' } } },
      { supervisorEmail: 'otro@dominio.test', marcas: { 'revision-jefatura:2026-12-17': { en: 'b' } } },
      { supervisorEmail: 'jefe@dominio.test', marcas: { 'informe-semanal': { en: 'c' } } },
    ]
    assert.deepEqual(revisionesVerificadasSup(marcas, 'JEFE@dominio.test'), { '2026-12-10': 'a' })
    assert.equal(ID_TAREA_REVISION_JEFATURA, 'revision-jefatura')
  })
})

describe('eficiencia: días sin registro', () => {
  it('por defecto no cuenta; con la opción salen como no cumplidas', () => {
    const base = {
      desde: HOY, hasta: HOY, hoy: HOY, ahoraMs: sv('19:00'), metas: M, supervisores: P,
      checklists: [], huddles: [], qa: [], coachings: [], flashes: [], marcas: [], gestionesLargasPorDia: {},
    }
    const normal = calcularEficienciaSupervisoresSup(base)
    assert.equal(normal.filas.every((f) => f.registros.length === 0), true)
    const todos = calcularEficienciaSupervisoresSup(base, { incluirDiasSinRegistro: true })
    assert.ok(todos.filas.every((f) => f.incumplidas > 0))
  })
})
