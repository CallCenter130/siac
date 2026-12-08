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

  it('auditoría: H+M=TOTAL por fila y columnas; 34=40; 62 = Σ41–61 (cada motivo)', () => {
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
    // Cuadro 5 cuenta cada motivo distinto: fila 1 trae 2 motivos → 5 motivos en 4 solicitudes.
    assert.equal(t62.total, 5)
    assert.equal(t34.total, t40.total)
    assert.ok(t62.total >= t34.total)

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

  it('cuadro 1: línea 1 === suma líneas 2–5 en Hombres, Mujeres y Total (sin doble conteo conmutador)', () => {
    const filas = [
      // Conmutador sobre llamada entrante: solo cuenta en 5, NO en 2
      { canal: 'LLAMADA ENTRANTE', tipoServicio: 'CONMUTADOR', sexo: '' },
      // Llamada normal
      { canal: 'LLAMADA ENTRANTE', tipoServicio: 'ASESORIA', motivos: 'Vacaciones', sexo: '' },
      // Correo atendido
      { canal: 'CORREOS', tipoServicio: 'ASESORIA', motivos: 'Aguinaldo', sexo: '' },
      // Red social también va a correos atendidos
      { canal: 'REDES SOCIALES', tipoServicio: 'BUZON DE QUEJAS', sexo: 'HOMBRE' },
      // Correo de voz → grabaciones (línea 4)
      { canal: 'CORREO DE VOZ', tipoServicio: 'ASESORIA', motivos: 'Otras', sexo: '' },
      // Canal vacío / presencial no conmutador → residual en llamadas (línea 2)
      { canal: '', tipoServicio: 'CENTROS DE RECREACION', sexo: 'MUJER' },
      { canal: 'PRESENCIAL', tipoServicio: 'ALCALDIA MUNICIPAL', sexo: 'HOMBRE' },
    ]
    const inf = agregarInformeEstadisticoDa(filas, { anio: 2026, mes: 11 })
    const t1 = pick(inf, 1)
    assert.equal(t1.total, filas.length)
    assert.equal(pick(inf, 2).total, 3) // LLAMADA ENTRANTE + vacío + PRESENCIAL
    assert.equal(pick(inf, 3).total, 2) // CORREOS + REDES SOCIALES
    assert.equal(pick(inf, 4).total, 1) // CORREO DE VOZ
    assert.equal(pick(inf, 5).total, 1) // CONMUTADOR (no duplicado en 2)

    // Cuadratura exacta en TODAS las columnas (H, M, Total) incluso con 4 sinDato
    assert.equal(sumCampo(inf, 2, 5, 'hombres'), t1.hombres)
    assert.equal(sumCampo(inf, 2, 5, 'mujeres'), t1.mujeres)
    assert.equal(sumCampo(inf, 2, 5, 'total'), t1.total)
  })
})

describe('informeEstadisticoDaCc cuadros 2 y 5: cada motivo cuenta', () => {
  it('cuadro 2: 29 = Σ6–28 cuando una asesoría trae varios motivos', () => {
    const filas = [
      {
        canal: 'LLAMADA ENTRANTE',
        tipoServicio: 'ASESORIA',
        motivos: 'Despido injustificado | Cálculo de indemnización',
        sexo: 'HOMBRE',
      },
      // Motivos distintos que mapean a la misma etiqueta → se deduplican.
      {
        canal: 'CORREO',
        tipoServicio: 'SOLICITUD DE TRAMITE',
        motivos: 'Vacaciones | Pago de vacaciones',
        sexo: 'MUJER',
      },
      // Sin motivos → «Otras asesorías».
      { canal: 'LLAMADA ENTRANTE', tipoServicio: 'ASESORIA', motivos: '', sexo: '' },
    ]
    const inf = agregarInformeEstadisticoDa(filas, { anio: 2026, mes: 11 })
    assert.equal(pick(inf, 1).total, 3)
    assert.equal(pick(inf, 9).total, 1) // despido injustificado
    assert.equal(pick(inf, 20).total, 1) // cálculo de indemnización
    assert.equal(pick(inf, 21).total, 1) // vacaciones (una sola vez)
    assert.equal(pick(inf, 28).total, 1) // otras asesorías
    const t29 = pick(inf, 29)
    assert.equal(t29.total, 4)
    assert.equal(sumCampo(inf, 6, 28, 'hombres'), t29.hombres)
    assert.equal(sumCampo(inf, 6, 28, 'mujeres'), t29.mujeres)
    assert.equal(sumCampo(inf, 6, 28, 'total'), t29.total)
    assert.ok(t29.total > pick(inf, 1).total)
  })

  it('cuadro 5: cada motivo distinto de inspección; sin motivos → Otras causas; 3–4 una por solicitud', () => {
    const filas = [
      {
        canal: 'LLAMADA ENTRANTE',
        tipoServicio: 'SOLICITUD DE INSPECCION',
        motivos: 'Accidente de trabajo | Adeudo de salarios | Denuncia anónima',
        sexo: 'MUJER',
      },
      // Solo tipo de inspección → «Otras causas».
      {
        canal: 'LLAMADA ENTRANTE',
        tipoServicio: 'INSPECCION ESPECIAL',
        motivos: 'Inspección especial',
        sexo: 'HOMBRE',
      },
      // Dos textos que mapean a «Otras causas» → una sola vez.
      {
        canal: 'CORREO',
        tipoServicio: 'SOLICITUD DE INSPECCION',
        motivos: 'Otras causas | Tema no catalogado',
        sexo: '',
      },
    ]
    const inf = agregarInformeEstadisticoDa(filas, { anio: 2026, mes: 11 })
    assert.equal(pick(inf, 41).total, 1) // accidente de trabajo
    assert.equal(pick(inf, 51).total, 1) // adeudo de salarios
    assert.equal(pick(inf, 61).total, 2) // otras causas (filas 2 y 3)
    assert.equal(pick(inf, 34).total, 3)
    assert.equal(pick(inf, 40).total, 3)
    const t62 = pick(inf, 62)
    assert.equal(t62.total, 4)
    assert.equal(sumCampo(inf, 41, 61, 'hombres'), t62.hombres)
    assert.equal(sumCampo(inf, 41, 61, 'mujeres'), t62.mujeres)
    assert.equal(sumCampo(inf, 41, 61, 'total'), t62.total)
    for (const r of inf.indicadores) assert.equal(r.hombres + r.mujeres, r.total, `n=${r.n}`)
  })
})
