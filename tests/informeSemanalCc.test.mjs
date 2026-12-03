import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  agregarCapturaSemanalCc,
  construirInformeSemanalCc,
  extraerHoraSv,
  nombreDepartamentoSv,
  normalizarPlantaSemanal,
  numeroSemanaIso,
  rangoSemanaJueMieActual,
  rangoSemanaJueMieCerrada,
  rangoSemanaJueMieOffset,
  resumirPromediosColaboradorCc,
  unificarComentariosInformeSemanalCc,
  formatearHoraActualizacionSv,
} from '../src/modules/callcenter/lib/informeSemanalCc.ts'
import { esAvisoTransporteGas } from '../src/core/siacGasClient.ts'

describe('informeSemanalCc', () => {
  it('normaliza departamentos de El Salvador desde nombre, ISO o label legacy', () => {
    assert.equal(nombreDepartamentoSv('Ahuachapan').iso, 'SV-AH')
    assert.equal(nombreDepartamentoSv('San Salvador').nombre, 'SAN SALVADOR')
    assert.equal(nombreDepartamentoSv('', 'SV-SM').nombre, 'SAN MIGUEL')
    assert.equal(
      nombreDepartamentoSv('', '', 'Santa Tecla, La Libertad, La Libertad').iso,
      'SV-LI'
    )
    assert.equal(nombreDepartamentoSv('', '', '', true).iso, 'EXTRANJERO')
    assert.equal(nombreDepartamentoSv('').iso, 'SIN_DATO')
  })

  it('extrae correctamente la hora en zona America/El_Salvador (-06:00)', () => {
    assert.equal(extraerHoraSv('2026-11-20T14:30:00Z'), 8)
    assert.equal(extraerHoraSv('2026-11-20T22:15:00Z'), 16)
    assert.equal(extraerHoraSv('invalido'), null)
  })

  it('agrega KPIs, zonas, horas, canales y matriz colaborador × día sin descuadres', () => {
    const fechas = ['2026-11-19', '2026-11-20']
    const filas = [
      {
        fechaSv: '2026-11-19',
        horaSv: 9,
        canal: 'LLAMADA ENTRANTE',
        tipoServicio: 'ASESORIA',
        motivos: ['Asesoría por despido injustificado'],
        sexo: 'MUJER',
        departamento: 'SAN SALVADOR',
        regionIso: 'SV-SS',
        agenteEmail: 'ana@dominio.test',
        agenteNombre: 'ANA LOPEZ',
      },
      {
        fechaSv: '2026-11-19',
        horaSv: 9,
        canal: 'CORREOS',
        tipoServicio: 'SOLICITUD DE INSPECCION',
        motivos: ['Adeudo de salarios'],
        sexo: 'HOMBRE',
        departamento: 'LA LIBERTAD',
        regionIso: 'SV-LI',
        agenteEmail: 'carlos@dominio.test',
        agenteNombre: 'CARLOS RUIZ',
      },
      {
        fechaSv: '2026-11-20',
        horaSv: 11,
        canal: 'LLAMADA ENTRANTE',
        tipoServicio: 'CONMUTADOR',
        tipoLlamada: 'NO CONTESTA',
        sexo: 'HOMBRE',
        departamento: 'SAN MIGUEL',
        regionIso: 'SV-SM',
        agenteEmail: 'ana@dominio.test',
        agenteNombre: 'ANA LOPEZ',
      },
      {
        fechaSv: '2026-11-20',
        horaSv: 14,
        canal: 'CORREO DE VOZ',
        tipoServicio: 'BUZON DE QUEJAS',
        sexo: '',
        departamento: '',
        regionIso: '',
        agenteEmail: 'ana@dominio.test',
        agenteNombre: 'ANA LOPEZ',
      },
    ]

    const cap = agregarCapturaSemanalCc(filas, fechas)
    assert.equal(cap.kpis.usuariosAtendidos, 4)
    assert.equal(cap.kpis.hombresAtendidos, 2)
    assert.equal(cap.kpis.mujeresAtendidas, 1)
    assert.equal(cap.kpis.sinDatoSexo, 1)
    assert.equal(cap.kpis.noContestan, 1)
    assert.equal(cap.kpis.asesorias, 1)
    assert.equal(cap.kpis.denuncias, 1)
    assert.equal(cap.kpis.quejas, 1)
    assert.equal(cap.kpis.otras, 1)

    const ss = cap.porZona.find((z) => z.iso === 'SV-SS')
    assert.equal(ss?.count, 1)
    assert.equal(cap.sinZona, 1)

    assert.equal(cap.porColaborador.totalGeneral, 4)
    assert.equal(cap.porColaborador.totalesDia['2026-11-19'], 2)
    assert.equal(cap.porColaborador.totalesDia['2026-11-20'], 2)
    const ana = cap.porColaborador.filas.find(
      (f) => f.email === 'ana@dominio.test'
    )
    assert.equal(ana?.total, 3)
    assert.equal(ana?.porDia['2026-11-19'], 1)
    assert.equal(ana?.porDia['2026-11-20'], 2)
  })

  it('construye informe completo con estadístico de pausas y filtro de colaborador', () => {
    const fechas = ['2026-11-19', '2026-11-20']
    const baseOpts = {
      desde: '2026-11-19',
      hasta: '2026-11-20',
      fechas,
      nowMs: new Date('2026-11-20T18:00:00Z').getTime(),
      planta: normalizarPlantaSemanal({
        fuente: 'gas_sheet',
        contestadas: 150,
        noContestadas: 50,
        duracionPromedioSeg: 185,
        totalOperacionHoras: 10.5,
        nivelServicioPct: 75,
      }),
      filasCaptura: [
        {
          fechaSv: '2026-11-19',
          horaSv: 8,
          canal: 'LLAMADA ENTRANTE',
          tipoServicio: 'ASESORIA',
          sexo: 'MUJER',
          departamento: 'SAN SALVADOR',
          regionIso: 'SV-SS',
          agenteEmail: 'ana@dominio.test',
          agenteNombre: 'ANA LOPEZ',
        },
        {
          fechaSv: '2026-11-20',
          horaSv: 10,
          canal: 'CORREOS',
          tipoServicio: 'ASESORIA',
          sexo: 'HOMBRE',
          departamento: 'SANTA ANA',
          regionIso: 'SV-SA',
          agenteEmail: 'luis@dominio.test',
          agenteNombre: 'LUIS GOMEZ',
        },
      ],
      pausas: [
        {
          id: 'p1',
          fecha: '2026-11-19',
          agenteEmail: 'ana@dominio.test',
          tipo: 'BANO',
          label: 'Baño',
          categoria: 'PAUSA',
          modoFormulario: 'BLOQUEA',
          bloqueaFormulario: true,
          estadoAgenteActivo: 'En pausa · Baño',
          startedAt: '2026-11-19T14:00:00Z',
          endedAt: '2026-11-19T14:10:00Z', // 10m -> excedida (>7m)
          limiteMin: 7,
          maxPorDia: null,
          duracionSeg: 600,
        },
        {
          id: 'p2',
          fecha: '2026-11-20',
          agenteEmail: 'luis@dominio.test',
          tipo: 'CALIFICACION_CORREO',
          label: 'Calificación Correo',
          categoria: 'CALIFICACION',
          modoFormulario: 'EN_CORREO',
          bloqueaFormulario: false,
          estadoAgenteActivo: 'En Correo',
          startedAt: '2026-11-20T15:00:00Z',
          endedAt: '2026-11-20T15:05:00Z',
          limiteMin: null,
          maxPorDia: null,
          duracionSeg: 300,
        },
      ],
      comentarios: [
        {
          id: 'i1',
          folio: 'INC-1',
          fecha: '2026-11-19',
          horaDetectado: '09:00',
          tipo: 'TEL',
          severidad: 2,
          descripcion: 'Intermitencia planta',
          afectacion: 'Degradación de calidad',
          accionInmediata: 'Reinicio SIP',
          escaladoA: 'TI',
          estado: 'resuelto',
          alcance: 'agente',
          turno: 'Mañana',
          agentesAfectados: ['ana@dominio.test'],
          agentesTodos: false,
          usuariosAfectados: '3',
          serviciosAfectados: ['Telefonía'],
          registradoPor: 'sup@dominio.test',
          causaProbable: '',
          causaRaiz: '',
          solucion: '',
          accionPreventiva: '',
          timeline: [],
          creadoEn: '2026-11-19T15:00:00Z',
          actualizadoEn: '2026-11-19T15:30:00Z',
        },
      ],
    }

    const totalInf = construirInformeSemanalCc(baseOpts)
    assert.equal(totalInf.planta.totalLlamadas, 200)
    assert.equal(totalInf.planta.completadaPct, 75)
    assert.equal(totalInf.planta.abandonadaPct, 25)
    assert.equal(totalInf.captura.kpis.usuariosAtendidos, 2)
    assert.equal(totalInf.pausas.total, 2)
    assert.equal(totalInf.pausas.pausasBloqueantes, 1)
    assert.equal(totalInf.pausas.calificaciones, 1)
    assert.equal(totalInf.pausas.excedidas, 1)
    assert.equal(totalInf.comentarios.length, 1)

    const filtradoAna = construirInformeSemanalCc({
      ...baseOpts,
      colaboradorEmail: 'ana@dominio.test',
    })
    assert.equal(filtradoAna.captura.kpis.usuariosAtendidos, 1)
    assert.equal(filtradoAna.pausas.total, 1)
    assert.equal(filtradoAna.pausas.excedidas, 1)
    assert.equal(filtradoAna.comentarios.length, 1)

    const filtradoLuis = construirInformeSemanalCc({
      ...baseOpts,
      colaboradorEmail: 'luis@dominio.test',
    })
    assert.equal(filtradoLuis.captura.kpis.usuariosAtendidos, 1)
    assert.equal(filtradoLuis.pausas.total, 1)
    assert.equal(filtradoLuis.pausas.calificaciones, 1)
    assert.equal(filtradoLuis.comentarios.length, 0)
  })

  it('calcula correctamente el ciclo semanal Jueves a Miércoles y semana ISO', () => {
    // Jueves 2026-11-26: día de generación del informe del 19 al 25 nov 2026 (coincide con PDF)
    assert.deepEqual(rangoSemanaJueMieCerrada('2026-11-26'), {
      desde: '2026-11-19',
      hasta: '2026-11-25',
    })
    assert.deepEqual(rangoSemanaJueMieActual('2026-11-26'), {
      desde: '2026-11-26',
      hasta: '2026-11-26',
    })
    // Miércoles 2026-11-25 aún en curso -> cerrada es la semana previa 12..18 nov
    assert.deepEqual(rangoSemanaJueMieCerrada('2026-11-25'), {
      desde: '2026-11-12',
      hasta: '2026-11-18',
    })
    assert.deepEqual(rangoSemanaJueMieActual('2026-11-25'), {
      desde: '2026-11-19',
      hasta: '2026-11-25',
    })
    assert.deepEqual(rangoSemanaJueMieOffset('2026-11-26', 1), {
      desde: '2026-11-12',
      hasta: '2026-11-18',
    })
    assert.equal(numeroSemanaIso('2026-11-24'), 48)
    assert.equal(numeroSemanaIso('2026-05-06'), 19)
  })

  it('unifica comentarios de Incidentes y Piso (checklists, flashes y huddles) en Informe Semanal', () => {
    const lista = unificarComentariosInformeSemanalCc({
      incidentes: [
        {
          id: 'inc1',
          folio: 'INC-20261124-0001',
          fecha: '2026-11-24',
          horaDetectado: '09:00',
          tipo: 'INFRA',
          severidad: 2,
          descripcion: 'Baja respuesta en módulo de buzón',
          afectacion: 'Demora en calificación',
          accionInmediata: 'Reinicio de sesión',
          escaladoA: 'TI',
          estado: 'abierto',
          alcance: 'equipo',
          turno: 't4',
          agentesAfectados: [],
          agentesTodos: true,
          usuariosAfectados: '',
          serviciosAfectados: [],
          registradoPor: 'sup@dominio.test',
          causaProbable: '',
          causaRaiz: '',
          solucion: '',
          accionPreventiva: '',
          timeline: [],
          creadoEn: '2026-11-24T15:00:00Z',
          actualizadoEn: '2026-11-24T15:00:00Z',
          categoriaCodigo: 'c5',
          kpiAfectado: 'kpi1',
          impactoMetricas: 'Aumentó tiempo de respuesta en 3%',
          requiereEscalamiento: 'Si',
          incluirEnInformeSemanal: true,
        },
        {
          id: 'inc2',
          folio: 'INC-20261124-0002',
          fecha: '2026-11-24',
          horaDetectado: '10:00',
          tipo: 'OTRO',
          severidad: 3,
          descripcion: 'Nota interna excluida del informe',
          afectacion: '',
          accionInmediata: '',
          escaladoA: '',
          estado: 'resuelto',
          alcance: 'equipo',
          turno: 't1',
          agentesAfectados: [],
          agentesTodos: true,
          usuariosAfectados: '',
          serviciosAfectados: [],
          registradoPor: 'sup@dominio.test',
          causaProbable: '',
          causaRaiz: '',
          solucion: '',
          accionPreventiva: '',
          timeline: [],
          creadoEn: '2026-11-24T16:00:00Z',
          actualizadoEn: '2026-11-24T16:00:00Z',
          incluirEnInformeSemanal: false,
        },
      ],
      checklists: [
        {
          id: 'chk1',
          fecha: '2026-11-23',
          turno: 'matutino',
          supervisorEmail: 'sup@dominio.test',
          fase: 'cierre',
          itemsApertura: { telefonia: 'falla' },
          itemsCierre: {},
          programados: 10,
          presentes: 9,
          ausentes: 1,
          retardos: 0,
          escuchasRealizadas: 4,
          focoHuddle: 'Calidad de saludo',
          incidentesResumen: 'Corte breve en troncal de salida',
          pendientesHandover: 'Validar agente 04',
          creadoEn: '2026-11-23T14:00:00Z',
          actualizadoEn: '2026-11-23T14:00:00Z',
        },
      ],
      flashes: [
        {
          id: 'fl1',
          fecha: '2026-11-22',
          turno: 'vespertino',
          supervisorEmail: 'sup2@dominio.test',
          tipo: 'alerta',
          estado: 'naranja',
          causa: 'Pico de llamadas vespertino',
          slaActual: '78%',
          agentesEnLinea: '8 de 10',
          acciones: 'Reasignación de buzón a línea 130',
          proximaActualizacion: '16:00',
          creadoEn: '2026-11-22T20:00:00Z',
        },
      ],
      huddles: [
        {
          id: 'hud1',
          fecha: '2026-11-21',
          turno: 'matutino',
          supervisorEmail: 'sup@dominio.test',
          resultadoAyer: 'SLA 91%',
          focoDia: 'Tipificación completa de denuncias',
          reconocimiento: '',
          comunicados: 'Recordatorio de pausas de 15 min',
          asistenciaNota: '10/10 presentes',
          creadoEn: '2026-11-21T14:00:00Z',
        },
      ],
    })

    assert.equal(lista.length, 4)
    assert.equal(lista.filter((x) => x.origen === 'Incidentes').length, 1)
    assert.equal(lista.filter((x) => x.origen === 'Piso').length, 3)
    assert.equal(lista[0].folio, 'INC-20261124-0001')
    assert.equal(lista[0].semanaNum, 48)
    assert.equal(lista[0].requiereEscalamiento, 'Si')
  })

  it('resume promedio diario por colaborador (más alto, más bajo, días hábiles vs calendario y exclusión residual)', () => {
    const fechas = ['2026-11-19', '2026-11-20', '2026-11-21', '2026-11-22'] // Jue, Vie, Sáb, Dom
    const filas = [
      {
        email: 'ana@dominio.test',
        nombre: 'ANA LOPEZ',
        porDia: { '2026-11-19': 20, '2026-11-20': 10, '2026-11-21': 10, '2026-11-22': 0 },
        total: 40,
      },
      {
        email: 'luis@dominio.test',
        nombre: 'LUIS GOMEZ',
        porDia: { '2026-11-19': 8, '2026-11-20': 4, '2026-11-21': 0, '2026-11-22': 0 },
        total: 12,
      },
      {
        email: 'sin-agente',
        nombre: 'sin-agente',
        porDia: { '2026-11-19': 100 },
        total: 100,
      },
    ]

    const resCal = resumirPromediosColaboradorCc(filas, fechas, { soloDiasHabiles: false })
    assert.equal(resCal.diasPeriodo, 4)
    assert.equal(resCal.ranking.length, 2)
    assert.equal(resCal.masAlto?.email, 'ana@dominio.test')
    assert.equal(resCal.masAlto?.promedioDiario, 10)
    assert.equal(resCal.masAlto?.diasActivos, 3)
    assert.equal(resCal.masBajo?.email, 'luis@dominio.test')
    assert.equal(resCal.masBajo?.promedioDiario, 3)
    assert.equal(resCal.masBajo?.diasActivos, 2)
    assert.equal(resCal.promedioEquipo, 6.5)

    // Verifica período 26/11/2026 → 02/12/2026 (7 días calendario, 5 hábiles L–V) con 1,218 gestiones
    const semana = [
      '2026-11-26', // jue
      '2026-11-27', // vie
      '2026-11-28', // sab
      '2026-11-29', // dom
      '2026-11-30', // lun
      '2026-12-01', // mar
      '2026-12-02', // mie
    ]
    const totales = [319, 207, 203, 138, 128, 123, 99, 1]
    const filasSemana = totales.map((t, i) => ({
      email: `g${i + 1}@dominio.test`,
      nombre: `GESTOR ${i + 1}`,
      porDia: { '2026-11-26': t },
      total: t,
    }))

    const res8 = resumirPromediosColaboradorCc(filasSemana, semana, {
      soloDiasHabiles: true,
      excluirMaxGestiones: 0,
    })
    assert.equal(res8.diasCalendario, 7)
    assert.equal(res8.diasHabiles, 5)
    assert.equal(res8.diasPeriodo, 5)
    assert.equal(res8.totalEquipo, 1218)
    assert.equal(res8.promedioEquipoDiarioTotal, 243.6)
    assert.equal(res8.promedioEquipo, 30.45)
    assert.deepEqual(
      res8.ranking.map((r) => r.promedioDiario),
      [63.8, 41.4, 40.6, 27.6, 25.6, 24.6, 19.8, 0.2]
    )

    const res7 = resumirPromediosColaboradorCc(filasSemana, semana, {
      soloDiasHabiles: true,
      excluirMaxGestiones: 2,
    })
    assert.equal(res7.ranking.length, 7)
    assert.equal(res7.excluidosResiduales, 1)
    assert.equal(res7.promedioEquipo, 34.77)

    const vacio = resumirPromediosColaboradorCc([], fechas)
    assert.equal(vacio.masAlto, null)
    assert.equal(vacio.masBajo, null)
    assert.equal(vacio.promedioEquipo, 0)
  })

  it('formatea la hora de actualización en zona America/El_Salvador',
    () => {
      const ts = new Date('2026-12-03T19:05:00Z')
      const texto = formatearHoraActualizacionSv(ts)
      assert.match(texto, /hora de El Salvador/)
      assert.match(texto, /1:05:00/)
      assert.match(texto, /3\/12\/26/)
    }
  )

  it('no trata un aviso de sheet vacío como fallo de transporte',
    () => {
      assert.equal(esAvisoTransporteGas('Sin transacciones en el período'), false)
      assert.equal(esAvisoTransporteGas('Se agotó el tiempo de espera al consultar el Web App de GAS SIAC. Pulse Actualizar.'), true)
    }
  )
})
