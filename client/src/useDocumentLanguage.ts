import { useEffect } from 'react'
import type { Language } from './content'

export function useDocumentLanguage(language: Language) {
  useEffect(() => {
    document.documentElement.lang = language
  }, [language])
}
