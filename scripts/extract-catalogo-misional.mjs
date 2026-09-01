/**
 * Extrae el Excel misional julio 2025 a JSON embebible.
 * Uso: node scripts/extract-catalogo-misional.mjs
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import XLSX from 'xlsx'
import { aplicarRedaccion } from './redactar-catalogo-misional.mjs'

const __dirname = dirname(fileURLToPath(import.meta.url))
const SRC =
  process.argv[2] ||
  'd:/Descargas/CATÁLOGO DE SERVICIOS MTPS ACTUALIZADO JULIO 2025 MISIONALES.xlsx'
const OUT = join(__dirname, '../src/modules/conocimiento/data/catalogoMisionalJulio2025.json')

function n(s) {
  return String(s || '')
    .replace(/\r\n/g, '\n')
    .replace(/\u00a0/g, ' ')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

function fold(s) {
  return n(s)
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

function splitReqs(s) {
  const t = n(s)
  if (!t) return []
  const parts = t
    .split(/\n+(?=(?:[-*•]\s+|\d+[.)]\s+))/)
    .map((x) => x.replace(/^[-*•]\s+/, '').replace(/^\d+[.)]\s+/, '').trim())
    .filter(Boolean)
  return parts.length ? parts : [t]
}

function sanitizeUrl(raw) {
  const u = n(raw).replace(/,+$/, '').trim()
  if (!u || /^(ninguno|no aplica|n\/a)$/i.test(u)) return ''
  const f = fold(u)
  if (f.includes('autenticacion mtps') || f.includes('openid-connect')) {
    if (f.includes('pil empresas') || f.includes('oportunidadempresas') || f.includes('realm empresa')) {
      return 'https://oportunidadempresas.mtps.gob.sv'
    }
    return 'https://oportunidades.mtps.gob.sv'
  }
  if (!/^https?:\/\//i.test(u)) return ''
  try {
    const parsed = new URL(u)
    if (!parsed.hostname.endsWith('mtps.gob.sv') && parsed.hostname !== 'denuncias.mtps.gob.sv') {
      if (parsed.hostname.endsWith('gob.sv')) return `${parsed.origin}${parsed.pathname}`.replace(/\/$/, '')
    }
    return `${parsed.origin}${parsed.pathname === '/' ? '' : parsed.pathname}`.replace(/\/$/, '') || parsed.origin
  } catch {
    return ''
  }
}

function sanitizeCorreo(raw) {
  const t = n(raw)
    .replace(/mtps\.gob\.sb/gi, 'mtps.gob.sv')
    .replace(/\s+@/g, '@')
    .replace(/@\s+/g, '@')
  const found = t.match(/[a-z0-9._%+-]+@mtps\.gob\.sv/gi) || []
  const uniq = [...new Set(found.map((e) => e.toLowerCase()))]
  return uniq.join('; ')
}

function sanitizeTel(raw) {
  return n(raw)
    .replace(/\s+/g, ' ')
    .replace(/\s*\/\s*/g, ' / ')
    .trim()
}

function canales(modalidad, url) {
  const m = fold(modalidad)
  const out = []
  if (/presencial|ambos/.test(m)) out.push('PRESENCIAL')
  if (/correo|email|electr/.test(m)) out.push('CORREO')
  if (url || /linea|en linea|web|ambos/.test(m)) out.push('WEB')
  if (/call center|\b130\b|telefono/.test(m)) out.push('TELEFONO')
  if (!out.length && m) out.push('PRESENCIAL')
  if (!out.includes('TELEFONO')) out.push('TELEFONO')
  return [...new Set(out)]
}

function publico(u) {
  const f = fold(u)
  const emp = /empleador|patron|empresa|parte empleadora|sociedad|lugar(?:es)? de trabajo/.test(f)
  const trab =
    /trabajad|buscador|persona natural|sindicato|ciudadan|adolescente|migrante|emprendedor|discapacidad|retornada/.test(
      f
    )
  if (emp && trab) return 'AMBOS'
  if (emp) return 'EMPLEADOR'
  if (trab) return 'TRABAJADOR'
  return 'AMBOS'
}

function nombreCorto(nombre) {
  const t = n(nombre)
    .replace(/\s+/g, ' ')
    .trim()
  return t.length <= 72 ? t : `${t.slice(0, 69).trim()}…`
}

