/**
 * Convierte texto plano LPA (D.L. 856, UES / MH) a markdown para parseCodigoTrabajo.
 * Fuente: Decreto Legislativo N° 856, Diario Oficial 13 feb 2018.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const src =
  process.argv[2] ||
  join(
    process.env.USERPROFILE || '',
    '.cursor/projects/d-2026-Clientes-mtps/agent-tools/a02d1a9f-194d-4182-b913-58e994413791.txt'
  )
const out = join(root, 'src/modules/normativa/data/lpaLey.md')

const raw = readFileSync(src, 'utf8')
const lines = raw.replace(/\r/g, '').split('\n')

function isPageNoise(t) {
  if (!t) return true
  if (/^\d{1,3}$/.test(t)) return true
  if (/^Ley de Procedimientos Administrativos$/i.test(t)) return true
  if (/^LEY DE PROCEDIMIENTOS$/i.test(t)) return true
  if (/^ADMINISTRATIVOS$/i.test(t)) return true
  if (/^LIBRO TERCERO:/i.test(t)) return true
  if (/^RECOPILACIÓN DISCIPLINARIA$/i.test(t)) return true
  return false
}

function isHeading(t) {
  return (
    /^(DECRETO|LIBRO|T[IÍ]TULO|CAP[IÍ]TULO|SECCI[OÓ]N)\b/i.test(t) ||
    /^Objeto de la Ley$/i.test(t) ||
    /^Ámbito de Aplicación$/i.test(t) ||
    /^Contenido de la Petición$/i.test(t) ||
    /^Plazo para concluir el procedimiento$/i.test(t) ||
    /^LA ASAMBLEA LEGISLATIVA/i.test(t) ||
    /^CONSIDERANDO:/i.test(t) ||
    /^POR TANTO,/i.test(t) ||
    /^DECRETA,/i.test(t)
  )
}

const outLines = [
  '**LEY DE PROCEDIMIENTOS ADMINISTRATIVOS**',
  '',
  '**DECRETO N° 856**',
  '',
  'Diario Oficial N° 30, Tomo 418, 13 de febrero de 2018.',
  '',
]

let buf = ''
function flushBuf() {
  const t = buf.replace(/\s+/g, ' ').trim()
  buf = ''
  if (!t || isPageNoise(t)) return
  if (/^Art\.\s*\d+/i.test(t)) {
    outLines.push(t)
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
  if (/^Art\.\s*\d+/i.test(t)) {
    flushBuf()
    outLines.push(t)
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
