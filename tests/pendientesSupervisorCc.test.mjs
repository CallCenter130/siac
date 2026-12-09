import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { METAS_SUPERVISION_DEFAULTS as M } from '../src/modules/supervision/lib/gestionSupervisionCc.ts'
import {
  agruparGestionesLargasSup,
  calcularPendientesSup,
  consultaColaboradorSup,
  horaRevisionCierreSup,
  limiteMsSup,
  resumirPendientesSup,
} from '../src/modules/supervision/lib/pendientesSupervisorCc.ts'

const SUP = 'sup1@dominio.test'
const A1 = 'agente1@dominio.test'
const A2 = 'agente2@dominio.test'
const HOY = '2026-12-08' // martes
const sv = (hhmm, dia = HOY) => Date.parse(`${dia}T${hhmm}:00-06:00`)

function base(extra = {}) {
  return {
    hoy: HOY,
    ahoraMs: sv('08:00'),
    email: SUP,
    esSupervisorOperativo: true,
    metas: M,
    checklists: [],
    huddles: [],
    cortesHechos: [],
    qa: [],
    coachings: [],
    agentes: [],
    capturas: [],
    flashes: [],
    incidentes: [],
    pausasPendientes: [],
    gestionesLargas: [],
    marcas: {},
    ...extra,
  }
}
const por = (tareas, id) => tareas.find((t) => t.id === id)
function qa(id, agente, hhmm, extra = {}) {
  return {
    id,
    folio: id,
    fecha: HOY,
    agenteEmail: agente,
    evaluadorEmail: SUP,
    score: 90,
    aprobado: true,
    creadoEn: new Date(sv(hhmm)).toISOString(),
    ...extra,
  }
}

describe('pendientes del supervisor: horas límite', () => {
  it('apertura y huddle vencen a las 07:00 y 07:10 si no hay registro', () => {
    const t = calcularPendientesSup(base({ ahoraMs: sv('08:00') }))
    assert.equal(por(t, 'apertura').estado, 'vencida')
    assert.equal(por(t, 'huddle').estado, 'vencida')
    assert.equal(por(t, 'apertura').horaLimite, '07:00')
  })

  it('antes de la hora: próxima si faltan ≤ 30 min, pendiente si faltan más', () => {
    const a = calcularPendientesSup(base({ ahoraMs: sv('06:45') }))
    assert.equal(por(a, 'apertura').estado, 'proxima')
    const b = calcularPendientesSup(base({ ahoraMs: sv('06:00') }))
    assert.equal(por(b, 'apertura').estado, 'pendiente')
  })

  it('apertura y huddle quedan hechos con el checklist y el huddle de hoy', () => {
    const t = calcularPendientesSup(
      base({
        checklists: [{ fecha: HOY, supervisorEmail: SUP, fase: 'apertura' }],
        huddles: [{ fecha: HOY, supervisorEmail: SUP }],
      })
    )
    assert.equal(por(t, 'apertura').estado, 'hecha')
    assert.equal(por(t, 'huddle').estado, 'hecha')
    assert.equal(por(t, 'cierre').estado, 'pendiente')
  })

  it('el cierre se da por hecho con fase cierre o completo y vence a fin de jornada', () => {
    const sin = calcularPendientesSup(base({ ahoraMs: sv('18:30') }))
    assert.equal(por(sin, 'cierre').estado, 'vencida')
    const con = calcularPendientesSup(
      base({ ahoraMs: sv('18:30'), checklists: [{ fecha: HOY, supervisorEmail: SUP, fase: 'completo' }] })
    )
    assert.equal(por(con, 'cierre').estado, 'hecha')
  })

  it('un checklist de ayer no cuenta', () => {
    const t = calcularPendientesSup(base({ checklists: [{ fecha: '2026-12-07', supervisorEmail: SUP, fase: 'completo' }] }))
    assert.equal(por(t, 'apertura').estado, 'vencida')
  })
})