/** unitKey → definición. parentKey vacío = cuelga de la Dirección. */
const UNITS = [
  { key: 'dgit-indcomercio', dir: 'DGIT', tipo: 'DEPARTAMENTO', nombre: 'Departamento de Inspección de Industria y Comercio', parentKey: '' },
  { key: 'dgit-agro', dir: 'DGIT', tipo: 'DEPARTAMENTO', nombre: 'Departamento de Inspección Agropecuaria', parentKey: '' },
  { key: 'dgit-sancionadora', dir: 'DGIT', tipo: 'OFICINA', nombre: 'Sección Administrativa Sancionadora', parentKey: '' },
  { key: 'dgit-liquidacion', dir: 'DGIT', tipo: 'OFICINA', nombre: 'Unidad de Liquidación Laboral', parentKey: '' },
  { key: 'dgit-registro', dir: 'DGIT', tipo: 'OFICINA', nombre: 'Oficina de Registro de Centros de Trabajo', parentKey: '' },
  { key: 'dgit-recursos', dir: 'DGIT', tipo: 'OFICINA', nombre: 'Unidad de Recursos Administrativos', parentKey: '' },
  { key: 'dgt-indiv', dir: 'DGT', tipo: 'OFICINA', nombre: 'Sección de Resolución de Conflictos Individuales de Trabajo', parentKey: '' },
  { key: 'dgt-colectivos', dir: 'DGT', tipo: 'OFICINA', nombre: 'Sección de Resolución de Conflictos Colectivos', parentKey: '' },
  { key: 'dgt-reglamentos', dir: 'DGT', tipo: 'OFICINA', nombre: 'Unidad de Reglamentos Internos de Trabajo', parentKey: '' },
  { key: 'dgt-orgsociales', dir: 'DGT', tipo: 'DEPARTAMENTO', nombre: 'Departamento Nacional de Organizaciones Sociales', parentKey: '' },
  { key: 'dgt-secretaria', dir: 'DGT', tipo: 'OFICINA', nombre: 'Secretaría de la Dirección General de Trabajo', parentKey: '' },
  { key: 'dgps-dsho', dir: 'DGPS', tipo: 'DEPARTAMENTO', nombre: 'Departamento de Seguridad e Higiene Ocupacional', parentKey: '', existingId: 'DEP-DSHO' },
  { key: 'dgps-seguridad', dir: 'DGPS', tipo: 'OFICINA', nombre: 'Sección de Seguridad Ocupacional', parentKey: 'dgps-dsho' },
  { key: 'dgps-higiene', dir: 'DGPS', tipo: 'OFICINA', nombre: 'Sección de Higiene Ocupacional', parentKey: 'dgps-dsho' },
  { key: 'dgps-prevencion', dir: 'DGPS', tipo: 'OFICINA', nombre: 'Sección de Prevención de Riesgos Ocupacionales', parentKey: 'dgps-dsho' },
  { key: 'dge-gestion', dir: 'DGE', tipo: 'OFICINA', nombre: 'Sección de Gestión Empresarial', parentKey: '' },
  { key: 'dge-orientacion', dir: 'DGE', tipo: 'OFICINA', nombre: 'Sección de Orientación Laboral', parentKey: '' },
  { key: 'dge-intermediacion', dir: 'DGE', tipo: 'OFICINA', nombre: 'Sección de Intermediación Laboral', parentKey: '' },
  { key: 'dge-vulnerables', dir: 'DGE', tipo: 'OFICINA', nombre: 'Sección de Atención a Sectores Vulnerables', parentKey: '' },
  { key: 'dge-migrantes', dir: 'DGE', tipo: 'OFICINA', nombre: 'Sección de Trabajadores Migrantes No Centroamericanos', parentKey: '' },
  { key: 'dge-movilidad', dir: 'DGE', tipo: 'OFICINA', nombre: 'Unidad de Movilidad Laboral', parentKey: '' },
]

