import test from 'node:test'
import assert from 'node:assert/strict'
import {
  CATALOGO_PAUSAS_CC,
  bolsaDeRegistroCc,
  bolsasPorFraccionCc,
  calcularExcedidoSeg,
  estadoBolsaPausaCc,
  getDefinicionPausaCc,
  limiteFraccionPausaCc,
  puedeIniciarPausaCc,
  textoBolsaPausaCc,
  validarMinutosSolicitadosBolsa,
  maxMinutosSolicitablesBolsa,
  sugerenciaMinutosBolsa,
  limiteFraccionSolicitadaMin,
  textoSolicitudBolsaCc,
} from '../src/modules/callcenter/lib/pausasCc'
import {
  defaultsConfigPausas,
  definicionesDesdeConfig,
  normalizarConfigPausas,
} from '../src/modules/pausas/lib/configPausas'

const T0 = Date.parse('2026-12-07T14:00:00.000Z')
const iso = (min) => new Date(T0 + min * 60000).toISOString()

/** Fracción de descanso terminada de `min` minutos, iniciada `desde` minutos después de T0. */
function frac(id, desde, min, extra = {}) {
  const def = getDefinicionPausaCc('DESCANSO')
  return {
    id,
    fecha: '2026-12-07',
    agenteEmail: 'agente@dominio.test',
    tipo: 'DESCANSO',
    label: def.label,
    categoria: def.categoria,
    modoFormulario: def.modoFormulario,
    bloqueaFormulario: def.bloqueaFormulario,
    estadoAgenteActivo: def.estadoAgenteActivo,
    startedAt: iso(desde),
    endedAt: iso(desde + min),
    duracionSeg: min * 60,
    limiteMin: null,
    maxPorDia: null,
    bolsaDiariaMin: 30,
    authEstado: 'AUTORIZADA',
    ...extra,
  }
}

test('Descanso de fábrica: bolsa de 30 min diarios, sin cupo por cantidad, con autorización', () => {
  const d = CATALOGO_PAUSAS_CC.find((x) => x.codigo === 'DESCANSO')
  assert.equal(d.bolsaDiariaMin, 30)
  assert.equal(d.maxPorDia, null)
  assert.equal(d.duracionMaxMin, null)
  assert.equal(d.requiereAutorizacion, true)
  assert.equal(
    d.descripcion,
    'Bolsa de 30 minutos diarios, en las fracciones que necesites. Requiere autorización del supervisor.'
  )
})

test('Ejemplo del usuario: 5 + 5 + 10 → 20 usados, 10 restantes; otro 10 permitido; luego bloqueado', () => {
  const rows = []
  // 1.ª fracción: 5 min, límite = 30
  let lim = limiteFraccionPausaCc(rows, 'DESCANSO', T0)
  assert.equal(lim.limiteMin, 30)
  rows.push(frac('a', 0, 5, { limiteMin: lim.limiteMin }))

  // 2.ª: 5 min, límite = 25
  lim = limiteFraccionPausaCc(rows, 'DESCANSO', T0 + 60 * 60000)
  assert.equal(lim.limiteMin, 25)
  assert.equal(puedeIniciarPausaCc(rows, 'DESCANSO', T0 + 60 * 60000).ok, true)
  rows.push(frac('b', 60, 5, { limiteMin: lim.limiteMin }))

  // 3.ª: 10 min, límite = 20
  lim = limiteFraccionPausaCc(rows, 'DESCANSO', T0 + 120 * 60000)
  assert.equal(lim.limiteMin, 20)
  rows.push(frac('c', 120, 10, { limiteMin: lim.limiteMin }))

  const e = estadoBolsaPausaCc(rows, 'DESCANSO')
  assert.equal(e.usadoSeg, 20 * 60)
  assert.equal(e.restanteSeg, 10 * 60)
  assert.equal(e.agotada, false)
  assert.equal(textoBolsaPausaCc(e), 'Bolsa de 30 min: usados 20:00 · restan 10:00')

  // 4.ª: otro 10 permitido, límite = 10
  const c4 = puedeIniciarPausaCc(rows, 'DESCANSO', T0 + 180 * 60000)
  assert.equal(c4.ok, true)
  lim = limiteFraccionPausaCc(rows, 'DESCANSO', T0 + 180 * 60000)
  assert.equal(lim.limiteMin, 10)
  rows.push(frac('d', 180, 10, { limiteMin: lim.limiteMin }))

  // Bolsa agotada: bloqueado con mensaje claro
  const c5 = puedeIniciarPausaCc(rows, 'DESCANSO', T0 + 240 * 60000)
  assert.equal(c5.ok, false)
  assert.equal(c5.motivo, 'Ya usaste tus 30 minutos de descanso de hoy.')

  // Ninguna fracción excedió
  for (const r of rows) assert.equal(calcularExcedidoSeg(r.duracionSeg, r.limiteMin), 0, r.id)
})

