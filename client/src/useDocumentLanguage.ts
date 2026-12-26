import { useEffect } from 'react'
import { directionOf, type Language } from './languages'

export function useDocumentLanguage(language: Language) {
  useEffect(() => {
    document.documentElement.lang = language
    document.documentElement.dir = directionOf(language)
  }, [language])
}
