import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, it } from 'node:test'
import {
  cargarCabecerasIp,
  cargarIpsPermitidas,
  cargarPermitidos,
  revisarDirectorio,
  revisarTexto,
  revisarVersionados,
} from '../scripts/checks/anti-datos-personales.mjs'
import { conCandadoArbol } from './candadoArbol.mjs'

const permitidos = cargarPermitidos()

describe('escáner anti-datos', () => {
  it('acepta el DUI ficticio y dominios de ejemplo', () => {
    const texto = 'DUI 00000000-0 agente1@dominio.test cita@example.com'
    assert.deepEqual(revisarTexto(texto, 'fijo.txt', permitidos), [])
  })

  it('rechaza otro DUI sin devolver el valor', () => {
    const dui = ['12345678', '9'].join('-')
    const hallazgos = revisarTexto(`referencia ${dui}`, 'fijo.txt', permitidos)
    assert.equal(hallazgos.length, 1)
    assert.equal(hallazgos[0].ruta, 'fijo.txt')
    assert.equal(hallazgos[0].linea, 1)
    assert.equal(hallazgos[0].tipo, 'dui')
    assert.equal(JSON.stringify(hallazgos).includes(dui), false)
  })

  it('rechaza un correo fuera de la lista blanca sin devolver el valor', () => {
    const correo = ['alguien', 'gmail.com'].join('@')
    const hallazgos = revisarTexto(`aviso ${correo}`, 'fijo.txt', permitidos)
    assert.equal(hallazgos.length, 1)
    assert.equal(hallazgos[0].tipo, 'correo')
    assert.equal(JSON.stringify(hallazgos).includes(correo), false)
  })

  it('acepta un buzón de la lista blanca', () => {
    assert.deepEqual(
      revisarTexto('buzón callcenter@mtps.gob.sv', 'fijo.txt', permitidos),
      [],
    )
  })

  it('rechaza un subdominio que no es example.com ni dominio.test', () => {
    const correo = 'agente1@' + 'sub.example.com'
    const hallazgos = revisarTexto(correo, 'fijo.txt', permitidos)
    assert.equal(hallazgos.length, 1)
    assert.equal(hallazgos[0].tipo, 'correo')
  })

  it('en el árbol versionado una línea de licencia también cuenta', () => {
    const correo = ['autor', 'gmail.com'].join('@')
    const texto = ` * @author Ejemplo <${correo}>`
    assert.equal(revisarTexto(texto, 'fijo.txt', permitidos).length, 1)
    assert.deepEqual(
      revisarTexto(texto, 'dist/x.js', permitidos, { ignorarLicencia: true }),
      [],
    )
  })

  it('una línea minificada que menciona copyright no esconde un correo', () => {
    const correo = ['persona', 'gmail.com'].join('@')
    const linea = `copyright ${'x'.repeat(4000)}${correo}`
    const hallazgos = revisarTexto(linea, 'dist/app.js', permitidos, { ignorarLicencia: true })
    assert.equal(hallazgos.length, 1)
    assert.equal(hallazgos[0].tipo, 'correo')
    assert.equal(hallazgos[0].linea, 1)
    assert.equal(JSON.stringify(hallazgos).includes(correo), false)
    const trasComentario = `/* copyright */${'y'.repeat(4000)}${correo}`
    const tras = revisarTexto(trasComentario, 'dist/app.js', permitidos, { ignorarLicencia: true })
    assert.equal(tras.length, 1)
    assert.equal(tras[0].tipo, 'correo')
  })

  it('el correo que está dentro del comentario de licencia no se marca', () => {
    const correo = ['autor', 'gmail.com'].join('@')
    const linea = `/* Copyright (c) Ejemplo <${correo}> ${'x'.repeat(4000)} */`
    assert.deepEqual(
      revisarTexto(linea, 'dist/app.js', permitidos, { ignorarLicencia: true }),
      [],
    )
  })

  it('rechaza un código de cita con forma de identificador externo', () => {
    const codigo = ['D9', 'DEMO', 'C000000'].join('-')
    const hallazgos = revisarTexto(`voucher ${codigo}`, 'fijo.txt', permitidos)
    assert.equal(hallazgos.length, 1)
    assert.equal(hallazgos[0].tipo, 'cita')
    assert.equal(JSON.stringify(hallazgos).includes(codigo), false)
  })

  it('acepta el código de cita ficticio', () => {
    assert.deepEqual(revisarTexto('CITA-EJEMPLO-0001', 'fijo.txt', permitidos), [])
  })

  it('marca una IP privada en todo el árbol salvo la lista blanca explícita', () => {
    const ip = ['172', '16', '0', '1'].join('.')
    const lista = new Set(['export/MTPS-Chrome-Bridge/background.js'])
    const enDoc = revisarTexto(`planta ${ip}`, 'docs/TRACKING-F0.md', permitidos, {
      ipsPermitidas: lista,
    })
    assert.equal(enDoc.length, 1)
    assert.equal(enDoc[0].tipo, 'ip')
    assert.equal(enDoc[0].ruta, 'docs/TRACKING-F0.md')
    assert.equal(JSON.stringify(enDoc).includes(ip), false)
    const enCodigo = revisarTexto(`planta ${ip}`, 'src/core/pbxEnv.ts', permitidos, {
      ipsPermitidas: lista,
    })
    assert.equal(enCodigo.length, 1)
    assert.equal(enCodigo[0].tipo, 'ip')
    assert.deepEqual(
      revisarTexto(`planta ${ip}`, 'export/MTPS-Chrome-Bridge/background.js', permitidos, {
        ipsPermitidas: lista,
      }),
      [],
    )
  })

  it('la lista blanca de IP nombra archivos técnicos y no documentos', () => {
    const rutas = cargarIpsPermitidas()
    assert.equal(rutas.has('export/MTPS-Chrome-Bridge/background.js'), true)
    assert.equal(rutas.has('scripts/aplicarCspPbx.mjs'), true)
    assert.equal(rutas.has('docs/TRACKING-F0.md'), false)
    assert.equal(rutas.has('src/core/pbxEnv.ts'), false)
    assert.equal(rutas.has('docs/pbx-telefonia-csp.md'), false)
    assert.equal(rutas.has('firebase.json'), false)
    const cabeceras = cargarCabecerasIp()
    const csp = cabeceras.find((c) => c.ruta === 'firebase.json')
    assert.ok(csp)
    assert.deepEqual(csp.contieneTodas, ['frame-src', 'connect-src'])
  })

  it('en firebase.json la IP solo pasa en la cabecera CSP', () => {
    const ip = ['172', '16', '0', '1'].join('.')
    const cabeceras = cargarCabecerasIp()
    const enCsp = revisarTexto(
      `connect-src 'self'; frame-src 'self' http://${ip}`,
      'firebase.json',
      permitidos,
      { cabecerasIp: cabeceras, ipsPermitidas: new Set() },
    )
    assert.deepEqual(enCsp, [])
    const fuera = revisarTexto(`"host": "${ip}"`, 'firebase.json', permitidos, {
      cabecerasIp: cabeceras,
      ipsPermitidas: new Set(),
    })
    assert.equal(fuera.length, 1)
    assert.equal(fuera[0].tipo, 'ip')
    const soloUna = revisarTexto(`frame-src http://${ip}`, 'firebase.json', permitidos, {
      cabecerasIp: cabeceras,
      ipsPermitidas: new Set(),
    })
    assert.equal(soloUna.length, 1)
  })

  it('no pasa si el directorio no existe', () => {
    const dir = join(tmpdir(), `siac-scan-ausente-${process.pid}`)
    const resultado = revisarDirectorio(dir, permitidos, dir)
    assert.equal(resultado.estado, 'ausente')
    assert.deepEqual(resultado.hallazgos, [])
  })

  it('no pasa si el directorio está vacío', () => {
    const dir = mkdtempSync(join(tmpdir(), 'siac-scan-vacio-'))
    try {
      mkdirSync(join(dir, 'vacia'))
      const resultado = revisarDirectorio(dir, permitidos, dir)
      assert.equal(resultado.estado, 'vacio')
      assert.deepEqual(resultado.hallazgos, [])
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('el CLI falla si la carpeta no existe o está vacía', () => {
    const ausente = spawnSync(process.execPath, [
      'scripts/checks/anti-datos-personales.mjs',
      '--dir',
      join(tmpdir(), `siac-cli-ausente-${process.pid}`),
    ], { encoding: 'utf8' })
    assert.notEqual(ausente.status, 0)
    assert.match(ausente.stderr, /directorio ausente/)

    const vacio = mkdtempSync(join(tmpdir(), 'siac-cli-vacio-'))
    try {
      const corrida = spawnSync(process.execPath, [
        'scripts/checks/anti-datos-personales.mjs',
        '--dir',
        vacio,
      ], { encoding: 'utf8' })
      assert.notEqual(corrida.status, 0)
      assert.match(corrida.stderr, /directorio vacío/)
    } finally {
      rmSync(vacio, { recursive: true, force: true })
    }
  })

  it('el árbol versionado no tiene hallazgos', () => {
    const hallazgos = conCandadoArbol(() => revisarVersionados())
    assert.deepEqual(
      hallazgos.map((h) => `${h.ruta}:${h.linea} ${h.tipo}`),
      [],
    )
  })
})
