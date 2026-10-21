import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import {
  alertasParaCintillo,
  clavesAcuseLectura,
  loadAcusesLocales,
  markAcuseLocal,
} from '../src/modules/alertas/lib/cintilloAlertas.ts'

function vista(partial) {
  return {
    id: 'manual:cesion',
    origen: 'manual',
    titulo: 'CERRAR CESION',
    mensaje: 'Lea y confirme',
    seccion: 'Call Center',
    mostrarCintillo: true,
    accion: { tipo: 'confirmar_lectura' },
    prioridad: 1,
    requireAck: true,
    alertaId: 'cesion',
    ...partial,
  }
}

describe('cintillo de alertas', () => {
  it('«Leer y confirmar» sale del cintillo solo con acuse de ese usuario', () => {
    const alertas = [
      vista({ id: 'manual:cesion', alertaId: 'cesion', titulo: 'CERRAR CESION' }),
      vista({
        id: 'manual:ley',
        alertaId: 'ley',
        titulo: 'Ley y Reglamento del Seguro Social',
      }),
    ]
    const visibles = alertasParaCintillo(alertas, {
      acksConfirmados: new Set(['cesion']),
      acksHydrated: true,
      vistas: new Set(),
    })
    assert.deepEqual(
      visibles.map((a) => a.alertaId),
      ['ley']
    )
  })

  it('no reabre un requireAck mientras los acuses no hidratan', () => {
    const visibles = alertasParaCintillo([vista({})], {
      acksConfirmados: new Set(),
      acksHydrated: false,
      vistas: new Set(),
    })
    assert.equal(visibles.length, 0)
  })

  it('un aviso sin acuse sale al marcarlo visto y sigue siendo la misma alerta', () => {
    const a = vista({
      id: 'auto:mantenimiento',
      origen: 'automatica',
      requireAck: false,
      alertaId: undefined,
      accion: { tipo: 'ruta', to: '/mantenimiento' },
      titulo: 'Modo mantenimiento',
    })
    const antes = alertasParaCintillo([a], {
      acksConfirmados: new Set(),
      acksHydrated: true,
      vistas: new Set(),
    })
    const despues = alertasParaCintillo([a], {
      acksConfirmados: new Set(),
      acksHydrated: true,
      vistas: new Set(['auto:mantenimiento']),
    })
    assert.equal(antes.length, 1)
    assert.equal(despues.length, 0)
  })

  it('ignora alertas que no van al cintillo', () => {
    const visibles = alertasParaCintillo([vista({ mostrarCintillo: false })], {
      acksConfirmados: new Set(),
      acksHydrated: true,
      vistas: new Set(),
    })
    assert.equal(visibles.length, 0)
  })

  it('solo cuenta atendido + confirmar_lectura', () => {
    const keys = clavesAcuseLectura([
      { alertaKey: 'cesion', tipo: 'atendido', accion: 'confirmar_lectura' },
      { alertaKey: 'ley', tipo: 'visto', accion: 'abrir' },
      { alertaKey: 'otra', tipo: 'atendido', accion: 'atender' },
      { alertaKey: '  ', tipo: 'atendido', accion: 'confirmar_lectura' },
      { alertaKey: 'cesion', tipo: 'atendido', accion: 'confirmar_lectura' },
    ])
    assert.deepEqual(keys, ['cesion'])
  })

  const prevStorage = globalThis.localStorage
  afterEach(() => {
    if (prevStorage === undefined) {
      delete globalThis.localStorage
    } else {
      globalThis.localStorage = prevStorage
    }
  })

  it('el acuse local queda por uid y sobrevive un reload de este navegador', () => {
    const mem = new Map()
    globalThis.localStorage = {
      getItem: (k) => (mem.has(k) ? mem.get(k) : null),
      setItem: (k, v) => {
        mem.set(k, String(v))
      },
      removeItem: (k) => {
        mem.delete(k)
      },
    }
    markAcuseLocal('uid-joaquin', 'cesion')
    assert.equal(loadAcusesLocales('uid-joaquin').has('cesion'), true)
    assert.equal(loadAcusesLocales('uid-otro').has('cesion'), false)
  })
})
