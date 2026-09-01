/**
 * Ortografía, redacción y separación servicio (corto) vs ficha (completo).
 * Uso: node scripts/redactar-catalogo-misional.mjs
 * extract-catalogo-misional.mjs lo aplica al final para no perder correcciones.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const JSON_PATH = join(__dirname, '../src/modules/conocimiento/data/catalogoMisionalJulio2025.json')

export function fold(s) {
  return String(s || '')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

function n(s) {
  return String(s || '')
    .replace(/\r\n/g, '\n')
    .replace(/\u00a0/g, ' ')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/[ \t]{2,}/g, ' ')
    .trim()
}

/** Correcciones de Excel (no cambia el sentido jurídico). */
const TYPOS = [
  [/Documetos/gi, 'Documentos'],
  [/Docuemntos/gi, 'Documentos'],
  [/Docuemnto/gi, 'Documento'],
  [/\be PSFA\b/g, ' e IPSFA'],
  [/Incuyendio/gi, 'incluyendo'],
  [/el\} artículo/gi, 'el artículo'],
  [/el al artículo/gi, 'el artículo'],
  [/\bsegun\b/gi, 'según'],
  [/\bhabiles\b/gi, 'hábiles'],
  [/\bdias habiles\b/gi, 'días hábiles'],
  [/\bdias calendario\b/gi, 'días calendario'],
  [/\bDias habiles\b/g, 'días hábiles'],
  [/Juridico/g, 'Jurídico'],
  [/juridico/g, 'jurídico'],
  [/Juridicas/g, 'Jurídicas'],
  [/juridicas/g, 'jurídicas'],
  [/Admistrativo/gi, 'Administrativo'],
  [/Admiistrativa/gi, 'Administrativa'],
  [/\bprestacion\b/gi, 'prestación'],
  [/Renunica/gi, 'Renuncia'],
  [/Acesor[ií]a/gi, 'Asesoría'],
  [/altencion/gi, 'atención'],
  [/resgistrar/gi, 'registrar'],
  [/\bTecero\b/gi, 'Tercero'],
  [/notificsa/gi, 'notifica'],
  [/\brespetivos\b/gi, 'respectivos'],
  [/informatico/gi, 'informático'],
  [/peritici[oó]n/gi, 'petición'],
  [/\bdebera\b/gi, 'deberá'],
  [/sigueinte/gi, 'siguiente'],
  [/Trabjo/gi, 'Trabajo'],
  [/\bLamar al\b/g, 'Llamar al'],
  [/interezad/gi, 'interesad'],
  [/\bsolciten\b/gi, 'soliciten'],
  [/\bsolcitud\b/gi, 'solicitud'],
  [/solcitante/gi, 'solicitante'],
  [/socitante/gi, 'solicitante'],
  [/\bproseso\b/gi, 'proceso'],
  [/recidente/gi, 'residente'],
  [/menoridad/gi, 'minoridad'],
  [/calida de/gi, 'calidad de'],
  [/Claborador/g, 'Colaborador'],
  [/Claboradora/g, 'Colaboradora'],
  [/cominiquela/gi, 'comunique la'],
  [/cuta sindical/gi, 'cuota sindical'],
  [/origial/gi, 'original'],
  [/relacinado/gi, 'relacionado'],
  [/Covocatoria/gi, 'Convocatoria'],
  [/deTrabajo/g, 'de Trabajo'],
  [/\bautonoma\b/gi, 'autónoma'],
  [/\bascrita\b/gi, 'adscrita'],
  [/\bdiha\b/gi, 'dicha'],
  [/\bonste\b/gi, 'conste'],
  [/trminaci[oó]n/gi, 'terminación'],
  [/neceita/gi, 'necesita'],
  [/idetidad/gi, 'identidad'],
  [/elllenado/gi, 'el llenado'],
  [/prrsentado/gi, 'presentado'],
  [/presentararon/gi, 'presentaron'],
  [/corresponidente/gi, 'correspondiente'],
  [/camncela/gi, 'cancela'],
  [/certifados/gi, 'certificados'],
  [/\bSolictud\b/g, 'Solicitud'],
  [/trabajaor/gi, 'trabajador'],
  [/selleda/gi, 'sellada'],
  [/Ley Espacial/g, 'Ley Especial'],
  [/parvularias/gi, 'parvulario'],
  [/focotopia/gi, 'fotocopia'],
  [/\bBaance\b/g, 'Balance'],
  [/deteriodo/gi, 'deterioro'],
  [/\bextravio\b/gi, 'extravío'],
  [/Economicos/g, 'Económicos'],
  [/economicos/g, 'económicos'],
  [/Petisiones/gi, 'Peticiones'],
  [/Petision/gi, 'Petición'],
  [/\bduracion\b/gi, 'duración'],
  [/\bconciliacion\b/gi, 'conciliación'],
  [/\bDireccion\b/g, 'Dirección'],
  [/\bdireccion\b/g, 'dirección'],
  [/\bcelebracion\b/gi, 'celebración'],
  [/\brevision\b/gi, 'revisión'],
  [/\bInscripcion\b/g, 'Inscripción'],
  [/\binscripcion\b/g, 'inscripción'],
  [/\bmodificacion\b/gi, 'modificación'],
  [/\bactualizacion\b/gi, 'actualización'],
  [/\binformacion\b/gi, 'información'],
  [/\bPublicos\b/g, 'Públicos'],
  [/Preaviso Laborar/g, 'Preaviso laboral'],
  [/\belaboracion\b/gi, 'elaboración'],
  [/\btramite\b/g, 'trámite'],
  [/\bTramite\b/g, 'Trámite'],
  [/\ben linea\b/gi, 'en línea'],
  [/\bEn linea\b/g, 'En línea'],
  [/Documento Unico/g, 'Documento Único'],
  [/Documentos Unicos/g, 'Documentos Únicos'],
  [/Documentos Unico\b/g, 'Documentos Únicos'],
  [/\bUnico de Identidad\b/g, 'Único de Identidad'],
  [/\bqye\b/g, 'que'],
  [/\bopinion\b/gi, 'opinión'],
  [/\bverificacion\b/gi, 'verificación'],
  [/\bsuspension\b/gi, 'suspensión'],
  [/Liquidacion/g, 'Liquidación'],
  [/liquidacion/g, 'liquidación'],
  [/demandando,/g, 'demandado,'],
  [/ha sido demandando/g, 'ha sido demandado'],
  [/Inspeccion de Trabajo/g, 'Inspección de Trabajo'],
  [/Incripcion/gi, 'Inscripción'],
  [/\bmodifcar\b/gi, 'modificar'],
  [/\bdode se\b/gi, 'donde se'],
  [/p carn[eé]/gi, 'o carné'],
  [/su la presentacion/gi, 'la presentación'],
  [/dela modificacion/gi, 'de la modificación'],
  [/\barea de\b/gi, 'área de'],
  [/OportunidadES/g, 'Oportunidades'],
  [/Examenes/g, 'Exámenes'],
  [/\btitulo\b/g, 'título'],
  [/firmas autenticada\b/gi, 'firmas autenticadas'],
  [/aperturados/gi, 'en trámite'],
  [/Certificar de la documentación/g, 'Certificar la documentación'],
  [/Es un servicio se encarga/g, 'Este servicio se encarga'],
  [/Este servicio brindar apoyo/g, 'Este servicio brinda apoyo'],
  [/elaborar de cálculos/gi, 'elaborar cálculos'],
  [/empresa, privada/g, 'en empresa privada'],
  [/fotocopias certificada\b/gi, 'fotocopias certificadas'],
  [/Reglamento interno de Trabajo/g, 'Reglamento Interno de Trabajo'],
  [/Reglamento Internos/g, 'Reglamentos Internos'],
  [/Escuelas parvulario/g, 'escuelas de parvulario'],
  [/Marícela/g, 'Maricela'],
  [/van a hacer implementados/gi, 'van a ser implementados'],
  [/no podrá menor de/gi, 'no podrá ser menor de'],
  [/conforme al horarios/gi, 'conforme al horario'],
  [/el ó los/gi, 'el o los'],
  [/\basimismo\b/g, 'asimismo'],
  [/tienen en tramite/gi, 'tienen en trámite'],
  [/a excepcion de/gi, 'a excepción de'],
  [/a expeciones/gi, 'las excepciones'],
  [/Servidores Publicos/g, 'servidores públicos'],
  [/federacion y confederacion/gi, 'federación y confederación'],
  [/se aplicara/gi, 'se aplicará'],
  [/\bInmediato\b/g, 'Inmediato'],
  [/10 dias /gi, '10 días '],
  [/15 Dias /g, '15 días '],
  [/- 30 dias /gi, '30 días '],
  [/-20 dias /gi, '20 días '],
  [/20 dias habiles/gi, '20 días hábiles'],
  [/30 dias habiles/gi, '30 días hábiles'],
  [/\bdia siguiente\b/gi, 'día siguiente'],
  [/presentacion/gi, 'presentación'],
  [/resolucion/gi, 'resolución'],
  [/prevencion/gi, 'prevención'],
  [/solcitar/gi, 'solicitar'],
  [/Celebracion de a Asamblea/gi, 'celebración de la Asamblea'],
  [/celebracion de a Asamblea/gi, 'celebración de la Asamblea'],
  [/celebracion de la Asamblea/gi, 'celebración de la Asamblea'],
  [/Certificacion del Acta/g, 'Certificación del acta'],
  [/Nomina de asistencia/g, 'Nómina de asistencia'],
  [/a reforma de los estatutos/g, 'la reforma de los estatutos'],
  [/se neceita/gi, 'se necesita'],
  [/documento unico/gi, 'documento único'],
  [/si el trámite es presentado/gi, 'Si el trámite es presentado'],
  [/notario/g, 'notario'],
  [/Policia Nacional Civil/g, 'Policía Nacional Civil'],
  [/1° vez/g, 'primera vez'],
  [/\b4, por extravío/g, '4. Por extravío'],
  [/personas interezadas que lo soliciten/gi, 'personas interesadas que lo soliciten'],
  [/Colaborador Juridico/g, 'Colaborador Jurídico'],
  [/notificaciones de Accidentes/g, 'Notificación de Accidentes'],
  [/los empleadores pueden/g, 'Los empleadores pueden'],
  [/\badoles\./gi, 'adolescente'],
  [/Partida de nac\./gi, 'Partida de nacimiento'],
  [/al empresa/gi, 'la empresa'],
  [/ONG´s/g, "ONG"],
  [/relacionando personería/g, 'relacionando la personería'],
  [/\bDui\b/g, 'DUI'],
  [/\bcuantos\b/gi, 'cuántos'],
  [/\bultimo día\b/gi, 'último día'],
  [/\búltimo día que trabajo\b/gi, 'último día que trabajó'],
  [/\bminimo\b/gi, 'mínimo'],
  [/\bConstitucion\b/g, 'Constitución'],
  [/\bEleccion\b/g, 'Elección'],
  [/\baprobacion\b/gi, 'aprobación'],
  [/asi como tambien/gi, 'así como también'],
  [/\basi como\b/gi, 'así como'],
  [/la respectiva general del/gi, 'las respectivas generales del'],
  [/a la cual esta renunciando/gi, 'a la cual está renunciando'],
  [/\bdebe de contener\b/gi, 'debe contener'],
  [/\bdebe de hacer constar\b/gi, 'debe hacer constar'],
  [/\bdebe de ser presentada\b/gi, 'debe ser presentada'],
  [/industria o comercio\/ agropecuario/gi, 'Industria y Comercio, Agropecuaria'],
  [/de conformidad lo establecido/gi, 'de conformidad con lo establecido'],
  [/\bpreseleccion\b/gi, 'preselección'],
  [/1\.Escrito/g, '1. Escrito'],
  [/2\.Copia/g, '2. Copia'],
  [/3 listados/gi, '3. Listados'],
  [/4, por extravío/gi, '4. Por extravío'],
  [/\bel o Los\b/g, 'el o los'],
  [/Segun Ley/g, 'Según la ley'],
  [/\bInmediata\b/g, 'Inmediata'],
  [/de acreditación y$/i, 'de acreditación'],
  [/\btrabajo\.\)$/g, 'trabajó).'],
]

