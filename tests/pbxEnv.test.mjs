import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { pbxDesdeEnv } from '../src/core/pbxEnv.ts'

describe('pbxDesdeEnv', () => {
  it('usa el valor del build si viene', () => {
    assert.equal(pbxDesdeEnv(' https://pbx.mtps.gob.sv ', 'http://10.0.0.1'), 'https://pbx.mtps.gob.sv')
  })

  it('cae al host LAN si la variable está vacía', () => {
    assert.equal(pbxDesdeEnv('  ', 'http://172.16.0.1'), 'http://172.16.0.1')
  })
})
