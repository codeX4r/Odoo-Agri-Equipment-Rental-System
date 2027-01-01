import { enabled, supports, localSession, logoutEvent, remember, restore, watchAccount } from './offline/access'
import { useEffect, useState, type ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router'
import { api, ApiError, forgetAnswers, onSignedOut, setCsrfToken, type Session, type SessionUser } from './api'
import { PortalShimmer } from './components/Shimmer'
import { canOpen, homeOf, SessionContext, useSession } from './session'
import type { Role } from './signInForm'

export function SessionProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<SessionUser | null>()
  const [left, setLeft] = useState(false)

  function start(session: Session) {
    if (localSession()?.role !== session.user.role || session.user.must_change_password || localSession()?.owner !== session.user.id) remember()
    forgetAnswers()
    setCsrfToken(session.csrf_token)
    setUser(session.user)
    setLeft(false)
  }

  useEffect(() => {
    onSignedOut(() => {
      if (restore()) window.dispatchEvent(new Event('field-expired'))
      forgetAnswers()
      remember()
      setCsrfToken('')
      setUser(null)
    })
    let active = true
    api<Session>('GET', '/auth/me', undefined, {}, enabled && restore() ? true : undefined).then(
      answer => { if (active) start(answer) },
      error => {
        if (!active) return
        const temporary = error instanceof ApiError && (!error.status || error.status >= 500 || error.status === 429)
        if (!temporary) remember()
        setUser(temporary ? restore() : null)
      },
    )
    return () => { active = false }
  }, [])

  useEffect(() => {
    if (user && supports(user.role) && enabled) return watchAccount(user, () => { forgetAnswers(); setCsrfToken(''); setUser(null) })
  }, [user])

  async function signOut() {
    if (user && supports(user.role) && !window.dispatchEvent(new Event(logoutEvent, { cancelable: true }))) return
    try {
      await api('POST', '/auth/logout')
    } catch (error) {
      // An ended session is already signed out. Anything else means the cookie still works, so stay signed in.
      if (!(error instanceof ApiError && error.code === 'NOT_SIGNED_IN')) throw error
    }
    setCsrfToken('')
    remember()
    setLeft(true)
    setUser(null)
  }

  return <SessionContext value={{ user, start, signOut, left }}>{children}</SessionContext>
}

/** Shows a portal only to people who may open it. The server checks every request again. */
export function RequireRole({ role, children }: { role: Role; children: ReactNode }) {
  const { user, left } = useSession()
  const { pathname } = useLocation()

  if (user === undefined) return <PortalShimmer />
  if (!user) return <Navigate to="/sign-in" replace state={left ? null : { from: pathname }} />
  if (user.must_change_password || !canOpen(user, role)) return <Navigate to={homeOf(user)} replace />
  return children
}