describe('pendientes del supervisor: QA y retroalimentación', () => {
  it('cuenta los QA propios de la mañana y de la tarde por hora de registro', () => {
    const t = calcularPendientesSup(
      base({
        ahoraMs: sv('13:00'),
        qa: [
          qa('q1', A1, '09:00'),
          qa('q2', A2, '10:30'),
          qa('q3', 'agente3@dominio.test', '11:59'),
          qa('q4', 'agente4@dominio.test', '13:30', { evaluadorEmail: 'otro@dominio.test' }),
          qa('q5', 'agente5@dominio.test', '12:30'),
        ],
      })
    )
    const m = por(t, 'qa-manana')
    assert.equal(m.estado, 'hecha')
    assert.equal(m.progreso, '3/3')
    const tarde = por(t, 'qa-tarde')
    assert.equal(tarde.progreso, '1/3')
    assert.equal(tarde.estado, 'pendiente')
  })

  it('QA de la mañana incompleto pasa a vencida después del corte', () => {
    const t = calcularPendientesSup(base({ ahoraMs: sv('12:01'), qa: [qa('q1', A1, '09:00')] }))
    assert.equal(por(t, 'qa-manana').estado, 'vencida')
    assert.equal(por(t, 'qa-manana').progreso, '1/3')
  })

  it('cobertura: lista a quien no tiene monitoreo (de cualquier supervisor) y vence a las 17:30', () => {
    assert.equal(horaRevisionCierreSup(M), '17:30')
    const agentes = [
      { email: A1, nombre: 'Agente Uno' },
      { email: A2, nombre: 'Agente Dos' },
    ]
    const t = calcularPendientesSup(
      base({ ahoraMs: sv('17:40'), agentes, qa: [qa('q1', A1, '09:00', { evaluadorEmail: 'otro@dominio.test' })] })
    )
    const c = por(t, 'cobertura-qa')
    assert.equal(c.estado, 'vencida')
    assert.equal(c.progreso, '1/2')
    assert.match(c.detalle, /Agente Dos/)
    assert.doesNotMatch(c.detalle, /Agente Uno/)
  })

  it('retroalimentación pendiente de un QA reprobado se resuelve con un coaching', () => {
    const reprobado = qa('q1', A1, '09:00', { aprobado: false, score: 70, coachingRequerido: true })
    const sin = calcularPendientesSup(base({ ahoraMs: sv('18:30'), qa: [reprobado] }))
    assert.equal(por(sin, 'retro-qa').estado, 'vencida')
    const con = calcularPendientesSup(
      base({
        ahoraMs: sv('18:30'),
        qa: [reprobado],
        coachings: [{ id: 'c1', folio: 'c1', fechaSesion: HOY, agenteEmail: A1, coachEmail: SUP, monitoreoIds: ['q1'] }],
      })
    )
    assert.equal(por(con, 'retro-qa').estado, 'hecha')
    // Sin ningún QA hoy no hay tarea de retroalimentación.
    assert.equal(por(calcularPendientesSup(base()), 'retro-qa'), undefined)
  })
})

