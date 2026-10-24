/**
 * #25 — migración completa de atusEspejo (GAS) y escritor estricto de batchWrite.
 * Se carga el .js de GAS en un contexto aislado con stubs. Datos sintéticos.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'
import vm from 'node:vm'

function cargar(archivos, extra = {}) {
  const logs = []
  const props = {}
  const ctx = {
    Logger: { log: (m) => logs.push(String(m)) },
    LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock: () => {} }) },
    PropertiesService: {
      getScriptProperties: () => ({
        getProperty: (k) => (k in props ? props[k] : null),
        setProperty: (k, v) => {
          props[k] = v
        },
      }),
    },
    getProp: (k) => (k in props ? props[k] : null),
    fmtDate: () => '2026-01-01 00:00:00',
    ...extra,
  }
  vm.createContext(ctx)
  for (const f of archivos) vm.runInContext(readFileSync(f, 'utf8'), ctx, { filename: f })
  return { ctx, logs, props }
}

function docsSinteticos(n) {
  const out = []
  for (let i = 0; i < n; i++) {
    const id = `DUI-${String(100000000 + i)}`
    out.push({ id, data: { keyAtus: id, nombre: 'ANA MARIA LOPEZ GARCIA', tipoDoc: 'DUI-', docNorm: String(100000000 + i), registrado: true }, updateTime: 'T1' })
  }
  return out
}

function entorno(docs, { fallar = () => false } = {}) {
  const escrituras = []
  const stubs = {
    _siacFsProjectId: () => 'p',
    _siacFsDatabaseId: () => 'siac',
    _siacFsFromFields_: (f) => f,
    siacFsRunQuery_: (q) => {
      const antes = q.startAt?.values?.[0]?.referenceValue?.split('/').pop() || ''
      const desde = antes ? docs.findIndex((d) => d.id === antes) + 1 : 0
      return docs.slice(desde, desde + q.limit).map((d) => ({
        document: { name: `projects/p/databases/siac/documents/atusEspejo/${d.id}`, fields: d.data, updateTime: d.updateTime },
      }))
    },
    siacFsBatchSetEstricto: (writes) => {
      const fallidos = []
      let count = 0
      for (const w of writes) {
        if (fallar(w)) fallidos.push({ docId: w.docId, code: 13, message: 'x' })
        else {
          escrituras.push(w)
          count++
        }
      }
      return { success: !fallidos.length, count, fallidos }
    },
  }
  const env = cargar(['gas/atus/MigrarEspejoAtus.js'], stubs)
  return { ...env, escrituras }
}

describe('migración de atusEspejo — formato', () => {
  it('el nombre corto sale del nombre completo y el documento deja de tener `nombre`', () => {
    const { ctx } = entorno([])
    const plan = ctx._migraEspejoPlanDocumento_('DUI-1', { keyAtus: 'DUI-1', nombre: 'ANA MARIA LOPEZ GARCIA', registrado: true, fuente: 'ATUS_SHEET' }, 'AHORA')
    assert.equal(plan.accion, 'migrar')
    assert.equal(plan.data.nombreCorto, 'ANA L.')
    assert.deepEqual(Object.keys(plan.data).sort(), ['actualizadoEn', 'fuente', 'keyAtus', 'nombreCorto', 'registrado'])
    assert.equal(ctx._migraEspejoNombreCortoDesdeCompleto_('ANA LOPEZ'), 'ANA L.')
    assert.equal(ctx._migraEspejoNombreCortoDesdeCompleto_('ANA'), 'ANA')
    assert.equal(ctx._migraEspejoNombreCortoDesdeCompleto_(''), '')
  })

  it('un documento ya migrado no se toca', () => {
    const { ctx } = entorno([])
    const plan = ctx._migraEspejoPlanDocumento_('DUI-1', { keyAtus: 'DUI-1', registrado: true, nombreCorto: 'ANA L.', actualizadoEn: 'x', fuente: 'ATUS_SHEET' }, 'AHORA')
    assert.equal(plan.accion, 'ok')
  })

  it('un documento con nombreCorto pero con campos viejos se limpia conservando el corto', () => {
    const { ctx } = entorno([])
    const plan = ctx._migraEspejoPlanDocumento_('DUI-1', { keyAtus: 'DUI-1', registrado: true, nombreCorto: 'ANA L.', nombre: 'ANA LOPEZ' }, 'AHORA')
    assert.equal(plan.accion, 'migrar')
    assert.equal(plan.data.nombreCorto, 'ANA L.')
    assert.equal('nombre' in plan.data, false)
  })
})

describe('migración de atusEspejo — recorrido completo', () => {
  it('por defecto es simulación: cuenta todo y no escribe ni mueve el cursor', () => {
    const { ctx, escrituras, props } = entorno(docsSinteticos(1250))
    const r = ctx.migrarEspejoAtus({})
    assert.equal(r.dryRun, true)
    assert.equal(r.revisados, 1250)
    assert.equal(r.aMigrar, 1250)
    assert.equal(r.migrados, 0)
    assert.equal(r.terminado, true)
    assert.equal(escrituras.length, 0)
    assert.equal('ATUS_ESPEJO_MIGRA_CURSOR' in props, false)
  })

  it('aplicar migra TODOS los documentos, más de los 500 del sync diario', () => {
    const { ctx, escrituras } = entorno(docsSinteticos(1250))
    const r = ctx.migrarEspejoAtusAplicar({})
    assert.equal(r.migrados, 1250)
    assert.equal(r.terminado, true)
    assert.equal(escrituras.length, 1250)
    assert.ok(escrituras.every((w) => w.precondicion?.updateTime === 'T1'))
    assert.ok(escrituras.every((w) => !('nombre' in w.data) && w.data.nombreCorto === 'ANA L.'))
  })

  it('con maxDocs avanza por tramos y reanuda desde el cursor guardado', () => {
    const { ctx, escrituras, props } = entorno(docsSinteticos(700))
    const a = ctx.migrarEspejoAtusAplicar({ maxDocs: 300 })
    assert.equal(a.terminado, false)
    assert.equal(a.revisados, 300)
    assert.equal(props.ATUS_ESPEJO_MIGRA_CURSOR, a.siguiente)
    const b = ctx.migrarEspejoAtusAplicar({ maxDocs: 300 })
    assert.equal(b.desde, a.siguiente)
    const c = ctx.migrarEspejoAtusAplicar({ maxDocs: 300 })
    assert.equal(c.terminado, true)
    assert.equal(escrituras.length, 700)
    assert.equal(props.ATUS_ESPEJO_MIGRA_CURSOR, '')
  })

  it('una escritura fallida detiene el avance y no mueve el cursor', () => {
    const { ctx, props } = entorno(docsSinteticos(10), { fallar: (w) => w.docId === 'DUI-100000003' })
    const r = ctx.migrarEspejoAtusAplicar({})
    assert.equal(r.success, false)
    assert.equal(r.fallidos, 1)
    assert.equal(r.terminado, false)
    assert.equal('ATUS_ESPEJO_MIGRA_CURSOR' in props, false)
  })

  it('el resultado y el log no llevan nombres', () => {
    const { ctx, logs } = entorno(docsSinteticos(5))
    const r = ctx.migrarEspejoAtusAplicar({})
    const texto = JSON.stringify(r) + logs.join('\n')
    assert.doesNotMatch(texto, /LOPEZ|MARIA|ANA/)
  })
})

describe('siacFsBatchSetEstricto', () => {
  function conFetch(respuesta) {
    const enviados = []
    const env = cargar(['gas/siac/Firestore.js'])
    env.ctx._siacFsProjectId = () => 'p'
    env.ctx._siacFsDatabaseId = () => 'siac'
    env.ctx._siacFsFetch_ = (url, opts) => {
      enviados.push(opts.payload)
      return respuesta(opts.payload)
    }
    return { ...env, enviados }
  }

  it('revisa el estado de cada escritura y manda la precondición', () => {
    const { ctx, enviados } = conFetch((p) => ({
      status: p.writes.map((_, i) => (i === 1 ? { code: 6, message: 'ya existe' } : {})),
    }))
    const r = ctx.siacFsBatchSetEstricto([
      { collection: 'c', docId: 'a', data: { x: 1 }, precondicion: { exists: false } },
      { collection: 'c', docId: 'b', data: { x: 2 }, precondicion: { exists: false } },
      { collection: 'c', docId: 'd', data: { x: 3 } },
    ])
    assert.equal(r.success, false)
    assert.equal(r.count, 2)
    assert.equal(r.fallidos.length, 1)
    assert.equal(r.fallidos[0].docId, 'b')
    assert.equal(r.fallidos[0].code, 6)
    assert.deepEqual(enviados[0].writes[0].currentDocument, { exists: false })
    assert.equal(enviados[0].writes[2].currentDocument, undefined)
  })

  it('sin fallos devuelve success', () => {
    const { ctx } = conFetch((p) => ({ status: p.writes.map(() => ({})) }))
    const r = ctx.siacFsBatchSetEstricto([{ collection: 'c', docId: 'a', data: { x: 1 } }])
    assert.equal(r.success, true)
    assert.equal(r.count, 1)
  })

  it('una escritura sin estado en la respuesta cuenta como fallo, no como éxito', () => {
    const { ctx } = conFetch(() => ({ status: [{}] }))
    const r = ctx.siacFsBatchSetEstricto([
      { collection: 'c', docId: 'a', data: { x: 1 } },
      { collection: 'c', docId: 'b', data: { x: 2 } },
    ])
    assert.equal(r.success, false)
    assert.equal(r.count, 1)
    assert.equal(r.fallidos.length, 1)
    assert.equal(r.fallidos[0].docId, 'b')
    assert.equal(r.fallidos[0].code, -1)
  })

  it('una respuesta sin `status` marca todas las escrituras como fallidas', () => {
    const { ctx } = conFetch(() => ({}))
    const r = ctx.siacFsBatchSetEstricto([{ collection: 'c', docId: 'a', data: { x: 1 } }])
    assert.equal(r.success, false)
    assert.equal(r.count, 0)
    assert.equal(r.fallidos.length, 1)
  })
})
