import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import { kbCatalogoDesdePublicados } from '../src/modules/mantenimiento/lib/matrizCc130.ts'
import {
  buildMatrizCc130,
  camposCcDeCategoria,
  marcaVisibleCc,
  tramitesParaguasEnListas,
} from '../src/modules/mantenimiento/lib/matrizCc130.ts'
import { SEED_LISTAS_MOTIVOS_CC } from '../src/modules/mantenimiento/lib/seedListasMotivosCc.ts'
import { SEED_LISTAS_TRAM_CC } from '../src/modules/mantenimiento/lib/seedListasTramCc.ts'

describe('matrizCc130', () => {
  it('camposCcDeCategoria mapea LIST_TRAM y LIST_MOTIV', () => {
    assert.deepEqual(camposCcDeCategoria('LIST_TRAM'), ['tramites_asesoria'])
    assert.deepEqual(camposCcDeCategoria('LIST_MOTIV'), ['motivos_consulta'])
  })

  it('marcaVisibleCc usa X cuando visible', () => {
    assert.equal(marcaVisibleCc(true), '✕')
    assert.equal(marcaVisibleCc(false), '·')
  })

  it('tramitesParaguasEnListas detecta paraguas del seed', () => {
    const listas = [...SEED_LISTAS_TRAM_CC, ...SEED_LISTAS_MOTIVOS_CC]
    const paraguas = tramitesParaguasEnListas(listas).map((p) => p.codLista)
    assert.ok(paraguas.includes('REN_VOL'))
    assert.ok(paraguas.includes('SOL_INSPE'))
    assert.ok(paraguas.includes('ORG_SOCIALES'))
    assert.ok(paraguas.includes('RNCAM'))
  })

  it('buildMatrizCc130 incluye paraguas con marca en campo Trámite', () => {
    const listas = [...SEED_LISTAS_TRAM_CC, ...SEED_LISTAS_MOTIVOS_CC]
    const filas = buildMatrizCc130(listas, kbCatalogoDesdePublicados([]), {})
    const sol = filas.find((f) => f.codLista === 'SOL_INSPE' && f.codCategoria === 'LIST_TRAM')
    assert.ok(sol)
    assert.equal(sol.esParaguas, true)
    assert.equal(sol.visibleCampoTramite, true)
    assert.equal(sol.visibleCampoMotivo, false)
  })

  it('buildMatrizCc130 incluye listas y KB con padre SOL_INSPE', () => {
    const listas = [...SEED_LISTAS_TRAM_CC, ...SEED_LISTAS_MOTIVOS_CC]
    const kb = kbCatalogoDesdePublicados([
      {
        servicioId: 'S-DENUNCIA',
        nombre: 'Denuncia anónima',
        direccionId: 'DGIT',
        direccionNombre: 'DGIT',
        resumen: '',
        version: 1,
        publicadoAt: '',
      },
    ])
    const filas = buildMatrizCc130(listas, kb, {
      tramitePadre: 'SOL_INSPE',
    })
    assert.ok(filas.some((f) => f.codCategoria === 'LIST_TRAM' && f.codLista === 'SOL_INSPE'))
    assert.ok(filas.some((f) => f.codCategoria === 'LIST_MOTIV' && /denuncia an/i.test(f.nombre)))
    const kbRow = filas.find((f) => f.origen === 'kb')
    assert.ok(kbRow)
    assert.equal(kbRow?.padreCod, 'SOL_INSPE')
    assert.equal(kbRow?.visibleCampoMotivo, true)
    assert.equal(kbRow?.visibleCampoTramite, false)
    assert.equal(kbRow?.kbPublicadoCc, true)
  })

  it('ficha operativa aparece en matriz aunque aún no esté en kbPublicado', () => {
    const listas = [...SEED_LISTAS_TRAM_CC, ...SEED_LISTAS_MOTIVOS_CC]
    const kb = kbCatalogoDesdePublicados([])
    kb.fichas.push({
      servicioId: 'S-TEST',
      codigo: '',
      nombre: 'Trámite de prueba operativo',
      nombreCorto: '',
      descripcion: '',
      descripcionCiudadano: '',
      direccionId: 'DGT',
      unidadResponsableId: '',
      sedeCasaId: 'SS-CENTRAL',
      enlaceCentralNombre: '',
      enlaceCentralTelefono: '',
      enlaceCentralCelular: '',
      enlaceCentralCorreo: '',
      enlaceCentralExtension: '',
      publicoObjetivo: '',
      canales: ['TELEFONO'],
      tipoContactoCc: '',
      taxonomiaInspeccion: '',
      estado: 'BORRADOR',
      visibilidadDefault: 'INTERNO',
      servicioSttId: 'S-TEST',
      tramiteCod: 'CFL',
      calculadoraKey: '',
      keywords: [],
      version: 1,
      pendienteValidacion: true,
      notasInternas: '',
      createdAt: '',
      createdBy: '',
      updatedAt: '',
      updatedBy: '',
      requisitos: [],
      legal: [{ legalId: 'l1', instrumento: 'Código de Trabajo', articulo: '1', disposicion: '', corpusFuente: '', relacionServicio: '', driveFileId: '', visibilidad: 'PUBLICO' }],
      tiempoRespuesta: '',
      plazoLegal: '',
      documentos: [],
      procesoTexto: '',
      sistemas: [],
      faq: [],
      escalamiento: [],
    })
    const filas = buildMatrizCc130(listas, kb, { origen: 'kb' })
    const row = filas.find((f) => f.codLista === 'S-TEST')
    assert.ok(row)
    assert.equal(row.kbEstado, 'VIGENTE')
    assert.equal(row.visibleCampoTramite, true)
    assert.match(row.notaTramite || '', /kbPublicado pendiente/i)
  })

  it('soloParaguas filtra paraguas y motivos hijos', () => {
    const listas = [...SEED_LISTAS_TRAM_CC, ...SEED_LISTAS_MOTIVOS_CC]
    const filas = buildMatrizCc130(listas, kbCatalogoDesdePublicados([]), { soloParaguas: true })
    assert.ok(filas.every((f) => f.esParaguas || f.padreCod))
    assert.ok(filas.some((f) => f.esParaguas))
  })

  it('REN_VOL hijos no duplican LIST_MOTIV + KB mismo nombre', async () => {
    const { default: seed } = await import(
      '../src/modules/conocimiento/data/catalogoMisionalJulio2025.json',
      { with: { type: 'json' } }
    )
    const listas = [...SEED_LISTAS_TRAM_CC, ...SEED_LISTAS_MOTIVOS_CC]
    const fichas = seed.servicios.map((s) => ({
      servicioId: s.key || `SRV-${s.num}`,
      codigo: '',
      nombre: s.nombre,
      nombreCorto: s.nombre,
      descripcion: '',
      descripcionCiudadano: '',
      direccionId: s.dir || '',
      unidadResponsableId: '',
      sedeCasaId: 'SS-CENTRAL',
      enlaceCentralNombre: '',
      enlaceCentralTelefono: '',
      enlaceCentralCelular: '',
      enlaceCentralCorreo: '',
      enlaceCentralExtension: '',
      publicoObjetivo: '',
      canales: ['TELEFONO'],
      tipoContactoCc: '',
      taxonomiaInspeccion: '',
      estado: 'VIGENTE',
      visibilidadDefault: 'INTERNO',
      servicioSttId: s.key || `SRV-${s.num}`,
      tramiteCod: String(s.tramiteCod || ''),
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
      legal: [],
      tiempoRespuesta: '',
      plazoLegal: '',
      documentos: [],
      procesoTexto: '',
      sistemas: [],
      faq: [],
      escalamiento: [],
    }))
    const kb = { fichas, publicadosCc: new Set(fichas.map((f) => f.servicioId)) }
    const filas = buildMatrizCc130(listas, kb, {})
    const ren = filas.find((f) => f.codLista === 'REN_VOL' && f.codCategoria === 'LIST_TRAM')
    assert.ok(ren)
    const listMotiv = listas.filter(
      (l) => l.codCategoria === 'LIST_MOTIV' && String(l.valorExtra || '').includes('REN_VOL')
    ).length
    assert.equal(ren.hijosCount, listMotiv, `hijos REN_VOL=${ren.hijosCount} listMotiv=${listMotiv}`)
  })

  it('ORG_SOCIALES hijos = LIST_MOTIV sin duplicar KB', async () => {
    const { default: seed } = await import(
      '../src/modules/conocimiento/data/catalogoMisionalJulio2025.json',
      { with: { type: 'json' } }
    )
    const listas = [...SEED_LISTAS_TRAM_CC, ...SEED_LISTAS_MOTIVOS_CC]
    const fichas = seed.servicios.map((s) => ({
      servicioId: s.key || `SRV-${s.num}`,
      codigo: '',
      nombre: s.nombre,
      nombreCorto: s.nombre,
      descripcion: '',
      descripcionCiudadano: '',
      direccionId: s.dir || '',
      unidadResponsableId: '',
      sedeCasaId: 'SS-CENTRAL',
      enlaceCentralNombre: '',
      enlaceCentralTelefono: '',
      enlaceCentralCelular: '',
      enlaceCentralCorreo: '',
      enlaceCentralExtension: '',
      publicoObjetivo: '',
      canales: ['TELEFONO'],
      tipoContactoCc: '',
      taxonomiaInspeccion: '',
      estado: 'VIGENTE',
      visibilidadDefault: 'INTERNO',
      servicioSttId: s.key || `SRV-${s.num}`,
      tramiteCod: String(s.tramiteCod || ''),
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
      legal: [],
      tiempoRespuesta: '',
      plazoLegal: '',
      documentos: [],
      procesoTexto: '',
      sistemas: [],
      faq: [],
      escalamiento: [],
    }))
    const kb = { fichas, publicadosCc: new Set(fichas.map((f) => f.servicioId)) }
    const filas = buildMatrizCc130(listas, kb, {})
    const org = filas.find((f) => f.codLista === 'ORG_SOCIALES' && f.codCategoria === 'LIST_TRAM')
    assert.ok(org)
    assert.ok(org.hijosCount === 7, `hijos ORG_SOCIALES=${org.hijosCount}`)
  })
})
