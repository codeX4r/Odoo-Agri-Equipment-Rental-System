import type { SessionUser } from '../api'

export type OfflineRole = 'operator' | 'farmer' | 'mechanic'
export const enabled = !!navigator.locks && !!crypto.randomUUID && !!AbortSignal.timeout
export function supports(role: string): role is OfflineRole {
  return enabled && (role === 'operator' ? import.meta.env.VITE_OPERATOR_OFFLINE !== 'false' :
    (role === 'farmer' || role === 'mechanic') && import.meta.env.VITE_PORTAL_OFFLINE !== 'false')
}
const marker = 'dharti-field-session'
export const logoutEvent = 'field-logout'

export function remember(owner?: number, expires?: number, role: OfflineRole = 'operator') {
  try {
    if (owner && expires) localStorage.setItem(marker, JSON.stringify({ owner, expires, role }))
    else localStorage.removeItem(marker)
  } catch { /* Private browsing may disallow restoring a session. */ }
}

export function localSession(): { owner: number; expires: number; role: OfflineRole } | null {
  try {
    const { owner, expires, role = 'operator' } = JSON.parse(localStorage.getItem(marker) ?? '{}')
    if (Number.isSafeInteger(owner) && Number.isSafeInteger(expires) && expires > Date.now() && supports(role)) return { owner, expires, role }
  } catch { return null }
  return null
}

export function restore(): SessionUser | null {
  const session = localSession()
  if (!session || location.pathname.split('/')[1] !== 'portal' || location.pathname.split('/')[2] !== session.role) return null
  return { id: session.owner, name: session.role, role: session.role, active: true, must_change_password: false, email: '', phone: null }
}

export function watchAccount(user: SessionUser, close: () => void) {
  function check(event: StorageEvent) {
    if ((event.key === marker || !event.key) && (localSession()?.owner !== user.id || localSession()?.role !== user.role)) close()
  }
  window.addEventListener('storage', check)
  return () => window.removeEventListener('storage', check)
}