describe('pendientes del supervisor: equipo y operación', () => {
  it('cortes de planta: roja si un corte pasado no se guardó, pendiente si solo falta el siguiente', () => {
    const roja = calcularPendientesSup(base({ ahoraMs: sv('09:20'), cortesHechos: ['09'] }))
    const c = por(roja, 'cortes-planta')
    assert.equal(c.estado, 'vencida')
    assert.match(c.detalle, /06:00/)
    const ok = calcularPendientesSup(base({ ahoraMs: sv('09:20'), cortesHechos: ['06', '09'] }))
    assert.equal(por(ok, 'cortes-planta').estado, 'pendiente')
    assert.equal(por(ok, 'cortes-planta').progreso, '2/5')
    const dentroDeGracia = calcularPendientesSup(base({ ahoraMs: sv('09:10'), cortesHechos: ['06'] }))
    assert.equal(por(dentroDeGracia, 'cortes-planta').estado, 'pendiente')
    const todos = calcularPendientesSup(base({ ahoraMs: sv('19:00'), cortesHechos: ['06', '09', '13', '15', '18'] }))
    assert.equal(por(todos, 'cortes-planta').estado, 'hecha')
  })

  it('solicitudes de pausa: roja si esperan más de 5 min, próxima si no, hecha si no hay', () => {
    const ahoraMs = sv('10:00')
    const iso = (min) => new Date(ahoraMs - min * 60_000).toISOString()
    assert.equal(por(calcularPendientesSup(base({ ahoraMs })), 'pausas-pendientes').estado, 'hecha')
    const nueva = calcularPendientesSup(base({ ahoraMs, pausasPendientes: [{ id: 'p1', agenteEmail: A1, solicitadoEn: iso(2) }] }))
    assert.equal(por(nueva, 'pausas-pendientes').estado, 'proxima')
    const vieja = calcularPendientesSup(
      base({ ahoraMs, pausasPendientes: [{ id: 'p1', agenteEmail: A1, solicitadoEn: iso(2) }, { id: 'p2', agenteEmail: A2, solicitadoEn: iso(6) }] })
    )
    assert.equal(por(vieja, 'pausas-pendientes').estado, 'vencida')
    assert.match(por(vieja, 'pausas-pendientes').detalle, /1 con más de 5 min/)
  })

  it('franja con llamadas perdidas sin flash ni incidente vence a los 30 min', () => {
    const capturas = [
      { fecha: HOY, bucket: '1000', noContestadas: 2 },
      { fecha: HOY, bucket: '1015', noContestadas: 6 },
    ]
    const dentro = calcularPendientesSup(base({ ahoraMs: sv('10:20'), capturas }))
    assert.equal(por(dentro, 'alertas-planta').estado, 'proxima')
    const fuera = calcularPendientesSup(base({ ahoraMs: sv('10:50'), capturas }))
    assert.equal(por(fuera, 'alertas-planta').estado, 'vencida')
    const reaccion = calcularPendientesSup(
      base({ ahoraMs: sv('10:50'), capturas, flashes: [{ fecha: HOY, supervisorEmail: SUP, creadoEn: new Date(sv('10:25')).toISOString() }] })
    )
    assert.equal(por(reaccion, 'alertas-planta').estado, 'hecha')
  })

  it('incidentes abiertos: rojos si pasan de 72 h', () => {
    const inc = (creado, estado = 'abierto') => ({ folio: 'i', fecha: HOY, registradoPor: SUP, estado, creadoEn: creado })
    const ahoraMs = sv('10:00')
    const reciente = calcularPendientesSup(base({ ahoraMs, incidentes: [inc(new Date(ahoraMs - 3600_000).toISOString())] }))
    assert.equal(por(reciente, 'incidentes-abiertos').estado, 'pendiente')
    const viejo = calcularPendientesSup(base({ ahoraMs, incidentes: [inc(new Date(ahoraMs - 80 * 3600_000).toISOString())] }))
    assert.equal(por(viejo, 'incidentes-abiertos').estado, 'vencida')
    const cerrado = calcularPendientesSup(base({ ahoraMs, incidentes: [inc(new Date(ahoraMs - 80 * 3600_000).toISOString(), 'cerrado')] }))
    assert.equal(por(cerrado, 'incidentes-abiertos').estado, 'hecha')
  })
})

