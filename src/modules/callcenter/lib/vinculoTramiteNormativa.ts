/**
 * Puente LIST_TRAM → indicaciones y citas hacia el corpus de Normativa.
 * Ruta KB-first: fichas VIGENTE/APROBADO + metadatos #OP130# en listas.
 * Fallback: catálogo misional julio 2025 (JSON) con ALIAS_NOMBRE y REGLAS_MOTIVO.
 */
import type { KbFicha } from '@/types/conocimiento'
import type { ListaMaestraDoc } from '@/types/siac'
import { fusionarVinculoTramite, vinculoDesdeKbFichas } from './vinculoKbCc'
import seed from '../../conocimiento/data/catalogoMisionalJulio2025.json'
import type { CatalogoMisionalSeed, CatalogoMisionalServicio } from '../../conocimiento/lib/catalogoMisional.types'
import type { NormaFuente } from '../../normativa/lib/parseCodigoTrabajo'

export type CitaLegalTramite = {
  instrumento: string
  articulo: string
  fuente?: NormaFuente
  enCorpus: boolean
  motivo?: string
}

export type IndicacionServicio = {
  dir: string
  num: number
  nombre: string
  descripcion: string
  procesoTexto: string
  requisitos: string[]
  tiempoRespuesta: string
  usuario: string
  modalidad: string
  telefono: string
  correo: string
}

export type VinculoTramite = {
  codigo: string
  nombre: string
  servicios: IndicacionServicio[]
  citas: CitaLegalTramite[]
  citasEnCorpus: CitaLegalTramite[]
  citasFuera: CitaLegalTramite[]
  sinFichaMotivo?: string
  /** true cuando la ficha proviene de Conocimiento (kbPublicado), no del JSON julio 2025. */
  fuenteKb?: boolean
  /** servicioId de fichas KB usadas (para enlace a Conocimiento). */
  fichasKbIds?: string[]
}

