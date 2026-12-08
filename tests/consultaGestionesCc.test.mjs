import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  mapGestionConsultaCc,
  planConsultaGestionesCc,
  unirFilasConsultaCc,
  variantesTelefonoCc,
  detectarTipoBusquedaConsultaCc,
  correoColaboradorConsultaCc,
  formatoDuracionCapturaCc,
} from '../src/modules/callcenter/lib/consultaGestionesCc.ts'

describe('detección del tipo de búsqueda (un solo cuadro)', () => {
  const casos = [
    ['70000000', 'telefono'],
    ['7000-0000', 'telefono'],
    ['+503 7000 0000', 'telefono'],
    ['(503) 7000-0000', 'telefono'],
    ['503007000000000', 'telefono'],
    ['usuario@example.com', 'correo'],
    ['@00000000-0', 'usuario'],
    ['@PAS-AB12345', 'usuario'],
    ['@agente31', 'colaborador'],
    ['@Agente31', 'colaborador'],
    ['@', 'colaborador'],
    ['CC_Prueba12345678', 'ticket'],
    ['00000000-0', 'documento'],
    ['000000000', 'documento'],
    ['dui-000000000', 'documento'],
    ['RES-AB1234', 'documento'],
    ['Juan Pérez', null],
    ['', null],
  ]
  for (const [t, esperado] of casos) {
    it(`«${t}» → ${esperado}`, () => {
      assert.equal(detectarTipoBusquedaConsultaCc(t), esperado)
    })
  }

  it('9 dígitos = DUI; 8 u 11 dígitos = teléfono (sin choque)', () => {
    assert.equal(detectarTipoBusquedaConsultaCc('000000000'), 'documento')
    assert.equal(detectarTipoBusquedaConsultaCc('70000000'), 'telefono')
    assert.equal(detectarTipoBusquedaConsultaCc('50370000000'), 'telefono')
  })
})

describe('plan de consulta de gestiones', () => {
  it('vacío o no reconocido no consulta (cero lecturas)', () => {
    for (const t of ['', '   ', 'Juan Pérez', '@']) {
      assert.equal(planConsultaGestionesCc(t).ok, false, t)
    }
  })

  it('teléfono SV: llave TEL + variantes 8 dígitos, 503 y +503 (2 consultas)', () => {
    const p = planConsultaGestionesCc('7000-0000')
    assert.ok(p.ok)
    assert.equal(p.tipo, 'telefono')
    assert.equal(p.consultas.length, 2)
    assert.deepEqual(p.consultas[0], { campo: 'keyAtus', valor: 'TEL-70000000' })
    assert.equal(p.consultas[1].campo, 'telefonoLlamada')
    for (const v of ['70000000', '50370000000', '+50370000000']) {
      assert.ok(p.consultas[1].valores.includes(v), v)
    }
    assert.ok(p.consultas[1].valores.length <= 8)
    // Escrito con 503 produce las mismas variantes
    assert.deepEqual(
      [...variantesTelefonoCc('+503 7000 0000')].sort(),
      [...variantesTelefonoCc('70000000')].sort()
    )
  })

  it('teléfono internacional: número completo con código, + y troncal 50300', () => {
    const v = variantesTelefonoCc('+1 202 555 0100')
    for (const x of ['12025550100', '+12025550100', '5030012025550100']) assert.ok(v.includes(x), x)
    const p = planConsultaGestionesCc('12025550100')
    assert.ok(p.ok)
    assert.equal(p.tipo, 'telefono')
    assert.deepEqual(p.consultas[0], { campo: 'keyAtus', valor: 'TEL-INT-12025550100' })
  })

  it('correo: llave MAIL + correoRemitenteNotify en minúsculas (2 consultas)', () => {
    const p = planConsultaGestionesCc('  Usuario@Example.COM ')
    assert.ok(p.ok)
    assert.equal(p.tipo, 'correo')
    assert.equal(p.consultas.length, 2)
    assert.deepEqual(p.consultas[0], { campo: 'keyAtus', valor: 'MAIL-USUARIO@EXAMPLE.COM' })
    assert.deepEqual(p.consultas[1], { campo: 'correoRemitenteNotify', valor: 'usuario@example.com' })
  })

  it('@usuario = documento o ticket (1 consulta); sin arroba también', () => {
    assert.deepEqual(planConsultaGestionesCc('@00000000-0').consultas, [{ campo: 'keyAtus', valor: 'DUI-000000000' }])
    assert.deepEqual(planConsultaGestionesCc('@pas-ab12345').consultas, [{ campo: 'keyAtus', valor: 'PAS-AB12345' }])
    assert.deepEqual(planConsultaGestionesCc('@CC_Prueba12345678').consultas, [{ campo: 'casoId', valor: 'CC_Prueba12345678' }])
    assert.equal(planConsultaGestionesCc('@00000000-0').tipo, 'usuario')
    assert.deepEqual(planConsultaGestionesCc('000000000').consultas, [{ campo: 'keyAtus', valor: 'DUI-000000000' }])
    assert.deepEqual(planConsultaGestionesCc('CC_Prueba12345678').consultas, [{ campo: 'casoId', valor: 'CC_Prueba12345678' }])
    assert.equal(planConsultaGestionesCc('@DUI-123').ok, false)
  })
})

