import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import {
  esNombreCubiertoPorTramParaguas,
  metaOperativoTram,
  motivosDeTramite,
  parseOperativoDescripcion,
  resolverPadreKbFicha,
  fichaYaVinculadaComoMotivo,
  serializeOperativoDescripcion,
  tramiteEsParaguasMotivos,
  patronesKbParaguasInflados,
} from '../src/modules/callcenter/lib/catalogoOperativo130.ts'
import { SEED_LISTAS_TRAM_CC } from '../src/modules/mantenimiento/lib/seedListasTramCc.ts'
import { SEED_LISTAS_MOTIVOS_CC } from '../src/modules/mantenimiento/lib/seedListasMotivosCc.ts'
import { tramiteEsAmplioMotivo } from '../src/modules/callcenter/lib/motivosCc.ts'

describe('catalogoOperativo130', () => {
  it('parse y serialize #OP130#', () => {
    const raw = serializeOperativoDescripcion(
      { paraguasMotivos: true, cubreKb: true, patronesKb: ['rncam'] },
      'Nota interna'
    )
    assert.ok(raw.startsWith('#OP130#'))
    const { meta, notaHumana } = parseOperativoDescripcion(raw)
    assert.equal(meta.paraguasMotivos, true)
    assert.equal(meta.cubreKb, true)
    assert.deepEqual(meta.patronesKb, ['rncam'])
    assert.equal(notaHumana, 'Nota interna')
  })

  it('semilla REN_VOL es trámite paraguas', () => {
    const ren = SEED_LISTAS_TRAM_CC.find((t) => t.codLista === 'REN_VOL')
    assert.ok(ren)
    assert.equal(tramiteEsParaguasMotivos(SEED_LISTAS_TRAM_CC, 'REN_VOL'), true)
    assert.equal(tramiteEsAmplioMotivo('REN_VOL', 'Renuncia Voluntaria', SEED_LISTAS_TRAM_CC), false)
  })

  it('motivosDeTramite agrupa por valorExtra', () => {
    const listas = [...SEED_LISTAS_TRAM_CC, ...SEED_LISTAS_MOTIVOS_CC]
    const renMot = motivosDeTramite(listas, 'REN_VOL')
    assert.ok(renMot.length >= 10)
    assert.ok(renMot.every((m) => String(m.valorExtra || '').includes('REN_VOL')))
  })

  it('esNombreCubiertoPorTramParaguas respeta patrones semilla', () => {
    assert.equal(
      esNombreCubiertoPorTramParaguas('Asesoría RNCAM municipal', SEED_LISTAS_TRAM_CC),
      true
    )
    assert.equal(
      esNombreCubiertoPorTramParaguas('Contratos laborales', SEED_LISTAS_TRAM_CC),
      false
    )
  })

  it('metaOperativoTram fusiona legacy sin #OP130#', () => {
    const row = {
      codCategoria: 'LIST_TRAM',
      categoria: 'T',
      codLista: 'TEST_PAR',
      lista: 'Test',
      orden: 1,
      activo: true,
    }
    assert.equal(metaOperativoTram(row).paraguasMotivos, undefined)
  })

  it('resolverPadreKbFicha: renuncia explícita va a REN_VOL', () => {
    const listas = [...SEED_LISTAS_TRAM_CC, ...SEED_LISTAS_MOTIVOS_CC]
    const ficha = {
      servicioId: 'SRV-REN',
      nombre: 'Cálculo de prestación por renuncia voluntaria (D.L. 592)',
      tramiteCod: '',
      estado: 'VIGENTE',
      operativo130: { esMotivoConsulta: true, tramitePadreCod: 'REN_VOL' },
    }
    assert.equal(resolverPadreKbFicha(listas, ficha), 'REN_VOL')
  })

  it('resolverPadreKbFicha: nombre sin LIST_MOTIV no asigna padre por regex', () => {
    const listas = [...SEED_LISTAS_TRAM_CC, ...SEED_LISTAS_MOTIVOS_CC]
    const ficha = {
      servicioId: '',
      nombre: 'Trámite genérico sin fila LIST_MOTIV ni vínculo',
      tramiteCod: '',
      estado: 'VIGENTE',
    }
    assert.equal(resolverPadreKbFicha(listas, ficha), undefined)
  })

  it('resolverPadreKbFicha: regex inflado no asigna padre ORG_SOCIALES', () => {
    const org = SEED_LISTAS_TRAM_CC.find((t) => t.codLista === 'ORG_SOCIALES')
    assert.ok(org)
    const bloated = {
      ...org,
      descripcion: `#OP130#${JSON.stringify({
        paraguasMotivos: true,
        cubreKb: true,
        patronesKb: [
          'Asesoría laboral|Acreditación de|estatutos|libros sindicales|Cálculo de|Inscripción de',
        ],
      })}`,
    }
    const listas = [
      ...SEED_LISTAS_TRAM_CC.map((t) => (t.codLista === 'ORG_SOCIALES' ? bloated : t)),
      ...SEED_LISTAS_MOTIVOS_CC,
    ]
    const ficha = {
      servicioId: 'SRV-TEST',
      nombre: 'Asesoría laboral',
      tramiteCod: '',
      estado: 'VIGENTE',
    }
    assert.equal(resolverPadreKbFicha(listas, ficha), undefined)
  })

  it('resolverPadreKbFicha: asesoría laboral no tiene paraguas', () => {
    const listas = [...SEED_LISTAS_TRAM_CC, ...SEED_LISTAS_MOTIVOS_CC]
    const ficha = {
      servicioId: 'SRV-TEST',
      nombre: 'Asesoría laboral',
      tramiteCod: '',
      estado: 'VIGENTE',
    }
    assert.equal(resolverPadreKbFicha(listas, ficha), undefined)
  })

  it('resolverPadreKbFicha: servicioId vacío no cae en ORG_SOCIALES', () => {
    const listas = [...SEED_LISTAS_TRAM_CC, ...SEED_LISTAS_MOTIVOS_CC]
    const ficha = {
      servicioId: '',
      nombre: 'Acreditación de peritos y empresas asesoras',
      tramiteCod: '',
      estado: 'VIGENTE',
    }
    assert.equal(resolverPadreKbFicha(listas, ficha), undefined)
  })

  it('fichaYaVinculadaComoMotivo detecta por nombre exacto', () => {
    const listas = [...SEED_LISTAS_TRAM_CC, ...SEED_LISTAS_MOTIVOS_CC]
    assert.equal(
      fichaYaVinculadaComoMotivo(
        listas,
        'REN_VOL',
        'SRV-UNKNOWN',
        'Cálculo de prestación por renuncia voluntaria (D.L. 592)'
      ),
      true
    )
    assert.equal(fichaYaVinculadaComoMotivo(listas, 'REN_VOL', 'SRV-UNKNOWN', 'Servicio inexistente'), false)
  })

  it('patronesKbParaguasInflados detecta regex con demasiados alternativos', () => {
    assert.equal(
      patronesKbParaguasInflados({
        patronesKb: [
          'a|b|c|d|e|f|g|h|i|j|k|l|m|n|o|Asesoría laboral|Acreditación de|Cálculo de',
        ],
      }),
      true
    )
    assert.equal(
      patronesKbParaguasInflados({
        patronesKb: [
          'personalidad juridica|constituir organizaciones|juntas? directivas?|contratos? colectivos?',
        ],
      }),
      false
    )
  })
})
