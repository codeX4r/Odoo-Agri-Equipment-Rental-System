import type { Content } from './content.ts'

/** Code words in content.ts that are never translated. */
const FIXED = new Set(['href', 'art', 'icon', 'photo'])

const escaped = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/**
 * Translates English texts with the entries of one language file. In an entry, `{0}` stands for a value:
 * "{0} days" also translates "5 days". The entry with the most words of its own is tried first.
 */
export function translator(texts: Record<string, string>) {
  const patterns = Object.keys(texts)
    .filter((key) => key.includes('{0}'))
    .sort((a, b) => b.replace(/\{\d\}/g, '').length - a.replace(/\{\d\}/g, '').length)
    .map((key) => ({ shape: new RegExp(`^${key.split(/\{\d\}/).map(escaped).join('(.*?)')}$`, 's'), text: texts[key] }))
  const known = new Map<string, string>()

  function find(english: string) {
    if (Object.hasOwn(texts, english)) return texts[english]
    for (const { shape, text } of patterns) {
      const values = shape.exec(english)
      if (values) return text.replace(/\{(\d)\}/g, (_, index) => values[Number(index) + 1])
    }
    return english
  }
  return (english: string) => {
    let text = known.get(english)
    if (text === undefined) {
      text = find(english)
      if (known.size > 5000) known.clear()
      known.set(english, text)
    }
    return text
  }
}

/** Shares the words of a sentence over the lines of a heading. */
function overLines(sentence: string, count: number) {
  const words = sentence.split(' ')
  const size = Math.ceil(words.length / count)
  return Array.from({ length: count }, (_, line) => words.slice(line * size, (line + 1) * size).join(' ')).filter(Boolean)
}

/** The public pages in another language. A heading split over lines is translated as one sentence. */
export function translateContent(english: Content, translate: (text: string) => string, dateLocale: string): Content {
  function change(value: unknown, key = ''): unknown {
    if (FIXED.has(key)) return value
    if (key === 'dateLocale') return dateLocale
    if (typeof value === 'string') return translate(value)
    if (Array.isArray(value)) {
      // The first word of the page's title can have a box around it.
      const boxed = value.find((part) => typeof part === 'object' && 'boxed' in part)
      if (boxed) {
        const [first, ...rest] = translate([boxed.boxed, ...value.filter((part) => typeof part === 'string')].join(' ')).split(' ')
        return [{ boxed: first }, ...(rest.length ? [rest.join(' ')] : []), ...value.filter((part) => typeof part === 'object' && part !== boxed)]
      }
      const texts = value.filter((part) => typeof part === 'string')
      if (!texts.length || key === 'stages' || key === 'stickers') return value.map((part) => change(part, key))
      const sentence = translate(texts.join(' '))
      return texts.length === value.length ? overLines(sentence, texts.length) : [sentence, ...value.filter((part) => typeof part !== 'string')]
    }
    return Object.fromEntries(Object.entries(value as object).map(([name, part]) => [name, change(part, name)]))
  }
  return change(english) as Content
}
