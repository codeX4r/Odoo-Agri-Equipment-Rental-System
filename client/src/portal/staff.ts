import { createContext, useContext } from 'react'
import { translate, type Language } from '../languages'
import { labels } from './labels'

type StaffState = { language: Language; setLanguage: (language: Language) => Promise<void> }

export const StaffContext = createContext<StaffState | null>(null)

/** Text for the staff pages in the chosen language. */
export function useStaff() {
  const state = useContext(StaffContext)
  if (!state) throw new Error('useStaff needs StaffStore')

  /** The other languages are looked up by the English text, in src/languages. */
  const t = (english: string, hindi: string) => (state.language === 'hi' ? hindi : translate(state.language, english))
  return { ...state, t, label: (value: string) => (labels[value] ? t(...labels[value]) : value) }
}

export const managerPath = (page = '') => `/portal/manager${page && `/${page}`}`
export const ownerPath = (page = '') => `/portal/owner${page && `/${page}`}`

export const clock = (hour = 0) => `${String(hour).padStart(2, '0')}:00`
/** English text with the right ending: "1 bill", "2 bills". */
export const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`
export const acres = (value: number) => value.toFixed(2)