describe('pendientes del supervisor: gestiones largas', () => {
  const g = (id, email, seg) => ({ id, ticket: `CC_${id}`, agenteEmail: email, duracionCapturaSeg: seg, registradoEn: new Date(sv('10:00')).toISOString() })

  it('agrupa por colaborador y descarta lo que no pasó de 7 min', () => {
    const r = agruparGestionesLargasSup([g('1', A1, 500), g('2', A1, 2400), g('3', A2, 419), g('4', A2, 420), g('5', '', 900)])
    assert.equal(r.length, 2)
    assert.equal(r[0].agenteEmail, A1)
    assert.equal(r[0].cantidad, 2)
    assert.equal(r[0].maxSeg, 2400)
    assert.equal(r[0].promedioSeg, 1450)
    assert.equal(r[0].gestiones[0].id, '2')
    assert.equal(r[1].cantidad, 1)
    assert.equal(r[1].nombre, 'Agente2')
  })

  it('la tarea se resuelve con la marca «ya las revisé» y reaparece si hay más', () => {
    const largas = [g('1', A1, 500), g('2', A2, 900)]
    const t = calcularPendientesSup(base({ ahoraMs: sv('15:00'), gestionesLargas: largas }))
    assert.equal(por(t, 'gestiones-largas').estado, 'pendiente')
    assert.equal(por(t, 'gestiones-largas').manual, true)
    const revisada = calcularPendientesSup(base({ ahoraMs: sv('18:00'), gestionesLargas: largas, marcas: { 'gestiones-largas': 2 } }))
    assert.equal(por(revisada, 'gestiones-largas').estado, 'hecha')
    const nueva = calcularPendientesSup(
      base({ ahoraMs: sv('18:00'), gestionesLargas: [...largas, g('3', A1, 600)], marcas: { 'gestiones-largas': 2 } })
    )
    assert.equal(por(nueva, 'gestiones-largas').estado, 'vencida')
    const ninguna = calcularPendientesSup(base({ ahoraMs: sv('18:00') }))
    assert.equal(por(ninguna, 'gestiones-largas').estado, 'hecha')
  })

  it('arma la búsqueda @usuario para Consulta de gestiones', () => {
    assert.equal(consultaColaboradorSup('Agente01@mtps.gob.sv'), '@agente01')
    assert.equal(consultaColaboradorSup(''), '')
  })
})

describe('pendientes del supervisor: roles, días y orden', () => {
  it('ADMIN/ROOT no reciben las tareas personales del supervisor', () => {
    const t = calcularPendientesSup(base({ esSupervisorOperativo: false }))
    for (const id of ['apertura', 'huddle', 'qa-manana', 'qa-tarde', 'cierre', 'cobertura-qa', 'retro-qa']) {
      assert.equal(por(t, id), undefined, id)
    }
    assert.ok(por(t, 'cortes-planta'))
    assert.ok(por(t, 'pausas-pendientes'))
  })

  it('en fin de semana solo quedan las tareas continuas', () => {
    const sab = '2026-12-12'
    const t = calcularPendientesSup(base({ hoy: sab, ahoraMs: sv('10:00', sab) }))
    assert.deepEqual(t.map((x) => x.id).sort(), ['gestiones-largas', 'incidentes-abiertos', 'pausas-pendientes'])
  })

  it('el jueves agrega el informe semanal y el KPI, que se marcan a mano', () => {
    const jue = '2026-12-10'
    const t = calcularPendientesSup(base({ hoy: jue, ahoraMs: sv('12:30', jue) }))
    assert.equal(por(t, 'informe-semanal').estado, 'vencida')
    assert.equal(por(t, 'informe-semanal').manual, true)
    const marcado = calcularPendientesSup(
      base({ hoy: jue, ahoraMs: sv('12:30', jue), marcas: { 'informe-semanal': 1, 'kpi-semana-cerrada': 1 } })
    )
    assert.equal(por(marcado, 'informe-semanal').estado, 'hecha')
    assert.equal(por(marcado, 'kpi-semana-cerrada').estado, 'hecha')
    assert.equal(por(calcularPendientesSup(base()), 'informe-semanal'), undefined)
  })

  it('ordena: vencidas, próximas, pendientes y hechas; resume y cuenta lo accionable', () => {
    const t = calcularPendientesSup(base({ ahoraMs: sv('08:00'), huddles: [{ fecha: HOY, supervisorEmail: SUP }] }))
    const orden = ['vencida', 'proxima', 'pendiente', 'hecha']
    const idx = t.map((x) => orden.indexOf(x.estado))
    assert.deepEqual(idx, [...idx].sort((a, b) => a - b))
    const r = resumirPendientesSup(t)
    assert.equal(r.total, t.length)
    assert.equal(r.accionables, r.vencidas + r.proximas)
    assert.ok(r.vencidas >= 1)
    assert.equal(r.hechas, t.filter((x) => x.estado === 'hecha').length)
  })

  it('limiteMsSup', () => {
    assert.equal(limiteMsSup(HOY, '07:00'), Date.parse('2026-12-08T13:00:00.000Z'))
  })
})

import {
  calcularEficienciaSupervisoresSup,
  diasEficienciaSup,
  rangoEficienciaDefecto,
} from '../src/modules/supervision/lib/eficienciaSupervisorCc.ts'

