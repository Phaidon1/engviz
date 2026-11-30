import katex from 'katex'
import 'katex/dist/katex.min.css'

/**
 * KaTeX with one custom macro:
 *
 *   \term{id}{body}  → body wrapped in <span data-term="id">
 *
 * Every coloured symbol in an equation is written with \term so the
 * EquationCard can colour it, highlight it, and pulse it when its value
 * changes, all keyed by the same id the matching slider uses.
 */
const macros = {
  '\\term': '\\htmlData{term=#1}{#2}',
  '\\dd': '\\mathrm{d}',
  '\\vb': '\\mathbf{#1}',
}

const cache = new Map<string, string>()

export function renderTex(tex: string, displayMode = false): string {
  const key = (displayMode ? 'D' : 'I') + tex
  const hit = cache.get(key)
  if (hit) return hit
  let html: string
  try {
    html = katex.renderToString(tex, {
      displayMode,
      throwOnError: false,
      strict: false,
      output: 'html',
      macros: { ...macros },
      trust: (ctx) => ctx.command === '\\htmlData',
    })
  } catch (e) {
    html = `<span class="tex-error">${String(e)}</span>`
  }
  if (cache.size > 2000) cache.clear()
  cache.set(key, html)
  return html
}
