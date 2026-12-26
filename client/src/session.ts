import { createContext, useContext } from 'react'
import type { Session, SessionUser } from './api'
import type { Role } from './signInForm'

type SessionState = {
  /** `undefined` while the first check is running, `null` when nobody is signed in. */
  user: SessionUser | null | undefined
  /** Call with the answer of a sign-in or password change. */
  start: (session: Session) => void
  signOut: () => Promise<void>
  /** True after pressing Sign out, so the next person does not land on the last person's page. */
  left: boolean
}

export const SessionContext = createContext<SessionState | null>(null)

export function useSession() {
  const state = useContext(SessionContext)
  if (!state) throw new Error('useSession needs SessionProvider')
  return state
}

export const homeOf = (user: SessionUser) => (user.must_change_password ? '/password' : `/portal/${user.role}`)
/** The owner can also open the Manager portal. Everyone else opens only their own. */
export const canOpen = (user: SessionUser, role: Role) => user.role === role || (user.role === 'owner' && role === 'manager')