test('Fracción de 12 min cuando quedan 10 → 2 min excedidos', () => {
  const rows = [frac('a', 0, 5), frac('b', 60, 5), frac('c', 120, 10)]
  const lim = limiteFraccionPausaCc(rows, 'DESCANSO')
  assert.equal(lim.limiteMin, 10)
  const cuarta = frac('d', 180, 12, { limiteMin: lim.limiteMin })
  assert.equal(calcularExcedidoSeg(cuarta.duracionSeg, cuarta.limiteMin), 2 * 60)
  const bolsas = bolsasPorFraccionCc([...rows, cuarta])
  assert.equal(bolsas.get('d').usadoAntesSeg, 20 * 60)
  assert.equal(bolsas.get('d').limiteMin, 10)
  assert.equal(bolsas.get('d').usadoSeg, 32 * 60)
  assert.equal(bolsas.get('d').restanteSeg, 0)
  const b = bolsaDeRegistroCc(cuarta)
  assert.equal(b.usadoAntesSeg, 20 * 60)
  assert.equal(b.restanteSeg, 0)
})

test('La fracción en curso consume bolsa con lo transcurrido; pendientes no suman pero bloquean otra solicitud', () => {
  const rows = [frac('a', 0, 5)]
  const enCurso = frac('b', 60, 0, { endedAt: undefined, duracionSeg: undefined })
  const e = estadoBolsaPausaCc([...rows, enCurso], 'DESCANSO', T0 + 63 * 60000)
  assert.equal(e.usadoSeg, 8 * 60)
  const bloq = puedeIniciarPausaCc([...rows, enCurso], 'DESCANSO', T0 + 63 * 60000)
  assert.equal(bloq.ok, false)
  assert.match(bloq.motivo, /en curso/)

  const pend = frac('p', 90, 0, { endedAt: undefined, duracionSeg: undefined, authEstado: 'PENDIENTE' })
  const e2 = estadoBolsaPausaCc([...rows, pend], 'DESCANSO', T0 + 200 * 60000)
  assert.equal(e2.usadoSeg, 5 * 60)
  const bloq2 = puedeIniciarPausaCc([...rows, pend], 'DESCANSO', T0 + 200 * 60000)
  assert.equal(bloq2.ok, false)
  assert.match(bloq2.motivo, /pendiente de autorización/)

  const rech = frac('r', 100, 20, { authEstado: 'RECHAZADA', duracionSeg: 0 })
  assert.equal(estadoBolsaPausaCc([...rows, rech], 'DESCANSO').usadoSeg, 5 * 60)
})

test('Fracciones en segundos: 7:30 usados → quedan 22:30 de bolsa', () => {
  const rows = [frac('a', 0, 7.5)]
  const lim = limiteFraccionPausaCc(rows, 'DESCANSO')
  assert.equal(lim.limiteMin, 22.5)
})

test('Registros anteriores al cambio (límite 15 por pausa) no se reinterpretan como bolsa', () => {
  const viejo = frac('v', 0, 16, { bolsaDiariaMin: undefined, limiteMin: 15 })
  assert.equal(bolsasPorFraccionCc([viejo]).size, 0)
  assert.equal(bolsaDeRegistroCc(viejo), null)
  assert.equal(calcularExcedidoSeg(viejo.duracionSeg, viejo.limiteMin), 60)
})

test('Admin de pausas: documento guardado antes de la bolsa con Descanso 2×15 → pasa a bolsa 30', () => {
  const fab = defaultsConfigPausas('CC')
  const guardado = {
    area: 'CC',
    tipos: fab.tipos.map((t) =>
      t.codigo === 'DESCANSO' ? { ...t, maxPorDia: 2, duracionMaxMin: 15, bolsaDiariaMin: undefined } : t
    ),
    tiposAutorizacion: ['DESCANSO'],
    autorizanRoles: fab.autorizanRoles,
    alertaExcesoMin: 0,
  }
  for (const t of guardado.tipos) {
    if (t.bolsaDiariaMin === undefined) delete t.bolsaDiariaMin
    // Documento de una versión anterior: aún no existía `alSuperarCantidad`.
    delete t.alSuperarCantidad
  }
  const cfg = normalizarConfigPausas('CC', guardado)
  const desc = cfg.tipos.find((t) => t.codigo === 'DESCANSO')
  assert.equal(desc.bolsaDiariaMin, 30)
  assert.equal(desc.maxPorDia, null, 'el 2 viejo no debe empezar a limitar la bolsa')
  const def = definicionesDesdeConfig(cfg).find((d) => d.codigo === 'DESCANSO')
  assert.equal(def.bolsaDiariaMin, 30)
  assert.equal(def.maxPorDia, null)
  assert.match(def.descripcion, /Bolsa de 30 minutos diarios/)
})

