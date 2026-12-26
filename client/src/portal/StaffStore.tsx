import { useState, type ReactNode } from 'react'
import type { Language } from '../content'
import { demoData, nowText, type Data, type LogEntry } from './data'
import { StaffContext } from './staff'

/** Keeps staff changes in memory, so they last until the page is reloaded. */
export function StaffStore({ children }: { children: ReactNode }) {
  const [language, setLanguage] = useState<Language>('en')
  const [data, setData] = useState<Data>(demoData)
  const [notice, setNotice] = useState<LogEntry | null>(null)

  function commit(next: Data, change: Omit<LogEntry, 'time'>) {
    const entry = { time: nowText, ...change }
    setData({ ...next, log: [entry, ...next.log] })
    setNotice(entry)
  }

  return <StaffContext value={{ language, setLanguage, data, commit, notice, clearNotice: () => setNotice(null) }}>{children}</StaffContext>
}
