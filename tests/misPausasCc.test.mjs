import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  clampFechaNoFutura,
  desplazarFechaYmd,
  duracionMostradaPausaFila,
  esPausaSinTiempoCc,
  fechasEntreYmd,
  puedeAvanzarFecha,
  rangoUltimosNDias,
  textoFinPausaFila,
  textoInicioPausaFila,
} from '../src/modules/callcenter/lib/misPausasCc'
import {
  etiquetaAutorizacionPausaCc,
  getDefinicionPausaCc,
  resumirPausasCc,
} from '../src/modules/callcenter/lib/pausasCc'

function mk(over) {
  const def = getDefinicionPausaCc(over.tipo || 'DESCANSO')
  return {
    id: over.id || 'p1',
    fecha: over.fecha || '2026-12-03',
    agenteEmail: 'ana@dominio.test',
    tipo: def.codigo,
    label: def.label,
    categoria: def.categoria,
    modoFormulario: def.modoFormulario,
    bloqueaFormulario: def.bloqueaFormulario,
    estadoAgenteActivo: def.estadoAgenteActivo,
    startedAt: over.startedAt || '2026-12-03T18:00:00.000Z',
    limiteMin: def.duracionMaxMin,
    maxPorDia: def.maxPorDia,
    ...over,
  }
}

test('desplazarFechaYmd y fechasEntreYmd recorren el calendario sin sesgo de zona', () => {
  assert.equal(desplazarFechaYmd('2026-12-03', -1), '2026-12-02')
  assert.equal(desplazarFechaYmd('2026-12-01', -1), '2026-11-30')
  assert.equal(desplazarFechaYmd('2026-12-31', 1), '2027-01-01')
  assert.deepEqual(fechasEntreYmd('2026-12-01', '2026-12-03'), [
    '2026-12-01',
    '2026-12-02',
    '2026-12-03',
  ])
  assert.throws(() => fechasEntreYmd('2026-12-03', '2026-12-01'))
  assert.throws(() => fechasEntreYmd('ayer', '2026-12-01'))
})

test('No se puede consultar una fecha futura; últimos 7 días incluye hoy', () => {
  const hoy = '2026-12-03'
  assert.equal(clampFechaNoFutura('2026-12-10', hoy), '2026-12-03')
  assert.equal(clampFechaNoFutura('2026-11-30', hoy), '2026-11-30')
  assert.equal(clampFechaNoFutura('invalida', hoy), hoy)
  assert.equal(puedeAvanzarFecha('2026-12-02', hoy), true)
  assert.equal(puedeAvanzarFecha('2026-12-03', hoy), false)
  assert.equal(puedeAvanzarFecha('2026-12-04', hoy), false)
  assert.deepEqual(rangoUltimosNDias(hoy, 7), { desde: '2026-11-27', hasta: '2026-12-03' })
  assert.deepEqual(rangoUltimosNDias(hoy, 1), { desde: hoy, hasta: hoy })
})

test('Filas del modal: autorización, inicio/fin y duración (pendiente no cuenta tiempo)', () => {
  const pendiente = mk({
    id: 'pend',
    authEstado: 'PENDIENTE',
    solicitadoEn: '2026-12-03T17:30:00.000Z',
    startedAt: '2026-12-03T17:30:00.000Z',
  })
  const autorizada = mk({
    id: 'ok',
    authEstado: 'AUTORIZADA',
    autorizadoPorEmail: 'jefe@dominio.test',
    startedAt: '2026-12-03T18:00:00.000Z',
    endedAt: '2026-12-03T18:10:00.000Z',
    duracionSeg: 600,
  })
  const rechazada = mk({
    id: 'no',
    authEstado: 'RECHAZADA',
    autorizadoPorEmail: 'jefe@dominio.test',
    rechazoMotivo: 'Alta demanda',
    startedAt: '2026-12-03T16:00:00.000Z',
    endedAt: '2026-12-03T16:01:00.000Z',
    duracionSeg: 0,
  })
  const bano = mk({
    id: 'bano',
    tipo: 'BANO',
    startedAt: '2026-12-03T15:00:00.000Z',
    endedAt: '2026-12-03T15:06:00.000Z',
    duracionSeg: 360,
  })

  assert.equal(esPausaSinTiempoCc(pendiente), true)
  assert.equal(duracionMostradaPausaFila(pendiente).texto, '—')
  assert.equal(textoFinPausaFila(pendiente), 'Pendiente')
  assert.match(textoInicioPausaFila(pendiente), /\d{2}:\d{2}:\d{2}/)
  assert.equal(etiquetaAutorizacionPausaCc(pendiente), 'Pendiente de autorización')
  assert.equal(etiquetaAutorizacionPausaCc(autorizada), 'Autorizada por jefe@dominio.test')
  assert.equal(etiquetaAutorizacionPausaCc(rechazada), 'Rechazada por jefe@dominio.test')
  assert.equal(duracionMostradaPausaFila(autorizada).texto, '10:00')
  assert.equal(duracionMostradaPausaFila(bano).texto, '06:00')

  const resumen = resumirPausasCc([pendiente, autorizada, rechazada, bano])
  assert.equal(resumen.total, 2)
  assert.equal(resumen.tiempoTotalSeg, 600 + 360)
  const tipos = resumen.porTipo.map((t) => t.tipo).sort()
  assert.deepEqual(tipos, ['BANO', 'DESCANSO'])
})

test('El botón «Mis pausas» está junto al control de pausa y el modal se abre también en pausa activa', () => {
  const control = readFileSync(
    new URL('../src/modules/callcenter/components/ControlPausasCc.tsx', import.meta.url),
    'utf8'
  )
  const modal = readFileSync(
    new URL('../src/modules/callcenter/components/ModalMisPausasCc.tsx', import.meta.url),
    'utf8'
  )
  const api = readFileSync(new URL('../src/modules/callcenter/api/pausasCc.ts', import.meta.url), 'utf8')

  assert.equal((control.match(/Mis pausas/g) || []).length, 2, 'un botón por estado (activa e inactiva)')
  assert.match(control, /ModalMisPausasCc/)
  assert.match(control, /historialAbierto/)
  // El botón no está condicionado a la ausencia de pausa o de solicitud pendiente.
  assert.doesNotMatch(
    control,
    /!pausaActiva[\s\S]{0,80}Mis pausas|!pendiente[\s\S]{0,80}Mis pausas/
  )
  assert.match(modal, /Últimos 7 días/)
  assert.match(modal, /Total del día/)
  assert.match(modal, /Totales por tipo/)
  assert.match(modal, /type="date"/)
  assert.match(modal, /max=\{hoy\}/)
  assert.match(api, /export async function fetchPausasRangoAgenteCc/)
  assert.match(api, /fetchPausasDiaAgenteCc/)
})
