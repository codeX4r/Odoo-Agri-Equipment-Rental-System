import type { SessionUser } from '../api'

export const enabled = import.meta.env.VITE_OPERATOR_OFFLINE !== 'false' && !!navigator.locks && !!crypto.randomUUID && !!AbortSignal.timeout
const marker = 'dharti-field-session'
export const logoutEvent = 'field-logout'

export function remember(owner?: number, expires?: number) {
  try {
    if (owner && expires) localStorage.setItem(marker, JSON.stringify({ owner, expires }))
    else localStorage.removeItem(marker)
  } catch { /* Private browsing may disallow restoring a session. */ }
}

export function localSession(): { owner: number; expires: number } | null {
  try {
    const { owner, expires } = JSON.parse(localStorage.getItem(marker) ?? '{}')
    if (Number.isSafeInteger(owner) && Number.isSafeInteger(expires) && expires > Date.now()) return { owner, expires }
  } catch { return null }
  return null
}

export function restore(): SessionUser | null {
  if (!enabled || !/^\/portal\/operator(\/|$)/.test(location.pathname)) return null
  const session = localSession()
  if (!session) return null
  return { id: session.owner, name: 'Operator', role: 'operator', active: true, must_change_password: false, email: '', phone: null }
}

export function watchAccount(user: SessionUser, close: () => void) {
  function check(event: StorageEvent) {
    if ((event.key === marker || !event.key) && localSession()?.owner !== user.id) close()
  }
  window.addEventListener('storage', check)
  return () => window.removeEventListener('storage', check)
}
