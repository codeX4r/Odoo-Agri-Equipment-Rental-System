import { useState } from 'react'
import { isLanguage, loadLanguage, type Language } from './languages'

/** Where the choices are kept on this device, and the language before anyone chooses. Farmers start in Hindi, staff in English. */
const first = { language: 'hi', 'staff-language': 'en' } as const satisfies Record<string, Language>
type Place = keyof typeof first
/** Languages that could not be fetched when the page opened, so the page starts with `first`. */
const failed = new Set<Language>()

/** Storage can be blocked, and the page then starts with `first`. */
function saved(place: Place): Language {
  try {
    const value = localStorage.getItem(place)
    return isLanguage(value) && !failed.has(value) ? value : first[place]
  } catch {
    return first[place]
  }
}

/** Fetches the languages chosen before, so the page does not open in one language and change to another. */
export async function loadSavedLanguages() {
  const wanted = new Set((Object.keys(first) as Place[]).map(saved))
  await Promise.all([...wanted].map((language) => loadLanguage(language).catch(() => failed.add(language))))
}

export function useSavedLanguage(place: Place) {
  const [language, setLanguage] = useState(() => saved(place))

  async function choose(next: Language) {
    await loadLanguage(next)
    failed.delete(next)
    setLanguage(next)
    try {
      localStorage.setItem(place, next)
    } catch {
      // It still changes until the page is reloaded.
    }
  }
  return [language, choose] as const
}
