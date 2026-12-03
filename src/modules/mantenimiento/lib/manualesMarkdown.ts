import { MANUALES_ROUTE, MANUALS_BY_ID, manualsHref } from './manualesCatalog'
import { hrefSeguro } from './hrefSeguro'
import { resolverImagenManual } from './manualesImagenes'

function slugify(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '')
}

function escapeHtml(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

function escapeAttr(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')
}

function resolveRelative(fromId: string, rel: string): string {
  let target = rel.split('?')[0]
  try {
    target = decodeURIComponent(target)
  } catch {
    /* keep raw */
  }
  target = target.replace(/\\/g, '/')
  if (target.startsWith('/')) return target.replace(/^\/+/, '')

  const fromDir = fromId.includes('/') ? fromId.slice(0, fromId.lastIndexOf('/')) : ''
  const joined = fromDir ? `${fromDir}/${target}` : target
  const parts: string[] = []
  for (const seg of joined.split('/')) {
    if (!seg || seg === '.') continue
    if (seg === '..') {
      parts.pop()
      continue
    }
    parts.push(seg)
  }
  return parts.join('/')
}

export function rewriteManualHref(fromId: string, href: string): string {
  const trimmed = href.trim()
  if (!trimmed || trimmed.startsWith('#') || /^(https?:|mailto:|tel:)/i.test(trimmed)) {
    return trimmed
  }
  if (trimmed.startsWith(MANUALES_ROUTE) || trimmed.startsWith('?doc=') || trimmed.startsWith('?seccion=')) {
    return trimmed
  }

  const hashIndex = trimmed.indexOf('#')
  const pathPart = hashIndex >= 0 ? trimmed.slice(0, hashIndex) : trimmed
  const hash = hashIndex >= 0 ? trimmed.slice(hashIndex) : ''
  if (!pathPart) return trimmed

  const resolved = resolveRelative(fromId, pathPart)
  if (!resolved.toLowerCase().endsWith('.md')) return trimmed
  const candidates = [resolved, resolved.replace(/^manuales\//, ''), `manuales/${resolved}`]
  const id = candidates.find((c) => MANUALS_BY_ID[c])
  if (!id) return trimmed
  return manualsHref(id, hash)
}

function renderInline(text: string, fromId: string): string {
  let t = escapeHtml(text)
  t = t.replace(/`([^`]+)`/g, '<code>$1</code>')
  t = t.replace(/!\[([^\]]*)\]\(([^)]+)\)/g, (_full, alt: string, href: string) => {
    const rawHref = href.replace(/&amp;/g, '&').trim()
    const semanticImg = resolverImagenManual(rawHref)
    if (semanticImg) {
      const caption = alt.trim() || semanticImg.titulo
      return `<figure class="docs-figure"><img src="${escapeAttr(semanticImg.url)}" alt="${escapeAttr(caption)}" referrerpolicy="no-referrer" loading="lazy"><figcaption>${escapeHtml(caption)}</figcaption></figure>`
    }
    const src = hrefSeguro(rewriteManualHref(fromId, rawHref))
    if (!src || /^(javascript|data|vbscript):/i.test(src)) return escapeHtml(alt)
    return `<img src="${escapeAttr(src)}" alt="${escapeAttr(alt)}" referrerpolicy="no-referrer" loading="lazy">`
  })
  t = t.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_full, label: string, href: string) => {
    const dest = hrefSeguro(rewriteManualHref(fromId, href.replace(/&amp;/g, '&')))
    if (!dest) return label
    return `<a href="${escapeAttr(dest)}">${label}</a>`
  })
  t = t.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
  t = t.replace(/(^|[^*])\*([^*\n]+)\*(?!\*)/g, '$1<em>$2</em>')
  return t
}

function isFence(line: string): boolean {
  return line.trimStart().startsWith('```')
}

function isHr(line: string): boolean {
  return /^(\s*)(-{3,}|\*{3,}|_{3,})\s*$/.test(line)
}

function isHeading(line: string): boolean {
  return /^#{1,6}\s+\S/.test(line)
}

function isQuote(line: string): boolean {
  return line.startsWith('>')
}

function isUl(line: string): boolean {
  return /^\s*[-*+]\s+\S/.test(line)
}

function isOl(line: string): boolean {
  return /^\s*\d+\.\s+\S/.test(line)
}

function isListItem(line: string): boolean {
  return isUl(line) || isOl(line)
}

function isTableSep(line: string): boolean {
  return /^\s*\|?(\s*:?-+:?\s*\|)+\s*:?-+:?\s*\|?\s*$/.test(line)
}

function isTableStart(lines: string[], i: number): boolean {
  return lines[i].includes('|') && i + 1 < lines.length && isTableSep(lines[i + 1])
}

function splitRow(line: string): string[] {
  let s = line.trim()
  if (s.startsWith('|')) s = s.slice(1)
  if (s.endsWith('|')) s = s.slice(0, -1)
  return s.split('|').map((c) => c.trim())
}

function parseTable(lines: string[], start: number, fromId: string): { html: string; next: number } {
  const header = splitRow(lines[start])
  let i = start + 2
  const body: string[][] = []
  while (i < lines.length && lines[i].includes('|') && !isTableSep(lines[i]) && lines[i].trim() !== '') {
    body.push(splitRow(lines[i]))
    i++
  }
  const thead = `<thead><tr>${header.map((c) => `<th>${renderInline(c, fromId)}</th>`).join('')}</tr></thead>`
  const tbody = `<tbody>${body
    .map((row) => `<tr>${row.map((c) => `<td>${renderInline(c, fromId)}</td>`).join('')}</tr>`)
    .join('')}</tbody>`
  return { html: `<table>${thead}${tbody}</table>`, next: i }
}

function listIndent(line: string): number {
  const m = line.match(/^(\s*)/)
  return m ? m[1].length : 0
}

function parseList(lines: string[], start: number, fromId: string): { html: string; next: number } {
  const ordered = isOl(lines[start])
  const baseIndent = listIndent(lines[start])
  const tag = ordered ? 'ol' : 'ul'
  const items: string[] = []
  let i = start

  while (i < lines.length) {
    const line = lines[i]
    if (!isListItem(line) || listIndent(line) < baseIndent) break
    if (listIndent(line) > baseIndent) break

    const content = line.replace(/^\s*(?:[-*+]|\d+\.)\s+/, '')
    const chunks = [renderInline(content, fromId)]
    i++

    while (i < lines.length) {
      const nxt = lines[i]
      if (nxt.trim() === '') break
      if (isListItem(nxt) && listIndent(nxt) === baseIndent) break
      if (isHeading(nxt) || isFence(nxt) || isHr(nxt) || isTableStart(lines, i)) break
      if (isListItem(nxt) && listIndent(nxt) > baseIndent) {
        const nested = parseList(lines, i, fromId)
        chunks.push(nested.html)
        i = nested.next
        continue
      }
      if (nxt.startsWith('  ') || nxt.startsWith('\t')) {
        chunks.push(` ${renderInline(nxt.trim(), fromId)}`)
        i++
        continue
      }
      break
    }

    items.push(`<li>${chunks.join('')}</li>`)
  }

  return { html: `<${tag}>${items.join('')}</${tag}>`, next: i }
}

function decorateExternalLinks(html: string): string {
  return html.replace(/<a href="(https?:[^"]+)"/g, '<a href="$1" target="_blank" rel="noopener noreferrer"')
}

export function renderManualHtml(markdown: string, fromId: string): string {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n')
  const out: string[] = []
  let i = 0

  while (i < lines.length) {
    const line = lines[i]
    if (line.trim() === '') {
      i++
      continue
    }
    if (isFence(line)) {
      const buf: string[] = []
      i++
      while (i < lines.length && !isFence(lines[i])) {
        buf.push(lines[i])
        i++
      }
      if (i < lines.length) i++
      out.push(`<pre><code>${escapeHtml(buf.join('\n'))}</code></pre>`)
      continue
    }
    if (isHeading(line)) {
      const m = line.match(/^(#{1,6})\s+(.*)$/)
      if (m) {
        const level = m[1].length
        const plain = m[2].trim()
        const id = slugify(plain)
        out.push(`<h${level} id="${escapeAttr(id)}">${renderInline(plain, fromId)}</h${level}>`)
      }
      i++
      continue
    }
    if (isHr(line)) {
      out.push('<hr>')
      i++
      continue
    }
    if (isQuote(line)) {
      const buf: string[] = []
      while (i < lines.length && (isQuote(lines[i]) || (buf.length > 0 && lines[i].trim() === ''))) {
        if (lines[i].trim() === '') {
          if (i + 1 < lines.length && isQuote(lines[i + 1])) {
            buf.push('')
            i++
            continue
          }
          break
        }
        buf.push(lines[i].replace(/^>\s?/, ''))
        i++
      }
      const inner = buf
        .join('\n')
        .split('\n\n')
        .map((p) => `<p>${renderInline(p.replace(/\n/g, ' '), fromId)}</p>`)
        .join('')
      out.push(`<blockquote>${inner}</blockquote>`)
      continue
    }
    if (isTableStart(lines, i)) {
      const table = parseTable(lines, i, fromId)
      out.push(table.html)
      i = table.next
      continue
    }
    if (isListItem(line)) {
      const list = parseList(lines, i, fromId)
      out.push(list.html)
      i = list.next
      continue
    }

    const buf = [line]
    i++
    while (
      i < lines.length &&
      lines[i].trim() !== '' &&
      !isHeading(lines[i]) &&
      !isFence(lines[i]) &&
      !isHr(lines[i]) &&
      !isQuote(lines[i]) &&
      !isListItem(lines[i]) &&
      !isTableStart(lines, i)
    ) {
      buf.push(lines[i])
      i++
    }
    const joined = buf.join(' ').trim()
    if (/^!\[[^\]]*\]\([^)]+\)$/.test(joined)) {
      out.push(renderInline(joined, fromId))
    } else {
      out.push(`<p>${renderInline(joined, fromId)}</p>`)
    }
  }

  return decorateExternalLinks(out.join('\n'))
}
