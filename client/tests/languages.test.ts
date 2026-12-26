import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import test from 'node:test'
import { findTexts, publicTexts } from '../scripts/texts.mjs'
import { content, english } from '../src/content.ts'
import { translateContent, translator } from '../src/translate.ts'

const folder = new URL('../src/languages/', import.meta.url)
const files = readdirSync(folder)
const read = (file: string): Record<string, string> => JSON.parse(readFileSync(new URL(file, folder), 'utf8'))

test('every language has nearly every text, and no translation loses a value', () => {
  const wanted = [...new Set([...findTexts('src').keys(), ...publicTexts(english)])]
  const codes = [...readFileSync('src/languages.ts', 'utf8').matchAll(/^ {2}(\w+): \{ name:/gm)].map((match) => match[1])
  assert.equal(codes.length, 23)
  assert.deepEqual(files.sort(), codes.filter((code) => code !== 'en' && code !== 'hi').map((code) => `${code}.json`).sort())

  const values = (text: string) => (text.match(/\{\d\}/g) ?? []).sort().join()
  for (const file of files) {
    const texts = read(file)
    // A new text is shown in English until it is translated. More than a few are a mistake.
    const missing = wanted.filter((text) => !Object.hasOwn(texts, text))
    assert.ok(missing.length < wanted.length * 0.05, `${file}: ${missing.length} texts are missing. Run npm run languages to see them.`)
    for (const [text, translation] of Object.entries(texts)) {
      assert.ok(translation.trim(), `${file}: "${text}" is empty`)
      assert.equal(values(translation), values(text), `${file}: "${text}" lost a value: ${translation}`)
    }
  }
})

test('a value is put in its place, and the closest entry is used', () => {
  const translate = translator({ '{0} tools': '{0} औजारे', 'of {0} tools': '{0} पैकी', '{0} of {1}': '{1} पैकी {0}', Free: 'मोकळे' })
  assert.equal(translate('5 tools'), '5 औजारे')
  assert.equal(translate('of 5 tools'), '5 पैकी')
  assert.equal(translate('2 of 7'), '7 पैकी 2')
  assert.equal(translate('Free'), 'मोकळे')
  assert.equal(translate('Not translated'), 'Not translated')
  assert.equal(translate('constructor'), 'constructor')
})

test('public pages keep their shape in another language', () => {
  const shout = translateContent(english, (text) => text.toUpperCase(), 'ta-IN')
  assert.deepEqual(shout.hero.title, [[{ boxed: 'FARM' }, 'MACHINES,', { art: 'tractor' }], ['AT THE RIGHT TIME', { art: 'sun' }, { art: 'wheat' }]])
  assert.deepEqual(shout.rates.title, ['MACHINES AND', 'RATES'])
  assert.equal(shout.nav.links[0].href, english.nav.links[0].href)
  assert.equal(shout.fairness.items[0].photo, 'tractor')
  assert.equal(shout.requestPage.dateLocale, 'ta-IN')
  assert.equal(shout.bill.stages.length, content.hi.bill.stages.length)
})
