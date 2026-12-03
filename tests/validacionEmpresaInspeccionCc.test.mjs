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

    const porDui = armarPatronoNoRegistrado({
      texto: DUI_FICTICIO,
      personeria: 'NATURAL',
    })
    assert.equal(porDui.patrono, DUI_FICTICIO)
    assert.equal(porDui.nombre, '')
    assert.equal(porDui.patronoNoRegistrado, true)
  })

  it('bloquea un patrono de catálogo sin identificador, pero permite el no registrado', () => {
    assert.equal(
      validarEmpresaInspeccionCc(empresaBase(), {
        denunciaAnonima: true,
      }),
      null
    )
    assert.equal(
      validarEmpresaInspeccionCc(empresaBase({ patrono: '', empresaCod: '' }), {
        denunciaAnonima: true,
      }),
      'Inspección: indique el NIT del patrono'
    )
    assert.equal(
      validarEmpresaInspeccionCc(
        empresaBase({
          patrono: '',
          empresaCod: '',
          patronoNoRegistrado: true,
        }),
        { denunciaAnonima: true }
      ),
      null
    )
  })

  it('exige nombre y el resto del mínimo legal aunque el patrono no esté registrado', () => {
    assert.equal(
      validarEmpresaInspeccionCc(
        empresaBase({ nombre: '', patrono: '', patronoNoRegistrado: true }),
        { denunciaAnonima: true }
      ),
      'Inspección: el nombre del patrono / razón social es obligatorio'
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

  it('si el no registrado trae DUI o NIT, exige formato válido', () => {
    assert.match(
      validarEmpresaInspeccionCc(
        empresaBase({
          personeria: 'NATURAL',
          patrono: '123',
          patronoNoRegistrado: true,
        }),
        { denunciaAnonima: true }
      ),
      /DUI del patrono no tiene un formato válido/
    )
    assert.equal(
      validarEmpresaInspeccionCc(
        empresaBase({
          personeria: 'NATURAL',
          patrono: DUI_FICTICIO,
          patronoNoRegistrado: true,
        }),
        { denunciaAnonima: true }
      ),
      null
    )
    assert.equal(
      validarEmpresaInspeccionCc(
        empresaBase({
          patrono: NIT_FICTICIO,
          patronoNoRegistrado: true,
        }),
        { denunciaAnonima: true }
      ),
      null
    )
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
