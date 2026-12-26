import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { parseSync } from 'vite'

/** Finds every English text of the website. `{0}` stands for a value that is filled in, such as a name or an amount. */

const MOST_VARIANTS = 24
const hasLetters = (text) => /[A-Za-z]/.test(text.replace(/\{\d+\}/g, ''))

/** Every form a piece of code can give, with null for a value that is only known while the site runs. */
function forms(node) {
  if (node.type === 'Literal') return [typeof node.value === 'string' ? [node.value] : [null]]
  if (node.type === 'ConditionalExpression') return [...forms(node.consequent), ...forms(node.alternate)]
  if (node.type === 'CallExpression' && node.callee.name === 'plural') {
    const word = node.arguments[1].value
    return [[null, ` ${word}`], [null, ` ${word}s`]]
  }
  if (node.type === 'TemplateLiteral') {
    return node.quasis.reduce((made, quasi, i) => {
      const next = i ? forms(node.expressions[i - 1]).map((form) => [...form, quasi.value.cooked]) : [[quasi.value.cooked]]
      return made.flatMap((start) => next.map((end) => [...start, ...end])).slice(0, MOST_VARIANTS)
    }, [[]])
  }
  return [[null]]
}
const textsOf = (node) =>
  forms(node).map((form) => {
    let count = 0
    return form.map((part) => part ?? `{${count++}}`).join('')
  })

/** Code words in content.ts, which are not shown to anyone. */
const NOT_SHOWN = new Set(['href', 'art', 'icon', 'photo', 'dateLocale'])

/** The texts of the public pages. A heading split over lines is translated as one sentence. */
export function publicTexts(value, key) {
  if (NOT_SHOWN.has(key)) return []
  if (typeof value === 'string') return hasLetters(value) ? [value] : []
  if (Array.isArray(value) && value.some((part) => typeof part === 'string')) {
    return key === 'stages' || key === 'stickers' ? value : [value.map((part) => (typeof part === 'string' ? part : part.boxed)).filter(Boolean).join(' ')]
  }
  return Object.entries(value).flatMap(([name, part]) => publicTexts(part, Array.isArray(value) ? key : name))
}

/** English texts in the pages behind sign-in, each with its Hindi. */
export function findTexts(source) {
  const found = new Map()
  const add = (node, hindi) => textsOf(node).filter(hasLetters).forEach((text) => found.has(text) || found.set(text, hindi))
  const hindiOf = (node) => (node && textsOf(node)[0]) ?? ''
  function walk(node) {
    if (Array.isArray(node)) return node.forEach(walk)
    if (!node || typeof node.type !== 'string') return
    if (node.type === 'CallExpression' && node.callee.name === 't' && node.arguments.length === 2) add(node.arguments[0], hindiOf(node.arguments[1]))
    // Pairs that are given to t() later: ['Tractor', 'ट्रैक्टर']
    if (node.type === 'ArrayExpression' && node.elements.length === 2 && node.elements.every(Boolean)) {
      const hindi = textsOf(node.elements[1])
      if (hindi.some((text) => /[ऀ-ॿ]/.test(text)) && !textsOf(node.elements[0]).some((text) => /[ऀ-ॿ]/.test(text))) add(node.elements[0], hindi[0])
    }
    for (const value of Object.values(node)) if (value && typeof value === 'object') walk(value)
  }
  for (const entry of readdirSync(source, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile() || !/\.tsx?$/.test(entry.name) || entry.name === 'content.ts') continue
    const file = join(entry.parentPath, entry.name)
    walk(parseSync(file, readFileSync(file, 'utf8')).program)
  }
  return found
}
