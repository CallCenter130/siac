import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import fs from 'node:fs'
import { describe, it } from 'node:test'
import vm from 'node:vm'

function cargarVerificador() {
  const code = fs.readFileSync(new URL('../gas/siac/SiacJwtVerify.js', import.meta.url), 'utf8')
  const context = {
    Utilities: {
      DigestAlgorithm: { SHA_256: 'SHA_256' },
      computeDigest(_alg, value) {
        return [...crypto.createHash('sha256').update(Buffer.from(String(value))).digest()]
      },
      base64Decode(s) {
        return [...Buffer.from(String(s), 'base64')]
      },
    },
    UrlFetchApp: {},
    CacheService: {},
    PropertiesService: {},
  }
  vm.createContext(context)
  vm.runInContext(code, context)
  return context.siacVerifyRs256Pkcs1_
}

describe('siacVerifyRs256Pkcs1_', () => {
  const verify = cargarVerificador()
  const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 })
  const jwk = publicKey.export({ format: 'jwk' })
  const header = Buffer.from(JSON.stringify({ alg: 'RS256', kid: 'k1' })).toString('base64url')
  const payload = Buffer.from(JSON.stringify({ iss: 'https://firebaseappcheck.googleapis.com/1' })).toString(
    'base64url'
  )
  const input = `${header}.${payload}`
  const sig = crypto.sign('RSA-SHA256', Buffer.from(input), privateKey).toString('base64url')

  it('acepta una firma RS256 real', () => {
    assert.equal(verify(input, sig, jwk.n, jwk.e), true)
  })

  it('rechaza un payload alterado', () => {
    assert.equal(verify(`${input}x`, sig, jwk.n, jwk.e), false)
  })

  it('rechaza otra clave', () => {
    const otra = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 }).publicKey.export({ format: 'jwk' })
    assert.equal(verify(input, sig, otra.n, otra.e), false)
  })
})