describe('eficiencia de supervisores (jefatura)', () => {
  const P1 = { email: SUP, nombre: 'Sup Uno' }
  const P2 = { email: 'sup2@dominio.test', nombre: 'Sup Dos' }
  const iso = (hhmm, dia = HOY) => new Date(sv(hhmm, dia)).toISOString()
  function ef(extra = {}) {
    return calcularEficienciaSupervisoresSup({
      desde: HOY,
      hasta: HOY,
      hoy: HOY,
      ahoraMs: sv('19:00'),
      metas: M,
      supervisores: [P1, P2],
      checklists: [],
      huddles: [],
      qa: [],
      coachings: [],
      flashes: [],
      marcas: [],
      gestionesLargasPorDia: {},
      ...extra,
    })
  }
  const fila = (r, email) => r.filas.find((f) => f.email === email)
  const reg = (f, id) => f.registros.find((x) => x.tareaId === id)

  it('rango por defecto: 7 días; solo días hábiles transcurridos y máx. 14', () => {
    assert.deepEqual(rangoEficienciaDefecto('2026-12-08'), { desde: '2026-12-02', hasta: '2026-12-08' })
    assert.deepEqual(diasEficienciaSup('2026-12-04', '2026-12-09', '2026-12-08'), ['2026-12-04', '2026-12-07', '2026-12-08'])
    assert.equal(diasEficienciaSup('2026-10-01', '2026-12-08', '2026-12-08').length, 14)
  })

  it('clasifica a tiempo, tarde y no cumplida contra la hora límite y calcula los porcentajes', () => {
    const r = ef({
      checklists: [
        // apertura a las 06:55 (a tiempo), cierre a las 18:20 (tarde)
        { fecha: HOY, supervisorEmail: SUP, fase: 'completo', creadoEn: iso('06:55'), actualizadoEn: iso('18:20') },
      ],
      huddles: [{ fecha: HOY, supervisorEmail: SUP, creadoEn: iso('07:25') }], // tarde (+15)
      qa: [qa('q1', A1, '08:00'), qa('q2', A2, '09:00'), qa('q3', 'agente3@dominio.test', '10:00')],
    })
    const f = fila(r, SUP)
    assert.equal(reg(f, 'apertura').estado, 'a_tiempo')
    assert.equal(reg(f, 'huddle').estado, 'tarde')
    assert.equal(reg(f, 'huddle').atrasoMin, 15)
    assert.equal(reg(f, 'qa-manana').estado, 'a_tiempo')
    assert.equal(reg(f, 'qa-tarde').estado, 'incumplida')
    assert.equal(reg(f, 'cierre').estado, 'tarde')
    assert.equal(reg(f, 'cierre').atrasoMin, 20)
    assert.equal(f.aTiempo, 2)
    assert.equal(f.tarde, 2)
    assert.equal(f.incumplidas, 1)
    assert.equal(f.eficienciaPct, 40)
    assert.equal(f.cumplimientoPct, 80)
    assert.equal(f.atrasoPromMin, 18)
    assert.equal(f.semaforo, 'rojo')
    assert.equal(f.diasEnTurno, 1)
  })

  it('un supervisor sin actividad ese día no suma tareas ni se penaliza', () => {
    const r = ef({ huddles: [{ fecha: HOY, supervisorEmail: SUP, creadoEn: iso('07:05') }] })
    const f2 = fila(r, P2.email)
    assert.equal(f2.diasEnTurno, 0)
    assert.equal(f2.registros.length, 0)
    assert.equal(f2.eficienciaPct, null)
    assert.equal(f2.semaforo, 'sin_datos')
  })

  it('las tareas cuya hora no llega aún quedan pendientes y no entran al porcentaje', () => {
    const r = ef({
      ahoraMs: sv('06:50'),
      checklists: [{ fecha: HOY, supervisorEmail: SUP, fase: 'apertura', creadoEn: iso('06:48') }],
    })
    const f = fila(r, SUP)
    assert.equal(f.aTiempo, 1)
    assert.equal(f.incumplidas, 0)
    assert.ok(f.pendientes >= 3)
    assert.equal(f.eficienciaPct, 100)
  })

  it('retroalimentación: mismo día es a tiempo; al día siguiente, tarde; sin coaching, no cumplida', () => {
    const reprobado = qa('q1', A1, '09:00', { aprobado: false, coachingRequerido: true })
    const base2 = { checklists: [{ fecha: HOY, supervisorEmail: SUP, fase: 'apertura', creadoEn: iso('06:50') }], qa: [reprobado] }
    const coach = (fechaSesion, hhmm) => ({ id: 'c1', folio: 'c1', fechaSesion, agenteEmail: A1, coachEmail: SUP, monitoreoIds: ['q1'], creadoEn: new Date(sv(hhmm, fechaSesion)).toISOString() })
    assert.equal(reg(fila(ef({ ...base2, coachings: [coach(HOY, '15:00')] }), SUP), 'retro-qa').estado, 'a_tiempo')
    assert.equal(reg(fila(ef({ ...base2, coachings: [coach('2026-12-09', '08:00')] }), SUP), 'retro-qa').estado, 'tarde')
    assert.equal(reg(fila(ef(base2), SUP), 'retro-qa').estado, 'incumplida')
  })

  it('marcas manuales: se acreditan a quien las marcó y, si nadie las marcó, quedan sin responsable', () => {
    const marca = (email, tarea, hhmm, extra = {}) => ({ fecha: HOY, supervisorEmail: email, marcas: { [tarea]: { en: iso(hhmm), ...extra } } })
    const ok = ef({ gestionesLargasPorDia: { [HOY]: 2 }, marcas: [marca(SUP, 'gestiones-largas', '17:10', { revisadas: 2 })] })
    assert.equal(reg(fila(ok, SUP), 'gestiones-largas').estado, 'a_tiempo')
    assert.equal(ok.sinResponsable.length, 0)
    const tarde = ef({ gestionesLargasPorDia: { [HOY]: 2 }, marcas: [marca(SUP, 'gestiones-largas', '18:10', { revisadas: 2 })] })
    assert.equal(reg(fila(tarde, SUP), 'gestiones-largas').estado, 'tarde')
    const nadie = ef({ gestionesLargasPorDia: { [HOY]: 2 } })
    assert.equal(nadie.sinResponsable.length, 1)
    assert.equal(nadie.sinResponsable[0].estado, 'incumplida')
    const parcial = ef({ gestionesLargasPorDia: { [HOY]: 3 }, marcas: [marca(SUP, 'gestiones-largas', '17:10', { revisadas: 2 })] })
    assert.equal(parcial.sinResponsable.length, 1)
  })

  it('el jueves exige informe y KPI; la marca de otro supervisor los resuelve', () => {
    const jue = '2026-12-10'
    const r = calcularEficienciaSupervisoresSup({
      desde: jue, hasta: jue, hoy: jue, ahoraMs: sv('15:00', jue), metas: M, supervisores: [P1, P2],
      checklists: [], huddles: [], qa: [], coachings: [], flashes: [], gestionesLargasPorDia: {},
      marcas: [{ fecha: jue, supervisorEmail: P2.email, marcas: { 'informe-semanal': { en: iso('11:30', jue) }, 'kpi-semana-cerrada': { en: iso('12:40', jue) } } }],
    })
    const f2 = r.filas.find((f) => f.email === P2.email)
    assert.equal(f2.registros.find((x) => x.tareaId === 'informe-semanal').estado, 'a_tiempo')
    assert.equal(f2.registros.find((x) => x.tareaId === 'kpi-semana-cerrada').estado, 'tarde')
    assert.equal(r.sinResponsable.length, 0)
  })

  it('ordena de menor a mayor eficiencia', () => {
    const r = ef({
      checklists: [
        { fecha: HOY, supervisorEmail: SUP, fase: 'completo', creadoEn: iso('06:55'), actualizadoEn: iso('17:50') },
        { fecha: HOY, supervisorEmail: P2.email, fase: 'completo', creadoEn: iso('09:00'), actualizadoEn: iso('19:00') },
      ],
    })
    assert.equal(r.filas[0].email, P2.email)
  })
})