describe('mapeo de gestiones', () => {
  it('doc completo → fila y detalle', () => {
    const f = mapGestionConsultaCc('G1', {
      origen: 'CALLCENTER',
      casoId: 'CC_X1',
      fechaSv: '2026-12-01',
      registradoEn: '2026-12-01T15:30:00.000Z',
      telefonoLlamada: '70001234',
      tipoServicio: 'inspeccion',
      agenteNombre: 'perez, ana',
      canal: 'LLAMADA ENTRANTE',
      comentarioUsuario: 'c',
      respuestaColaborador: 'r',
      datosEmpresa: { nombre: 'Empresa SA', sector: 'COMERCIO' },
      datosExtra: { contactoNombre: 'Juan', tipoContacto: 'trabajador', telefonoTipo: 'LOCAL_SV', departamento: 'San Salvador' },
    })
    assert.equal(f.ticket, 'CC_X1')
    assert.equal(f.hora, '09:30')
    assert.equal(f.tipoServicio, 'INSPECCION')
    assert.equal(f.empresa, 'EMPRESA SA')
    assert.equal(f.colaborador, 'PEREZ, ANA')
    const persona = f.detalle.secciones.find((x) => x.clave === 'persona')
    assert.deepEqual(persona.campos.find(([k]) => k === 'País / lugar'), ['País / lugar', 'EL SALVADOR'])
    assert.deepEqual(f.detalle.textos.map((t) => [t.clave, t.texto]), [['usuario', 'c'], ['colaborador', 'r']])
  })

  it('doc antiguo sin campos no revienta; ATUS se descarta', () => {
    const f = mapGestionConsultaCc('OLD', { registradoEn: 'x', tramiteCod: 'CONSULTA', datosExtra: null, datosEmpresa: null })
    assert.equal(f.ticket, 'OLD')
    assert.equal(f.dia, '')
    assert.equal(f.nombreUsuario, '')
    assert.equal(mapGestionConsultaCc('A', { origen: 'ATUS' }), null)
  })

  it('une sin duplicar y ordena por fecha desc', () => {
    const a = mapGestionConsultaCc('A', { registradoEn: '2026-12-01T10:00:00Z' })
    const b = mapGestionConsultaCc('B', { registradoEn: '2026-12-02T10:00:00Z' })
    const r = unirFilasConsultaCc([[a, b], [a]])
    assert.deepEqual(r.map((x) => x.id), ['B', 'A'])
  })
})

const sec = (f, clave) => f.detalle.secciones.find((x) => x.clave === clave)
const claves = (f) => f.detalle.secciones.map((x) => x.clave)
const campo = (s, k) => s?.campos.find(([n]) => n === k)?.[1]
const base = {
  origen: 'CALLCENTER',
  casoId: 'CC_PRUEBA0001',
  registradoEn: '2026-12-01T15:30:00.000Z',
  fechaSv: '2026-12-01',
  canal: 'LLAMADA ENTRANTE',
  agenteEmail: 'agente31@mtps.gob.sv',
  estado: 'CERRADA',
}

