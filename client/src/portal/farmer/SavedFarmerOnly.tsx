import { useEffect, useRef, type ReactNode } from 'react'
import { useMyFarmer } from './farmer'

/** Hides a menu item until the farmer has saved their state and district. */
export function SavedFarmerOnly({ children }: { children: ReactNode }) {
  const { isNew, reload } = useMyFarmer()
  const latest = useRef(reload)
  useEffect(() => {
    latest.current = reload
  })
  useEffect(() => {
    const again = () => latest.current()
    window.addEventListener('farmer-saved', again) // sent by NewProfile
    return () => window.removeEventListener('farmer-saved', again)
  }, [])
  return isNew ? null : children
}
