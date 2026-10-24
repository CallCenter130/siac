import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import {
  CODIGOS_LIST_TRAM,
  extraerCitasLegales,
  informeVinculosListTram,
  serviciosDeMotivo,
  serviciosDeTramite,
  TRAMITES_SIN_FICHA,
  vinculoDeTramite,
} from '../src/modules/callcenter/lib/vinculoTramiteNormativa.ts'

describe('vinculoTramiteNormativa', () => {
  it('cubre los 27 LIST_TRAM operativos', () => {
    assert.equal(CODIGOS_LIST_TRAM.length, 27)
    const inf = informeVinculosListTram()
    assert.equal(inf.length, 27)
  })

  it('CONTRATOS abre ficha y cita Código de Trabajo (corpus)', () => {
    const v = vinculoDeTramite('CONTRATOS', 'CONTRATOS')
    assert.ok(v.servicios.length >= 1)
    assert.ok(v.citasEnCorpus.some((c) => c.fuente === 'codigo' && c.articulo === '484'))
    assert.ok(v.citasEnCorpus.some((c) => c.fuente === 'codigo' && c.articulo === '283'))
  })

  it('AUDI_INSPE vincula LPA en el corpus', () => {
    const v = vinculoDeTramite('AUDI_INSPE')
    assert.ok(v.servicios.some((s) => /inspecci/i.test(s.nombre)))
    assert.ok(v.citasEnCorpus.some((c) => c.fuente === 'lpa' && c.articulo === '71'))
  })

  it('CSSO_DOCS cita LGPRLT (en corpus, sin artículo de comité)', () => {
    const v = vinculoDeTramite('CSSO_DOCS')
    assert.ok(v.servicios.some((s) => /salud y seguridad/i.test(s.nombre)))
    assert.ok(v.citasEnCorpus.some((c) => c.fuente === 'lgprlt'))
  })

  it('REG_INTERNO y ORI_LABORAL se resuelven por nombre del catálogo', () => {
    assert.ok(serviciosDeTramite('REG_INTERNO').length >= 2)
    assert.ok(serviciosDeTramite('ORI_LABORAL').some((s) => /orientaci/i.test(s.nombre)))
  })

  it('RNCAM: trámite único y motivos abren ficha del catálogo', () => {
    const tram = vinculoDeTramite('RNCAM', 'REGISTRO DE LA CARRERA ADMINISTRATIVA MUNICIPAL')
    assert.equal(tram.servicios.length, 3)
    assert.ok(tram.servicios.some((s) => /asesor/i.test(s.nombre)))
    assert.ok(serviciosDeMotivo('Asesoría RNCAM').some((s) => /asesor/i.test(s.nombre)))
    assert.ok(serviciosDeMotivo('Capacitación RNCAM').some((s) => /capacit/i.test(s.nombre)))
    assert.ok(serviciosDeMotivo('Registro RNCAM').some((s) => /registro/i.test(s.nombre)))
    const reg = vinculoDeTramite('MOT_128', 'Registro RNCAM')
    assert.equal(reg.servicios.length, 1)
    assert.equal(reg.servicios[0].correo, 'rncam@mtps.gob.sv')
    const legacy = vinculoDeTramite('A_RNCAM')
    assert.equal(legacy.servicios.length, 1)
    assert.ok(/asesor/i.test(legacy.servicios[0].nombre))
  })

  it('visita ATUS sin ficha queda explicada', () => {
    for (const cod of Object.keys(TRAMITES_SIN_FICHA)) {
      const v = vinculoDeTramite(cod)
      assert.equal(v.servicios.length, 0, cod)
      assert.ok(v.sinFichaMotivo, cod)
    }
  })

  it('extrae art. 71 LPA y art. 8 LGPRLT en corpus', () => {
    const lpa = extraerCitasLegales('requisitos del art. 71 de la LPA')
    assert.equal(lpa[0]?.enCorpus, true)
    assert.equal(lpa[0]?.fuente, 'lpa')
    assert.equal(lpa[0]?.articulo, '71')
    const lg = extraerCitasLegales('art. 8 de la LGPRLT')
    assert.equal(lg[0]?.enCorpus, true)
    assert.equal(lg[0]?.fuente, 'lgprlt')
    assert.equal(lg[0]?.articulo, '8')
  })

  it('LCAM y D.L. 209 enlazan al corpus', () => {
    const lcam = extraerCitasLegales('art. 55 de la LCAM')
    assert.equal(lcam[0]?.enCorpus, true)
    assert.equal(lcam[0]?.fuente, 'lcam')
    assert.equal(lcam[0]?.articulo, '55')
    const d209 = extraerCitasLegales('competencia del MTPS según art. 4 del D.L. 209')
    assert.equal(d209[0]?.enCorpus, true)
    assert.equal(d209[0]?.fuente, 'dl209')
    assert.equal(d209[0]?.articulo, '4')
  })

  it('RNCAM motivos citan LCAM y D.L. 209 en corpus', () => {
    for (const nombre of ['Asesoría RNCAM', 'Capacitación RNCAM', 'Registro RNCAM']) {
      const v = vinculoDeTramite('MOT_X', nombre)
      assert.ok(v.citasEnCorpus.some((c) => c.fuente === 'lcam'), nombre)
    }
    const asesoria = vinculoDeTramite('MOT_X', 'Asesoría RNCAM')
    assert.ok(asesoria.citasEnCorpus.some((c) => c.fuente === 'dl209' && c.articulo === '4'))
    assert.ok(asesoria.citasEnCorpus.some((c) => c.fuente === 'lcam' && c.articulo === '55'))
  })

  it('D.L. 592 y LSC enlazan al corpus', () => {
    const d592 = extraerCitasLegales('preaviso según art. 2 del D.L. 592')
    assert.equal(d592[0]?.enCorpus, true)
    assert.equal(d592[0]?.fuente, 'dl592')
    assert.equal(d592[0]?.articulo, '2')
    const lsc = extraerCitasLegales('Ley de Servicio Civil')
    assert.ok(lsc.some((c) => c.fuente === 'lsc' && c.enCorpus))
  })

  it('D.L. 402 del catálogo se resuelve al Código de Trabajo', () => {
    const v = extraerCitasLegales('Hoja de terminación conforme al D.L. 402')
    assert.ok(v.some((c) => c.fuente === 'codigo' && c.instrumento.includes('402')))
  })

  it('REN_VOL: trámite único y motivos por decreto abren fichas del catálogo', () => {
    const tram = vinculoDeTramite('REN_VOL')
    assert.ok(tram.servicios.length >= 6)
    assert.ok(tram.servicios.some((s) => /592/.test(s.nombre)))
    assert.ok(tram.servicios.some((s) => /593|594/.test(s.nombre)))

    const d592 = vinculoDeTramite('MOT_999', 'Renuncia voluntaria — D.L. 592 (sector privado)')
    assert.equal(d592.servicios.length, 3)
    assert.ok(d592.servicios.every((s) => /592/.test(s.nombre)))

    const d593 = serviciosDeMotivo('Renuncia voluntaria — D.L. 593 (empleados públicos)')
    assert.ok(d593.some((s) => /593 y 594/.test(s.nombre)))
    assert.ok(d593.some((s) => /593\)/.test(s.nombre) || /d\.?\s*l\.?\s*593/.test(s.nombre)))

    const d594 = serviciosDeMotivo('Renuncia voluntaria — D.L. 594 (empleados municipales)')
    assert.ok(d594.some((s) => /594/.test(s.nombre)))
    assert.ok(d594.some((s) => /593 y 594/.test(s.nombre)))

    const legacy = vinculoDeTramite('MOT_140', 'Renuncia voluntaria (D.L. 592, 593 y 594)')
    assert.ok(legacy.servicios.length >= 6)
    assert.ok(legacy.citasEnCorpus.some((c) => c.fuente === 'dl592'))
  })

  it('ORG_SOCIALES: trámite único y motivos abren fichas del Departamento de Organizaciones Sociales', () => {
    const tram = vinculoDeTramite('ORG_SOCIALES')
    const fichas = serviciosDeTramite('ORG_SOCIALES')
    assert.ok(tram.servicios.length >= 10)
    assert.equal(fichas.length, 12)
    assert.ok(fichas.every((s) => s.unitKey === 'dgt-orgsociales'))

    const personalidad = serviciosDeMotivo(
      'Personalidad jurídica (sindicatos, federaciones y confederaciones)'
    )
    assert.equal(personalidad.length, 1)
    assert.ok(/personalidad jur/i.test(personalidad[0].nombre))

    const junta = serviciosDeMotivo('Junta directiva (inscripción o modificación)')
    assert.equal(junta.length, 2)

    const registro = serviciosDeMotivo('Registro de contrato colectivo (inscripción o cancelación)')
    assert.equal(registro.length, 2)

    const renuncia = serviciosDeMotivo('Renuncia y descuento sindical')
    assert.equal(renuncia.length, 2)

    const legacy = serviciosDeMotivo('Sindicatos')
    assert.ok(legacy.length >= 10)
    assert.ok(legacy.every((s) => s.unitKey === 'dgt-orgsociales'))
  })

  it('SOL_INSPE: trámite único y motivos abren fichas de Denuncia anónima y Solicitud de inspección especial', () => {
    const tram = vinculoDeTramite('SOL_INSPE')
    assert.ok(tram.servicios.length >= 2)
    assert.ok(tram.servicios.some((s) => /denuncia an/i.test(s.nombre)))
    assert.ok(tram.servicios.some((s) => /inspecci.n especial/i.test(s.nombre)))

    const den = serviciosDeMotivo('Denuncia anónima')
    assert.ok(den.some((s) => /denuncia an/i.test(s.nombre)))

    const esp = serviciosDeMotivo('Solicitud de inspección especial')
    assert.ok(esp.some((s) => /inspecci.n especial/i.test(s.nombre)))

    // La LOF D.L. 682 (competencia DGIT) se cita manualmente para SOL_INSPE.
    assert.ok(tram.citasEnCorpus.some((c) => c.fuente === 'lof682'))

    // Denuncia anónima → inspección programada (Art. 41 a, 42).
    const denMot = vinculoDeTramite('MOT_999', 'Denuncia anónima')
    const lofDen = denMot.citasEnCorpus.filter((c) => c.fuente === 'lof682')
    assert.ok(lofDen.some((c) => c.articulo === '41'))
    assert.ok(lofDen.some((c) => c.articulo === '42'))

    // Solicitud de inspección especial → inspección especial/no programada (Art. 41 b, 43, 44, 45).
    const espMot = vinculoDeTramite('MOT_999', 'Solicitud de inspección especial')
    const lofEsp = espMot.citasEnCorpus.filter((c) => c.fuente === 'lof682')
    assert.ok(lofEsp.some((c) => c.articulo === '41'))
    assert.ok(lofEsp.some((c) => c.articulo === '43'))
    assert.ok(lofEsp.some((c) => c.articulo === '44'))
    assert.ok(lofEsp.some((c) => c.articulo === '45'))
  })

  it('motivos regularizados enlazan normativa del corpus', () => {
    const motivos = [
      'Asesoría RNCAM',
      'Capacitación RNCAM',
      'Registro RNCAM',
      'Renuncia voluntaria — D.L. 592 (sector privado)',
      'Renuncia voluntaria — D.L. 593 (empleados públicos)',
      'Renuncia voluntaria — D.L. 594 (empleados municipales)',
      'Preaviso de renuncia voluntaria',
      'Pago por cuotas de renuncia voluntaria',
      'Personalidad jurídica (sindicatos, federaciones y confederaciones)',
      'Asesoría para constituir organizaciones profesionales',
      'Junta directiva (inscripción o modificación)',
      'Registro de contrato colectivo (inscripción o cancelación)',
      'Renuncia y descuento sindical',
      'Estatutos, libros sindicales y fiscalización',
      'Certificaciones de diligencias (organizaciones sociales)',
    ]
    for (const nombre of motivos) {
      const v = vinculoDeTramite('MOT_X', nombre)
      assert.ok(v.citasEnCorpus.length >= 1, nombre)
    }
  })

  it('Constitución y LOF D.L. 682 enlazan al corpus', () => {
    const c47 = extraerCitasLegales('libertad sindical según art. 47 de la Constitución')
    assert.equal(c47[0]?.enCorpus, true)
    assert.equal(c47[0]?.fuente, 'constitucion')
    assert.equal(c47[0]?.articulo, '47')
    const l8 = extraerCitasLegales('competencia del MTPS conforme al art. 8 de la LOF (D.L. 682)')
    assert.equal(l8[0]?.enCorpus, true)
    assert.equal(l8[0]?.fuente, 'lof682')
    assert.equal(l8[0]?.articulo, '8')
  })

  it('ORG_SOCIALES personalidad cita Constitución y LOF en corpus', () => {
    const v = vinculoDeTramite('MOT_X', 'Personalidad juridica (sindicatos, federaciones y confederaciones)')
    assert.ok(v.citasEnCorpus.some((c) => c.fuente === 'constitucion' && c.articulo === '47'))
    assert.ok(v.citasEnCorpus.some((c) => c.fuente === 'lof682' && c.articulo === '8'))
  })

  it('motivo preaviso y hoja de terminación resuelven servicio concreto', () => {
    const preaviso = serviciosDeMotivo('Preaviso de renuncia voluntaria')
    assert.equal(preaviso.length, 1)
    assert.ok(/592/.test(preaviso[0].nombre))
    const hoja = serviciosDeMotivo('Hoja de terminación de contrato')
    assert.equal(hoja.length, 1)
    assert.ok(/402/.test(hoja[0].nombre))
  })

  it('KB-first: ficha publicada sustituye REGLAS_MOTIVO del catálogo estático', () => {
    const motivoNombre = 'Renuncia voluntaria — D.L. 592 (sector privado)'
    const fichaKb = {
      servicioId: 'REN-592-KB',
      codigo: 'REN-592-KB',
      nombre: motivoNombre,
      nombreCorto: '',
      descripcion: '',
      descripcionCiudadano: '',
      direccionId: 'DGIT',
      unidadResponsableId: '',
      sedeCasaId: 'SS-CENTRAL',
      enlaceCentralNombre: '',
      enlaceCentralTelefono: '',
      enlaceCentralCelular: '',
      enlaceCentralCorreo: 'contacto@dominio.test',
      enlaceCentralExtension: '',
      publicoObjetivo: '',
      canales: [],
      tipoContactoCc: '',
      taxonomiaInspeccion: '',
      estado: 'VIGENTE',
      visibilidadDefault: 'INTERNO',
      servicioSttId: '',
      tramiteCod: 'REN_VOL',
      calculadoraKey: '',
      keywords: [],
      version: 1,
      pendienteValidacion: false,
      notasInternas: '',
      createdAt: '',
      createdBy: '',
      updatedAt: '',
      updatedBy: '',
      requisitos: [],
      legal: [{ corpusFuente: 'dl592', articulo: '2', instrumento: 'D.L. 592' }],
      tiempoRespuesta: '',
      plazoLegal: '',
      documentos: [],
      procesoTexto: '',
      sistemas: [],
      faq: [],
      escalamiento: [],
    }
    const legacy = vinculoDeTramite('MOT_999', motivoNombre)
    assert.ok(legacy.servicios.length >= 3, 'legacy expande varias fichas 592')

    const kbFirst = vinculoDeTramite('MOT_999', motivoNombre, { fichasKb: [fichaKb] })
    assert.equal(kbFirst.servicios.length, 1)
    assert.equal(kbFirst.servicios[0].correo, 'contacto@dominio.test')
    assert.equal(kbFirst.fuenteKb, true)
    assert.ok(kbFirst.citasEnCorpus.some((c) => c.fuente === 'dl592'))
  })

  it('KB-first: sin match en fichas cae al catálogo estático julio 2025', () => {
    const fichaIrrelevante = {
      servicioId: 'OTRO',
      nombre: 'Otro trámite',
      estado: 'VIGENTE',
      tramiteCod: 'CFL',
    }
    const v = vinculoDeTramite('CONTRATOS', 'CONTRATOS', { fichasKb: [fichaIrrelevante] })
    assert.ok(v.servicios.length >= 1)
    assert.ok(v.citasEnCorpus.some((c) => c.fuente === 'codigo' && c.articulo === '484'))
  })

  it('KB-first: ficha CONTRATOS sin Base legal conserva citas del respaldo', () => {
    const fichaKb = {
      servicioId: 'SRV-CONTRATOS-KB',
      nombre: 'Cancelación de contratos',
      estado: 'VIGENTE',
      tramiteCod: 'CONTRATOS',
      descripcion: 'Ficha operativa sin Base legal estructurada.',
      procesoTexto: '',
      legal: [],
      requisitos: [],
      canales: [],
      direccionId: 'DGT',
      enlaceCentralCorreo: '',
    }
    const v = vinculoDeTramite('CONTRATOS', 'CONTRATOS', { fichasKb: [fichaKb] })
    assert.equal(v.fuenteKb, true)
    assert.equal(v.servicios.length, 1, 'la indicación continúa viniendo de Conocimiento')
    assert.ok(v.citasEnCorpus.length > 0, 'las citas estáticas no deben desaparecer')
    assert.ok(v.citasEnCorpus.some((c) => c.fuente === 'codigo'))
  })

  it('KB-first: vínculo a instrumento sin artículo se conserva para búsqueda textual', () => {
    const fichaKb = {
      servicioId: 'SRV-INSTRUMENTO-KB',
      nombre: 'Consulta preventiva especial',
      estado: 'VIGENTE',
      tramiteCod: '',
      descripcion: '',
      procesoTexto: '',
      legal: [{ corpusFuente: 'lgprlt', articulo: '', instrumento: 'LGPRLT' }],
      requisitos: [],
      canales: [],
      direccionId: 'DGPS',
      enlaceCentralCorreo: '',
    }
    const v = vinculoDeTramite('MOT_999', fichaKb.nombre, { fichasKb: [fichaKb] })
    assert.ok(
      v.citasEnCorpus.some((c) => c.fuente === 'lgprlt' && c.articulo === ''),
      'el instrumento debe llegar al buscador aunque no tenga artículo'
    )
  })

  it('KB-first: citas manuales LOF se conservan con ficha KB (SOL_INSPE)', () => {
    const fichaKb = {
      servicioId: 'DEN-ANON-KB',
      nombre: 'Denuncia anónima',
      estado: 'VIGENTE',
      tramiteCod: 'SOL_INSPE',
      descripcion: '',
      procesoTexto: '',
      legal: [],
      requisitos: [],
      canales: [],
      direccionId: '',
      enlaceCentralCorreo: '',
    }
    const v = vinculoDeTramite('MOT_999', 'Denuncia anónima', { fichasKb: [fichaKb] })
    assert.equal(v.servicios.length, 1)
    const lof = v.citasEnCorpus.filter((c) => c.fuente === 'lof682')
    assert.ok(lof.some((c) => c.articulo === '41'))
    assert.ok(lof.some((c) => c.articulo === '42'))
  })
})