function matchUnit(dir, depto) {
  const f = fold(depto)
  if (!f) return ''
  if (/regional|departamental/.test(f) && !/registro de centros/.test(f)) return ''
  if (/subdirector/.test(f)) return ''
  const rules = [
    [/liquidacion laboral/, 'dgit-liquidacion'],
    [/agropecuaria/, 'dgit-agro'],
    [/industria y comercio|industr/, 'dgit-indcomercio'],
    [/sancionadora/, 'dgit-sancionadora'],
    [/recursos administrativos/, 'dgit-recursos'],
    [/registro de centros/, 'dgit-registro'],
    [/conflictos individuales/, 'dgt-indiv'],
    [/conflictos colectivos/, 'dgt-colectivos'],
    [/reglamentos internos/, 'dgt-reglamentos'],
    [/organizaciones sociales/, 'dgt-orgsociales'],
    [/secretaria/, 'dgt-secretaria'],
    [/prevencion de riesgos/, 'dgps-prevencion'],
    [/higiene ocupacional/, 'dgps-higiene'],
    [/seguridad ocupacional/, 'dgps-seguridad'],
    [/seguridad e higiene/, 'dgps-dsho'],
    [/gestion empresarial/, 'dge-gestion'],
    [/orientacion laboral/, 'dge-orientacion'],
    [/intermediacion laboral/, 'dge-intermediacion'],
    [/sectores vulnerables/, 'dge-vulnerables'],
    [/migrates|migrantes no centro/, 'dge-migrantes'],
    [/movilidad laboral/, 'dge-movilidad'],
  ]
  for (const [re, key] of rules) {
    if (re.test(f) && UNITS.some((u) => u.key === key && u.dir === dir)) return key
  }
  return ''
}

function tramiteCod(dir, nombre) {
  const f = fold(nombre)
  if (dir === 'DGIT') {
    if (/inspeccion especial/.test(f) || /^denuncia anonima$/.test(f)) return 'AUDI_INSPE'
  }
  if (dir === 'DGT') {
    if (/conflictos individuales|intervencion conciliatoria/.test(f)) return 'AUDI_INDIV'
    if (/sindicatos y trabajadores|conflictos colectivos economicos/.test(f) && /audiencia/.test(f))
      return 'AUDI_COLEC'
    if (/reglamento interno/.test(f)) return 'REG_INTERNO'
    if (/organizaciones profesionales|juntas directivas|sindicatos, federaciones/.test(f))
      return 'ORG_SOCIALES'
    if (/recepcion de contratos individuales|extension de certificaciones/.test(f)) return 'SECRETARIA'
    if (/inscripcion de contratos colectivos|cancelacion de contratos colectivos|celebraciones y revisiones de contratos/.test(f))
      return 'CONTRATOS'
  }
  if (dir === 'DGPS') {
    if (/comite de salud y seguridad|csso/.test(f)) return 'CSSO_DOCS'
  }
  if (dir === 'DGE') {
    if (/registro de oferta laboral/.test(f)) return 'GEST_EMPRESA'
    if (/atencion a emprendedores/.test(f)) return 'EMPRENDIMIENTO'
    if (/programa de migracion laboral/.test(f)) return 'MIGRA_LABOR'
  }
  return ''
}

function taxonomia(dir, nombre) {
  if (dir !== 'DGIT') return ''
  const f = fold(nombre)
  if (/denuncia/.test(f) || /inspeccion especial/.test(f)) return 'DENUNCIA'
  if (/asesor/.test(f)) return 'CONSULTA'
  if (/solvencia|constancia|certificacion|inscripcion/.test(f)) return 'SOLICITUD'
  if (/calculo|renuncia|liquidacion/.test(f)) return 'CONSULTA'
  return 'SOLICITUD'
}

function esInterno(nombre) {
  return /contencioso administrativo|demandando/.test(fold(nombre))
}

function esStubDge(dir, reqs, depto, tiempo, correo, seenComplete) {
  return dir === 'DGE' && seenComplete && !reqs.length && !n(depto) && !n(tiempo) && !n(correo)
}

const wb = XLSX.readFile(SRC, { raw: false })
const servicios = []
const avisos = []

