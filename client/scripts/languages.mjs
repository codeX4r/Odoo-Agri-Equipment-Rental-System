import { readdirSync, readFileSync } from 'node:fs'
import { english } from '../src/content.ts'
import { findTexts, publicTexts } from './texts.mjs'

/** Lists the texts that a language file does not have yet, and the ones that are no longer used. Those texts are shown in English until they are added. */
const used = new Set([...findTexts('src').keys(), ...publicTexts(english)])
const missing = new Map()
for (const file of readdirSync('src/languages')) {
  const texts = JSON.parse(readFileSync(`src/languages/${file}`, 'utf8'))
  for (const text of used) if (!Object.hasOwn(texts, text)) missing.set(text, [...(missing.get(text) ?? []), file.slice(0, -5)])
  const old = Object.keys(texts).filter((text) => !used.has(text))
  if (old.length) console.log(`${file} has ${old.length} texts that are no longer used: ${old.map((text) => JSON.stringify(text)).join(', ')}`)
}
for (const [text, codes] of missing) console.log(`${JSON.stringify(text)} is missing in ${codes.join(', ')}`)
console.log(`${used.size} texts, ${missing.size} of them missing in at least one language.`)
