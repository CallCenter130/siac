/**
 * Paridad del cierre nocturno en Apps Script (gas/siac/KpiMetaDiariaCc.js) con el cálculo de la app.
 * La referencia se arma con las mismas funciones puras que usa fetchMetaKpiColaboradorCc
 * (ventana, ciclo aplicado, demanda mixta, fórmula de la meta y ajuste por pausas).
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'
import { describe, it } from 'node:test'
import {
  calcularMetaDiariaCorreosCc,
  calcularMetaDiariaLlamadasCc,
  diasEfectivosPeriodoCc,
  resolverVentanaMetaKpiCc,
} from '../src/modules/callcenter/lib/kpiSemanalCc.ts'
import { cicloVigenteRecalculoAplicadoCc } from '../src/modules/callcenter/lib/kpiRecalculoAplicadoCc.ts'
import {
  demandaMixtaPorDiaCc,
  metaAjustadaPorPausasCc,
  minutosNoLineaPorAgenteCc,
  ultimaPlantaDelDiaCc,
} from '../src/modules/callcenter/lib/kpiPlantaRealCc.ts'
import { clasificarCanalGestionKpiCc } from '../src/modules/callcenter/lib/gestionesDiaCc.ts'
import { totalRecibidosBuzonVentanaCc } from '../src/modules/callcenter/lib/buzonDiaCc.ts'
import { recalculoVigenteAlCierreCc, recalculoCorreosVigenteAlCierreCc, listarFechasYmdCc } from '../src/modules/callcenter/lib/kpiMetaDiariaCc.ts'

const SRC = readFileSync(new URL('../gas/siac/KpiMetaDiariaCc.js', import.meta.url), 'utf8')

function cargarGas(db) {
  const ctx = {
    console, Date, Math, JSON, Object, String, Number, Array, isFinite, encodeURIComponent,
    Utilities: { formatDate: (d, tz) => new Date(d.getTime() - 6 * 3600_000).toISOString().slice(0, 10) },
    siacFsGetDocument: (col, id) => ({ success: true, data: db[`${col}/${id}`] ?? null }),
    siacFsRunQuery_: (q) => {
      const col = q.from[0].collectionId
      const f = q.where.fieldFilter
      let rows = Object.entries(db)
        .filter(([k]) => k.startsWith(col + '/') && k.split('/').length === 2)
        .map(([, v]) => v)
        .filter((v) => v[f.field.fieldPath] === f.value.stringValue)
      if (q.orderBy) rows = rows.sort((a, b) => String(b.startedAt).localeCompare(String(a.startedAt)))
      if (q.limit) rows = rows.slice(0, q.limit)
      return rows.map((r) => ({ document: { fields: r } }))
    },
    _siacFsFromFields_: (f) => f,
    _siacFsFetch_: (path) => {
      if (path.startsWith('/ccKpiRecalculoAplicado/correos/historial')) {
        return { documents: Object.entries(db).filter(([k]) => k.startsWith('ccKpiRecalculoAplicado/correos/historial/')).map(([, v]) => ({ fields: v })) }
      }
      if (path.startsWith('/ccKpiRecalculoAplicado/actual/historial')) {
        return { documents: Object.entries(db).filter(([k]) => k.startsWith('ccKpiRecalculoAplicado/actual/historial/')).map(([, v]) => ({ fields: v })) }
      }
      throw new Error('ruta no simulada ' + path)
    },
  }
  vm.createContext(ctx)
  vm.runInContext(SRC, ctx)
  return ctx
}

// ---------- referencia TS (misma lógica que fetchMetaKpiColaboradorCc + cierre) ----------
const norm = (raw, fb, min, max) => {
  const n = typeof raw === 'number' ? raw : Number(raw)
  if (raw === null || raw === undefined || raw === '' || !Number.isFinite(n)) return fb
  return Math.min(max, Math.max(min, Math.round(n)))
}
function referencia(db, fechaSv) {
  const cfg = db['configOperativo/current']
  const u = cfg?.kpiUmbralesCc ?? {}
  const umb = {
    modo: ['AUTO_HIBRIDO_MES', 'AUTO_RANGO', 'AUTO_MES_ACTUAL', 'AUTO_MES_ANTERIOR', 'MANUAL'].includes(String(u.gestionesDiaModo || 'AUTO_HIBRIDO_MES').trim().toUpperCase()) ? String(u.gestionesDiaModo || 'AUTO_HIBRIDO_MES').trim().toUpperCase() : 'AUTO_HIBRIDO_MES',
    manual: norm(u.gestionesDiaMin, 8, 0, 500),
    piso: norm(u.pisoGestionesDia, 35, 0, 500),
    colab: norm(u.colaboradoresEvaluados, 6, 1, 500),
  }
  const historial = Object.entries(db).filter(([k]) => k.startsWith('ccKpiRecalculoAplicado/actual/historial/')).map(([k, v]) => ({ ...v, id: k }))
  const aplicado = recalculoVigenteAlCierreCc(historial, db['ccKpiRecalculoAplicado/actual'] ?? null, fechaSv)
  const colab = aplicado ? aplicado.colaboradoresEvaluados : umb.colab
  const piso = aplicado ? aplicado.pisoGestionesDia : umb.piso
  const histC = Object.entries(db).filter(([k]) => k.startsWith('ccKpiRecalculoAplicado/correos/historial/')).map(([k, v]) => ({ ...v, id: k }))
  const apC = recalculoCorreosVigenteAlCierreCc(histC, db['ccKpiRecalculoAplicado/correos'] ?? null, fechaSv)
  const modo = umb.modo
  const ciclo = cicloVigenteRecalculoAplicadoCc(aplicado, fechaSv)
  const cicloAplicado = ciclo && modo === 'AUTO_HIBRIDO_MES' ? ciclo : null
  const ventana = resolverVentanaMetaKpiCc(fechaSv, { modo, rangoDesde: cicloAplicado?.desde, rangoHasta: cicloAplicado?.hasta })
  const fechas = listarFechasYmdCc(ventana.desde, ventana.hasta)
  const docs = (col, campo, f) => Object.entries(db).filter(([k]) => k.startsWith(col + '/') && k.split('/').length === 2).map(([, v]) => v).filter((v) => v[campo] === f)
  const gestDia = (f) => {
    const out = { total: 0, correos: 0, porAgente: {} }
    for (const g of docs('gestiones', 'fechaSv', f)) {
      if (g.origen && g.origen !== 'CALLCENTER') continue
      const em = String(g.agenteEmail || '').trim().toLowerCase()
      if (!em) continue
      out.total++
      if (clasificarCanalGestionKpiCc(String(g.canal || '')) === 'correos') out.correos++
      out.porAgente[em] = out.porAgente[em] || { nombre: String(g.agenteNombre || '').trim(), count: 0 }
      out.porAgente[em].count++
    }
    return out
  }
  const llamadasDia = (f, lim) => docs('ccLlamadasDia', 'fecha', f).sort((a, b) => String(b.startedAt).localeCompare(String(a.startedAt))).slice(0, lim).filter((x) => x.registroTipo !== 'PAUSA_CC')
  const plantaDia = (f) => {
    const ent = []
    const r = db[`ccDesempenoDia/${f}`]
    if (r?.metricas) ent.push({ hora: r.hora || '', metricas: r.metricas })
    const snaps = docs('ccDesempenoSnapshots', 'fecha', f).sort((a, b) => String(b.slot).localeCompare(String(a.slot)))
    if (snaps[0]?.metricas) ent.push({ hora: snaps[0].slotLabel, metricas: snaps[0].metricas })
    return ultimaPlantaDelDiaCc(f, ent)
  }
  let meta, correos
  if (modo === 'MANUAL') {
    meta = calcularMetaDiariaLlamadasCc({ modo: 'MANUAL', manualUmbral: umb.manual, totalLlamadasPlanta: 0, totalLlamadasSiac: 0, totalGestiones: 0, dias: 1, agentesActivos: 1, colaboradoresEvaluados: colab })
    const ag = new Set()
    let correosGest = 0
    for (const f of fechas) {
      const g = gestDia(f)
      correosGest += g.correos
      for (const [em, a] of Object.entries(g.porAgente)) if (a.count > 0) ag.add(em)
    }
    correos = calcularMetaDiariaCorreosCc({ modo, totalCorreosBuzon: totalRecibidosBuzonVentanaCc(fechas.map((f) => db[`ccBuzonDia/${f}`] ? { ...db[`ccBuzonDia/${f}`], fecha: f } : null).filter(Boolean)), totalGestionesCorreo: correosGest, dias: diasEfectivosPeriodoCc(fechas, true).diasEfectivos, agentesActivos: Math.max(1, ag.size), colaboradoresEvaluados: apC?.colaboradoresEvaluadosCorreos ?? null, pisoCorreosDia: apC?.pisoCorreosDia ?? null })
  } else {
    const agentes = new Set()
    const buzones = {}
  for (const f of fechas) if (db[`ccBuzonDia/${f}`]) buzones[f] = db[`ccBuzonDia/${f}`]
  const planta = {}, siac = {}
    let totalGest = 0, correosGest = 0, totalSiac = 0
    const lim = modo === 'AUTO_RANGO' ? 120 : 300
    for (const f of fechas) {
      const g = gestDia(f)
      totalGest += g.total
      correosGest += g.correos
      for (const [em, a] of Object.entries(g.porAgente)) if (a.count > 0) agentes.add(em)
      const ll = llamadasDia(f, lim)
      siac[f] = ll.length
      totalSiac += ll.length
      for (const l of ll) if (l.agenteEmail) agentes.add(String(l.agenteEmail).trim().toLowerCase())
      planta[f] = plantaDia(f)
    }
    const dem = demandaMixtaPorDiaCc(fechas, planta, siac)
    const dias = diasEfectivosPeriodoCc(fechas, true).diasEfectivos
    const activos = Math.max(1, agentes.size)
    meta = calcularMetaDiariaLlamadasCc({ modo, manualUmbral: umb.manual, totalLlamadasPlanta: dem.total, fuenteDemanda: dem.fuente, totalLlamadasSiac: totalSiac, totalGestiones: totalGest, dias, agentesActivos: activos, colaboradoresEvaluados: colab, pisoGestionesDia: piso })
    if (meta.totalRecibidas === 0 && umb.manual > 0 && !meta.pisoAplicado) meta = { ...meta, metaPorAgenteDia: umb.manual }
    let fC = fechas, gC = correosGest, aC = activos, bz = buzones
    const vc = apC && modo === 'AUTO_HIBRIDO_MES' ? cicloVigenteRecalculoAplicadoCc(apC, fechaSv) : null
    if (vc && (vc.desde !== ventana.desde || vc.hasta !== ventana.hasta)) {
      fC = listarFechasYmdCc(vc.desde, vc.hasta)
      gC = 0
      const ag2 = new Set()
      bz = {}
      for (const f of fC) {
        const g = gestDia(f)
        gC += g.correos
        for (const [em, a] of Object.entries(g.porAgente)) if (a.count > 0) ag2.add(em)
        for (const l of llamadasDia(f, 300)) if (l.agenteEmail) ag2.add(String(l.agenteEmail).trim().toLowerCase())
        if (db[`ccBuzonDia/${f}`]) bz[f] = db[`ccBuzonDia/${f}`]
      }
      aC = Math.max(1, ag2.size)
    }
    const diasC = fC !== fechas ? diasEfectivosPeriodoCc(fC, true).diasEfectivos : dias
    correos = calcularMetaDiariaCorreosCc({ modo, totalCorreosBuzon: totalRecibidosBuzonVentanaCc(fC.map((f) => bz[f] ? { ...bz[f], fecha: f } : null).filter(Boolean)), totalGestionesCorreo: gC, dias: diasC, agentesActivos: aC, colaboradoresEvaluados: apC?.colaboradoresEvaluadosCorreos ?? null, pisoCorreosDia: apC?.pisoCorreosDia ?? null })
  }
  // colaboradores del día
  const nombres = new Map()
  const gest = new Map()
  const gd = gestDia(fechaSv)
  for (const [em, a] of Object.entries(gd.porAgente)) { nombres.set(em, a.nombre); gest.set(em, a.count) }
  const todos = docs('ccLlamadasDia', 'fecha', fechaSv).sort((a, b) => String(b.startedAt).localeCompare(String(a.startedAt))).slice(0, 500)
  for (const l of todos.filter((x) => x.registroTipo !== 'PAUSA_CC')) {
    const em = String(l.agenteEmail || '').trim().toLowerCase()
    if (em && !nombres.has(em)) nombres.set(em, '')
  }
  const pausas = todos.filter((x) => x.registroTipo === 'PAUSA_CC').map((x) => ({ ...x, tipo: x.pausaTipo || 'DESCANSO' }))
  const fin = Date.parse(listarFechasYmdCc(fechaSv, fechaSv) && new Date(Date.parse(fechaSv + 'T12:00:00Z') + 86400_000).toISOString().slice(0, 10) + 'T06:00:00.000Z') - 1
  const minutos = minutosNoLineaPorAgenteCc(pausas, { nowMs: fin })
  for (const em of Object.keys(minutos)) if (!nombres.has(em)) nombres.set(em, '')
  const agentes = [...nombres.keys()].sort().map((em) => {
    const aj = metaAjustadaPorPausasCc({ metaDiaria: meta.metaPorAgenteDia, dias: 1, minutosNoLinea: minutos[em] || 0, jornadaMin: 480 })
    return { email: em, gestiones: gest.get(em) || 0, minutosNoLinea: aj.minutosNoLinea, metaAjustadaDia: aj.metaAjustadaPeriodo }
  })
  return { metaDia: meta.metaPorAgenteDia, metaCorreosDia: correos.metaPorAgenteDia, ventana: [ventana.desde, ventana.hasta], agentes }
}

// ---------- fixtures ----------
function fixture(opts = {}) {
  const db = {}
  db['configOperativo/current'] = { kpiUmbralesCc: { gestionesDiaModo: opts.modo ?? 'AUTO_HIBRIDO_MES', gestionesDiaMin: 8, pisoGestionesDia: opts.piso ?? 35, colaboradoresEvaluados: opts.colab ?? 6 } }
  const ciclo = ['2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06', '2026-12-07', '2026-12-08', '2026-12-09']
  ciclo.forEach((f, i) => {
    if (i !== 2) db[`ccDesempenoDia/${f}`] = { hora: '18:45', metricas: { totalLlamadas: 300 + i * 10 } }
    for (let k = 0; k < 40 + i * 3; k++) {
      const em = `agente0${(k % 4) + 1}@example.com`
      db[`gestiones/${f}_${k}`] = { fechaSv: f, origen: 'CALLCENTER', agenteEmail: em, agenteNombre: `Agente ${k % 4}`, canal: k % 5 === 0 ? 'CORREOS' : 'LLAMADA ENTRANTE' }
    }
    db[`gestiones/${f}_v`] = { fechaSv: f, origen: 'VENTANILLA', agenteEmail: 'agente09@example.com' }
    for (let k = 0; k < 20; k++) db[`ccLlamadasDia/${f}_l${k}`] = { fecha: f, agenteEmail: `agente0${(k % 5) + 1}@example.com`, startedAt: `${f}T1${k % 9}:00:00.000Z` }
    db[`ccBuzonDia/${f}`] = { carga: { total: 12 }, acarreo: { total: 2 }, nuevos: { total: 10 } }
  })
  db['ccDesempenoSnapshots/2026-12-05_18'] = { fecha: '2026-12-05', slot: '18', slotLabel: '18:00', metricas: { totalLlamadas: 250 } }
  // día a cerrar: 2026-12-10
  const d = '2026-12-10'
  for (let k = 0; k < 30; k++) db[`gestiones/${d}_${k}`] = { fechaSv: d, origen: 'CALLCENTER', agenteEmail: `agente0${(k % 3) + 1}@example.com`, agenteNombre: 'Agente', canal: 'LLAMADA ENTRANTE' }
  db[`ccLlamadasDia/${d}_l`] = { fecha: d, agenteEmail: 'agente04@example.com', startedAt: `${d}T15:00:00.000Z` }
  db[`ccLlamadasDia/${d}_p1`] = { fecha: d, registroTipo: 'PAUSA_CC', agenteEmail: 'agente01@example.com', pausaTipo: 'CAPACITACION', startedAt: `${d}T14:00:00.000Z`, endedAt: `${d}T16:00:00.000Z`, duracionSeg: 7200 }
  db[`ccLlamadasDia/${d}_p2`] = { fecha: d, registroTipo: 'PAUSA_CC', agenteEmail: 'agente02@example.com', pausaTipo: 'CAPACITACION', authEstado: 'RECHAZADA', startedAt: `${d}T14:00:00.000Z`, endedAt: `${d}T15:00:00.000Z` }
  db[`ccLlamadasDia/${d}_p3`] = { fecha: d, registroTipo: 'PAUSA_CC', agenteEmail: 'agente03@example.com', pausaTipo: 'CLINICA', startedAt: `${d}T20:00:00.000Z` }
  db[`ccLlamadasDia/${d}_p4`] = { fecha: d, registroTipo: 'PAUSA_CC', agenteEmail: 'agente02@example.com', pausaTipo: 'DESCANSO', startedAt: `${d}T17:00:00.000Z`, endedAt: `${d}T17:15:00.000Z` }
  if (opts.historial) opts.historial.forEach((h, i) => { db[`ccKpiRecalculoAplicado/actual/historial/h${i}`] = h })
  if (opts.actual) db['ccKpiRecalculoAplicado/actual'] = opts.actual
  if (opts.historialCorreos) opts.historialCorreos.forEach((h, i) => { db[`ccKpiRecalculoAplicado/correos/historial/h${i}`] = h })
  if (opts.actualCorreos) db['ccKpiRecalculoAplicado/correos'] = opts.actualCorreos
  // ciclo anterior (26 nov–2 dic) con otros volúmenes de buzón
  for (const f of ['2026-11-26', '2026-11-27', '2026-11-30', '2026-12-01', '2026-12-02']) {
    db[`ccBuzonDia/${f}`] = { carga: { total: 30 }, acarreo: { total: 0 }, nuevos: { total: 30 } }
    db[`gestiones/${f}_c`] = { fechaSv: f, origen: 'CALLCENTER', agenteEmail: 'agente02@example.com', canal: 'CORREOS' }
  }
  return db
}

const casos = [
  { nombre: 'híbrido sin recálculo aplicado', opts: {} },
  { nombre: 'híbrido con recálculo aplicado antes del día (ciclo elegido vigente)', opts: { historial: [{ colaboradoresEvaluados: 5, pisoGestionesDia: 20, cicloDesde: '2026-12-03', cicloHasta: '2026-12-09', aplicadoEn: '2026-12-10T15:00:00.000Z', anterior: null }] } },
  { nombre: 'recálculo aplicado después del día no afecta el cierre', opts: { historial: [
      { colaboradoresEvaluados: 6, pisoGestionesDia: 35, cicloDesde: '2026-11-26', cicloHasta: '2026-12-02', aplicadoEn: '2026-12-04T15:00:00.000Z', anterior: null },
      { colaboradoresEvaluados: 4, pisoGestionesDia: 10, cicloDesde: '2026-12-03', cicloHasta: '2026-12-09', aplicadoEn: '2026-12-11T15:00:00.000Z', anterior: { colaboradoresEvaluados: 6, pisoGestionesDia: 35, cicloDesde: '2026-11-26', cicloHasta: '2026-12-02' } },
    ] } },
  { nombre: 'modo AUTO_RANGO', opts: { modo: 'AUTO_RANGO', piso: 0 } },
  { nombre: 'modo AUTO_MES_ACTUAL', opts: { modo: 'AUTO_MES_ACTUAL' } },
  { nombre: 'modo AUTO_MES_ANTERIOR', opts: { modo: 'AUTO_MES_ANTERIOR' } },
  { nombre: 'modo MANUAL', opts: { modo: 'MANUAL' } },
  { nombre: 'config sin umbrales (valores por defecto)', opts: { sinCfg: true } },
  { nombre: 'correos: recálculo aplicado (divisor y piso) antes del día', opts: { historialCorreos: [{ colaboradoresEvaluadosCorreos: 3, pisoCorreosDia: 1, cicloDesde: '2026-12-03', cicloHasta: '2026-12-09', aplicadoEn: '2026-12-10T15:00:00.000Z', anterior: null }] } },
  { nombre: 'correos: piso alto aplicado', opts: { actualCorreos: { colaboradoresEvaluadosCorreos: null, pisoCorreosDia: 40, cicloDesde: '2026-12-03', cicloHasta: '2026-12-09', aplicadoEn: '2026-12-09T15:00:00.000Z' } } },
  { nombre: 'correos: ciclo propio distinto al de llamadas', opts: { historialCorreos: [{ colaboradoresEvaluadosCorreos: null, pisoCorreosDia: 0, cicloDesde: '2026-11-26', cicloHasta: '2026-12-02', aplicadoEn: '2026-12-10T15:00:00.000Z', anterior: null }] } },
  { nombre: 'correos: recálculo aplicado después del día no afecta el cierre', opts: { historialCorreos: [
      { colaboradoresEvaluadosCorreos: null, pisoCorreosDia: 0, cicloDesde: '2026-12-03', cicloHasta: '2026-12-09', aplicadoEn: '2026-12-08T15:00:00.000Z', anterior: null },
      { colaboradoresEvaluadosCorreos: 2, pisoCorreosDia: 30, cicloDesde: '2026-12-03', cicloHasta: '2026-12-09', aplicadoEn: '2026-12-11T15:00:00.000Z', anterior: { colaboradoresEvaluadosCorreos: null, pisoCorreosDia: 0, cicloDesde: '2026-12-03', cicloHasta: '2026-12-09' } },
    ] } },
  { nombre: 'correos: modo MANUAL con divisor aplicado', opts: { modo: 'MANUAL', historialCorreos: [{ colaboradoresEvaluadosCorreos: 2, pisoCorreosDia: 0, cicloDesde: '2026-12-03', cicloHasta: '2026-12-09', aplicadoEn: '2026-12-10T15:00:00.000Z', anterior: null }] } },
]

describe('paridad Apps Script vs app — cierre de meta KPI diaria', () => {
  for (const c of casos) {
    it(c.nombre, () => {
      const db = fixture(c.opts)
      if (c.opts.sinCfg) delete db['configOperativo/current']
      const gas = cargarGas(db)
      const g = gas.calcularCierreKpiMetaDiaCc_('2026-12-10')
      const r = referencia(db, '2026-12-10')
      assert.equal(g.metaDia, r.metaDia, 'metaDia')
      assert.equal(g.metaCorreosDia, r.metaCorreosDia, 'metaCorreosDia')
      assert.deepEqual([g.insumos.ventanaDesde, g.insumos.ventanaHasta], r.ventana, 'ventana')
      const ga = g.agentes.map((a) => ({ email: a.email, gestiones: a.gestiones, minutosNoLinea: a.minutosNoLinea, metaAjustadaDia: a.metaAjustadaDia }))
      assert.deepEqual(JSON.parse(JSON.stringify(ga)), r.agentes, 'agentes')
    })
  }
})