export function arreglarOrtografia(raw) {
  let s = n(raw)
  for (const [re, to] of TYPOS) s = s.replace(re, to)
  s = s.replace(/\s+,/g, ',')
  s = s.replace(/,(\S)/g, ', $1')
  s = s.replace(/\s+\./g, '.')
  s = s.replace(/\.\s*\./g, '.')
  s = s.replace(/\( /g, '(').replace(/ \)/g, ')')
  s = s.replace(/\s{2,}/g, ' ')
  return s.trim()
}

function capitalizar(s) {
  const t = n(s)
  if (!t) return ''
  const i = t.search(/[A-Za-zÁÉÍÓÚÜÑáéíóúüñ]/)
  if (i < 0) return t
  return t.slice(0, i) + t.charAt(i).toUpperCase() + t.slice(i + 1)
}

function tituloServicio(raw) {
  const t = arreglarOrtografia(raw).replace(/\.+$/, '')
  const letters = t.replace(/[^A-Za-zÁÉÍÓÚÜÑáéíóúüñ]/g, '')
  const upper = (letters.match(/[A-ZÁÉÍÓÚÜÑ]/g) || []).length
  const needsCase = letters.length > 8 && upper / letters.length > 0.55
  const src = needsCase ? t.toLowerCase() : t
  const acr = new Set([
    'DUI', 'NIT', 'ISSS', 'AFP', 'LPA', 'DGIT', 'DGT', 'DGPS', 'DGE', 'MTPS',
    'CSSO', 'SNNAT', 'GAMI', 'ISRI', 'ONG', 'IPSFA', 'LGPRLT', 'ISSS', 'PNC',
  ])
  const small = new Set(['de', 'del', 'la', 'las', 'los', 'y', 'o', 'a', 'en', 'para', 'por', 'con', 'el', 'al', 'e', 'u', 'o'])
  return src
    .split(/\s+/)
    .map((w, i) => {
      const core = w.replace(/[^A-Za-zÁÉÍÓÚÜÑáéíóúüñ0-9]/g, '')
      if (acr.has(core.toUpperCase())) {
        return w.replace(core, core.toUpperCase())
      }
      const low = w.toLowerCase()
      if (i > 0 && small.has(low)) return low
      return low.charAt(0).toUpperCase() + low.slice(1)
    })
    .join(' ')
}

function nombreCortoDe(nombre) {
  const t = n(nombre)
  if (t.length <= 72) return t
  const cut = t.slice(0, 69)
  const sp = cut.lastIndexOf(' ')
  return `${(sp > 40 ? cut.slice(0, sp) : cut).trim()}…`
}

function primeraFrase(s, max = 200) {
  const t = capitalizar(arreglarOrtografia(s))
  if (!t) return ''
  const m = t.match(/^.+?[.](?=\s|$)/)
  let out = (m ? m[0] : t).trim()
  if (out.length <= max) return out
  const cut = out.slice(0, max - 1)
  const sp = cut.lastIndexOf(' ')
  return `${(sp > 80 ? cut.slice(0, sp) : cut).trim()}…`
}

function pushReq(out, p) {
  const x = capitalizar(arreglarOrtografia(String(p || '').replace(/^[-*•]\s*/, '').replace(/^\d+[.)]\s*/, '')))
  if (x) out.push(x.replace(/[,;]+$/, '').trim())
}

function partirRequisitos(arr) {
  const out = []
  for (const raw of arr) {
    let t = n(raw)
    if (!t) continue
    if (/^\*/.test(t) || /\n\s*\*/.test(t) || t.includes('*Presentar') || t.includes('*Fotocopia')) {
      t.split(/\s*\*\s*/).forEach((p) => pushReq(out, p))
      continue
    }
    const hits = t.match(/\d+[.)]\s/g) || []
    if (t.length > 120 && (hits.length >= 2 || /\s\d+[.)]\s/.test(t))) {
      t.split(/(?=\d+[.)]\s)/)
        .map((p) => p.trim())
        .filter(Boolean)
        .forEach((p) => pushReq(out, p))
      continue
    }
    if (t.length > 200 && /\s[a-g]\)\s/.test(t)) {
      t.split(/(?=\s[a-g]\)\s)/)
        .map((p) => p.replace(/^[a-g]\)\s*/, '').trim())
        .filter(Boolean)
        .forEach((p) => pushReq(out, p))
      continue
    }
    if (t.includes('\n\n')) {
      t.split(/\n{2,}/).forEach((p) => pushReq(out, p))
      continue
    }
    pushReq(out, t)
  }
  return out.filter(Boolean)
}

function modalidadLimpia(raw) {
  const t = arreglarOrtografia(raw)
  const f = fold(t)
  if (!f) return ''
  if (/ambos/.test(f) || (f.includes('presencial') && (f.includes('linea') || f.includes('telefono') || f.includes('correo')))) {
    return 'Presencial y en línea'
  }
  if (/correo electronico/.test(f) && /presencial/.test(f)) return 'Presencial y correo electrónico'
  if (/^presencial/.test(f) || f.includes('todo el procedimiento')) return 'Presencial'
  if (/en linea/.test(f) && !/presencial/.test(f)) return 'En línea'
  if (/por telefono|telefono/.test(f) && /presencial/.test(f)) return 'Presencial y teléfono'
  return capitalizar(t)
}

/**
 * Nombre informativo + ficha completa. Clave = fold del nombre original del Excel.
 * No inventa trámites: reescribe lo que ya venía.
 */
