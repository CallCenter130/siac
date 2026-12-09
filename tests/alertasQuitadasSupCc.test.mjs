import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  buscarAlertaQuitadaSup,
  contarQuitadasFilaSup,
  csvEficienciaSup,
  esTareaEquipoSup,
  idAlertaQuitadaSup,
  mapaAlertasQuitadasSup,
  objetivoTareaListaSup,
  textoAlertaQuitadaSup,
} from '../src/modules/supervision/lib/alertasQuitadasSupCc.ts'

const SUP = 'sup1@dominio.test'
const base = {
  fecha: '2026-12-08',
  tareaId: 'apertura',
  supervisorEmail: SUP,
  tipo: 'tarea',
  motivo: 'no_registrado',
  comentario: '',
  quitadaPorEmail: 'jefe@dominio.test',
  quitadaEn: '2026-12-09T15:40:00.000Z',
  activa: true,
}

describe('alertas quitadas por la jefatura', () => {
  it('id de documento con fecha, tarea y supervisor o equipo', () => {
    assert.equal(idAlertaQuitadaSup('2026-12-08', 'apertura', SUP), '2026-12-08_apertura_sup1_dominio_test')
    assert.equal(idAlertaQuitadaSup('2026-12-08', 'cortes-planta', ''), '2026-12-08_cortes-planta_equipo')
  })

  it('solo cuentan las activas; busca primero la del supervisor y luego la del equipo', () => {
    const inactiva = { ...base, activa: false, tareaId: 'huddle' }
    const equipo = { ...base, supervisorEmail: '', tareaId: 'cortes-planta' }
    const m = mapaAlertasQuitadasSup([base, inactiva, equipo])
    assert.ok(buscarAlertaQuitadaSup(m, '2026-12-08', 'apertura', SUP))
    assert.equal(buscarAlertaQuitadaSup(m, '2026-12-08', 'huddle', SUP), undefined)
    assert.ok(buscarAlertaQuitadaSup(m, '2026-12-08', 'cortes-planta', SUP))
    assert.equal(buscarAlertaQuitadaSup(m, '2026-12-07', 'apertura', SUP), undefined)
  })

  it('texto «Alerta quitada por … el …: motivo» en hora SV', () => {
    assert.equal(
      textoAlertaQuitadaSup({ ...base, comentario: 'Piso del lunes' }),
      'Alerta quitada por jefe@dominio.test el 09/12/2026 09:40: No se registró en la fecha y ya no se puede corregir · Piso del lunes'
    )
  })

  it('las tareas de equipo y la revisión de jefatura se guardan como equipo; las propias con el correo', () => {
    assert.ok(esTareaEquipoSup('cortes-planta'))
    assert.ok(esTareaEquipoSup('revision-jefatura:2026-12-10'))
    assert.ok(!esTareaEquipoSup('apertura'))
    assert.equal(objetivoTareaListaSup({ id: 'cortes-planta', titulo: 'Cortes', horaLimite: null }, '2026-12-09', 'Jefe@Dominio.test').supervisorEmail, '')
    const r = objetivoTareaListaSup({ id: 'revision-jefatura:2026-12-10', titulo: 'Revisión', horaLimite: null }, '2026-12-12', 'jefe@dominio.test')
    assert.equal(r.fecha, '2026-12-10')
    assert.equal(r.supervisorEmail, '')
    assert.equal(objetivoTareaListaSup({ id: 'apertura', titulo: 'Apertura', horaLimite: '07:00' }, '2026-12-09', 'Jefe@Dominio.test').supervisorEmail, 'jefe@dominio.test')
  })

  it('cuenta y exporta las alertas quitadas sin cambiar el resultado de la tarea', () => {
    const fila = {
      email: SUP,
      nombre: 'Sup Uno',
      registros: [
        { fecha: '2026-12-08', tareaId: 'apertura', titulo: 'Apertura de turno', estado: 'incumplida', horaLimite: '07:00', hechaMs: null, atrasoMin: null },
        { fecha: '2026-12-08', tareaId: 'huddle', titulo: 'Huddle', estado: 'a_tiempo', horaLimite: '07:10', hechaMs: null, atrasoMin: null },
      ],
    }
    const m = mapaAlertasQuitadasSup([base])
    assert.equal(contarQuitadasFilaSup(fila, m), 1)
    const csv = csvEficienciaSup([fila], m)
    const lineas = csv.replace('\ufeff', '').split('\r\n')
    assert.match(lineas[0], /alerta_quitada,quitada_por,quitada_el,motivo,comentario$/)
    assert.match(lineas[1], /Apertura de turno,07:00,,No cumplida,,Sí,jefe@dominio\.test,09\/12\/2026 09:40/)
    assert.match(lineas[2], /,No,,,,$/)
  })
})

import { METAS_SUPERVISION_DEFAULTS as M } from '../src/modules/supervision/lib/gestionSupervisionCc.ts'
import { calcularAlertasJefaturaSup } from '../src/modules/supervision/lib/alertasJefaturaSupCc.ts'

const HOY = '2026-12-08'
const sv = (hhmm, dia = HOY) => Date.parse(`${dia}T${hhmm}:00-06:00`)
const iso = (hhmm, dia = HOY) => new Date(sv(hhmm, dia)).toISOString()
const chk = (email, dia, fase, creado, actualizado = creado) => ({ fecha: dia, supervisorEmail: email, fase, creadoEn: iso(creado, dia), actualizadoEn: iso(actualizado, dia) })
function datosJef(extra = {}) {
  return {
    hoy: HOY,
    ahoraMs: sv('13:00'),
    metas: M,
    supervisores: [{ email: SUP, nombre: 'Sup Uno' }],
    checklists: [chk(SUP, HOY, 'apertura', '06:50')],
    huddles: [],
    qa: [],
    coachings: [],
    flashes: [],
    marcas: [],
    gestionesLargasPorDia: {},
    ...extra,
  }
}

describe('alertas de jefatura con alertas quitadas', () => {
  it('una tarea de hoy quitada sale de «Hoy, en vivo» y del total; expone el id de la tarea', () => {
    const antes = calcularAlertasJefaturaSup(datosJef())
    const v = antes.vencidasHoy.find((x) => x.email === SUP)
    assert.ok(v && v.tareasDetalle.length > 0)
    const quitadas = v.tareasDetalle.map((t) => ({ ...base, fecha: HOY, tareaId: t.tareaId }))
    const despues = calcularAlertasJefaturaSup(datosJef({ quitadas }))
    assert.equal(despues.vencidasHoy.length, 0)
    assert.equal(despues.total, 0)
  })

  it('una alerta de periodo quitada (ciclo cerrado) oculta al supervisor de «Último ciclo cerrado»', () => {
    const dias = ['2026-11-26', '2026-11-27', '2026-11-30', '2026-12-01', '2026-12-02']
    const checklists = dias.map((d) => chk(SUP, d, 'completo', '08:30', '19:00'))
    const antes = calcularAlertasJefaturaSup(datosJef({ checklists }))
    assert.ok(antes.periodoAlertas.some((x) => x.email === SUP))
    const q = { ...base, fecha: antes.periodo.desde, tareaId: 'periodo', tipo: 'periodo' }
    const despues = calcularAlertasJefaturaSup(datosJef({ checklists, quitadas: [q] }))
    assert.equal(despues.periodoAlertas.some((x) => x.email === SUP), false)
  })
})
