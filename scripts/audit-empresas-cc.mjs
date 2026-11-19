import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const __filename = fileURLToPath(import.meta.url)
const __dirname = dirname(__filename)
const repoRoot = join(__dirname, '..')
const activityDir = join(repoRoot, '..', 'Activity', 'mtps-api-minima-patch', 'out_homologacion_2026-10-06')
const inputPath = join(activityDir, 'EMPRESA_ALIAS.csv')
const outDir = join(repoRoot, 'out')
const outPath = join(outDir, 'audit-empresas-cc-clusters.csv')

function fold(s) {
  return String(s || '')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, ' ')
    .trim()
}

function parseCsv(text) {
  const rows = []
  let current = ''
  let row = []
  let inQuotes = false

  const pushCell = () => {
    row.push(current)
    current = ''
  }

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i]
    const next = text[i + 1]
    if (inQuotes) {
      if (ch === '"' && next === '"') {
        current += '"'
        i += 1
      } else if (ch === '"') {
        inQuotes = false
      } else {
        current += ch
      }
      continue
    }
    if (ch === '"') {
      inQuotes = true
      continue
    }
    if (ch === ',') {
      pushCell()
      continue
    }
    if (ch === '\n') {
      pushCell()
      if (row.some((x) => String(x).trim() !== '')) rows.push(row)
      row = []
      continue
    }
    if (ch === '\r') continue
    current += ch
  }

  pushCell()
  if (row.some((x) => String(x).trim() !== '')) rows.push(row)
  return rows
}

function csvEscape(value) {
  const text = String(value ?? '')
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

function toCsv(rows) {
  return rows.map((row) => row.map(csvEscape).join(',')).join('\n') + '\n'
}

function tokenSet(s) {
  const stop = new Set([
    'SA',
    'S',
    'A',
    'DE',
    'CV',
    'SOCIEDAD',
    'ANONIMA',
    'ANONIMO',
    'LIMITADA',
    'LTDA',
    'CIA',
    'COMPANIA',
    'COMPANY',
    'DERL',
    'REL',
    'R',
    'L',
    'N',
    'C',
    'SUCURSAL',
    'OFICINA',
    'PLANTA',
    'AGENCIA',
    'FILIAL',
    'CENTRO',
    'MATRIZ',
    'GENERAL',
    'REPRESENTACION',
    'REPRESENTACIONES',
    'HOLDING',
  ])
  return new Set(
    fold(s)
      .split(' ')
      .map((t) => t.trim())
      .filter((t) => t.length > 2 && !stop.has(t))
  )
}

function jaccard(a, b) {
  if (!a.size || !b.size) return 0
  let inter = 0
  for (const token of a) if (b.has(token)) inter += 1
  const union = new Set([...a, ...b]).size
  return union ? inter / union : 0
}

function isGenericBranch(name) {
  const t = fold(name)
  return /(^|\s)(SUCURSAL|OFICINA|PLANTA|AGENCIA|FILIAL|BODEGA|CENTRO|MATRIZ)(\s|$)/.test(t)
}

function chooseCanonical(rows) {
  const exact = rows.find((r) => String(r.es_canonico || '').toLowerCase() === 'true')
  if (exact) {
    return String(exact.alias || exact.alias_normalizado || '').trim() || String(exact.alias_normalizado || '').trim()
  }

  const candidates = rows
    .map((r) => ({
      alias: String(r.alias || r.alias_normalizado || '').trim(),
      norm: String(r.alias_normalizado || r.alias || '').trim(),
    }))
    .filter((r) => r.alias)
    .sort((a, b) => {
      const aGeneric = isGenericBranch(a.alias) ? 1 : 0
      const bGeneric = isGenericBranch(b.alias) ? 1 : 0
      if (aGeneric !== bGeneric) return aGeneric - bGeneric
      return b.alias.length - a.alias.length
    })

  return candidates[0]?.alias || candidates[0]?.norm || String(rows[0]?.alias || rows[0]?.alias_normalizado || '').trim()
}

function hasDistinctCompanies(rows) {
  const variantes = rows
    .map((r) => String(r.alias || r.alias_normalizado || '').trim())
    .filter(Boolean)
  if (variantes.length < 2) return false

  const roots = variantes.map((v) => tokenSet(v))
  let pairCount = 0
  let lowOverlap = 0
  for (let i = 0; i < roots.length; i += 1) {
    for (let j = i + 1; j < roots.length; j += 1) {
      pairCount += 1
      const sim = jaccard(roots[i], roots[j])
      if (sim < 0.35) lowOverlap += 1
    }
  }
  if (!pairCount) return false
  return lowOverlap / pairCount >= 0.6
}

const raw = readFileSync(inputPath, 'utf8')
const [header, ...dataRows] = parseCsv(raw)
const headers = (header || []).map((h, i) => (i === 0 ? String(h).replace(/^\uFEFF/, '') : String(h)))
const rows = dataRows.map((cells) => {
  const row = {}
  for (let i = 0; i < headers.length; i += 1) {
    row[headers[i]] = cells[i] ?? ''
  }
  return row
})

const clusters = new Map()
for (const row of rows) {
  const empresaId = String(row.empresa_id || '').trim()
  if (!empresaId) continue
  const list = clusters.get(empresaId) || []
  list.push(row)
  clusters.set(empresaId, list)
}

const outRows = []
for (const [empresaId, rowsEmpresa] of clusters.entries()) {
  const variantes = [...new Set(rowsEmpresa.map((r) => String(r.alias || r.alias_normalizado || '').trim()).filter(Boolean))]
  const canonico = chooseCanonical(rowsEmpresa)
  const sospechoso = variantes.length > 30 || hasDistinctCompanies(rowsEmpresa) ? '1' : '0'
  outRows.push({
    empresa_id: empresaId,
    canonico,
    variantes: variantes.join(' | '),
    n_variantes: String(variantes.length),
    sospechoso,
  })
}

outRows.sort((a, b) => {
  const susA = Number(a.sospechoso || 0)
  const susB = Number(b.sospechoso || 0)
  if (susA !== susB) return susB - susA
  return Number(b.n_variantes || 0) - Number(a.n_variantes || 0) || a.empresa_id.localeCompare(b.empresa_id)
})

mkdirSync(outDir, { recursive: true })
writeFileSync(
  outPath,
  toCsv([
    ['empresa_id', 'canonico', 'variantes', 'n_variantes', 'sospechoso'],
    ...outRows.map((r) => [r.empresa_id, r.canonico, r.variantes, r.n_variantes, r.sospechoso]),
  ]),
  'utf8'
)

const sospechosos = outRows.filter((r) => r.sospechoso === '1').length
console.log(
  `OK: ${outRows.length} clusters auditados, ${sospechosos} marcados sospechosos. Salida: ${outPath}`
)
