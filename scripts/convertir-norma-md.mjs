/**
 * Normaliza texto plano (compendio CNJ, vLex, PDF) a markdown para parseCodigoTrabajo.
 *
 * Uso:
 *   node scripts/convertir-norma-md.mjs <entrada.txt> <salida.md> [--titulo "…"] [--desde "MARCA"] [--hasta "MARCA"]
 */
import { readFileSync, writeFileSync } from 'node:fs'

const args = process.argv.slice(2)
if (args.length < 2) {
  console.error(
    'Uso: node scripts/convertir-norma-md.mjs <entrada> <salida.md> [--titulo T] [--desde M] [--hasta M]'
  )
  process.exit(1)
}

const src = args[0]
const out = args[1]
let titulo = ''
let desde = ''
let hasta = ''
for (let i = 2; i < args.length; i++) {
  if (args[i] === '--titulo') titulo = args[++i] || ''
  else if (args[i] === '--desde') desde = args[++i] || ''
  else if (args[i] === '--hasta') hasta = args[++i] || ''
}

const raw = readFileSync(src, 'utf8')
let lines = raw.replace(/\r/g, '').split('\n')

function fold(t) {
  return t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
}

if (desde) {
  const fd = fold(desde)
  const idx = lines.findIndex((l) => fold(l).includes(fd))
  if (idx >= 0) lines = lines.slice(idx)
}
if (hasta) {
  const fh = fold(hasta)
  const idx = lines.findIndex((l) => fold(l).includes(fh))
  if (idx >= 0) lines = lines.slice(0, idx)
}

function isPageNoise(t) {
  if (!t) return true
  if (/^\d{1,3}$/.test(t)) return true
  if (/^vLex El Salvador$/i.test(t)) return true
  if (/^\| Publicado en \|/.test(t)) return true
  if (/^\| --- \|/.test(t)) return true
  if (/^Diario Oficial de El Salvador$/i.test(t)) return true
  return false
}

function isHeading(t) {
  return (
    /^(DECRETO|LIBRO|T[IÍ]TULO|CAP[IÍ]TULO|SECCI[OÓ]N)\b/i.test(t) ||
    /^LA ASAMBLEA LEGISLATIVA/i.test(t) ||
    /^CONSIDERANDO:/i.test(t) ||
    /^POR TANTO,/i.test(t) ||
    /^DECRETA,/i.test(t) ||
    /^OBJETO$/i.test(t) ||
    /^OBLIGACI[OÓ]N DE PREAVISO$/i.test(t) ||
    /^RENUNCIA$/i.test(t) ||
    /^PRESTACI[OÓ]N ECON[OÓ]MICA/i.test(t) ||
    /^MONTO DE LA PRESTACI[OÓ]N/i.test(t) ||
    /^Objeto de la ley$/i.test(t) ||
    /^Finalidad de la ley$/i.test(t) ||
    /^Ámbito de aplicación$/i.test(t)
  )
}

function normalizeArticleLine(t) {
  let m = t.match(/^ART[ÍI]CULO\s+(\d+[A-Za-z]?(?:-[A-Za-z])?)\s*(.*)$/i)
  if (m) {
    const num = m[1]
    const rest = (m[2] || '').trim()
    if (rest) return `Art. ${num}.- ${rest}`
    return `Art. ${num}.-`
  }
  m = t.match(/^Art\.\s*(\d+[A-Za-z]?(?:-[A-Za-z])?)\s*\.-\s*(.*)$/i)
  if (m && m[2]) return t
  return t
}

const outLines = []
if (titulo) {
  outLines.push(`**${titulo}**`, '')
}

let buf = ''
function flushBuf() {
  const t = buf.replace(/\s+/g, ' ').trim()
  buf = ''
  if (!t || isPageNoise(t)) return
  const norm = normalizeArticleLine(t)
  if (/^Art\.\s*\d/i.test(norm)) {
    outLines.push(norm)
    return
  }
  if (isHeading(t)) {
    outLines.push('')
    outLines.push(`# ${t}`)
    return
  }
  outLines.push(t)
}

for (const line of lines) {
  let t = line
    .replace(/\u0002/g, '')
    .replace(/([a-záéíóúñ])-\s+([a-záéíóúñ])/gi, '$1$2')
    .replace(/\s+/g, ' ')
    .trim()
  if (!t) {
    flushBuf()
    continue
  }
  if (isPageNoise(t)) continue
  const norm = normalizeArticleLine(t)
  if (/^Art\.\s*\d/i.test(norm)) {
    flushBuf()
    outLines.push(norm)
    continue
  }
  if (/^ART[ÍI]CULO\s+\d/i.test(t)) {
    flushBuf()
    outLines.push(normalizeArticleLine(t))
    continue
  }
  if (isHeading(t)) {
    flushBuf()
    outLines.push('')
    outLines.push(`# ${t}`)
    continue
  }
  buf = buf ? `${buf} ${t}` : t
}
flushBuf()

writeFileSync(out, `${outLines.join('\n').replace(/\n{3,}/g, '\n\n').trim()}\n`, 'utf8')
console.log('Escrito', out, 'líneas', outLines.length)