describe('detalle por servicio', () => {
  it('encabezado: documento de ficha y callId; llaves TEL no son documento', () => {
    const f = mapGestionConsultaCc('G', { ...base, tipoServicio: 'ASESORIA', keyAtus: 'DUI-000000000', callId: 'C-123', agenteNombre: 'prueba, uno' })
    assert.equal(f.documento, 'DUI 000000000')
    assert.equal(f.callId, 'C-123')
    assert.equal(f.canal, 'LLAMADA ENTRANTE')
    assert.equal(mapGestionConsultaCc('G2', { ...base, tipoServicio: 'ASESORIA', keyAtus: 'TEL-70000000' }).documento, '')
  })

  it('asesoría: trámites y varios motivos como chips con código; sin empresa ni conmutador', () => {
    const f = mapGestionConsultaCc('A', {
      ...base,
      tipoServicio: 'ASESORIA',
      comentarioUsuario: 'Línea 1\nLínea 2',
      respuestaColaborador: 'Se orientó',
      datosEmpresa: { nombre: 'No debe verse' },
      datosExtra: {
        seccionServicio: {
          tipo: 'ASESORIA',
          tramites: ['Despido', 'Vacaciones'],
          tramitesCod: ['T1', 'T2'],
          motivos: ['Motivo uno', 'Motivo dos', 'Motivo tres'],
          motivosCod: ['M1', 'M2', 'M3'],
        },
      },
    })
    assert.deepEqual(claves(f).filter((c) => ['servicio', 'empresa', 'conmutador', 'denunciante'].includes(c)), ['servicio'])
    const g = sec(f, 'servicio').grupos
    assert.deepEqual(g.map((x) => x.titulo), ['Trámites', 'Motivos de la consulta'])
    assert.deepEqual(g[1].chips, [{ texto: 'Motivo uno', cod: 'M1' }, { texto: 'Motivo dos', cod: 'M2' }, { texto: 'Motivo tres', cod: 'M3' }])
    assert.equal(f.detalle.textos[0].texto, 'Línea 1\nLínea 2')
  })

  it('asesoría sobre inspección: tipo de solicitud y motivos que justifican, sin empresa', () => {
    const f = mapGestionConsultaCc('AI', {
      ...base,
      tipoServicio: 'SOLICITUD DE TRAMITE',
      comentarioUsuario: 'x',
      respuestaColaborador: 'y',
      datosEmpresa: { nombre: 'No debe verse' },
      datosExtra: {
        seccionServicio: {
          tipo: 'SOLICITUD DE TRAMITE',
          tramites: ['Solicitud de Inspección'],
          tramitesCod: ['SOL_INSPE'],
          motivos: ['Denuncia anónima', 'Adeudo de salario', 'Despido'],
          motivosCod: ['D1', 'M1', 'M2'],
          motivosJustifican: ['Adeudo de salario', 'Despido'],
          motivosJustificanCod: ['M1', 'M2'],
        },
      },
    })
    const g = sec(f, 'servicio').grupos
    assert.deepEqual(g.map((x) => x.titulo), ['Trámites', 'Tipo de solicitud de inspección', 'Motivos que justifican la solicitud'])
    assert.deepEqual(g[1].chips.map((c) => c.texto), ['Denuncia anónima'])
    assert.deepEqual(g[2].chips.map((c) => c.texto), ['Adeudo de salario', 'Despido'])
    assert.equal(sec(f, 'empresa'), undefined)
  })

  it('inspección identificada: denunciante, empresa denunciada y motivos', () => {
    const f = mapGestionConsultaCc('I', {
      ...base,
      tipoServicio: 'SOLICITUD DE INSPECCION',
      datosEmpresa: { nombre: 'Empresa Prueba SA', sector: 'COMERCIO', tipoLugarDenuncia: 'SUCURSAL', direccionDenuncia: 'CALLE FALSA 123', distritoDenuncia: 'SAN SALVADOR', patronoNoRegistrado: true },
      datosExtra: {
        seccionServicio: {
          tipo: 'SOLICITUD DE INSPECCION',
          tramites: ['Solicitud de Inspección'],
          tramitesCod: ['SOL_INSPE'],
          motivos: ['Solicitud de inspección especial', 'Despido'],
          motivosCod: ['E1', 'M2'],
          denunciaAnonima: false,
          datosUsuario: { nombre: 'Persona Prueba', dui: '000000000', celular: '70000000', distritoResidencia: 'SOYAPANGO' },
        },
      },
    })
    assert.deepEqual(claves(f), ['servicio', 'denunciante', 'empresa', 'seguimiento'])
    assert.equal(campo(sec(f, 'denunciante'), 'DUI / documento'), '000000000')
    assert.equal(campo(sec(f, 'empresa'), 'Razón social'), 'EMPRESA PRUEBA SA')
    assert.equal(campo(sec(f, 'empresa'), 'Lugar denunciado'), 'SUCURSAL')
    assert.equal(campo(sec(f, 'empresa'), 'Dirección de la sucursal'), 'CALLE FALSA 123')
    assert.ok(sec(f, 'empresa').notas.length === 1)
    assert.equal(sec(f, 'servicio').grupos[2].chips[0].texto, 'Despido')
    assert.equal(f.empresa, 'EMPRESA PRUEBA SA')
  })

  it('inspección con denuncia anónima: sin datos de denunciante', () => {
    const f = mapGestionConsultaCc('IA', {
      ...base,
      tipoServicio: 'SOLICITUD DE INSPECCION',
      datosEmpresa: { nombre: 'Empresa Prueba SA' },
      datosExtra: { denunciaAnonima: true, seccionServicio: { tipo: 'SOLICITUD DE INSPECCION', denunciaAnonima: true, motivos: ['Denuncia anónima'] } },
    })
    const d = sec(f, 'denunciante')
    assert.equal(d.campos.length, 0)
    assert.match(d.notas[0], /anónima/)
  })

  it('conmutador transferencia: tipo de llamada una vez, extensión y sin cajas de comentario', () => {
    const f = mapGestionConsultaCc('C', {
      ...base,
      tipoServicio: 'CONMUTADOR',
      comentarioUsuario: 'Conmutador · TRANSFERENCIA INTERNA',
      respuestaColaborador: 'Conmutador · TRANSFERENCIA INTERNA',
      datosEmpresa: { nombre: 'No debe verse' },
      datosExtra: { anonimo: true, seccionServicio: { tipo: 'CONMUTADOR', tipoLlamada: 'TRANSFERENCIA INTERNA', extensionDestino: '0000' } },
    })
    assert.deepEqual(f.detalle.textos, [])
    assert.equal(f.detalle.resumenAutomatico, true)
    const c = sec(f, 'conmutador')
    assert.equal(campo(c, 'Tipo de llamada'), 'TRANSFERENCIA INTERNA')
    assert.equal(campo(c, 'Extensión destino'), '0000')
    assert.equal(sec(f, 'empresa'), undefined)
    assert.equal(sec(f, 'servicio'), undefined)
    assert.equal(f.nombreUsuario, 'ANÓNIMO')
  })

  it('conmutador sin tipoLlamada guardado: lo deduce del resumen; solo OTRO muestra comentarios reales', () => {
    const viejo = mapGestionConsultaCc('C2', { ...base, tipoServicio: 'CONMUTADOR', comentarioUsuario: 'Conmutador · INFORMACION GENERAL', respuestaColaborador: 'Conmutador · INFORMACION GENERAL' })
    assert.equal(campo(sec(viejo, 'conmutador'), 'Tipo de llamada'), 'INFORMACION GENERAL')
    const otro = mapGestionConsultaCc('C3', {
      ...base,
      tipoServicio: 'CONMUTADOR',
      comentarioUsuario: 'Consulta real',
      respuestaColaborador: 'Respuesta real',
      datosExtra: { seccionServicio: { tipo: 'CONMUTADOR', tipoLlamada: 'OTRO' } },
    })
    assert.deepEqual(otro.detalle.textos.map((t) => t.clave), ['usuario', 'colaborador'])
    assert.equal(otro.detalle.resumenAutomatico, false)
  })

  it('quejas: sede, dirección, área y funcionario; sin empresa', () => {
    const f = mapGestionConsultaCc('Q', {
      ...base,
      tipoServicio: 'BUZON DE QUEJAS',
      datosEmpresa: { quejaOficina: 'SEDE PRUEBA', quejaArea: 'AREA PRUEBA' },
      datosExtra: { seccionServicio: { tipo: 'BUZON DE QUEJAS', quejas: { sede: 'SEDE PRUEBA', funcionario: 'FUNCIONARIO PRUEBA' } } },
    })
    const q = sec(f, 'quejas')
    assert.equal(campo(q, 'Sede / oficina denunciada'), 'SEDE PRUEBA')
    assert.equal(campo(q, 'Área'), 'AREA PRUEBA')
    assert.equal(campo(q, 'Funcionario'), 'FUNCIONARIO PRUEBA')
    assert.equal(campo(q, 'Dirección denunciada'), undefined)
    assert.equal(sec(f, 'empresa'), undefined)
  })

  it('centro de recreación y alcaldía muestran solo sus campos con dato', () => {
    const cr = mapGestionConsultaCc('R', { ...base, tipoServicio: 'CENTROS DE RECREACION', datosExtra: { seccionServicio: { tipo: 'CENTROS DE RECREACION', centroRecreacion: 'CENTRO PRUEBA', solicitaInfo: true } } })
    assert.equal(campo(sec(cr, 'centro'), 'Centro'), 'CENTRO PRUEBA')
    assert.equal(campo(sec(cr, 'centro'), 'Solicita información por correo'), 'Sí')
    const al = mapGestionConsultaCc('L', { ...base, tipoServicio: 'ALCALDIA MUNICIPAL', datosExtra: { seccionServicio: { tipo: 'ALCALDIA MUNICIPAL', alcaldia: 'MUNICIPIO PRUEBA', puesto: 'AUXILIAR', anios: '3', solicitaInfo: false } } })
    const a = sec(al, 'alcaldia')
    assert.deepEqual(a.campos.map(([k]) => k), ['Alcaldía (municipio)', 'Puesto', 'Años'])
  })

  it('seguimiento y mensaje de correo: solo con datos; sin campos vacíos', () => {
    const f = mapGestionConsultaCc('S', {
      ...base,
      canal: 'CORREOS',
      tipoServicio: 'ASESORIA',
      estado: 'EN_PROCESO',
      prioridad: 'NORMAL',
      correosTraslado: ['agente32@mtps.gob.sv', 'agente33@mtps.gob.sv'],
      comentarioUsuario: 'a',
      respuestaColaborador: 'b',
      datosExtra: { cuerpoCorreoRemitente: 'Hola\nTexto', seccionServicio: { tipo: 'ASESORIA', motivos: ['M'] } },
    })
    const s = sec(f, 'seguimiento')
    assert.equal(campo(s, 'Estado'), 'En proceso (trasladada)')
    assert.equal(campo(s, 'Trasladada a'), 'agente32@mtps.gob.sv, agente33@mtps.gob.sv')
    assert.equal(campo(s, 'Prioridad'), undefined)
    assert.deepEqual(f.detalle.textos.map((t) => t.clave), ['mensaje', 'usuario', 'colaborador'])
    for (const x of f.detalle.secciones) for (const [, v] of x.campos) assert.notEqual(v.trim(), '')
  })

  it('documento antiguo sin sección: solo muestra el resumen de servicios y no revienta', () => {
    const f = mapGestionConsultaCc('V', { origen: 'CALLCENTER', tipoServicio: 'ASESORIA', servicios: 'Despido · Motivos: Uno', registradoEn: '2026-12-01T15:30:00Z' })
    assert.equal(campo(sec(f, 'servicio'), 'Servicios'), 'Despido · Motivos: Uno')
    assert.deepEqual(f.detalle.textos, [])
  })
})

