import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import {
  armarPatronoNoRegistrado,
  esDuiPatronoValido,
  esNitPatronoValido,
  normalizarIdPatrono,
  validarEmpresaInspeccionCc,
  validarIdPatronoCc,
} from '../src/modules/callcenter/lib/validacionEmpresaInspeccionCc.ts'

const DUI_FICTICIO = '00000000-0'
const NIT_FICTICIO = '0000-000000-000-0'

function empresaBase(extra = {}) {
  return {
    personeria: 'JURIDICA',
    nombre: 'TALLER DEMO SIAC',
    direccion: 'CALLE PRINCIPAL 1',
    tipoLugarDenuncia: 'CASA MATRIZ',
    distritoDenuncia: 'SAN SALVADOR',
    patrono: 'TALLER_DEMO',
    empresaCod: 'TALLER_DEMO',
    ...extra,
  }
}

const denuncianteOk = {
  nombre: 'ANA DEMO',
  dui: DUI_FICTICIO,
  celular: '70000000',
  distritoResidencia: 'SAN SALVADOR',
}

describe('validacionEmpresaInspeccionCc', () => {
  it('acepta el DUI y NIT ficticios y rechaza formatos incompletos', () => {
    assert.equal(esDuiPatronoValido(DUI_FICTICIO), true)
    assert.equal(esDuiPatronoValido('000000000'), true)
    assert.equal(esDuiPatronoValido('0000000-0'), false)
    assert.equal(esNitPatronoValido(NIT_FICTICIO), true)
    assert.equal(esNitPatronoValido('00000000000000'), true)
    assert.equal(esNitPatronoValido('0000-000000'), false)
    assert.equal(normalizarIdPatrono('000000000', 'NATURAL'), DUI_FICTICIO)
    assert.equal(normalizarIdPatrono('00000000000000', 'JURIDICA'), NIT_FICTICIO)
  })

  it('el identificador vacío no falla si no es requerido', () => {
    assert.equal(validarIdPatronoCc('JURIDICA', '', { requerido: false, validarFormato: true }), null)
    assert.equal(validarIdPatronoCc('NATURAL', '', { requerido: false, validarFormato: true }), null)
  })

  it('si se llena, valida el formato solo en patrono no registrado', () => {
    assert.match(
      validarIdPatronoCc('NATURAL', '0000000', { validarFormato: true }),
      /DUI del patrono no tiene un formato válido/
    )
    assert.match(
      validarIdPatronoCc('JURIDICA', '123', { validarFormato: true }),
      /NIT del patrono no tiene un formato válido/
    )
    assert.equal(
      validarIdPatronoCc('NATURAL', DUI_FICTICIO, { validarFormato: true }),
      null
    )
    assert.equal(
      validarIdPatronoCc('JURIDICA', NIT_FICTICIO, { validarFormato: true }),
      null
    )
    // Código de catálogo: no se valida el formato.
    assert.equal(
      validarIdPatronoCc('JURIDICA', 'BANCO_AGRICOLA', { requerido: true, validarFormato: false }),
      null
    )
  })

  it('arma el alta manual: texto-nombre o texto-identificador', () => {
    const porNombre = armarPatronoNoRegistrado({
      texto: 'Taller El Roble',
      personeria: 'JURIDICA',
    })
    assert.equal(porNombre.nombre, 'TALLER EL ROBLE')
    assert.equal(porNombre.patrono, '')
    assert.equal(porNombre.patronoNoRegistrado, true)
    assert.match(porNombre.patronoRowId, /^\d{18}$/)

    const porDui = armarPatronoNoRegistrado({
      texto: DUI_FICTICIO,
      personeria: 'NATURAL',
    })
    assert.equal(porDui.patrono, DUI_FICTICIO)
    assert.equal(porDui.nombre, '')
    assert.equal(porDui.patronoNoRegistrado, true)
  })

  it('el NIT/DUI nunca es obligatorio: catálogo, texto libre o dueño sin identificador', () => {
    const o = { denunciaAnonima: true }
    // Catálogo sin identificador.
    assert.equal(validarEmpresaInspeccionCc(empresaBase({ patrono: '', empresaCod: '' }), o), null)
    // Texto libre (razón social) sin identificador.
    assert.equal(
      validarEmpresaInspeccionCc(
        empresaBase({ patrono: '', empresaCod: '', patronoNoRegistrado: true }),
        o
      ),
      null
    )
    // Solo el nombre del dueño.
    assert.equal(
      validarEmpresaInspeccionCc(
        empresaBase({
          nombre: '',
          nombreDueno: 'JUAN DEMO',
          patrono: '',
          empresaCod: '',
          patronoNoRegistrado: true,
        }),
        o
      ),
      null
    )
    // Natural y jurídica, con o sin identificador.
    assert.equal(
      validarEmpresaInspeccionCc(empresaBase({ personeria: 'NATURAL', patrono: '' }), o),
      null
    )
  })

  it('exige patrono (razón social o dueño) y el resto del mínimo', () => {
    assert.match(
      validarEmpresaInspeccionCc(
        empresaBase({ nombre: '', nombreDueno: '  ', patrono: '', patronoNoRegistrado: true }),
        { denunciaAnonima: true }
      ),
      /indique el patrono \(razón social o nombre del dueño\)/
    )
    assert.equal(
      validarEmpresaInspeccionCc(
        empresaBase({ direccion: '', patronoNoRegistrado: true, patrono: '' }),
        { denunciaAnonima: true }
      ),
      'Inspección: la dirección de la empresa (casa matriz) es obligatoria'
    )
    assert.equal(
      validarEmpresaInspeccionCc(empresaBase({ personeria: '' }), { denunciaAnonima: true }),
      'Inspección: seleccione personería (NATURAL / JURÍDICA)'
    )
  })

  it('un DUI/NIT escrito a medias o con otro formato no bloquea la solicitud', () => {
    for (const patrono of ['123', DUI_FICTICIO, NIT_FICTICIO, 'S/N']) {
      for (const personeria of ['NATURAL', 'JURIDICA']) {
        assert.equal(
          validarEmpresaInspeccionCc(
            empresaBase({ personeria, patrono, patronoNoRegistrado: true }),
            { denunciaAnonima: true }
          ),
          null
        )
      }
    }
  })

  it('el patrono no registrado recibe ROWID único y se conserva al editar', () => {
    const a = armarPatronoNoRegistrado({ texto: 'Taller El Roble' })
    const b = armarPatronoNoRegistrado({ texto: 'Taller El Roble' })
    assert.match(a.patronoRowId, /^\d{18}$/)
    assert.notEqual(a.patronoRowId, b.patronoRowId)
    const c = armarPatronoNoRegistrado({ texto: 'Taller El Roble S', patronoRowId: a.patronoRowId })
    assert.equal(c.patronoRowId, a.patronoRowId)
  })

  it('en denuncia no anónima sigue exigiendo los datos del denunciante', () => {
    assert.equal(
      validarEmpresaInspeccionCc(empresaBase({ patronoNoRegistrado: true, patrono: '' }), {
        denunciaAnonima: false,
        datosUsuario: denuncianteOk,
      }),
      null
    )
    assert.match(
      validarEmpresaInspeccionCc(empresaBase(), {
        denunciaAnonima: false,
        datosUsuario: { ...denuncianteOk, dui: '' },
      }),
      /DUI\/documento del denunciante obligatorio/
    )
  })
})
