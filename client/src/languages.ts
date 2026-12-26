import { content, english, type Content } from './content.ts'
import { translateContent, translator } from './translate.ts'

type LanguageInfo = {
  /** The name in its own script, so everyone can find theirs. */
  name: string
  english: string
  /** For dates, when it differs from the code. */
  locale?: string
  isRightToLeft?: true
  /** Letters that the two standard fonts do not have. */
  font?: () => Promise<unknown>
}

const bengali = () => import('@fontsource-variable/noto-sans-bengali/wght.css')
const arabic = () => import('@fontsource-variable/noto-naskh-arabic/wght.css')

/** English and the 22 languages of the Eighth Schedule of the Constitution of India. */
export const languages = {
  hi: { name: 'हिन्दी', english: 'Hindi' },
  en: { name: 'English', english: 'English' },
  as: { name: 'অসমীয়া', english: 'Assamese', font: bengali },
  bn: { name: 'বাংলা', english: 'Bengali', font: bengali },
  brx: { name: 'बर’', english: 'Bodo' },
  doi: { name: 'डोगरी', english: 'Dogri' },
  gu: { name: 'ગુજરાતી', english: 'Gujarati', font: () => import('@fontsource-variable/noto-sans-gujarati/wght.css') },
  kn: { name: 'ಕನ್ನಡ', english: 'Kannada', font: () => import('@fontsource-variable/noto-sans-kannada/wght.css') },
  ks: { name: 'کٲشُر', english: 'Kashmiri', isRightToLeft: true, font: arabic },
  kok: { name: 'कोंकणी', english: 'Konkani' },
  mai: { name: 'मैथिली', english: 'Maithili' },
  ml: { name: 'മലയാളം', english: 'Malayalam', font: () => import('@fontsource-variable/noto-sans-malayalam/wght.css') },
  // Browsers write Manipuri dates in Bengali letters, not in Meetei Mayek.
  mni: { name: 'ꯃꯤꯇꯩꯂꯣꯟ', english: 'Manipuri', locale: 'en-IN', font: () => import('@fontsource-variable/noto-sans-meetei-mayek/wght.css') },
  mr: { name: 'मराठी', english: 'Marathi' },
  ne: { name: 'नेपाली', english: 'Nepali' },
  or: { name: 'ଓଡ଼ିଆ', english: 'Odia', font: () => import('@fontsource-variable/noto-sans-oriya/wght.css') },
  pa: { name: 'ਪੰਜਾਬੀ', english: 'Punjabi', font: () => import('@fontsource-variable/noto-sans-gurmukhi/wght.css') },
  sa: { name: 'संस्कृतम्', english: 'Sanskrit' },
  sat: { name: 'ᱥᱟᱱᱛᱟᱲᱤ', english: 'Santali', font: () => import('@fontsource-variable/noto-sans-ol-chiki/wght.css') },
  sd: { name: 'सिन्धी', english: 'Sindhi', locale: 'sd-Deva-IN' },
  ta: { name: 'தமிழ்', english: 'Tamil', font: () => import('@fontsource-variable/noto-sans-tamil/wght.css') },
  te: { name: 'తెలుగు', english: 'Telugu', font: () => import('@fontsource-variable/noto-sans-telugu/wght.css') },
  ur: { name: 'اردو', english: 'Urdu', isRightToLeft: true, font: arabic },
} satisfies Record<string, LanguageInfo>

export type Language = keyof typeof languages
export const languageCodes = Object.keys(languages) as Language[]
export const isLanguage = (value: string | null): value is Language => value !== null && Object.hasOwn(languages, value)

const infoOf = (language: Language): LanguageInfo => languages[language]
export const directionOf = (language: Language) => (infoOf(language).isRightToLeft ? 'rtl' : 'ltr')
/** For dates. Numbers stay 0-9, like the amounts next to them. A browser without the language writes them in Indian English. */
export const localesOf = (language: Language) => [`${infoOf(language).locale ?? `${language}-IN`}-u-nu-latn`, 'en-IN']

type Loaded = { translate: (english: string) => string; content: Content }
const loaded = new Map<Language, Loaded>()
const files = import.meta.glob<Record<string, string>>('./languages/*.json', { import: 'default' })

/** Fetches a language the first time it is chosen. English and Hindi are always there. */
export async function loadLanguage(language: Language) {
  if (language === 'en' || language === 'hi' || loaded.has(language)) return
  const [texts] = await Promise.all([files[`./languages/${language}.json`](), infoOf(language).font?.()])
  const translate = translator(texts)
  loaded.set(language, { translate, content: translateContent(english, translate, localesOf(language)[0]) })
}

/** The page is already in this language, so its texts are here. A text without a translation is shown in English. */
export const translate = (language: Language, text: string) => loaded.get(language)?.translate(text) ?? text
export const contentOf = (language: Language): Content => (language === 'hi' ? content.hi : (loaded.get(language)?.content ?? content.en))
