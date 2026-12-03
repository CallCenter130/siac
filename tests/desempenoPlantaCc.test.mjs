import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  horaSvAhora,
  minutoSvAhora,
  parseDesempenoHtmlCc,
  slotActivoAhora,
  slotParaCapturaManual,
  slotPendienteParaCapturarAhora,
} from '../src/modules/callcenter/lib/desempenoPlantaCc.ts'

describe('desempenoPlantaCc', () => {
  it('parsea las 9 métricas de cmstat correctamente', () => {
    const html = `
      <table><tr>
        <th>1,234</th><th>1,180</th><th>54</th>
        <th>9</th><th>195</th><th>2</th>
        <th>95.6%</th><th>78.4%</th><th>88.1%</th>
      </tr></table>
      <p>02/12/2026</p>
      <div>Datos desde las 06:00 hasta las 11:00</div>
    `
    const res = parseDesempenoHtmlCc(html)
    assert.ok(res)
    assert.deepEqual(res.metricas, {
      totalLlamadas: 1234,
      contestadas: 1180,
      noContestadas: 54,
      agentesConectados: 9,
      tmoSeg: 195,
      llamadasEspera: 2,
      accesibilidadPct: 95.6,
      ocupacionPct: 78.4,
      nivelServicioPct: 88.1,
    })
    assert.equal(res.rangoDatos, '06:00 hasta las 11:00')
  })

  it('selecciona el slot pendiente incluso fuera de los primeros 12 minutos de la hora', () => {
    // 05:30 SV (UTC-6 -> 11:30Z): antes del primer slot 06:00
    const d0530 = new Date('2026-12-02T11:30:00Z')
    assert.equal(horaSvAhora(d0530), 5)
    assert.equal(slotActivoAhora(12, d0530), null)
    assert.equal(slotPendienteParaCapturarAhora([], 12, d0530), null)

    // 09:05 SV (15:05Z): dentro de ventana del slot 09
    const d0905 = new Date('2026-12-02T15:05:00Z')
    assert.equal(horaSvAhora(d0905), 9)
    assert.equal(minutoSvAhora(d0905), 5)
    assert.equal(slotActivoAhora(12, d0905)?.id, '09')
    assert.equal(slotPendienteParaCapturarAhora([], 12, d0905)?.id, '09')

    // 11:15 SV (17:15Z): fuera de ventana 09:00-09:11, pero 09 no fue guardado aún -> lo recupera
    const d1115 = new Date('2026-12-02T17:15:00Z')
    assert.equal(slotActivoAhora(12, d1115), null)
    assert.equal(slotPendienteParaCapturarAhora([], 12, d1115)?.id, '09')
    // Si 09 ya está guardado, no vuelve a pedir captura a las 11:15
    assert.equal(slotPendienteParaCapturarAhora([{ slot: '09' }], 12, d1115), null)
    // Si ya se guardó 13 a las 13:02, tampoco intenta rellenar 06/09 con datos de la tarde
    const d1420 = new Date('2026-12-02T20:20:00Z')
    assert.equal(slotPendienteParaCapturarAhora([{ slot: '13' }], 12, d1420), null)
    assert.equal(slotParaCapturaManual(d1420).id, '13')
  })
})