function fold(s: string): string {
  return String(s || '')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

const CATALOGO = seed as CatalogoMisionalSeed

type InstDef = {
  id: string
  label: string
  fuente?: NormaFuente
  motivo?: string
  re: RegExp
}

const INSTRUMENTOS: InstDef[] = [
  {
    id: 'ct',
    label: 'Código de Trabajo',
    fuente: 'codigo',
    re: /codigo de trabajo|\bct\b/,
  },
  {
    id: 'lgprlt',
    label: 'Ley General de Prevención de Riesgos en los Lugares de Trabajo',
    fuente: 'lgprlt',
    re: /lgprlt|ley general de prevencion/,
  },
  {
    id: 'dec86',
    label: 'Reglamento Decreto 86',
    fuente: 'dec86',
    re: /decreto(?: ejecutivo)?\s*86|\bdec\.?\s*86\b/,
  },
  {
    id: 'dec89',
    label: 'Reglamento Decreto 89',
    fuente: 'dec89',
    re: /decreto(?: ejecutivo)?\s*89|\bdec\.?\s*89\b/,
  },
  {
    id: 'cj07',
    label: 'Ley Crecer Juntos',
    fuente: 'cj07',
    re: /ley crecer juntos|\bcrecer juntos\b/,
  },
  {
    id: 'cj01',
    label: 'Ley Nacer con Cariño',
    fuente: 'cj01',
    re: /nacer con carino/,
  },
  {
    id: 'cj06',
    label: 'Ley Amor Convertido en Alimento',
    fuente: 'cj06',
    re: /amor convertido/,
  },
  {
    id: 'cj05',
    label: 'Guía de salas de lactancia',
    fuente: 'cj05',
    re: /guia(?: de)? salas? de lactancia/,
  },
  {
    id: 'lpa',
    label: 'Ley de Procedimientos Administrativos',
    fuente: 'lpa',
    re: /ley de procedimientos administrativos|\blpa\b/,
  },
  {
    id: 'dl592',
    label: 'D.L. 592',
    fuente: 'dl592',
    re: /d\.?\s*l\.?\s*592|decreto legislativo\s*592/,
  },
  {
    id: 'dl593',
    label: 'D.L. 593',
    fuente: 'dl593',
    re: /d\.?\s*l\.?\s*593|decreto legislativo\s*593/,
  },
  {
    id: 'dl594',
    label: 'D.L. 594',
    fuente: 'dl594',
    re: /d\.?\s*l\.?\s*594|decreto legislativo\s*594/,
  },
  {
    id: 'dl402',
    label: 'Art. 402 Código de Trabajo',
    fuente: 'codigo',
    re: /d\.?\s*l\.?\s*402|decreto legislativo\s*402|hoja de terminacion/,
  },
  {
    id: 'lsc',
    label: 'Ley de Servicio Civil',
    fuente: 'lsc',
    re: /ley de servicio civil|\blsc\b/,
  },
  {
    id: 'lem286',
    label: 'Ley Especial de Migración y Extranjería',
    fuente: 'lem286',
    re: /ley especial de migracion|migracion y extranjeria|d\.?\s*l\.?\s*286/,
  },
  {
    id: 'lcam',
    label: 'Ley de la Carrera Administrativa Municipal',
    fuente: 'lcam',
    re: /ley de la carrera administrativa municipal|\blcam\b|carrera administrativa municipal/,
  },
  {
    id: 'dl209',
    label: 'D.L. 209',
    fuente: 'dl209',
    re: /d\.?\s*l\.?\s*209|decreto legislativo\s*209|disolucion del isdem|\bisdem\b/,
  },
  {
    id: 'constitucion',
    label: 'Constitución de la República',
    fuente: 'constitucion',
    re: /constitucion de la republica|constitucion politica|de la constitucion|\bconstitucion\b(?!\s+de\s+(?:la\s+)?organizacion)|\bcn\.?\b/,
  },
  {
    id: 'lof682',
    label: 'Ley de Organización y Funciones del Sector Trabajo',
    fuente: 'lof682',
    re: /ley de organizacion y funciones|organizacion y funciones del sector|d\.?\s*l\.?\s*682|\blof\b/,
  },
]

/** Códigos ATUS que no tienen servicio en el catálogo misional. */
export const TRAMITES_SIN_FICHA: Record<string, string> = {
  CFL: 'Tipo de visita ATUS (Centro de Formación Laboral). No figura como servicio en el catálogo misional julio 2025.',
  PROVEEDORES: 'Ventanilla interna de proveedores. No es un servicio misional del catálogo julio 2025.',
  TESORERIA: 'Ventanilla de tesorería (DFI). No es un servicio misional del catálogo julio 2025.',
  DESI_INSPE: 'Desistimiento de inspección es un movimiento de expediente, no un servicio publicado en el catálogo.',
  DES_CONCI: 'Desistimiento de conciliación es un movimiento de expediente, no un servicio publicado en el catálogo.',
  CORRESPONDENCIA: 'Tipo de atención ATUS (correspondencia), no un servicio del catálogo misional.',
  V_PERS: 'Visita personal (bitácora ATUS), no un servicio del catálogo misional.',
  V_COLAB: 'Visita a colaborador MTPS (bitácora ATUS), no un servicio del catálogo misional.',
  REG_USUARIO: 'Registro de usuario interno. No figura en el catálogo misional julio 2025.',
  CSSO_CONST: 'Constancia de capacitación CSSO. El catálogo tiene el trámite del comité (CSSO_DOCS), no esta constancia.',
  DGPS_ORI: 'Orientación de previsión social como tipo de visita. El catálogo lista servicios DGPS concretos (peritos, CSSO, SNNAT), no este código.',
}

/** Citas legales manuales por trámite: cuando el catálogo no menciona la norma pero
 *  la competencia proviene de ella. La LOF D.L. 682 crea la DGIT (inspección). */
const CITAS_MANUALES_TRAMITE: Record<string, CitaLegalTramite[]> = {
  SOL_INSPE: [
    {
      instrumento: 'Ley de Organización y Funciones del Sector Trabajo',
      articulo: '41',
      fuente: 'lof682',
      enCorpus: true,
      motivo:
        'Art. 41 LOF D.L. 682: se podrán efectuar inspecciones a) programadas y b) especiales o no programadas. La DGIT es la autoridad competente.',
    },
  ],
  AUDI_INSPE: [
    {
      instrumento: 'Ley de Organización y Funciones del Sector Trabajo',
      articulo: '41',
      fuente: 'lof682',
      enCorpus: true,
      motivo:
        'Art. 41 LOF D.L. 682: tipología de inspecciones (programadas y especiales/no programadas) que sustancia las audiencias de inspección.',
    },
  ],
  DESI_INSPE: [
    {
      instrumento: 'Ley de Organización y Funciones del Sector Trabajo',
      articulo: '41',
      fuente: 'lof682',
      enCorpus: true,
      motivo:
        'Art. 41 LOF D.L. 682: tipología de inspecciones aplicable al desistimiento de inspección.',
    },
  ],
}

/** Citas legales manuales por motivo (match por nombre fold). La denuncia anónima
 *  se tramita como inspección programada; la solicitud de inspección especial como
 *  inspección especial o no programada (Arts. 41-45 LOF D.L. 682). */
const CITAS_MANUALES_MOTIVO: Array<{
  test: (nombreFold: string) => boolean
  citas: CitaLegalTramite[]
}> = [
  {
    test: (n) => n === 'denuncia anonima',
    citas: [
      {
        instrumento: 'Ley de Organización y Funciones del Sector Trabajo',
        articulo: '41',
        fuente: 'lof682',
        enCorpus: true,
        motivo:
          'Art. 41 inc. a) LOF: la denuncia anónima se tramita administrativamente como inspección programada.',
      },
      {
        instrumento: 'Ley de Organización y Funciones del Sector Trabajo',
        articulo: '42',
        fuente: 'lof682',
        enCorpus: true,
        motivo:
          'Art. 42 LOF: la inspección programada es la considerada en el plan mensual de la DGIT.',
      },
    ],
  },
  {
    test: (n) => n === 'solicitud de inspeccion especial',
    citas: [
      {
        instrumento: 'Ley de Organización y Funciones del Sector Trabajo',
        articulo: '41',
        fuente: 'lof682',
        enCorpus: true,
        motivo:
          'Art. 41 inc. b) LOF: la solicitud de inspección especial se tramita como inspección especial o no programada.',
      },
      {
        instrumento: 'Ley de Organización y Funciones del Sector Trabajo',
        articulo: '43',
        fuente: 'lof682',
        enCorpus: true,
        motivo:
          'Art. 43 LOF: la inspección especial o no programada se lleva a cabo para verificar el cumplimiento de la normativa laboral.',
      },
      {
        instrumento: 'Ley de Organización y Funciones del Sector Trabajo',
        articulo: '44',
        fuente: 'lof682',
        enCorpus: true,
        motivo:
          'Art. 44 LOF: la solicitud para la realización de la inspección no programada deberá formularse por escrito.',
      },
      {
        instrumento: 'Ley de Organización y Funciones del Sector Trabajo',
        articulo: '45',
        fuente: 'lof682',
        enCorpus: true,
        motivo:
          'Art. 45 LOF: la autoridad de inspección evaluará la solicitud en forma previa a la expedición de la orden.',
      },
    ],
  },
]

/** LIST_MOTIV usa códigos MOT_NNN; la ficha se resuelve por el nombre visible. */
function esCodigoMotivo(c: string): boolean {
  return /^MOT_\d+$/.test(String(c || '').trim().toUpperCase())
}

type ReglaMotivo = {
  test: (nombreFold: string) => boolean
  match: (s: CatalogoMisionalServicio) => boolean
}

/** Motivos del Form 130 → servicios DGT/DGIT del catálogo misional (sin LIST_TRAM). */
function esRenunciaVoluntariaFicha(f: string): boolean {
  return /renuncia voluntaria|preaviso.*renuncia/.test(f) && !/sindical/.test(f)
}

function fichaRenuncia592(s: CatalogoMisionalServicio): boolean {
  const f = fold(s.nombre)
  return esRenunciaVoluntariaFicha(f) && /592/.test(f)
}

function fichaRenuncia593(s: CatalogoMisionalServicio): boolean {
  const f = fold(s.nombre)
  return esRenunciaVoluntariaFicha(f) && /593/.test(f)
}

function fichaRenuncia594(s: CatalogoMisionalServicio): boolean {
  const f = fold(s.nombre)
  return esRenunciaVoluntariaFicha(f) && /594/.test(f)
}

function fichaRenunciaVoluntariaTodos(s: CatalogoMisionalServicio): boolean {
  const f = fold(s.nombre)
  if (/sindical/.test(f)) return false
  if (esRenunciaVoluntariaFicha(f) && /592|593|594/.test(f)) return true
  if (/pagos diferidos.*renuncia|notificacion de renuncia/.test(f)) return true
  return false
}

function esUnidadOrgSociales(s: CatalogoMisionalServicio): boolean {
  return s.unitKey === 'dgt-orgsociales'
}

function fichaOrgSocialesTodos(s: CatalogoMisionalServicio): boolean {
  return esUnidadOrgSociales(s)
}

function fichaPersonalidadOrgSociales(s: CatalogoMisionalServicio): boolean {
  return esUnidadOrgSociales(s) && /personalidad juridica/.test(fold(s.nombre))
}

function fichaAsesoriaConstituirOrgSociales(s: CatalogoMisionalServicio): boolean {
  return esUnidadOrgSociales(s) && /asesoria.*constituir|constituir organizaciones profesionales/.test(fold(s.nombre))
}

function fichaJuntaDirectivaOrgSociales(s: CatalogoMisionalServicio): boolean {
  return esUnidadOrgSociales(s) && /juntas directivas|modificacion de juntas/.test(fold(s.nombre))
}

function fichaRegistroContratoColectivoOrgSociales(s: CatalogoMisionalServicio): boolean {
  return (
    esUnidadOrgSociales(s) &&
    /inscripcion de contratos colectivos|cancelacion de contratos colectivos/.test(fold(s.nombre))
  )
}

function fichaRenunciaDescuentoSindical(s: CatalogoMisionalServicio): boolean {
  return esUnidadOrgSociales(s) && /renuncia sindical|descuento sindical/.test(fold(s.nombre))
}

function fichaEstatutosLibrosFiscalizacion(s: CatalogoMisionalServicio): boolean {
  return (
    esUnidadOrgSociales(s) &&
    /reforma de estatutos|libros sindicales|fiscalizacion financiera/.test(fold(s.nombre))
  )
}

function fichaCertificacionesOrgSociales(s: CatalogoMisionalServicio): boolean {
  return esUnidadOrgSociales(s) && /certificaciones de diligencias/.test(fold(s.nombre))
}

/** Fallback julio 2025 — reglas regex de motivo; omitidas cuando KB resuelve la ficha. */
const REGLAS_MOTIVO: ReglaMotivo[] = [
  {
    test: (n) => /renuncia voluntaria.*592.*593.*594/.test(n),
    match: fichaRenunciaVoluntariaTodos,
  },
  {
    test: (n) => /renuncia voluntaria.*592|592.*sector privado/.test(n),
    match: fichaRenuncia592,
  },
  {
    test: (n) => /renuncia voluntaria.*593|593.*publico/.test(n),
    match: fichaRenuncia593,
  },
  {
    test: (n) => /renuncia voluntaria.*594|594.*municipal/.test(n),
    match: fichaRenuncia594,
  },
  {
    test: (n) => /^preaviso de renuncia/.test(n),
    match: (s) => /preaviso.*renuncia/.test(fold(s.nombre)),
  },
  {
    test: (n) => /hoja de terminacion de contrato/.test(n),
    match: (s) => /terminacion de contrato/.test(fold(s.nombre)),
  },
  {
    test: (n) => /pago por cuotas de renuncia|pagos diferidos/.test(n),
    match: (s) => /pagos diferidos.*renuncia/.test(fold(s.nombre)),
  },
  {
    test: (n) => /^sindicatos$/.test(n),
    match: fichaOrgSocialesTodos,
  },
  {
    test: (n) => /personalidad juridica.*sindicat|sindicat.*federacion.*confederacion/.test(n),
    match: fichaPersonalidadOrgSociales,
  },
  {
    test: (n) => /asesoria.*constituir organizaciones profesionales/.test(n),
    match: fichaAsesoriaConstituirOrgSociales,
  },
  {
    test: (n) => /junta directiva.*inscripcion|inscripcion.*modificacion.*junta/.test(n),
    match: fichaJuntaDirectivaOrgSociales,
  },
  {
    test: (n) => /registro de contrato colectivo|contrato colectivo.*inscripcion.*cancelacion/.test(n),
    match: fichaRegistroContratoColectivoOrgSociales,
  },
  {
    test: (n) => /renuncia y descuento sindical/.test(n),
    match: fichaRenunciaDescuentoSindical,
  },
  {
    test: (n) => /estatutos.*libros sindicales|libros sindicales.*fiscalizacion/.test(n),
    match: fichaEstatutosLibrosFiscalizacion,
  },
  {
    test: (n) => /certificaciones de diligencias.*organizaciones sociales/.test(n),
    match: fichaCertificacionesOrgSociales,
  },
  {
    test: (n) => /renuncia.*art.*54|art 54 ct/.test(n),
    match: (s) => {
      const f = fold(s.nombre)
      return /notificacion de renuncia|renuncia voluntaria/.test(f) && !/592|593|594|sindical/.test(f)
    },
  },
  {
    test: (n) => /trabajadores migrantes/.test(n),
    match: (s) => /migracion laboral|permiso de trabajo.*migrante/.test(fold(s.nombre)),
  },
  {
    test: (n) => /trabajadores retornados/.test(n),
    match: (s) => /migrantes retornadas|retornad/.test(fold(s.nombre)),
  },
  {
    test: (n) => /^asesoria rncam/.test(n),
    match: (s) => s.dir === 'RNCAM' && /asesor/i.test(fold(s.nombre)),
  },
  {
    test: (n) => /^capacitacion rncam/.test(n),
    match: (s) => s.dir === 'RNCAM' && /capacit/i.test(fold(s.nombre)),
  },
  {
    test: (n) => /^registro rncam/.test(n),
    match: (s) => s.dir === 'RNCAM' && /^registro rncam/.test(fold(s.nombre)),
  },
]

/** Fallback julio 2025 — alias por LIST_TRAM; omitidos cuando KB resuelve el trámite. */
const ALIAS_NOMBRE: Record<string, (s: CatalogoMisionalServicio) => boolean> = {
  REG_INTERNO: (s) => /reglamentos? internos?/.test(fold(s.nombre)),
  ORI_LABORAL: (s) => /orientacion laboral/.test(fold(s.nombre)) || fold(s.nombre) === 'asesoria laboral',
  MULTAS: (s) => /procedimiento administrativo sancionador/.test(fold(s.nombre)),
  REN_VOL: fichaRenunciaVoluntariaTodos,
  ORG_SOCIALES: fichaOrgSocialesTodos,
  RNCAM: (s) => s.dir === 'RNCAM',
  SOL_INSPE: (s) => {
    const n = fold(s.nombre)
    return n === 'denuncia anonima' || n === 'solicitud de inspeccion especial'
  },
  /** Códigos legacy ATUS (2024): conservados inactivos en LIST_TRAM. */
  A_RNCAM: (s) => s.dir === 'RNCAM' && /asesor/i.test(fold(s.nombre)),
  C_RNCAM: (s) => s.dir === 'RNCAM' && /capacit/i.test(fold(s.nombre)),
  R_RNCAM: (s) => s.dir === 'RNCAM' && /^registro rncam/.test(fold(s.nombre)),
}

function blobServicio(s: CatalogoMisionalServicio): string {
  return [
    s.nombre,
    s.descripcionCorta,
    s.descripcion,
    s.procesoTexto,
    s.tiempoRespuesta,
    s.notasInternas,
    ...(s.requisitos || []),
  ]
    .filter(Boolean)
    .join('\n')
}

function toIndicacion(s: CatalogoMisionalServicio): IndicacionServicio {
  return {
    dir: s.dir,
    num: s.num,
    nombre: s.nombre,
    descripcion: s.descripcion || s.descripcionCorta || '',
    procesoTexto: s.procesoTexto || '',
    requisitos: (s.requisitos || []).map((r) => String(r).trim()).filter(Boolean),
    tiempoRespuesta: s.tiempoRespuesta || '',
    usuario: s.usuario || '',
    modalidad: s.modalidad || '',
    telefono: s.telefono || '',
    correo: s.correo || '',
  }
}

function instEnTexto(textoFold: string): InstDef[] {
  return INSTRUMENTOS.filter((i) => i.re.test(textoFold))
}

/** Si hay varios instrumentos en la ventana, elige el más cercano al «art. N». */
function instMasCercano(
  ventana: string,
  locales: InstDef[],
  artIdxInVentana = 0,
  articuloActual = '',
): InstDef | undefined {
  if (!locales.length) return undefined
  if (locales.length === 1) return locales[0]

  const artNorm = articuloActual.toLowerCase()
  if (artNorm) {
    const esc = artNorm.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    const oneArt = ventana.match(
      new RegExp(
        `art(?:iculo|\\.)?\\s*${esc}\\s*(?:del?|de\\s+la|de)\\s+(.{0,80})`,
        'i',
      ),
    )
    if (oneArt?.[1]) {
      const tail = fold(oneArt[1])
      let hit: InstDef | undefined
      let hitIdx = Infinity
      for (const inst of locales) {
        const m = tail.match(inst.re)
        if (m && m.index !== undefined && m.index < hitIdx) {
          hitIdx = m.index
          hit = inst
        }
      }
      if (hit) return hit
    }
  }

  const explicitRe =
    /art(?:iculo|\.)?\s*(\d+[a-z]?(?:-[a-z])?)\s*(?:del?|de\s+la|de)\s+(.{0,80})/gi
  let bestTail: string | undefined
  let bestDist = Infinity
  let em: RegExpExecArray | null
  while ((em = explicitRe.exec(ventana))) {
    if (artNorm && em[1].toLowerCase() !== artNorm) continue
    const dist = Math.abs((em.index ?? 0) - artIdxInVentana)
    if (dist < bestDist) {
      bestDist = dist
      bestTail = fold(em[2])
    }
  }
  if (bestTail) {
    let hit: InstDef | undefined
    let hitIdx = Infinity
    for (const inst of locales) {
      const m = bestTail.match(inst.re)
      if (m && m.index !== undefined && m.index < hitIdx) {
        hitIdx = m.index
        hit = inst
      }
    }
    if (hit) return hit
  }

  const artIdx = ventana.search(/art(?:iculo|\.)?\s*\d/)
  if (artIdx < 0) return locales[0]
  let best = locales[0]
  let instDist = Infinity
  for (const inst of locales) {
    const hit = ventana.match(inst.re)
    if (!hit || hit.index === undefined) continue
    const dist = Math.abs(hit.index - artIdx)
    if (dist < instDist) {
      instDist = dist
      best = inst
    }
  }
  return best
}

export function extraerCitasLegales(texto: string): CitaLegalTramite[] {
  const plano = fold(texto)
  if (!plano) return []
  const delServicio = instEnTexto(plano)
  const out: CitaLegalTramite[] = []
  const seen = new Set<string>()

  function push(c: CitaLegalTramite) {
    const k = `${c.instrumento}|${c.articulo}|${c.fuente || ''}`
    if (seen.has(k)) return
    seen.add(k)
    out.push(c)
  }

  const artRe = /art(?:iculo|\.)?\s*(\d+[a-z]?(?:-[a-z])?)/g
  let m: RegExpExecArray | null
  while ((m = artRe.exec(plano))) {
    const articulo = m[1]
    const i = m.index
    const ventanaStart = Math.max(0, i - 90)
    const ventana = plano.slice(ventanaStart, Math.min(plano.length, i + m[0].length + 90))
    const locales = instEnTexto(ventana)
    const inst =
      instMasCercano(ventana, locales, i - ventanaStart, articulo) ||
      (delServicio.length === 1 ? delServicio[0] : undefined)
    if (inst) {
      push({
        instrumento: inst.label,
        articulo,
        fuente: inst.fuente,
        enCorpus: Boolean(inst.fuente),
        motivo: inst.fuente ? undefined : inst.motivo,
      })
    } else {
      push({
        instrumento: 'Sin instrumento atribuible',
        articulo,
        enCorpus: false,
        motivo:
          'El catálogo cita el artículo sin nombrar una norma que SIAC tenga en el corpus.',
      })
    }
  }

  for (const inst of delServicio) {
    if (!out.some((c) => c.instrumento === inst.label)) {
      push({
        instrumento: inst.label,
        articulo: '',
        fuente: inst.fuente,
        enCorpus: Boolean(inst.fuente),
        motivo: inst.fuente
          ? 'El catálogo cita el instrumento, sin número de artículo.'
          : inst.motivo,
      })
    }
  }
  return out
}

function claveServicio(s: CatalogoMisionalServicio): string {
  return `${s.dir}-${s.num}-${fold(s.nombre)}`
}

export function serviciosDeTramite(codigo: string, nombre = ''): CatalogoMisionalServicio[] {
  const c = String(codigo || '').trim().toUpperCase()
  const seen = new Set<string>()
  const out: CatalogoMisionalServicio[] = []
  function add(s: CatalogoMisionalServicio) {
    const k = claveServicio(s)
    if (seen.has(k)) return
    seen.add(k)
    out.push(s)
  }
  if (c) {
    for (const s of CATALOGO.servicios) {
      if (String(s.tramiteCod || '').trim().toUpperCase() === c) add(s)
    }
    const alias = ALIAS_NOMBRE[c]
    if (alias) {
      for (const s of CATALOGO.servicios) {
        if (alias(s)) add(s)
      }
    }
  }
  if (!out.length && nombre.trim()) {
    const n = fold(nombre)
    for (const s of CATALOGO.servicios) {
      if (fold(s.nombre) === n || fold(s.nombreCorto) === n) add(s)
    }
  }
  return out
}

export function serviciosDeMotivo(nombre: string): CatalogoMisionalServicio[] {
  const n = fold(nombre)
  if (!n) return []
  const seen = new Set<string>()
  const out: CatalogoMisionalServicio[] = []
  function add(s: CatalogoMisionalServicio) {
    const k = claveServicio(s)
    if (seen.has(k)) return
    seen.add(k)
    out.push(s)
  }
  for (const s of CATALOGO.servicios) {
    const sn = fold(s.nombre)
    if (sn === n || fold(s.nombreCorto) === n) add(s)
  }
  for (const regla of REGLAS_MOTIVO) {
    if (!regla.test(n)) continue
    for (const s of CATALOGO.servicios) {
      if (regla.match(s)) add(s)
    }
  }
  return out
}

function fusionarServicios(
  ...listas: CatalogoMisionalServicio[][]
): CatalogoMisionalServicio[] {
  const seen = new Set<string>()
  const out: CatalogoMisionalServicio[] = []
  for (const lista of listas) {
    for (const s of lista) {
      const k = claveServicio(s)
      if (seen.has(k)) continue
      seen.add(k)
      out.push(s)
    }
  }
  return out
}

function dedupeCitas(citas: CitaLegalTramite[]): CitaLegalTramite[] {
  const seen = new Set<string>()
  const out: CitaLegalTramite[] = []
  for (const c of citas) {
    const k = `${c.instrumento}|${c.articulo}|${c.fuente || ''}`
    if (seen.has(k)) continue
    seen.add(k)
    out.push(c)
  }
  return out
}

function citasManualesDeTramite(codigo: string, nombre: string): CitaLegalTramite[] {
  const c = String(codigo || '').trim().toUpperCase()
  const nombreFold = fold(nombre)
  return [
    ...(CITAS_MANUALES_TRAMITE[c] || []),
    ...CITAS_MANUALES_MOTIVO.filter((r) => r.test(nombreFold)).flatMap((r) => r.citas),
  ]
}

/** Citas manuales (p. ej. LOF SOL_INSPE) sobre vínculo KB; sin mezclar servicios del JSON estático. */
function enriquecerVinculoKb(
  kb: VinculoTramite,
  codigo: string,
  nombre: string
): VinculoTramite {
  const citas = dedupeCitas([...kb.citas, ...citasManualesDeTramite(codigo, nombre)])
  return {
    ...kb,
    citas,
    citasEnCorpus: citas.filter((x) => x.enCorpus),
    citasFuera: citas.filter((x) => !x.enCorpus),
    sinFichaMotivo: undefined,
  }
}

/** Catálogo misional julio 2025 (ALIAS_NOMBRE + REGLAS_MOTIVO). Solo cuando KB no resuelve. */
function vinculoEstaticoJulio2025(codigo: string, nombre: string): VinculoTramite {
  const c = String(codigo || '').trim().toUpperCase()
  const motivo = esCodigoMotivo(c)
  const porTramite = serviciosDeTramite(c, nombre)
  const porMotivo =
    motivo || (!porTramite.length && nombre.trim()) ? serviciosDeMotivo(nombre) : []
  const serviciosRaw = fusionarServicios(porTramite, porMotivo)
  const blobMotivo = motivo || (!porTramite.length && nombre.trim()) ? nombre : ''
  const servicios = serviciosRaw.map(toIndicacion)
  const citas = dedupeCitas([
    ...citasManualesDeTramite(codigo, nombre),
    ...extraerCitasLegales(
      [serviciosRaw.map(blobServicio).join('\n'), blobMotivo].filter(Boolean).join('\n')
    ),
  ])
  const citasEnCorpus = citas.filter((x) => x.enCorpus)
  const citasFuera = citas.filter((x) => !x.enCorpus)
  const sinFichaMotivo = servicios.length
    ? undefined
    : TRAMITES_SIN_FICHA[c] ||
      (c || nombre
        ? motivo || esCodigoMotivo(c)
          ? 'No hay ficha en el catálogo misional julio 2025 para este motivo de consulta.'
          : 'No hay ficha en el catálogo misional julio 2025 para este trámite.'
        : 'Seleccione un trámite.')
  return {
    codigo: c,
    nombre: nombre || c,
    servicios,
    citas,
    citasEnCorpus,
    citasFuera,
    sinFichaMotivo,
    fuenteKb: false,
  }
}

export function vinculoDeTramite(
  codigo: string,
  nombre = '',
  opts?: { fichasKb?: KbFicha[]; listas?: ListaMaestraDoc[] }
): VinculoTramite {
  const base = vinculoEstaticoJulio2025(codigo, nombre)
  if (opts?.fichasKb?.length) {
    const kb = vinculoDesdeKbFichas(codigo, nombre, opts.fichasKb, opts.listas)
    if (kb?.servicios.length) {
      return fusionarVinculoTramite(base, enriquecerVinculoKb(kb, codigo, nombre))
    }
  }
  return base
}

export const CODIGOS_LIST_TRAM = [
  'CFL',
  'EMPRENDIMIENTO',
  'GEST_EMPRESA',
  'MIGRA_LABOR',
  'PROVEEDORES',
  'TESORERIA',
  'AUDI_INSPE',
  'DESI_INSPE',
  'MULTAS',
  'AUDI_COLEC',
  'AUDI_INDIV',
  'CONTRATOS',
  'DES_CONCI',
  'ORG_SOCIALES',
  'ORI_LABORAL',
  'REG_INTERNO',
  'SECRETARIA',
  'REN_VOL',
  'RNCAM',
  'CORRESPONDENCIA',
  'V_PERS',
  'V_COLAB',
  'REG_USUARIO',
  'CSSO_DOCS',
  'CSSO_CONST',
  'DGPS_ORI',
  'SOL_INSPE',
] as const

export function informeVinculosListTram(): VinculoTramite[] {
  return CODIGOS_LIST_TRAM.map((c) => vinculoDeTramite(c, c))
}
