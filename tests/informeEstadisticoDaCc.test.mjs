/**
 * Cuadratura cuadros 3–5 del informe estadístico DA.
 */
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  agregarInformeEstadisticoDa,
  mapClasificacionDa,
  mapSectorDa,
} from '../src/modules/callcenter/lib/informeEstadisticoDaCc.ts'

function pick(inf, n) {
  return inf.indicadores.find((i) => i.n === n)
}

function sumTotales(inf, desde, hasta) {
  let t = 0
  for (let n = desde; n <= hasta; n++) t += pick(inf, n).total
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

  it('34 = 30+31+32+33; 40 = 35…39; 62 = 41…61; y los tres totales coinciden', () => {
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
        motivos: 'Aguinaldo | Vacaciones inventadas',
        sexo: 'MUJER',
        sectorEmpresa: 'INDUSTRIA',
        clasificacionEmpresa: 'Mediana empresa: Entre 50 y 249 trabajadores',
      },
      {
        canal: 'LLAMADA ENTRANTE',
        tipoServicio: 'QUEJA',
        motivos: 'mal trato',
        sexo: 'HOMBRE',
      },
    ]
    const inf = agregarInformeEstadisticoDa(filas, { anio: 2026, mes: 10 })
    const t34 = pick(inf, 34).total
    const t40 = pick(inf, 40).total
    const t62 = pick(inf, 62).total
    assert.equal(t34, sumTotales(inf, 30, 33))
    assert.equal(t40, sumTotales(inf, 35, 39))
    assert.equal(t62, sumTotales(inf, 41, 61))
    assert.equal(t34, 3)
    assert.equal(t40, 3)
    assert.equal(t62, 3)
    assert.equal(t34, t40)
    assert.equal(t40, t62)
    // Multi-motivo: solo el primero cuenta en cuadro 5.
    assert.equal(pick(inf, 50).total, 1) // Acosos sexual
    assert.equal(pick(inf, 51).total, 0) // Adeudo no suma (segundo motivo)
    assert.equal(pick(inf, 41).total, 1) // Accidente (tras filtrar denuncia anónima)
    assert.equal(pick(inf, 52).total, 1) // Aguinaldo
    assert.equal(pick(inf, 63).total, 1) // Queja aparte
    // Sector vacío → Servicios; sin clasificación → Emprendedurismo.
    assert.equal(pick(inf, 33).total, 1)
    assert.equal(pick(inf, 35).total, 1)
  })
})