const OVR = {
  'solicitud de inspeccion especial': {
    nombre: 'Solicitud de inspección especial',
    descripcionCorta: 'Verifica el cumplimiento de la normativa laboral en centros de trabajo, a petición de la persona trabajadora, empleadora o sindicato.',
    descripcion:
      'Permite solicitar una inspección especial para verificar el cumplimiento de la normativa laboral en centros de trabajo. Puede presentarse de forma presencial, por escrito, en el portal de denuncias o a través del Call Center 130.',
    requisitos: [
      'Solicitud presencial: DUI o pasaporte (en caso de personas extranjeras).',
      'Poder o autorización del solicitante, si lo pide un tercero.',
      'Documentos especiales según el motivo de la inspección (credencial de directivo sindical, control prenatal, constancia de incapacidad u otros).',
      'Solicitud escrita: escrito dirigido al Departamento de Inspección de Industria y Comercio, Agropecuaria u oficina regional o departamental, según corresponda, con los requisitos del art. 71 de la LPA.',
      'Fotocopia de DUI o pasaporte.',
      'También puede presentarse en el sitio web de denuncias o por Call Center.',
    ],
    tiempoRespuesta: 'Inmediata (presencial); 10 días hábiles (escrita)',
    usuario: 'Persona trabajadora, parte patronal y sindicatos',
  },
  'constancia de autorizacion de reexportacion de maquinaria y traslado': {
    nombre: 'Constancia de reexportación de maquinaria y traslado',
    descripcionCorta: 'Constancia laboral para reexportar o trasladar maquinaria y bienes amparados al régimen de zonas francas.',
    descripcion:
      'Mediante un procedimiento técnico-jurídico se verifica que la solicitud de reexportación o traslado de maquinaria, equipo o bienes amparados al régimen de zonas francas y de comercialización cumpla la normativa laboral: obligaciones patronales, protección de derechos de las personas trabajadoras e inexistencia de conflictos o procedimientos pendientes, conforme a la Ley de Zonas Francas y demás normativa aplicable.',
    requisitos: [
      'Escrito dirigido al Director General de Inspección de Trabajo, con los requisitos del art. 71 de la LPA.',
      'Fotocopias certificadas de documentos de acreditación del solicitante.',
      'Documento Único de Identidad certificado (DUI).',
      'Tarjeta de Identificación Tributaria certificada de la sociedad (NIT).',
      'Fotocopia de la declaración de mercancía de la maquinaria.',
      'Fotocopias de solvencias del ISSS, AFP Confía, AFP Crecer e IPSFA.',
    ],
    tiempoRespuesta: '9 meses',
    usuario: 'Parte empleadora',
    responsables: 'Colaborador jurídico de la Dirección de Inspección de Trabajo',
  },
  'aviso de sustitucion patronal': {
    nombre: 'Aviso de sustitución patronal',
    descripcionCorta: 'Notifica a la DGIT el cambio de patrono para proteger la continuidad de la relación de trabajo.',
    descripcion:
      'Garantiza que las personas trabajadoras sean informadas de la sustitución del patrono, mediante notificación formal a la Dirección General de Inspección de Trabajo, a fin de proteger sus derechos laborales y la continuidad de la relación de trabajo conforme a la normativa vigente.',
    requisitos: [
      'Escrito dirigido al Director General de Inspección de Trabajo, con los requisitos del art. 71 de la LPA, incluyendo generales de las personas trabajadoras involucradas y la ubicación precisa del centro de trabajo.',
      'Fotocopias certificadas de documentos de acreditación del solicitante, y medio electrónico y físico para notificaciones.',
      'Contratos individuales de trabajo. Si no se remitió el tercer ejemplar a la Dirección General de Trabajo (art. 18 del Código de Trabajo), anexar ejemplar del contrato de las personas involucradas en la sustitución patronal.',
    ],
    usuario: 'Parte empleadora',
    responsables: 'Colaborador jurídico de la Dirección de Inspección de Trabajo',
  },
  'autorizacion de suspension disciplinaria a trabajador a': {
    nombre: 'Autorización de suspensión disciplinaria',
    descripcionCorta: 'Autoriza la suspensión disciplinaria sin goce de salario, hasta por treinta días, previa calificación de motivos.',
    descripcion:
      'Autoriza al patrono la suspensión disciplinaria sin goce de salario de la persona trabajadora, hasta por un plazo no mayor de treinta días, previa calificación de los motivos.',
    usuario: 'Parte empleadora',
    responsables: 'Colaborador jurídico de la Dirección de Inspección de Trabajo',
  },
  'calificacion de labores agropecuarias': {
    nombre: 'Calificación de labores agropecuarias',
    descripcionCorta: 'Determina si las funciones de la persona trabajadora son agrícolas, mediante inspección y resolución.',
    descripcion:
      'Determina si las funciones de la persona trabajadora son agrícolas o no, a partir de una inspección en el centro de trabajo y de la resolución del Director General de Inspección de Trabajo.',
    procesoTexto:
      '1. Se realiza una inspección especial en el centro de trabajo y se entrevista a la persona trabajadora para determinar si sus funciones son agrícolas.\n2. Se remite informe al Director General de Inspección de Trabajo para calificar la labor.\n3. Se notifica a la parte solicitante la resolución final del expediente.',
    requisitos: [
      'Escrito dirigido al Director General de Inspección de Trabajo solicitando la calificación de labores agrícolas de la parte trabajadora.',
    ],
    usuario: 'Parte trabajadora',
    responsables: 'Colaborador administrativo',
  },
  'procedimiento administrativo sancionador': {
    nombre: 'Procedimiento administrativo sancionador',
    descripcionCorta: 'Aplica el procedimiento sancionador por infracciones a la normativa laboral.',
    descripcion: 'Aplica el procedimiento administrativo sancionador por infracciones a la normativa laboral.',
    tiempoRespuesta: '9 meses para concluir el procedimiento (art. 89 LPA)',
    usuario: 'Parte empleadora o administrado',
  },
  'resolucion de recursos administrativos apelacion y extraordinario de revision': {
    nombre: 'Recursos administrativos (apelación y revisión extraordinaria)',
    descripcionCorta: 'Resuelve recursos de apelación y extraordinario de revisión contra actos de la DGIT.',
    descripcion:
      'Aplica la normativa a los recursos que interpone la parte empleadora contra actos administrativos que considera le causan agravio.',
    tiempoRespuesta: '1 mes para resolver el recurso de apelación (art. 135 LPA)',
    usuario: 'Parte empleadora o administrado',
  },
  'dar seguimiento a los procesos contenciosos administrativos en los que el personal de este ministerio ha sido demandando en el marco de las actuaciones como funcionarios de esta institucion': {
    nombre: 'Seguimiento a procesos contenciosos administrativos',
    descripcionCorta: 'Seguimiento interno de juicios contencioso-administrativos contra funcionarios de la DGIT.',
    descripcion:
      'Da respuesta a los juicios contencioso-administrativos sobre la legalidad de actos dictados en segunda instancia, en coordinación con la persona designada para la procuración de estos casos. No es un trámite ciudadano.',
    tiempoRespuesta:
      'Plazos procesales: 3 días para pronunciarse sobre medidas cautelares; 5 días para envío del expediente administrativo; 10 días para contestar la demanda. El juez señala audiencia inicial y probatoria, y dispone de 30 días para dictar sentencia.',
    usuario: 'Representante legal de la sociedad o persona natural propietaria del lugar de trabajo',
    responsables: 'Asesor de litigios contratado para representar a los funcionarios demandados',
  },
  'calculos de indemnizacion': {
    nombre: 'Cálculo de indemnización',
    descripcionCorta: 'Asesora y elabora el cálculo de indemnización por despido, vacaciones, aguinaldo y otras prestaciones de ley.',
    descripcion:
      'Asesora y elabora cálculos de indemnización por despido, indemnizaciones anuales, vacaciones, aguinaldo y otras prestaciones de ley.',
    usuario: 'Persona trabajadora, empleadora o tercero autorizado',
    responsables: 'Colaboradores de la Unidad de Liquidación Laboral',
    requisitos: [
      'DUI, pasaporte o residencia.',
      'Razón social de la empresa o de la persona natural empleadora.',
      'Fecha de firma de contrato o de ingreso a la empresa.',
      'Fecha en que fue efectivo el despido (último día que trabajó).',
      'Salario mensual que devengaba al momento del despido.',
      'Comisiones de los 6 meses anteriores a la fecha del cálculo (si gana comisión).',
      'Saber en cuántos periodos goza las vacaciones y si han sido pagadas.',
      'Si fue pagado el aguinaldo.',
    ],
  },
  'calculos para la prestacion de renuncia voluntaria decreto 592': {
    nombre: 'Cálculo de prestación por renuncia voluntaria (D.L. 592)',
    descripcionCorta: 'Asesora y elabora el cálculo de la prestación por renuncia voluntaria en empresa privada (D.L. 592).',
    descripcion: 'Asesora y elabora cálculos por renuncia voluntaria en empresa privada, conforme al Decreto Legislativo 592.',
    usuario: 'Persona trabajadora o tercero autorizado',
    responsables: 'Colaboradores de la Unidad de Liquidación Laboral',
    tiempoRespuesta: 'Inmediato',
  },
  'calculos para la prestacion de renuncia voluntaria decreto 593 y decreto 594': {
    nombre: 'Cálculo de prestación por renuncia voluntaria (D.L. 593 y 594)',
    descripcionCorta: 'Asesora y elabora el cálculo de renuncia voluntaria para empleados públicos y municipales.',
    descripcion: 'Asesora y elabora cálculos de prestación por renuncia voluntaria para empleados públicos (D.L. 593) y municipales (D.L. 594).',
    usuario: 'Personas trabajadoras, empleadoras o terceros autorizados',
    responsables: 'Colaboradores de la Unidad de Liquidación Laboral',
  },
  'preaviso laboral de renuncia voluntaria segun decreto 592': {
    nombre: 'Preaviso de renuncia voluntaria (D.L. 592)',
    descripcionCorta: 'Asesora, llena y entrega el preaviso laboral de renuncia voluntaria según el art. 2 del D.L. 592.',
    descripcion: 'Asesora, llena y entrega el preaviso laboral con los requisitos del art. 2 del Decreto Legislativo 592.',
    usuario: 'Personas trabajadoras o tercero autorizado',
    responsables: 'Colaboradores de la Unidad de Liquidación Laboral',
  },
  'hoja de renunica voluntaria segun decreto 592': {
    nombre: 'Hoja de renuncia voluntaria (D.L. 592)',
    descripcionCorta: 'Asesora, llena y entrega la hoja de renuncia voluntaria del sector privado (D.L. 592).',
    descripcion: 'Asesora, llena y entrega la hoja de renuncia voluntaria conforme al Decreto Legislativo 592.',
    usuario: 'Personas trabajadoras o tercero autorizado',
    responsables: 'Colaboradores de la Unidad de Liquidación Laboral',
    tiempoRespuesta: 'Inmediato',
  },
  'hoja de renunica voluntaria segun decreto 593': {
    nombre: 'Hoja de renuncia voluntaria (D.L. 593)',
    descripcionCorta: 'Asesora, llena y entrega la hoja de renuncia voluntaria de empleados públicos (D.L. 593).',
    descripcion: 'Asesora, llena y entrega la hoja de renuncia voluntaria conforme al Decreto Legislativo 593.',
    usuario: 'Personas trabajadoras o tercero autorizado',
    responsables: 'Colaboradores de la Unidad de Liquidación Laboral',
    tiempoRespuesta: 'Inmediato',
  },
  'hoja de renuncia voluntaria segun decreto 594': {
    nombre: 'Hoja de renuncia voluntaria (D.L. 594)',
    descripcionCorta: 'Asesora, llena y entrega la hoja de renuncia voluntaria de empleados municipales (D.L. 594).',
    descripcion: 'Asesora, llena y entrega la hoja de renuncia voluntaria conforme al Decreto Legislativo 594.',
    usuario: 'Personas trabajadoras o tercero autorizado',
    responsables: 'Colaboradores de la Unidad de Liquidación Laboral',
    tiempoRespuesta: 'Inmediato',
  },
  'hoja de terminacion de contrato segun decreto 402': {
    nombre: 'Hoja de terminación de contrato (D.L. 402)',
    descripcionCorta: 'Asesora, llena y entrega la hoja de terminación de contrato conforme al D.L. 402.',
    descripcion: 'Asesora, llena y entrega la hoja de terminación de contrato conforme al Decreto Legislativo 402.',
    usuario: 'Personas trabajadoras o tercero autorizado',
    responsables: 'Colaboradores de la Unidad de Liquidación Laboral',
    tiempoRespuesta: 'Inmediato',
  },
  'calculos especiales': {
    nombre: 'Cálculos especiales (fuero sindical o de maternidad)',
    descripcionCorta: 'Asesora y elabora cálculos para personas con fuero sindical o de maternidad.',
    descripcion: 'Asesora y elabora cálculos para personas con fuero sindical o de maternidad.',
    usuario: 'Persona trabajadora, empleadora o tercero autorizado',
    responsables: 'Colaboradores de la Unidad de Liquidación Laboral',
    tiempoRespuesta: 'Inmediato',
  },
  'inscripcion y actualizacion de persona natural': {
    nombre: 'Inscripción y actualización de persona natural',
    descripcionCorta: 'Inscribe o actualiza al empleador persona natural en el registro de centros de trabajo (Oportunidades).',
    descripcion:
      'Cumple la obligación legal de tener inscrito el establecimiento o empresa en los registros respectivos, para persona natural, en el sistema Oportunidades.',
    requisitos: [
      'Registro de la información de inscripción y actualización de empleadores en el sistema informático Oportunidades.',
    ],
    tiempoRespuesta: '10 días hábiles para prevenir al solicitante a fin de que subsane observaciones (art. 89 LPA)',
    usuario: 'Parte empleadora',
    modalidad: 'Presencial (retiro del certificado de inscripción, actualización o modificación)',
  },
  'inscripcion y actualizacion de persona juridica': {
    nombre: 'Inscripción y actualización de persona jurídica',
    descripcionCorta: 'Inscribe o actualiza a la sociedad o persona jurídica en el registro de centros de trabajo (Oportunidades).',
    descripcion:
      'Cumple la obligación legal de tener inscrito el establecimiento o empresa en los registros respectivos, para persona jurídica, en el sistema Oportunidades.',
    requisitos: [
      'Registro de la información de inscripción y actualización de empleadores en el sistema informático Oportunidades.',
    ],
    tiempoRespuesta: '10 días hábiles para prevenir al solicitante a fin de que subsane observaciones (art. 89 LPA)',
    usuario: 'Parte empleadora',
    modalidad: 'Presencial (retiro del certificado de inscripción, actualización o modificación)',
  },
  'aprobar libros de asistencia': {
    nombre: 'Aprobación de libros de asistencia',
    descripcionCorta: 'Aprueba los libros de asistencia en los que el empleador registra la jornada diaria.',
    descripcion:
      'Aprueba los libros de asistencia de personal que presentan las personas empleadoras para registrar la jornada laboral diaria de las personas trabajadoras a su cargo.',
    requisitos: [
      'Solicitud de aprobación, de conformidad con el art. 71 de la LPA.',
      'Libro de asistencia de personal.',
    ],
    tiempoRespuesta: '10 días',
    usuario: 'Persona empleadora',
  },
  'certificacion de documentos o expediente': {
    nombre: 'Certificación de documentos o expediente',
    descripcionCorta: 'Entrega fotocopia certificada del expediente o documentos a quien acredite interés legítimo.',
    descripcion: 'Entrega fotocopia certificada a quien lo solicite, debidamente acreditado.',
    tiempoRespuesta: '10 días hábiles (art. 7 LPA)',
    usuario: 'Parte solicitante',
  },
  'denuncia anonima': {
    nombre: 'Denuncia anónima',
    descripcionCorta: 'Recibe denuncias confidenciales sobre posibles vulneraciones a derechos laborales.',
    descripcion:
      'Recibe denuncias de posibles vulneraciones a los derechos laborales, de forma confidencial y segura, para reportar irregularidades en el trabajo.',
    requisitos: ['DUI o pasaporte, solo para registrar la atención recibida.'],
    usuario: 'Persona trabajadora o tercero',
  },
  'acesoria laboral': {
    nombre: 'Asesoría laboral',
    descripcionCorta: 'Orienta sobre derechos y deberes laborales a trabajadores y empleadores.',
    descripcion:
      'Brinda orientación sobre derechos y deberes laborales, tanto a personas trabajadoras como empleadoras, para promover relaciones laborales justas y conforme a la ley.',
    requisitos: ['DUI o pasaporte, solo para registrar la atención recibida.'],
    usuario: 'Persona trabajadora o tercero',
  },
  'emision de solvencia o constancia de cumplimiento de normativa laboral': {
    nombre: 'Solvencia de cumplimiento de normativa laboral',
    descripcionCorta: 'Constancia de que no hay trámites abiertos sobre cumplimiento de normativa laboral.',
    descripcion:
      'A solicitud de parte interesada, el Ministerio verifica en sus registros si existen trámites o diligencias sobre cumplimiento de normativa laboral y, de no haberlos, emite la solvencia o constancia correspondiente.',
    tiempoRespuesta: '15 días hábiles (art. 86 ordinal 3.º LPA)',
    usuario: 'Parte solicitante',
  },
  'emision de solvencia o constancia de cumplimiento de normativa laboral incuyendio los casos de verificacion de la ley especial de inclusion de personas con discapacidad ley vigente': {
    nombre: 'Solvencia de normativa laboral e inclusión de personas con discapacidad',
    descripcionCorta: 'Constancia de cumplimiento laboral, incluida la contratación de personas con discapacidad.',
    descripcion:
      'A solicitud de parte interesada, el Ministerio verifica el cumplimiento de la obligación patronal de contratación de personas con discapacidad, conforme a la Ley Especial de Inclusión de Personas con Discapacidad, y emite la solvencia o constancia correspondiente.',
    tiempoRespuesta: '15 días hábiles (art. 86 ordinal 3.º LPA)',
    usuario: 'Parte solicitante',
  },
  'solicitud de intervencion conciliatoria por conflictos individuales': {
    nombre: 'Intervención conciliatoria por conflictos individuales',
    descripcionCorta: 'Avenimiento entre las partes para acordar la solución de un conflicto laboral individual.',
    descripcion: 'Aviene a las partes para que lleguen a un acuerdo satisfactorio de un conflicto laboral individual.',
    tiempoRespuesta: '15 días hábiles',
    usuario: 'Personas trabajadoras, empleadoras y organizaciones',
  },
  'solicitud de audiencia conciliatoria por sindicatos y trabajadores': {
    nombre: 'Audiencia conciliatoria por sindicatos y trabajadores',
    descripcionCorta: 'Facilita el diálogo conciliatorio entre sindicato, trabajadores y parte patronal.',
    descripcion:
      'Facilita, por medio de la conciliación, el diálogo para que las partes involucradas encuentren soluciones que beneficien a ambas.',
    usuario: 'Personas trabajadoras, empleadoras y sindicatos',
  },
  'celebraciones y revisiones de contratos colectivos de trabajo': {
    nombre: 'Celebración y revisión de contratos colectivos',
    descripcionCorta: 'Acompaña las etapas legales de celebración o revisión del contrato colectivo entre sindicato y patronal.',
    descripcion:
      'Facilita la celebración y la revisión de contratos colectivos de trabajo entre sindicatos y la parte patronal, por medio de las etapas que la ley establece para ambas partes.',
    usuario: 'Sindicato y parte empleadora',
  },
  'capacitar a empleadores privados e instituciones oficiales autonomas en la correcta elaboracion de proyectos de reglamentos internos de trabajo': {
    nombre: 'Capacitación en reglamentos internos de trabajo',
    descripcionCorta: 'Capacita a empleadores e instituciones autónomas para elaborar proyectos de reglamento interno.',
    descripcion:
      'Da los insumos necesarios para elaborar proyectos de reglamentos internos de trabajo que cumplan los requisitos legales exigidos para su aprobación.',
    requisitos: [
      'Llamar al teléfono de la Unidad de Reglamentos Internos de Trabajo para inscribirse.',
      'Confirmar asistencia cuando se envía el material y el enlace de la capacitación, mediante acuse de recibido.',
    ],
    tiempoRespuesta: 'Las capacitaciones se realizan cada seis meses',
    usuario: 'Empleadores privados e instituciones oficiales autónomas',
    modalidad: 'Presencial y en línea',
  },
  'asesorar a usuarios en la correcta elaboracion de proyectos de reglamentos internos de trabajo': {
    nombre: 'Asesoría en reglamentos internos de trabajo',
    descripcionCorta: 'Orienta consultas sobre trámites de aprobación de reglamentos internos de trabajo.',
    descripcion:
      'Evacua las consultas frecuentes de quienes usan los servicios de reglamentos internos, para orientar el trámite correcto de cada diligencia que se ventila en la unidad.',
    requisitos: [
      'Llamar al teléfono de la Unidad de Reglamentos Internos de Trabajo.',
      'Presentarse en la unidad para realizar las consultas.',
      'Presentar copia certificada o simple de la documentación que acredite la calidad en que consulta (cuando se trate de una sociedad o lugar de trabajo específico).',
    ],
    tiempoRespuesta: 'Inmediato',
    usuario: 'Empleadores privados e instituciones oficiales autónomas con trámite o que deseen presentarlo; asimismo estudiantes',
    modalidad: 'Presencial y teléfono',
  },
  'aprobar proyectos de reglamentos internos de trabajo': {
    nombre: 'Aprobación de reglamentos internos de trabajo',
    descripcionCorta: 'Estudia y aprueba proyectos de reglamento interno de trabajo conforme a la ley.',
    descripcion:
      'Estudia cada solicitud de aprobación de reglamento interno de trabajo para verificar el cumplimiento de las disposiciones legales que regulan su contenido.',
    usuario: 'Empleadores privados e instituciones oficiales autónomas',
  },
  'aprobar horarios de trabajo especiales': {
    nombre: 'Aprobación de horarios de trabajo especiales',
    descripcionCorta: 'Aprueba horarios especiales para que surtan efectos legales.',
    descripcion:
      'Resuelve cada horario de trabajo que debe someterse a la aprobación de la Dirección General de Trabajo, a fin de que surta los efectos legales correspondientes.',
    usuario: 'Empleadores privados e instituciones oficiales autónomas',
  },
  'equiparacion de jornadas en labores peligrosas a las reguladas en el art 162 del codigo de trabajo': {
    nombre: 'Equiparación de jornadas en labores peligrosas',
    descripcionCorta: 'Autoriza o deniega la equiparación de jornada en labores peligrosas (art. 162 del Código de Trabajo).',
    descripcion:
      'Verifica el cumplimiento de los requisitos del art. 162 inciso 4.º del Código de Trabajo para autorizar o denegar la solicitud de equiparación de jornadas en labores peligrosas.',
    usuario: 'Personas empleadoras',
  },
  'autorizar la ampliacion del plazo para el pago de salarios': {
    nombre: 'Ampliación del plazo para el pago de salarios',
    descripcionCorta: 'Resuelve la solicitud de ampliar el plazo para pagar salarios, conforme a la normativa laboral.',
    descripcion: 'Da respuesta a la solicitud de ampliación del plazo para el pago de salario, con base en la normativa laboral.',
    usuario: 'Personas empleadoras',
  },
  'recepcion de contratos individuales de trabajo': {
    nombre: 'Recepción de contratos individuales de trabajo',
    descripcionCorta: 'Recibe en Oportunidades Empresas los contratos individuales que el patrono debe registrar.',
    descripcion: 'Vela por el cumplimiento de derechos y deberes de la parte trabajadora y empleadora mediante el registro de contratos individuales.',
    requisitos: [
      'Registrar a todas las personas empleadas activas que tenga el patrono.',
      'Cargar en PDF una copia del contrato individual de cada persona registrada, en el sistema Oportunidades Empresas.',
      'Notificar a contrato.dgt@mtps.gob.sv el listado de personas trabajadoras registradas con contrato cargado en el sistema.',
    ],
    usuario: 'Personas trabajadoras y empleadoras',
    modalidad: 'En línea',
  },
  'autorizacion de pagos diferidos en casos de renuncias voluntarias': {
    nombre: 'Pagos diferidos por renuncia voluntaria',
    descripcionCorta: 'Autoriza el pago diferido de la prestación por renuncia voluntaria cuando la empresa cumple los requisitos de ley.',
    descripcion:
      'Facilita y determina la forma del pago diferido por renuncia voluntaria a la parte patronal, cuando cumple los requisitos que la misma ley establece.',
    usuario: 'Personas trabajadoras y empleadoras',
    modalidad: 'Presencial',
    requisitos: [
      'La sociedad debe tener como mínimo 10 personas trabajadoras en planilla del ISSS.',
      'Comprobante de pago del servicio.',
      'Escritura de constitución de la sociedad y elección de junta directiva vigente (representante legal).',
      'Poder con el que se acredita el apoderado de la empresa, si aplica.',
      'Escrito de solicitud de autorización de pago diferido, con las generales de las personas trabajadoras incluidas, y la razón del pago por cuotas.',
      'Fotocopias de DUI, hoja de renuncia y preaviso de cada persona trabajadora.',
      'Planillas del ISSS completas y pagadas del mes en que renunciaron.',
      'Resumen de la planilla única de cotizaciones previsionales y de seguridad social, y comprobante de planilla del ISSS.',
      'Balance de la empresa al 31 de diciembre del año anterior, estado de flujo de efectivo u otro documento que compruebe la capacidad económica.',
      'Dirección y correo electrónico de la empresa y de cada persona trabajadora, y número telefónico de cada una.',
    ],
  },
  'solicitud de certificacion de expediente o actas de notificacion de renuncia voluntaria y conciliaciones': {
    nombre: 'Certificación de expediente, actas de renuncia o conciliaciones',
    descripcionCorta: 'Certifica expedientes o actas de notificación de renuncia voluntaria y conciliaciones a las partes.',
    descripcion: 'Certifica la documentación requerida por las personas trabajadoras y empleadoras.',
    requisitos: [
      'El solicitante debe ser una de las partes del proceso. Persona natural: DUI, carné de residente, pasaporte o carné de minoridad. Sociedad: documento que acredite la representación. En su caso, poder conforme al Código Procesal Civil y Mercantil.',
    ],
    usuario: 'Personas trabajadoras y empleadoras',
  },
  'obtencion de personalidad juridica de sindicatos federaciones y confederaciones': {
    nombre: 'Personalidad jurídica de sindicatos, federaciones y confederaciones',
    descripcionCorta: 'Tramita la constitución y el registro de organizaciones sindicales conforme al Código de Trabajo.',
    descripcion:
      'Facilita la constitución de organizaciones sindicales y cumple las funciones que el Código de Trabajo, la Ley de Servicio Civil y demás leyes señalan en cuanto a su régimen y registro.',
    tiempoRespuesta: '30 días hábiles (art. 219 del Código de Trabajo)',
    usuario: 'Personas trabajadoras del sector privado o público que deseen constituir una organización sindical',
  },
  'inscripcion de juntas directivas de organizaciones profesionales legalmente constituidas': {
    nombre: 'Inscripción de juntas directivas de organizaciones profesionales',
    descripcionCorta: 'Inscribe a los miembros electos de la junta directiva de la organización profesional.',
    descripcion: 'Acredita a los miembros electos de la junta directiva de la organización profesional.',
    tiempoRespuesta:
      '20 días hábiles a partir del día siguiente de presentada la solicitud (el plazo se suspende si hay prevención escrita o se libran oficios para mejor proveer)',
    usuario: 'Personas trabajadoras del sector privado o público',
  },
  'modificacion de juntas directivas generales publicas seccionales federales y confederales': {
    nombre: 'Modificación de juntas directivas',
    descripcionCorta: 'Sustituye o llena secretarías vacantes en juntas directivas ya aprobadas.',
    descripcion: 'Modifica a los miembros de juntas directivas aprobadas, ya sea para sustituir o para llenar las secretarías vacantes.',
    tiempoRespuesta:
      '20 días hábiles a partir del día siguiente de presentada la solicitud (el plazo se suspende si hay prevención escrita o se libran oficios para mejor proveer)',
    usuario: 'Personas trabajadoras del sector privado o público',
  },
  'inscripcion de contratos colectivos de trabajo': {
    nombre: 'Inscripción de contratos colectivos de trabajo',
    descripcionCorta: 'Inscribe el contrato colectivo de trabajo en el registro del Departamento de Organizaciones Sociales.',
    descripcion: 'Inscribe los contratos colectivos de trabajo en el registro a cargo del Departamento Nacional de Organizaciones Sociales.',
    usuario: 'Persona trabajadora y empleadora',
  },
  'cancelacion de contratos colectivos de trabajo': {
    nombre: 'Cancelación de contratos colectivos de trabajo',
    descripcionCorta: 'Cancela en el registro el contrato colectivo de trabajo, a aviso de cualquiera de las partes.',
    descripcion: 'Cancela los contratos colectivos de trabajo en el registro del Departamento Nacional de Organizaciones Sociales.',
    usuario: 'Personas trabajadoras y empleadoras',
  },
  'tramitar renuncia sindical': {
    nombre: 'Renuncia sindical',
    descripcionCorta: 'Tramita la renuncia a la organización sindical y resguarda la libertad sindical.',
    descripcion: 'Tramita la renuncia sindical para garantizar el derecho a la libertad sindical.',
    tiempoRespuesta: 'La ley no fija plazo; el Departamento estima entre 25 y 30 días para finalizar el trámite',
    usuario: 'Personas trabajadoras',
    requisitos: [
      'Si el trámite es personal: carta de renuncia dirigida a la junta directiva a la cual se renuncia, boleta de pago reciente, copia de DUI y llenado de la declaración jurada.',
      'Si lo presenta un tercero: declaración jurada ante notario con las generales según DUI, constancia de que se presentó la renuncia ante la junta directiva y fue negada, y autorización a la tercera persona para presentar el escrito al Departamento.',
    ],
  },
  'tramite de descuento sindical': {
    nombre: 'Descuento sindical',
    descripcionCorta: 'Notifica al patrono la nómina de personas afiliadas para el descuento de la cuota sindical.',
    descripcion: 'Notifica al patrono la nómina de las personas trabajadoras que se han afiliado a la organización sindical, para el descuento de la cuota.',
    usuario: 'Personas trabajadoras del sector privado o público',
  },
  'fiscalizacion financiera de asociaciones profesionales': {
    nombre: 'Fiscalización financiera de asociaciones profesionales',
    descripcionCorta: 'Verifica que las asociaciones profesionales lleven contabilidad formal.',
    descripcion: 'Verifica que las asociaciones profesionales lleven contabilidad formal.',
    usuario: 'Personas trabajadoras del sector privado o público',
  },
  'reforma de estatutos de asociaciones profesionales': {
    nombre: 'Reforma de estatutos de asociaciones profesionales',
    descripcionCorta: 'Revisa y aprueba reformas parciales o totales a los estatutos sindicales.',
    descripcion: 'Verifica la legalidad de las reformas y aprueba las realizadas a los estatutos de las asociaciones profesionales.',
    tiempoRespuesta: '20 días hábiles a partir del día siguiente de presentada la solicitud (el plazo se suspende si hay prevención escrita)',
    usuario: 'Personas trabajadoras del sector privado o público',
  },
  'solicitud de certificaciones de diligencias': {
    nombre: 'Certificaciones de diligencias',
    descripcionCorta: 'Certifica documentos o constancias de diligencias a personas trabajadoras y empleadoras.',
    descripcion: 'Certifica la documentación requerida por las personas trabajadoras y empleadoras.',
    usuario: 'Personas trabajadoras y empleadoras',
  },
  'solicitud de notificacion de renuncia voluntaria': {
    nombre: 'Notificación de renuncia voluntaria',
    descripcionCorta: 'Notifica la renuncia voluntaria y atiende incidentes relacionados con el trámite.',
    descripcion: 'Tramita la notificación de renuncia voluntaria e investiga y resuelve los incidentes que se susciten.',
    usuario: 'Personas trabajadoras',
  },
  'autorizacion de libros sindicales': {
    nombre: 'Autorización de libros sindicales',
    descripcionCorta: 'Autoriza, cierra o repone los libros de finanzas, actas y organización del sindicato.',
    descripcion: 'Autoriza los libros sindicales (finanzas, actas de asamblea, actas de junta directiva y de organización) y asesora a quienes lo soliciten.',
    tiempoRespuesta: 'La ley no fija plazo; si la junta directiva está en trámite, se entregan en 8 días hábiles',
    usuario: 'Sindicatos',
  },
  'intervenir en los centros de trabajo para mediar cuando se suscite una actividad de hecho': {
    nombre: 'Mediación en centros de trabajo por actividad de hecho',
    descripcionCorta: 'Interviene de inmediato para mediar cuando surge una actividad de hecho en el centro de trabajo.',
    descripcion:
      'Facilita, por medio de la conciliación o la intermediación, el diálogo para que las partes encuentren soluciones y se resuelva la diferencia laboral o el conflicto en curso.',
    requisitos: ['Aviso por llamada o por escrito.'],
    tiempoRespuesta: 'Inmediato',
    usuario: 'Sindicatos, personas trabajadoras y empleadoras',
  },
  'asesoria para la constitucion de organizaciones profesionales sindicatos seccionales federaciones y confederaciones': {
    nombre: 'Asesoría para constituir organizaciones profesionales',
    descripcionCorta: 'Orienta la constitución de sindicatos, seccionales, federaciones y confederaciones.',
    descripcion: 'Asesora a personas trabajadoras, estudiantes, abogados o interesadas que soliciten orientación para constituir una organización profesional.',
    requisitos: ['Documento Único de Identidad.'],
    tiempoRespuesta: 'Inmediato',
    usuario: 'Personas trabajadoras del sector privado o público, o personas interesadas que lo soliciten',
  },
  'solicitud de extension de certificaciones': {
    nombre: 'Extensión de certificaciones',
    descripcionCorta: 'Extiende certificación o constancia de documentos emitidos por oficinas de la DGT.',
    descripcion: 'Certifica o da constancia de la documentación requerida por las personas usuarias.',
    requisitos: [
      'Pago del arancel por certificación.',
      'Solicitud física para que se extienda certificación de un documento emitido por cualquiera de las oficinas de la Dirección General de Trabajo.',
    ],
    usuario: 'Personas trabajadoras',
  },
  'acreditacion de peritos y empresas asesoras': {
    nombre: 'Acreditación de peritos y empresas asesoras',
    descripcionCorta: 'Acredita profesionales y sociedades especializadas en seguridad, higiene, ergonomía, medicina del trabajo o psicología laboral.',
    descripcion:
      'Brinda asesoría y revisión de aspectos técnicos que requieren especialización en seguridad ocupacional, higiene ocupacional, ergonomía, medicina del trabajo o psicología laboral.',
    requisitos: [
      'Sociedad o persona profesional con título universitario en la materia y al menos cuatro años de experiencia en ella.',
    ],
    usuario: 'Sociedad o persona profesional con título universitario en la materia y al menos cuatro años de experiencia',
    modalidad: 'Presencial y correo electrónico',
  },
  'peritajes y generadores de vapor': {
    nombre: 'Peritajes de generadores de vapor',
    descripcionCorta: 'Inscribe, retira o actualiza generadores de vapor para un uso y mantenimiento seguros.',
    descripcion:
      'Regula el uso, funcionamiento y mantenimiento de los registros de generadores de vapor, a fin de minimizar los accidentes de trabajo.',
    usuario: 'Peritos especializados en generadores de vapor acreditados por el MTPS',
    modalidad: 'Presencial y correo electrónico',
  },
  'encuestas higienicas': {
    nombre: 'Encuestas higiénicas',
    descripcionCorta: 'Diagnostica las condiciones de seguridad y salud ocupacional en el lugar de trabajo.',
    descripcion: 'Realiza el diagnóstico de las condiciones de seguridad y salud ocupacional del lugar de trabajo.',
    tiempoRespuesta: '5 días calendario',
    usuario: 'Lugares de trabajo',
    modalidad: 'Presencial y correo electrónico',
  },
  'visitas tecnicas de estudios ambientales': {
    nombre: 'Visitas técnicas de estudios ambientales',
    descripcionCorta: 'Califica si el lugar de trabajo realiza labores peligrosas o insalubres.',
    descripcion:
      'Califica al lugar de trabajo en labores peligrosas e insalubres, para apego al Código de Trabajo y a los reglamentos internos de trabajo.',
    tiempoRespuesta: '20 días calendario',
    usuario: 'Lugares de trabajo',
    modalidad: 'Presencial y correo electrónico',
  },
  'medidas sustitutivas': {
    nombre: 'Medidas sustitutivas',
    descripcionCorta: 'Establece medidas sustitutivas al programa de gestión previsto en el art. 8 de la LGPRLT.',
    descripcion: 'Establece las medidas sustitutivas al programa de gestión previstas en el artículo 8 sobre el programa de gestión.',
    usuario: 'Lugares de trabajo',
    modalidad: 'Presencial y correo electrónico',
  },
  'creacion de comite de salud y seguridad ocupacional inicial renovacion o sustitucion de miembros': {
    nombre: 'Comité de salud y seguridad ocupacional',
    descripcionCorta: 'Tramita la creación, renovación o sustitución de miembros del comité de salud y seguridad ocupacional.',
    descripcion: 'Promueve el cumplimiento de la LGPRLT mediante la creación, renovación o sustitución de miembros del comité de salud y seguridad ocupacional.',
    tiempoRespuesta: '20 días calendario',
    usuario: 'Lugares de trabajo',
    modalidad: 'Presencial y correo electrónico',
  },
  'sistema nacional de notificaciones de accidentes de trabajo snnat': {
    nombre: 'Notificación de accidentes de trabajo (SNNAT)',
    descripcionCorta: 'El empleador notifica accidentes laborales en el SNNAT (72 horas; de inmediato si son mortales).',
    descripcion:
      'El empleador debe notificar los accidentes laborales en 72 horas y, en casos mortales, de inmediato. Se genera constancia para las personas trabajadoras afectadas que la requieran, a fin de tramitar la incapacidad y las compensaciones económicas que cubre la empresa.',
    usuario: 'Lugares de trabajo y personas trabajadoras',
    modalidad: 'Presencial y en línea',
  },
  'registro de oferta laboral en el sistema oportunidades': {
    nombre: 'Registro de oferta laboral en Oportunidades',
    descripcionCorta: 'Permite a las empresas publicar vacantes en el sistema Oportunidades para vincular talento.',
    descripcion:
      'Permite a las empresas ingresar y registrar ofertas laborales en el sistema Oportunidades, orientando la gestión y vinculación de talento humano. Los empleadores pueden registrar información detallada de las vacantes disponibles.',
    usuario: 'Empresas',
    modalidad: 'Presencial y en línea',
  },
  'inscripcion de buscadores de empleo en el sistema oportunidades': {
    nombre: 'Inscripción de buscadores de empleo en Oportunidades',
    descripcionCorta: 'Inscribe el perfil de quien busca empleo para conectarlo con vacantes en Oportunidades.',
    descripcion:
      'Permite inscribirse en la plataforma que conecta a quienes buscan empleo con las oportunidades disponibles. Es una forma sencilla de registrar perfil y habilidades para que las empresas los consideren en sus procesos.',
    requisitos: [
      'Documento Único de Identidad (DUI).',
      'Correo electrónico activo.',
      'Dispositivo para la inscripción (teléfono, tableta o computadora).',
    ],
    usuario: 'Personas buscadoras de empleo',
    modalidad: 'Presencial y en línea',
  },
  'orientacion laboral': {
    nombre: 'Orientación laboral',
    descripcionCorta: 'Ayuda a identificar habilidades, mejorar el perfil y tomar decisiones de carrera.',
    descripcion:
      'Apoya u orienta a las personas buscadoras de empleo a identificar sus habilidades, intereses y metas profesionales; además, brinda asesoramiento para explorar opciones de carrera, mejorar el perfil laboral y tomar decisiones informadas sobre el futuro ocupacional.',
    requisitos: [
      'Interés de la persona buscadora de empleo por crear un perfil laboral acorde a sus competencias y mejorar su empleabilidad.',
    ],
    usuario: 'Personas buscadoras de empleo',
    modalidad: 'Presencial y en línea',
  },
  'atencion a emprendedores': {
    nombre: 'Atención a emprendedores',
    descripcionCorta: 'Fortalece emprendimientos con formación y encuentros comerciales.',
    descripcion:
      'Fortalece los emprendimientos mediante procesos formativos y la participación en Encuentros Comerciales de Emprendedores.',
    requisitos: [
      'Ser mayor de 18 años.',
      'Tener un emprendimiento activo y bien definido.',
      'Acercarse a la oficina departamental del municipio donde reside.',
    ],
    tiempoRespuesta:
      'Inscripción del emprendedor: de 30 minutos a 1 hora. Espera hasta la primera participación en ECE: 1 mes. Primera reunión informativa: 4 horas.',
    usuario: 'Personas emprendedoras',
    modalidad: 'Presencial',
  },
  'intermediacion laboral': {
    nombre: 'Intermediación laboral',
    descripcionCorta: 'Preselecciona y selecciona candidaturas para empresas que necesitan talento.',
    descripcion: 'Ejecuta acciones de preselección y selección de candidaturas para las empresas que necesitan talento humano.',
    requisitos: [
      'Hoja de vida actualizada.',
      'Título de nivel académico, certificados de capacitaciones y referencias laborales.',
    ],
    usuario: 'Personas buscadoras de empleo',
    modalidad: 'Presencial y en línea',
  },
  'autorizacion de contratos de aprendizaje': {
    nombre: 'Autorización de contratos de aprendizaje',
    descripcionCorta: 'Aprueba contratos de aprendices para que la formación práctica cumpla la normativa vigente.',
    descripcion:
      'Aprueba formalmente la contratación de aprendices. El trámite asegura que los contratos cumplan la normativa vigente y permite que jóvenes o personas en formación adquieran experiencia práctica en un entorno laboral.',
    requisitos: [
      'Solicitud de autorización de contrato de aprendizaje.',
      'Copia de constitución de la sociedad.',
      'Copia de NIT.',
      'Credencial vigente.',
      'Poder vigente, si hay apoderados.',
      'Copia de DUI del aprendiz y del apoderado.',
      'Contrato de trabajo suscrito por ambas partes.',
    ],
    usuario: 'Empresas formadoras y centros de formación',
    modalidad: 'Presencial',
  },
  'autorizacion de credencial para trabajador adolescente habilitado': {
    nombre: 'Credencial de trabajador adolescente habilitado',
    descripcionCorta: 'Autoriza la credencial para que el adolescente trabaje en condiciones seguras y legales.',
    descripcion:
      'Certifica que la persona adolescente cumple los requisitos y permisos necesarios para desempeñar actividades laborales, y garantiza que el trabajo se realiza en condiciones seguras y legales.',
    requisitos: [
      'Solicitud de autorización de credencial de trabajador adolescente.',
      'Partida de nacimiento del adolescente, original y reciente.',
      'Constancia de estudios original y actualizada, o fotocopia de diploma y título de bachillerato.',
      'Exámenes médicos.',
      'Certificado médico.',
      'Hoja patronal completa, firmada y sellada por la empresa.',
      'Acta de autorización de contratación.',
    ],
    usuario: 'Personas adolescentes acompañadas de padre, madre, tutor o representante legal',
    modalidad: 'Presencial',
  },
  'gestion de solicitud de evaluacion para certificacion de discapacidad con fines laborales isri o isss': {
    nombre: 'Gestión de certificación de discapacidad con fines laborales',
    descripcionCorta: 'Gestiona ante el ISSS o el ISRI la evaluación para certificar discapacidad con fines laborales.',
    descripcion:
      'Brinda apoyo a las personas usuarias de los servicios de empleo que tienen alguna discapacidad, gestionando la solicitud de evaluación ante el ISSS o el ISRI. El MTPS no emite la certificación: solo tramita la solicitud.',
    tiempoRespuesta:
      'Gestión de la solicitud en el MTPS: de 3 a 5 días hábiles. Emisión de la certificación por el ISSS: aproximadamente 6 meses. En el ISRI, la evaluación demora de 5 a 10 días hábiles y la certificación se otorga el mismo día de la evaluación.',
    usuario: 'Personas con discapacidad',
    modalidad: 'Presencial',
  },
  'atencion a personas migrantes retornadas en la gerencia de atencion al migrante gami': {
    nombre: 'Atención a personas migrantes retornadas (GAMI)',
    descripcionCorta: 'Apoya la reintegración laboral de personas retornadas (orientación, emprendimiento y apoyo psicosocial).',
    descripcion:
      'Brinda apoyo a las personas retornadas en su reintegración laboral, a través de orientación e intermediación laboral, asesoría en emprendimiento, certificación de competencias y apoyo psicosocial.',
    requisitos: [
      'Ser persona migrante retornada.',
      'Inscripción en el sistema Oportunidades: DUI, correo electrónico activo y dispositivo (teléfono, tableta o computadora).',
    ],
    usuario: 'Personas migrantes retornadas',
    modalidad: 'Presencial',
  },
  'autorizacion de permiso de trabajo temporal para trabajador extranjero no centroamericano y alteracion de porcentajes': {
    nombre: 'Permiso de trabajo para extranjero no centroamericano',
    descripcionCorta: 'Autoriza residencia temporal para laborar y, en su caso, la alteración del porcentaje de personal extranjero.',
    descripcion:
      'Autoriza a empleadores a solicitar residencia temporal con permiso para laborar, y así contratar personal extranjero. Además, autoriza contratar más del 10 % de personas extranjeras cuando sea difícil o imposible sustituirlas con personal nacional.',
    tiempoRespuesta: '30 días hábiles (LPA: 20 días; Ley Especial de Migración y Extranjería: 30 días)',
    usuario: 'Empresas mercantiles, ONG, asociaciones sin fines de lucro, federaciones deportivas, iglesias, personas naturales y autónomas, entre otras',
    modalidad: 'Presencial',
    requisitos: [
      'Solicitud de permiso de trabajo para extranjero con firmas autenticadas, relacionando la personería jurídica completa (F1).',
      'Copia de la personería jurídica completa y documentos personales del representante patronal o legal.',
      'Un ejemplar del contrato individual de trabajo firmado por las partes.',
      'Copia de la planilla de pago de salarios del último mes. Si hay más de 50 personas trabajadoras, un resumen con el total de salarios y el número de personas extranjeras contratadas.',
      'Copia de la última planilla de cotización al ISSS.',
      'Copia de la última planilla de cotización de la AFP correspondiente.',
      'Copia vigente del pasaporte de la persona extranjera.',
      'Copia de NIT de la persona extranjera.',
      'Hoja de vida de la persona extranjera, con experiencia laboral y países donde ha trabajado.',
      'Atestados académicos, títulos, diplomas y constancias de experiencia, con apostilla o firma autenticada de sede diplomática con trámite de Cancillería de El Salvador.',
    ],
  },
  'programa de migracion laboral': {
    nombre: 'Programa de migración laboral',
    descripcionCorta: 'Articula empleo temporal en el exterior por migración regular, ordenada y segura.',
    descripcion:
      'Articula la intermediación laboral con empresas internacionales para personas salvadoreñas, a través de la migración regular, ordenada y segura hacia países donde se identifiquen oportunidades de empleo.',
    usuario: 'Personas buscadoras de empleo temporal en el exterior',
    modalidad: 'Presencial y en línea',
  },
  'realizar intermediacion de empleo': {
    nombre: 'Intermediación de empleo',
    descripcionCorta: 'Acerca ofertas de empresas y personas demandantes de empleo.',
    descripcion:
      'Acerca a empresas oferentes y a personas demandantes de empleo, a fin de que puedan establecer relaciones que satisfagan sus necesidades. Alta mínima del resumen DGE; completar requisitos en la ficha.',
    usuario: 'Persona buscadora de empleo',
  },
  'realizacion de ferias de autoempleo': {
    nombre: 'Ferias de autoempleo',
    descripcionCorta: 'Promueve ferias para comercializar productos de poblaciones en situación de vulnerabilidad y emprendedores.',
    descripcion:
      'Promueve la participación de mujeres y hombres adultos mayores, personas con discapacidad, jóvenes, mujeres jefas de hogar y personas emprendedoras en actividades que generen oportunidades de comercializar sus productos y obtener un ingreso económico.',
    usuario: 'Personas con discapacidad, adultas mayores, jóvenes y mujeres jefas de hogar',
  },
  'brindar formacion para el empleo a traves del aprendizaje': {
    nombre: 'Formación para el empleo mediante aprendizaje',
    descripcionCorta: 'Sensibiliza al sector empresarial para ofrecer oportunidades reales de formación de aprendices.',
    descripcion: 'Sensibiliza al sector empresarial para que proporcione oportunidades reales de formación mediante el aprendizaje.',
    usuario: 'Personas aprendices',
  },
  'extender permisos de trabajo para la persona adolescente': {
    nombre: 'Permiso de trabajo para persona adolescente',
    descripcionCorta: 'Autoriza el trabajo de adolescentes de 14 a 17 años en labores adecuadas a su desarrollo.',
    descripcion:
      'Extiende autorizaciones de trabajo a adolescentes de 14 a 17 años, en labores adecuadas a su desarrollo físico, intelectual, mental y moral.',
    usuario: 'Persona adolescente',
  },
  'concesion de permiso a trabajadores migrantes': {
    nombre: 'Permiso de trabajo a trabajadores migrantes',
    descripcionCorta: 'Concede permiso de trabajo a personas extranjeras cuya parte empleadora pide residencia temporal.',
    descripcion:
      'Concede permiso de trabajo a personas de origen extranjero cuyos empleadores solicitan residencia temporal con autorización para trabajar.',
    usuario: 'Parte empleadora',
  },
}

