import { createContext, useContext } from 'react'
import { useLocation } from 'react-router'
import type { Language } from '../content'
import { toTime, type Data, type LogEntry, type Words } from './data'
import { labels } from './labels'

type StaffState = {
  language: Language
  setLanguage: (language: Language) => void
  data: Data
  commit: (next: Data, change: Omit<LogEntry, 'time'>) => void
  notice: LogEntry | null
  clearNotice: () => void
}

export const StaffContext = createContext<StaffState | null>(null)

/** Demo data, saving and text for the staff pages. */
export function useStaff() {
  const state = useContext(StaffContext)
  const { pathname } = useLocation()
  if (!state) throw new Error('useStaff needs StaffStore')

  const { language, commit } = state
  const user = pathname.startsWith('/portal/owner') ? 'Demo Owner' : 'Demo Manager'
  const t = (english: string, hindi: string) => (language === 'hi' ? hindi : english)

  return {
    ...state,
    t,
    label: (value: string) => (labels[value] ? t(...labels[value]) : value),
    /** Saves a change and records it in the activity log. */
    save: (next: Data, action: Words, record: string, details = '') => commit(next, { user, action, record, details }),
    /** Shows "15 Jun" or "15 Jun 14:05" in the chosen language. */
    day: (text: string) => {
      const date = new Date(toTime(text)).toLocaleDateString(`${language}-IN`, { day: 'numeric', month: 'short', timeZone: 'UTC' })
      return [date, text.split(' ')[2]].filter(Boolean).join(', ')
    },
  }
}

export const managerPath = (page = '') => `/portal/manager${page && `/${page}`}`
export const ownerPath = (page = '') => `/portal/owner${page && `/${page}`}`

export const clock = (hour = 0) => `${String(hour).padStart(2, '0')}:00`
/** English text with the right ending: "1 bill", "2 bills". */
export const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`
export const acres = (value: number) => value.toFixed(2)