describe('@colaborador', () => {
  it('@nombre → agenteEmail «nombre» seguido del dominio institucional (1 consulta); con dominio se usa tal cual', () => {
    const p = planConsultaGestionesCc('@Agente31')
    assert.ok(p.ok)
    assert.equal(p.tipo, 'colaborador')
    assert.deepEqual(p.consultas, [{ campo: 'agenteEmail', valor: 'agente31@mtps.gob.sv' }])
    assert.deepEqual(planConsultaGestionesCc('@ Agente31@MTPS.gob.sv '.trim()).consultas, [{ campo: 'agenteEmail', valor: 'agente31@mtps.gob.sv' }])
    assert.equal(correoColaboradorConsultaCc('@@'), null)
  })

  it('@documento / @ticket siguen buscando documento o ticket', () => {
    assert.deepEqual(planConsultaGestionesCc('@000000000').consultas, [{ campo: 'keyAtus', valor: 'DUI-000000000' }])
    assert.deepEqual(planConsultaGestionesCc('@RES-AB1234').consultas, [{ campo: 'keyAtus', valor: 'RES-AB1234' }])
    assert.deepEqual(planConsultaGestionesCc('@CC_Prueba12345678').consultas, [{ campo: 'casoId', valor: 'CC_Prueba12345678' }])
    assert.equal(planConsultaGestionesCc('@').ok, false)
  })
})

describe('tiempo de captura (MS-23)', () => {
  it('duracionCapturaSeg → mm:ss; ausente o inválido → vacío', () => {
    assert.equal(formatoDuracionCapturaCc(75), '01:15')
    assert.equal(formatoDuracionCapturaCc(0), '00:00')
    assert.equal(formatoDuracionCapturaCc(3725), '62:05')
    assert.equal(formatoDuracionCapturaCc('90'), '01:30')
    for (const v of [undefined, null, '', -5, 'abc', {}]) assert.equal(formatoDuracionCapturaCc(v), '')
    const con = mapGestionConsultaCc('T', { origen: 'CALLCENTER', tipoServicio: 'ASESORIA', duracionCapturaSeg: 125 })
    const sin = mapGestionConsultaCc('T2', { origen: 'CALLCENTER', tipoServicio: 'ASESORIA' })
    assert.equal(con.tiempoCaptura, '02:05')
    assert.equal(sin.tiempoCaptura, '')
  })
})
