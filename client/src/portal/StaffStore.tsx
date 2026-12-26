import type { ReactNode } from 'react'
import { useSavedLanguage } from '../savedLanguage'
import { StaffContext } from './staff'

/** The language of the staff pages, remembered on this device. */
export function StaffStore({ children }: { children: ReactNode }) {
  const [language, setLanguage] = useSavedLanguage('staff-language', 'en')
  return <StaffContext value={{ language, setLanguage }}>{children}</StaffContext>
}
