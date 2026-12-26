import { useState } from 'react'
import type { Language } from './content'

/** The language someone chose on this device. Storage can be blocked, and the page then starts with `first`. */
export function useSavedLanguage(key: string, first: Language) {
  const [language, setLanguage] = useState<Language>(() => {
    try {
      const saved = localStorage.getItem(key)
      return saved === 'hi' || saved === 'en' ? saved : first
    } catch {
      return first
    }
  })

  function choose(next: Language) {
    setLanguage(next)
    try {
      localStorage.setItem(key, next)
    } catch {
      // It still changes until the page is reloaded.
    }
  }
  return [language, choose] as const
}
