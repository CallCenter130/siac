import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'
import { createRequire } from 'node:module'

import {
  canVerRankingEmbebibleCc,
  diaRankingVigente,
  estadoAccesoRankingCc,
} from '../src/modules/callcenter/lib/rankingEmbebibleCc.ts'

const requerir = createRequire(import.meta.url)
/** minimatch es el mismo glob que usa el emulador de Hosting (superstatic); exporta distinto según versión. */
const mm = requerir('minimatch')
const minimatch = mm.minimatch || mm

const base = { ready: true, profileReady: true, isAuthenticated: true, isStaffRegistered: true }

describe('acceso a /ranking-cc', () => {
  it('permite agente CC, supervisión, jefatura, ADMIN y ROOT', () => {
    for (const rol of ['AGENTE_CC', 'SUPERVISOR_CC', 'JEFE_CC', 'ADMIN', 'ROOT']) {
      assert.equal(canVerRankingEmbebibleCc([rol]), true, rol)
      assert.equal(estadoAccesoRankingCc({ ...base, roles: [rol] }), 'ok', rol)
    }
  })

  it('niega otros roles de personal, sin roles y sin perfil', () => {
    for (const rol of ['VENTANILLA', 'AUDITOR', 'CORREO_CC', 'NORMATIVA', 'ADMIN_SEDE', 'SUPERVISOR']) {
      assert.equal(estadoAccesoRankingCc({ ...base, roles: [rol] }), 'sin_permiso', rol)
    }
    assert.equal(canVerRankingEmbebibleCc([]), false)
    assert.equal(canVerRankingEmbebibleCc(undefined), false)
  })

  it('sin sesión nunca llega a ok y espera a que cargue la sesión y el perfil', () => {
    assert.equal(estadoAccesoRankingCc({ ...base, ready: false, roles: ['ROOT'] }), 'cargando')
    assert.equal(estadoAccesoRankingCc({ ...base, isAuthenticated: false, roles: ['ROOT'] }), 'sin_sesion')
    assert.equal(estadoAccesoRankingCc({ ...base, profileReady: false, roles: ['ROOT'] }), 'cargando')
    assert.equal(estadoAccesoRankingCc({ ...base, isStaffRegistered: false, roles: ['ROOT'] }), 'sin_registro')
  })
})

describe('relevo de día de /ranking-cc (America/El_Salvador, UTC-6)', () => {
  it('cambia de día a las 00:00 locales, no a las 00:00 UTC', () => {
    assert.equal(diaRankingVigente(new Date('2026-12-16T05:59:59Z')), '2026-12-15')
    assert.equal(diaRankingVigente(new Date('2026-12-16T06:00:00Z')), '2026-12-16')
    assert.equal(diaRankingVigente(new Date('2026-12-15T23:30:00Z')), '2026-12-15')
  })
})

describe('firebase.json: cabeceras de /ranking-cc', () => {
  const cfg = JSON.parse(readFileSync('firebase.json', 'utf8'))
  const headers = cfg.hosting.headers
  const conSeguridad = headers.filter((h) => h.headers.some((x) => x.key === 'Content-Security-Policy'))
  const valor = (h, k) => h.headers.find((x) => x.key === k)?.value
  const aplican = (ruta) => conSeguridad.filter((h) => minimatch(ruta, h.source))

  it('toda ruta recibe exactamente una regla de seguridad (no depende del orden de Hosting)', () => {
    const rutas = ['/', '/tv', '/kiosco', '/login', '/index.html', '/assets/a.js', '/identity.json', '/ranking-cc', '/ranking-cc/', '/ranking-ccx', '/supervision/ranking-cc/x']
    for (const r of rutas) assert.equal(aplican(r).length, 1, r)
  })

  it('solo /ranking-cc se puede enmarcar: sin X-Frame-Options y con frame-ancestors propio', () => {
    for (const r of ['/ranking-cc', '/ranking-cc/']) {
      const [h] = aplican(r)
      assert.equal(valor(h, 'X-Frame-Options'), undefined, r)
      const csp = valor(h, 'Content-Security-Policy')
      assert.match(csp, /frame-ancestors 'self' file:;/)
      assert.doesNotMatch(csp, /frame-ancestors[^;]*\*/)
    }
    for (const r of ['/', '/tv', '/kiosco', '/login', '/index.html', '/ranking-ccx']) {
      const [h] = aplican(r)
      assert.equal(valor(h, 'X-Frame-Options'), 'SAMEORIGIN', r)
      assert.match(valor(h, 'Content-Security-Policy'), /frame-ancestors 'self';/, r)
    }
  })

  it('la CSP de /ranking-cc es la global salvo frame-ancestors y el marcador PBX', () => {
    const [glob] = aplican('/tv')
    const [rank] = aplican('/ranking-cc')
    const norm = (c) => c.replace(" file:;", ';').replace(' __SIAC_PBX_FRAME_SRC__', '')
    assert.equal(norm(valor(rank, 'Content-Security-Policy')), norm(valor(glob, 'Content-Security-Policy')))
    const sinCsp = (h) => h.headers.filter((x) => !['Content-Security-Policy', 'X-Frame-Options'].includes(x.key))
    assert.deepEqual(sinCsp(rank), sinCsp(glob))
  })

  it('la raíz / lleva las mismas cabeceras de seguridad que el resto', () => {
    const [raiz] = aplican('/')
    const [glob] = aplican('/tv')
    assert.deepEqual(raiz.headers, glob.headers)
  })
})