for (const sheet of ['DGIT', 'DGT', 'DGPS', 'DGE']) {
  const aoa = XLSX.utils.sheet_to_json(wb.Sheets[sheet], { header: 1, defval: '', raw: false })
  const headerIdx = aoa.findIndex((r) => fold(r[1]).includes('nombre del tramite'))
  if (headerIdx < 0) throw new Error(`Sin encabezado en ${sheet}`)
  const headers = aoa[headerIdx].map((h) => n(h))
  const idx = (re) => headers.findIndex((h) => re.test(fold(h)))
  const c = {
    num: 0,
    nombre: idx(/nombre del tramite/),
    desc: idx(/descripcion/),
    usuario: idx(/usuario/),
    req: idx(/requisito/),
    depto: idx(/seccion|dpto/),
    resp: idx(/responsable/),
    tiempo: idx(/tiempo/),
    tel: idx(/numero|contacto/),
    correo: idx(/correo/),
    modal: idx(/presencial|modalidad/),
    url: idx(/url/),
    extra: idx(/informacion adicional/),
  }
  let seenComplete = false
  for (let i = headerIdx + 1; i < aoa.length; i++) {
    const r = aoa[i]
    const nombre = n(r[c.nombre]).replace(/\s+/g, ' ').trim()
    const num = n(r[c.num])
    if (!nombre || !/^\d+$/.test(num)) continue
    const reqs = splitReqs(r[c.req])
    const depto = n(r[c.depto])
    const tiempo = n(r[c.tiempo])
    const correoRaw = n(r[c.correo])
    if (esStubDge(sheet, reqs, depto, tiempo, correoRaw, seenComplete)) {
      const ya = servicios.some((s) => {
        if (s.dir !== sheet) return false
        const a = fold(s.nombre).split(' ').filter((w) => w.length > 4)
        const b = new Set(fold(nombre).split(' ').filter((w) => w.length > 4))
        const hits = a.filter((w) => b.has(w)).length
        return hits >= 2
      })
      if (ya) {
        avisos.push(`${sheet}-${num} omitido (resumen duplicado): ${nombre}`)
        continue
      }
      avisos.push(`${sheet}-${num} alta mínima (solo tabla resumen): ${nombre}`)
    }
    if (reqs.length || depto || tiempo || correoRaw) seenComplete = true

    const interno = esInterno(nombre)
    const url = sanitizeUrl(r[c.url])
    const correo = sanitizeCorreo(correoRaw)
    const unitKey = matchUnit(sheet, depto.split(/\/|;/)[0] || depto)
    if (n(depto) && !unitKey && !/direccion general/.test(fold(depto)) && !/regional|departamental|subdirector/.test(fold(depto))) {
      avisos.push(`${sheet}-${num} depto sin mapear: ${depto}`)
    }
    const notas = []
    if (interno) notas.push('No es trámite ciudadano. Visibilidad interna.')
    if (correoRaw && !correo) notas.push(`Correo Excel no usable: ${n(correoRaw).slice(0, 80)}`)
    if (n(r[c.extra])) notas.push(n(r[c.extra]))
    if (/oauth|autenticacion/.test(fold(r[c.url]))) {
      notas.push('URL OAuth del Excel sustituida por portal estable.')
    }

    servicios.push({
      dir: sheet,
      num: Number(num),
      unitKey,
      nombre,
      nombreCorto: nombreCorto(nombre),
      descripcion: n(r[c.desc]),
      usuario: n(r[c.usuario]),
      publicoObjetivo: publico(r[c.usuario]),
      requisitos: reqs,
      tiempoRespuesta: tiempo,
      telefono: sanitizeTel(r[c.tel]),
      correo,
      responsables: n(r[c.resp]),
      modalidad: n(r[c.modal]),
      canales: interno ? [] : canales(r[c.modal], url),
      url,
      tramiteCod: tramiteCod(sheet, nombre),
      taxonomiaInspeccion: taxonomia(sheet, nombre),
      visibilidadDefault: interno ? 'INTERNO' : 'INTERNO',
      interno,
      notasInternas: notas.join('\n'),
    })
  }
}

const payload = {
  fuente: 'CATÁLOGO DE SERVICIOS MTPS ACTUALIZADO JULIO 2025 MISIONALES.xlsx',
  corte: '2025-07',
  direcciones: {
    DGIT: { lista: 'DGIT', nombre: 'Dirección General de Inspección de Trabajo' },
    DGT: { lista: 'DGT', nombre: 'Dirección General de Trabajo' },
    DGPS: { lista: 'DGPS', nombre: 'Dirección General de Previsión Social' },
    DGE: { lista: 'DGE', nombre: 'Dirección General de Empleo' },
  },
  units: UNITS,
  servicios: aplicarRedaccion(servicios),
  avisos,
}

writeFileSync(OUT, `${JSON.stringify(payload, null, 2)}\n`)
console.log(
  JSON.stringify(
    {
      out: OUT,
      unidades: UNITS.length,
      servicios: servicios.length,
      internos: servicios.filter((s) => s.interno).length,
      avisos: avisos.length,
      porDir: Object.fromEntries(
        ['DGIT', 'DGT', 'DGPS', 'DGE'].map((d) => [d, servicios.filter((s) => s.dir === d).length])
      ),
    },
    null,
    2
  )
)
console.log(avisos.join('\n'))