export function aplicarRedaccion(servicios) {
  return servicios.map((s) => {
    const original = s.nombre
    const claves = [s.nombre, ...(Array.isArray(s.aliasNombres) ? s.aliasNombres : [])]
    const o = claves.map((c) => OVR[fold(c)]).find(Boolean) || {}
    const nombre = o.nombre || tituloServicio(original)
    const descripcion = o.descripcion || capitalizar(arreglarOrtografia(s.descripcion))
    const descripcionCorta = o.descripcionCorta || primeraFrase(descripcion, 200)
    const requisitos = o.requisitos || partirRequisitos(s.requisitos || [])
    const alias = []
    if (fold(original) !== fold(nombre)) alias.push(original)
    const prev = Array.isArray(s.aliasNombres) ? s.aliasNombres : []
    return {
      ...s,
      nombre,
      nombreCorto: nombreCortoDe(nombre),
      descripcionCorta,
      descripcion,
      procesoTexto: o.procesoTexto || s.procesoTexto || '',
      usuario: o.usuario || capitalizar(arreglarOrtografia(s.usuario).replace(/\.+$/, '')),
      requisitos,
      tiempoRespuesta: o.tiempoRespuesta || capitalizar(arreglarOrtografia(s.tiempoRespuesta).replace(/\s+/g, ' ')),
      responsables: o.responsables || arreglarOrtografia(s.responsables),
      modalidad: o.modalidad || modalidadLimpia(s.modalidad),
      aliasNombres: [...new Set([...prev, ...alias])].filter((a) => fold(a) !== fold(nombre)),
    }
  })
}

export function aplicarRedaccionSeed(seed) {
  return { ...seed, servicios: aplicarRedaccion(seed.servicios) }
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]
if (isMain) {
  const seed = JSON.parse(readFileSync(JSON_PATH, 'utf8'))
  const next = aplicarRedaccionSeed(seed)
  writeFileSync(JSON_PATH, `${JSON.stringify(next, null, 2)}\n`)
  const largos = next.servicios.filter((s) => s.nombre.length > 90 || s.descripcionCorta.length > 220)
  console.log(
    JSON.stringify(
      {
        servicios: next.servicios.length,
        maxNombre: Math.max(...next.servicios.map((s) => s.nombre.length)),
        maxCorta: Math.max(...next.servicios.map((s) => s.descripcionCorta.length)),
        conAlias: next.servicios.filter((s) => s.aliasNombres.length).length,
        avisosLargos: largos.map((s) => `${s.dir}-${s.num} ${s.nombre.length}/${s.descripcionCorta.length}`),
      },
      null,
      2
    )
  )
}
