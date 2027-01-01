import { createContext, useContext, useRef, useState } from 'react'
import { ApiError } from '../api'
import type { Booking, Page, Work } from '../portal/operator/work'
import { useLoad, useSend } from '../portal/live'
import type { Entry, Action, FieldDB } from './database'
import { encodePhoto } from './sync'

type Connection = 'checking' | 'online' | 'offline' | 'down' | 'storage' | 'full' | 'login'
export type FieldState = {
  cache?: import('./portal').Portal
  db: FieldDB
  connection: Connection
  rows: Entry[]
  list: Work[]
  last: number
  progress?: [number, number]
  low: boolean
  wake: (manual?: boolean) => void
  failed: (e: unknown) => void
}
export const Field = createContext<FieldState | null>(null)
export const useField = () => useContext(Field)

export function useAssigned(path: string) {
  const field = useField()
  const live = useLoad<Page<Booking>>(path, undefined, !field)
  if (!field) return live
  const status = new URL(path, location.origin).searchParams.get('status')
  const items = field.list.map(w => w.booking).filter(b => b.status === status)
  if (status === 'completed') items.reverse()
  return { data: field.connection === 'checking' && !items.length ? undefined : { items, next_cursor: null },
    error: undefined, reload: () => field.wake(true) }
}

export function notifySaved(field: FieldState) {
  field.wake()
  void navigator.storage?.persist?.().catch(() => {})
  void navigator.serviceWorker?.getRegistration().then(reg => {
    const sync = (reg as (ServiceWorkerRegistration & { sync?: { register: (tag: string) => Promise<void> } }) | undefined)?.sync
    return sync?.register('field-sync')
  }).catch(() => {})
}

export function useFieldSend(seen?: Work) {
  const field = useField()
  const live = useSend()
  const saving = useRef(false)
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<unknown>()
  async function send(path: string, payload: object, photo?: Blob) {
    if (saving.current) return false
    saving.current = true
    setBusy(true)
    setFailure(undefined)
    try {
      if (!field) return await live.send(path, photo ? { ...payload, content_base64: await encodePhoto(photo) } : payload, { version: seen?.job?.version })
      const target = payload as { equipment_id?: number; booking_id?: number }
      const work = seen ?? field.list.find(w => target.booking_id ? w.booking.id === target.booking_id :
        ['scheduled','in_progress'].includes(w.booking.status) && w.booking.meter?.equipment_id === target.equipment_id)
      if (!work) throw new ApiError('NOT_FOUND')
      await field.db.enqueue(work.booking.id, path.split('/').at(-1) as Action, payload, work, photo)
      notifySaved(field)
      return true
    } catch (error) {
      if (!(error instanceof ApiError)) field?.failed(error)
      setFailure(error)
      return false
    } finally {
      saving.current = false
      setBusy(false)
    }
  }
  return { send, busy: busy || live.busy, failure: failure ?? live.failure }
}
