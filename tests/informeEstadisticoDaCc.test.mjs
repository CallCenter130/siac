/**
 * Cuadratura cuadros 3–5 del informe estadístico DA.
 */
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  agregarInformeEstadisticoDa,
  distribuirSinDatoHm,
  mapClasificacionDa,
  mapSectorDa,
} from '../src/modules/callcenter/lib/informeEstadisticoDaCc.ts'

function pick(inf, n) {
  return inf.indicadores.find((i) => i.n === n)
}

function sumCampo(inf, desde, hasta, campo) {
  let t = 0
  for (let n = desde; n <= hasta; n++) t += pick(inf, n)[campo]
  return t
}

describe('informeEstadisticoDaCc cuadros 3–5', () => {
  it('mapSectorDa y mapClasificacionDa siempre asignan fila', () => {
    assert.equal(mapSectorDa(''), 'Servicios')
    assert.equal(mapSectorDa('AGROPECUARIO'), 'Agricultura')
    assert.equal(mapSectorDa('CONSTRUCCION'), 'Industria')
    assert.equal(mapClasificacionDa(''), 'Emprendedurismo')
    assert.equal(mapClasificacionDa('Emprendimiento'), 'Emprendedurismo')
    assert.equal(
      mapClasificacionDa('Pequeña empresa: Entre 11 y 49 trabajadores'),
      'Pequeña empresa (Entre 11 y 50 trabajadores)'
    )
    assert.equal(
      mapClasificacionDa('Gran empresa: 250 o más trabajadores'),
      'Gran empresa (Más de 100 trabajadores)'
    )
  })

  it('distribuirSinDatoHm reparte mitad/mitad (impar a mujeres)', () => {
    assert.deepEqual(distribuirSinDatoHm({ hombres: 3, mujeres: 2, sinDato: 4 }), {
      hombres: 5,
      mujeres: 4,
      sinDato: 0,
    })
    assert.deepEqual(distribuirSinDatoHm({ hombres: 0, mujeres: 0, sinDato: 3 }), {
      hombres: 1,
      mujeres: 2,
      sinDato: 0,
    })
  })

  it('auditoría: H+M=TOTAL por fila y columnas; 34=40=62', () => {
    const filas = [
      {
        canal: 'LLAMADA ENTRANTE',
        tipoServicio: 'SOLICITUD DE INSPECCION',
        motivos: 'Acoso sexual | Adeudo de salarios',
        sexo: 'MUJER',
        sectorEmpresa: '',
        clasificacionEmpresa: '',
      },
      {
        canal: 'CORREO',
        tipoServicio: 'SOLICITUD DE INSPECCION',
        motivos: 'Denuncia anónima | Accidente de trabajo',
        sexo: 'HOMBRE',
        sectorEmpresa: 'COMERCIO',
        clasificacionEmpresa: 'Microempresa: Hasta 10 trabajadores',
      },
      {
        canal: 'LLAMADA ENTRANTE',
        tipoServicio: 'INSPECCION ESPECIAL',
        motivos: 'Aguinaldo',
        sexo: '', // sin sexo → se reparte
        sectorEmpresa: 'INDUSTRIA',
        clasificacionEmpresa: 'Mediana empresa: Entre 50 y 249 trabajadores',
      },
      {
        canal: 'LLAMADA ENTRANTE',
        tipoServicio: 'SOLICITUD DE INSPECCION',
        motivos: 'Otras causas',
        sexo: '', // segundo sin sexo
        sectorEmpresa: 'SERVICIOS',
        clasificacionEmpresa: 'Gran empresa: 250 o más trabajadores',
      },
      {
        canal: 'LLAMADA ENTRANTE',
        tipoServicio: 'QUEJA',
        motivos: 'mal trato',
        sexo: 'HOMBRE',
      },
    ]
    const inf = agregarInformeEstadisticoDa(filas, { anio: 2026, mes: 10 })

    for (const r of inf.indicadores) {
      assert.equal(r.sinDato, 0, `sinDato en n=${r.n}`)
      assert.equal(r.hombres + r.mujeres, r.total, `H+M≠TOTAL n=${r.n}`)
    }

    const t34 = pick(inf, 34)
    const t40 = pick(inf, 40)
    const t62 = pick(inf, 62)
    assert.equal(t34.total, 4)
    assert.equal(t40.total, 4)
    assert.equal(t62.total, 4)
    assert.equal(t34.total, t40.total)
    assert.equal(t40.total, t62.total)

    assert.equal(sumCampo(inf, 30, 33, 'hombres'), t34.hombres)
    assert.equal(sumCampo(inf, 30, 33, 'mujeres'), t34.mujeres)
    assert.equal(sumCampo(inf, 30, 33, 'total'), t34.total)
    assert.equal(sumCampo(inf, 35, 39, 'hombres'), t40.hombres)
    assert.equal(sumCampo(inf, 35, 39, 'mujeres'), t40.mujeres)
    assert.equal(sumCampo(inf, 35, 39, 'total'), t40.total)
    assert.equal(sumCampo(inf, 41, 61, 'hombres'), t62.hombres)
    assert.equal(sumCampo(inf, 41, 61, 'mujeres'), t62.mujeres)
    assert.equal(sumCampo(inf, 41, 61, 'total'), t62.total)

    // 2 sin sexo → 1 H + 1 M repartidos en las filas de detalle.
    assert.equal(t34.hombres + t34.mujeres, 4)
  })
})