test('Admin de pausas: si el administrador quitó la bolsa (null explícito) se respeta', () => {
  const fab = defaultsConfigPausas('CC')
  const guardado = {
    area: 'CC',
    tipos: fab.tipos.map((t) =>
      t.codigo === 'DESCANSO' ? { ...t, maxPorDia: 2, duracionMaxMin: 15, bolsaDiariaMin: null } : t
    ),
    tiposAutorizacion: ['DESCANSO'],
    autorizanRoles: fab.autorizanRoles,
    alertaExcesoMin: 0,
  }
  const desc = normalizarConfigPausas('CC', guardado).tipos.find((t) => t.codigo === 'DESCANSO')
  assert.equal(desc.bolsaDiariaMin, null)
  assert.equal(desc.maxPorDia, 2)
})

test('Minutos solicitados: validación entero 1..lo que queda de la bolsa', () => {
  assert.equal(validarMinutosSolicitadosBolsa('', 30 * 60).ok, false)
  assert.equal(validarMinutosSolicitadosBolsa(0, 30 * 60).ok, false)
  assert.equal(validarMinutosSolicitadosBolsa(2.5, 30 * 60).ok, false)
  assert.equal(validarMinutosSolicitadosBolsa('5', 30 * 60).minutos, 5)
  assert.equal(validarMinutosSolicitadosBolsa(10, 10 * 60).ok, true)
  const mas = validarMinutosSolicitadosBolsa(11, 10 * 60)
  assert.equal(mas.ok, false)
  assert.match(mas.motivo, /Solo quedan 10:00/)
  // Quedan 30 s: se permite pedir 1 min (el límite real será 30 s).
  assert.equal(maxMinutosSolicitablesBolsa(30), 1)
  assert.equal(validarMinutosSolicitadosBolsa(1, 30).ok, true)
})

test('Sugerencia por defecto: 5 si quedan más de 5; si no, lo que queda', () => {
  assert.equal(sugerenciaMinutosBolsa(30 * 60), 5)
  assert.equal(sugerenciaMinutosBolsa(6 * 60), 5)
  assert.equal(sugerenciaMinutosBolsa(5 * 60), 5)
  assert.equal(sugerenciaMinutosBolsa(3 * 60), 3)
  assert.equal(sugerenciaMinutosBolsa(20), 1)
  assert.equal(sugerenciaMinutosBolsa(0), 0)
})

test('Límite de la fracción = minutos solicitados; la bolsa descuenta el tiempo real usado', () => {
  // Pide 5, usa 3 → sin exceso; bolsa: 3 usados, 27 restantes.
  const a = frac('a', 0, 3, { minutosSolicitados: 5, limiteMin: 5, bolsaRestanteSegAlInicio: 30 * 60 })
  assert.equal(calcularExcedidoSeg(a.duracionSeg, a.limiteMin), 0)
  const ba = bolsaDeRegistroCc(a)
  assert.equal(ba.usadoSeg, 3 * 60)
  assert.equal(ba.restanteSeg, 27 * 60)
  // Siguiente fracción: quedan 27 de bolsa.
  assert.equal(limiteFraccionPausaCc([a], 'DESCANSO').limiteMin, 27)

  // Pide 5, usa 7 → 2 min excedidos aunque la bolsa tenga más.
  const b = frac('b', 60, 7, { minutosSolicitados: 5, limiteMin: 5, bolsaRestanteSegAlInicio: 27 * 60 })
  assert.equal(calcularExcedidoSeg(b.duracionSeg, b.limiteMin), 2 * 60)
})

test('Al autorizar, si la bolsa restante bajó por debajo de lo solicitado, el límite se ajusta', () => {
  assert.equal(limiteFraccionSolicitadaMin(10, 10 * 60), 10)
  assert.equal(limiteFraccionSolicitadaMin(10, 8 * 60), 8)
  assert.equal(limiteFraccionSolicitadaMin(null, 8 * 60), 8)
})

test('Tarjeta del supervisor: «Solicita 5 min (restan 25:00 de 30)»', () => {
  const previas = frac('a', 0, 5, { minutosSolicitados: 5, limiteMin: 5, bolsaRestanteSegAlInicio: 30 * 60 })
  const pend = frac('p', 60, 0, {
    endedAt: undefined,
    duracionSeg: undefined,
    authEstado: 'PENDIENTE',
    minutosSolicitados: 5,
    limiteMin: 5,
    bolsaRestanteSegAlInicio: 25 * 60,
  })
  assert.equal(textoSolicitudBolsaCc(pend), 'Solicita 5 min (restan 25:00 de 30)')
  assert.equal(textoSolicitudBolsaCc(previas), 'Solicita 5 min (restan 30:00 de 30)')
  const sinSolicitud = frac('v', 0, 5, { limiteMin: 30 })
  assert.equal(textoSolicitudBolsaCc(sinSolicitud), null)
})
