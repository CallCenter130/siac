import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { datosAlertaParaBitacora } from '../src/modules/alertas/lib/bitacoraAlerta.ts'
import { MOTIVOS_ACCESO } from '../src/core/ticketMotivo.ts'
import { MOTIVOS_ALERTA } from '../src/modules/alertas/lib/motivosAlerta.ts'

describe('bitácora de alertas', () => {
  it('guarda el conteo de la audiencia y quita la lista', () => {
    const preparado = datosAlertaParaBitacora({
      titulo: 'Aviso',
      audienceSnapshot: [
        { uid: 'u1', email: 'a@example.com', nombre: 'Persona Ejemplo' },
        { uid: 'u2', email: 'b@example.com', nombre: 'Otra Persona' },
      ],
    })
    assert.equal(preparado.data.audienceSnapshotCount, 2)
    assert.equal('audienceSnapshot' in preparado.data, false)
    assert.deepEqual(preparado.quitarClaves, ['audienceSnapshot'])
    assert.equal(JSON.stringify(preparado).includes('a@example.com'), false)
  })

  it('usa una lista de motivos distinta a la de acceso', () => {
    assert.equal(MOTIVOS_ALERTA.includes('publicar alerta'), true)
    assert.equal(MOTIVOS_ALERTA.includes('alta'), false)
    assert.equal(MOTIVOS_ACCESO.includes('publicar alerta'), false)
  })
})
