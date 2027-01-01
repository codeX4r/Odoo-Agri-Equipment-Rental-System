import { useEffect, useRef, useState } from 'react'
import { ApiError } from '../api'
import { useLoad } from '../portal/live'
import { smallJpeg } from '../portal/operator/work'
import type { Portal, PortalAction } from './portal'
import { notifySaved, useField } from './useField'

export function useDisconnected() {
  const field = useField()
  return !!field && ['offline', 'down', 'login'].includes(field.connection)
}

export function useCached<T>(path: string, read: (cache: Portal) => T | undefined) {
  const field = useField()
  const fallback = !field || ['storage','full'].includes(field.connection)
  const live = useLoad<T>(path, undefined, fallback)
  if (fallback) return live
  const data = field.cache && read(field.cache)
  const error = field.cache?.missing ? new ApiError('PROFILE_MISSING') :
    !data && ['down','offline','login'].includes(field.connection) ? new ApiError('UNREACHABLE') : undefined
  return { data, error, reload: () => {
    void field.db.meta.delete('refreshed').then(() => field.wake()).catch(field.failed)
  } }
}

export function usePortalSend(group: number, seen?: string) {
  const field = useField()
  const lock = useRef(false)
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<unknown>()
  const rows = field?.rows.filter(row => row.booking === group) ?? []
  const listener = useRef<AbortController | null>(null)
  useEffect(() => () => listener.current?.abort(), [])
  async function save(action: PortalAction, body: object, file?: File, confirmed?: (result: { id: number; invoice_id?: number }) => void) {
    if (!field || lock.current) return
    lock.current = true
    setBusy(true)
    setFailure(undefined)
    try {
      if (!seen) throw new ApiError('STALE_VERSION')
      const photo = file && await smallJpeg(file).catch(() => { throw new ApiError('BAD_PHOTO') })
      const key = await field.db.savePortal(group, action, body, seen, photo)
      if (confirmed) {
        listener.current?.abort()
        listener.current = new AbortController()
        field.db.receipts.addEventListener(key, event => confirmed((event as CustomEvent).detail), { once: true, signal: listener.current.signal })
      }
      notifySaved(field)
    } catch (error) {
      if (!(error instanceof ApiError)) field.failed(error)
      setFailure(error)
    } finally {
      lock.current = false
      setBusy(false)
    }
  }
  return { enabled: !!field, rows, busy, failure, save }
}
