/**
 * 轻量 Markdown 渲染：先整体转义再套用行内/块级规则，输出可安全用于 v-html。
 * 仅支持 http/https/mailto 链接，不渲染图片与原始 HTML。
 */

const ESCAPE: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
}

function esc(text: string): string {
  return text.replace(/[&<>"']/g, (c) => ESCAPE[c] ?? c)
}

function safeUrl(url: string): string | null {
  const trimmed = url.trim()
  if (/^(https?:\/\/|mailto:)/i.test(trimmed)) return trimmed
  return null
}

function inline(escaped: string): string {
  const codes: string[] = []
  let text = escaped.replace(/`([^`\n]+)`/g, (_m, code: string) => {
    codes.push(`<code class="md-code-inline">${code}</code>`)
    return `\u0000${codes.length - 1}\u0000`
  })

  text = text.replace(/\[([^\]\n]+)\]\(([^)\s]+)\)/g, (whole, label: string, url: string) => {
    const href = safeUrl(url)
    if (!href) return whole
    return `<a class="md-link" href="${esc(href)}" target="_blank" rel="noopener noreferrer">${label}</a>`
  })

  text = text
    .replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>')
    .replace(/__([^_\n]+)__/g, '<strong>$1</strong>')
    .replace(/~~([^~\n]+)~~/g, '<del>$1</del>')
    .replace(/(^|[^*\w])\*([^*\n]+)\*/g, '$1<em>$2</em>')
    .replace(/(^|[^_\w])_([^_\n]+)_/g, '$1<em>$2</em>')

  return text.replace(/\u0000(\d+)\u0000/g, (_m, i: string) => codes[Number(i)] ?? '')
}

const RE = {
  fence: /^\s*```/,
  heading: /^(#{1,6})\s+(.*)$/,
  hr: /^\s*([-*_])(?:\s*\1){2,}\s*$/,
  quote: /^\s*>\s?/,
  ul: /^\s*[-*+]\s+/,
  ol: /^\s*\d+[.)]\s+/,
  tableSep: /^\s*\|?[\s:|-]+\|[\s:|-]*$/,
}

function isBlockStart(line: string): boolean {
  return (
    RE.fence.test(line) ||
    RE.heading.test(line) ||
    RE.hr.test(line) ||
    RE.quote.test(line) ||
    RE.ul.test(line) ||
    RE.ol.test(line)
  )
}

function splitRow(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((cell) => cell.trim())
}

export function renderMarkdown(source: string): string {
  if (!source) return ''
  const lines = source.replace(/\r\n?/g, '\n').split('\n')
  const out: string[] = []
  let i = 0

  while (i < lines.length) {
    const line = lines[i]

    if (!line.trim()) {
      i += 1
      continue
    }

    if (RE.fence.test(line)) {
      const lang = line.trim().slice(3).trim()
      const body: string[] = []
      i += 1
      while (i < lines.length && !RE.fence.test(lines[i])) {
        body.push(lines[i])
        i += 1
      }
      i += 1
      const label = lang ? `<span class="md-code-lang">${esc(lang)}</span>` : ''
      out.push(
        `<div class="md-codeblock">${label}<pre><code>${esc(body.join('\n'))}</code></pre></div>`,
      )
      continue
    }

    const heading = RE.heading.exec(line)
    if (heading) {
      const level = Math.min(6, heading[1].length)
      out.push(`<h${level} class="md-h">${inline(esc(heading[2]))}</h${level}>`)
      i += 1
      continue
    }

    if (RE.hr.test(line)) {
      out.push('<hr class="md-hr" />')
      i += 1
      continue
    }

    if (RE.quote.test(line)) {
      const body: string[] = []
      while (i < lines.length && RE.quote.test(lines[i])) {
        body.push(lines[i].replace(RE.quote, ''))
        i += 1
      }
      out.push(`<blockquote class="md-quote">${inline(esc(body.join('\n')))}</blockquote>`)
      continue
    }

    if (line.includes('|') && i + 1 < lines.length && RE.tableSep.test(lines[i + 1])) {
      const header = splitRow(line)
      i += 2
      const rows: string[][] = []
      while (i < lines.length && lines[i].includes('|') && lines[i].trim()) {
        rows.push(splitRow(lines[i]))
        i += 1
      }
      const head = header.map((cell) => `<th>${inline(esc(cell))}</th>`).join('')
      const body = rows
        .map((row) => `<tr>${row.map((cell) => `<td>${inline(esc(cell))}</td>`).join('')}</tr>`)
        .join('')
      out.push(`<div class="md-table-wrap"><table class="md-table"><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table></div>`)
      continue
    }

    if (RE.ul.test(line) || RE.ol.test(line)) {
      const ordered = RE.ol.test(line)
      const pattern = ordered ? RE.ol : RE.ul
      const items: string[] = []
      while (i < lines.length && pattern.test(lines[i])) {
        items.push(`<li>${inline(esc(lines[i].replace(pattern, '')))}</li>`)
        i += 1
      }
      const tag = ordered ? 'ol' : 'ul'
      out.push(`<${tag} class="md-list">${items.join('')}</${tag}>`)
      continue
    }

    const paragraph: string[] = []
    while (i < lines.length && lines[i].trim() && !isBlockStart(lines[i])) {
      paragraph.push(lines[i])
      i += 1
    }
    out.push(`<p class="md-p">${inline(esc(paragraph.join('\n'))).replace(/\n/g, '<br />')}</p>`)
  }

  return out.join('')
}