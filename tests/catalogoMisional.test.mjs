import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, it } from 'node:test'

import {
  buscarUnidadHija,
  coincideNombreServicio,
  cortarKb,
  descripcionServicioCatalogo,
  keywordsDesdeNombre,
  nombresEquivalentes,
  ordenUnidades,
  puedeActualizarFichaCatalogo,
  puedeRellenarFicha,
  primerCorreo,
  requisitosDesdeTextos,
  resolverDireccionCatalogo,
} from '../src/modules/conocimiento/lib/catalogoMisional.ts'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const seed = JSON.parse(
  readFileSync(
    join(root, 'src/modules/conocimiento/data/catalogoMisionalJulio2025.json'),
    'utf8'
  )
)

describe('catalogoMisional', () => {
  it('el JSON no trae la tabla resumen duplicada de DGE ni URLs OAuth', () => {
    assert.equal(seed.servicios.length, 78)
    assert.equal(seed.servicios.filter((s) => s.dir === 'DGE').length, 16)
    assert.equal(seed.servicios.filter((s) => s.interno).length, 1)
    assert.ok(
      seed.servicios.every((s) => !String(s.url || '').includes('openid-connect'))
    )
    assert.ok(
      !seed.servicios.some((s) => /inscripcion de demandantes/i.test(s.nombre))
    )
    assert.ok(seed.servicios.some((s) => s.dir === 'RNCAM' && s.tramiteCod === 'RNCAM'))
    assert.equal(seed.servicios.filter((s) => s.dir === 'RNCAM').length, 3)
  })

  it('el servicio es informativo y el detalle queda en la ficha', () => {
    assert.ok(seed.servicios.every((s) => s.nombre.length <= 80))
    assert.ok(seed.servicios.every((s) => s.descripcionCorta && s.descripcionCorta.length <= 220))
    const texto = JSON.stringify(
      seed.servicios.map(({ aliasNombres: _a, ...rest }) => rest)
    )
    assert.ok(!/Acesoría|Renunica|Documetos|peritición|Incuyendio/i.test(texto))
    const asesoria = seed.servicios.find((s) => s.dir === 'DGIT' && s.num === 23)
    assert.equal(asesoria.nombre, 'Asesoría laboral')
    const reexp = seed.servicios.find((s) => s.dir === 'DGIT' && s.num === 2)
    assert.ok(reexp.descripcionCorta.length < reexp.descripcion.length)
    assert.equal(
      descripcionServicioCatalogo(reexp),
      reexp.descripcionCorta
    )
    const agro = seed.servicios.find((s) => s.dir === 'DGIT' && s.num === 5)
    assert.match(agro.procesoTexto, /inspección especial/i)
    assert.ok(
      coincideNombreServicio('Acesoría Laboral', [asesoria.nombre, ...(asesoria.aliasNombres || [])])
    )
  })

  it('nombresEquivalentes ignora acentos y mayúsculas', () => {
    assert.equal(
      nombresEquivalentes(
        'Unidad de Liquidación Laboral',
        'unidad de liquidacion laboral'
      ),
      true
    )
  })

  it('puedeRellenarFicha solo en alta o borrador vacío', () => {
    assert.equal(puedeRellenarFicha(undefined), true)
    assert.equal(
      puedeRellenarFicha({
        estado: 'VIGENTE',
        requisitos: [],
        legal: [],
        descripcionCiudadano: '',
      }),
      false
    )
    assert.equal(
      puedeRellenarFicha({
        estado: 'BORRADOR',
        requisitos: [{ texto: 'DUI' }],
        legal: [],
        descripcionCiudadano: '',
      }),
      false
    )
    assert.equal(
      puedeRellenarFicha({
        estado: 'BORRADOR',
        requisitos: [],
        legal: [],
        descripcionCiudadano: '',
      }),
      true
    )
    assert.equal(
      puedeActualizarFichaCatalogo({
        estado: 'BORRADOR',
        requisitos: [{ texto: 'DUI' }],
        legal: [],
        descripcionCiudadano: 'x'.repeat(50),
        notasInternas: 'Fuente: catálogo misional MTPS julio 2025. Pendiente validación DG.',
      }),
      true
    )
    assert.equal(
      puedeActualizarFichaCatalogo({
        estado: 'VIGENTE',
        requisitos: [],
        legal: [],
        descripcionCiudadano: '',
        notasInternas: 'Fuente: catálogo misional MTPS julio 2025. Pendiente validación DG.',
      }),
      false
    )
  })

  it('requisitos y correo se normalizan', () => {
    assert.equal(requisitosDesdeTextos(['  DUI  ', '', 'Poder']).length, 2)
    assert.equal(primerCorreo('x / ana.merino@mtps.gob.sv'), 'ana.merino@mtps.gob.sv')
    assert.ok(keywordsDesdeNombre('Solicitud de Inspección Especial').includes('INSPECCION'))
  })

  it('corta nombres de ficha a 180 (límite Firestore)', () => {
    const largo = 'x'.repeat(191)
    assert.equal(cortarKb(largo, 180).length, 180)
    assert.ok(cortarKb(largo, 180).endsWith('…'))
  })

  it('ordenUnidades deja padres antes que hijas', () => {
    const ord = ordenUnidades([
      { key: 'b', dir: 'DGPS', tipo: 'OFICINA', nombre: 'Hija', parentKey: 'a' },
      { key: 'a', dir: 'DGPS', tipo: 'DEPARTAMENTO', nombre: 'Padre', parentKey: '' },
    ])
    assert.equal(ord[0].key, 'a')
    assert.equal(ord[1].key, 'b')
  })

  it('resolverDireccionCatalogo usa LIST_DIREC.unidadId', () => {
    const dir = resolverDireccionCatalogo(
      [
        {
          unidadId: 'DIR-DGIT',
          tipo: 'DIRECCION',
          parentId: null,
          nombre: 'Dirección General de Inspección de Trabajo',
          activo: true,
        },
      ],
      [
        {
          codCategoria: 'LIST_DIREC',
          categoria: 'DIRECCION',
          codLista: 'DGIT',
          lista: 'DGIT',
          unidadId: 'DIR-DGIT',
          orden: 1,
          activo: true,
        },
      ],
      'DGIT',
      'Dirección General de Inspección de Trabajo'
    )
    assert.equal(dir?.unidadId, 'DIR-DGIT')
    const hija = buscarUnidadHija(
      [
        {
          unidadId: 'DEP-DSHO',
          tipo: 'DEPARTAMENTO',
          parentId: 'DIR-DGPS',
          nombre: 'Departamento de Seguridad e Higiene Ocupacional',
          activo: true,
        },
      ],
      'DIR-DGPS',
      'Departamento de Seguridad e Higiene Ocupacional'
    )
    assert.equal(hija?.unidadId, 'DEP-DSHO')
  })
})
