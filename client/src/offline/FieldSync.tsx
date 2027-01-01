import { useEffect, useRef, useState, type ReactNode } from 'react'
import { liveQuery } from 'dexie'
import { ApiError, endSession } from '../api'
import { useSession } from '../session'
import { useStaff } from '../portal/staff'
import type { Work } from '../portal/operator/work'
import { supports, type OfflineRole, localSession, remember, logoutEvent, restore } from './access'
import { FieldDB, project, type Entry } from './database'
import { authenticate, delay, drain, needsLogin, refresh } from './sync'
import { SyncStatus } from './SyncStatus'
import { Field, type FieldState } from './useField'

export function PortalSync({ children }: { children: ReactNode }) {
  const { user } = useSession()
  return user && supports(user.role)
    ? <Connected key={user.role + user.id} role={user.role} owner={user.id}>{children}</Connected>
    : children
}

function Connected({ owner, role, children }: { role: OfflineRole; owner: number; children: ReactNode }) {
  const [db] = useState(() => new FieldDB(owner, role))
  const [connection, setConnection] = useState<FieldState['connection']>(() => !navigator.onLine && restore() ? 'offline' : 'checking')
  const [data, setData] = useState<{ rows: Entry[]; list: Work[]; last: number }>({ rows: [], list: [], last: 0 })
  const [progress, setProgress] = useState<[number, number]>()
  const [shellFailed, setShellFailed] = useState(false)
  const [low, setLow] = useState(false)
  const wake = useRef<(manual?: boolean) => void>(() => {})
  const { t } = useStaff()
  function failed(error: unknown) {
    setConnection((error as Error)?.name === 'QuotaExceededError' ? 'full' : 'storage')
  }

  useEffect(() => {
    function warn(event: Event) {
      if (data.rows.length && !window.confirm(t('Work is still on this device. Sign out and sync later with this account?', 'काम इसी डिवाइस पर है। साइन आउट करके बाद में इसी खाते से भेजें?'))) event.preventDefault()
    }
    function expired() {
      if (data.rows.length) window.alert(t('Sign in again with the same account. Your unsent work is saved on this device.', 'इसी खाते से फिर साइन इन करें। बाकी काम इस डिवाइस पर सहेजा है।'))
    }
    window.addEventListener('field-expired', expired)
    window.addEventListener(logoutEvent, warn)
    return () => {
      window.removeEventListener(logoutEvent, warn)
      window.removeEventListener('field-expired', expired)
    }
  }, [data.rows.length, t])

  useEffect(() => {
    let active = true
    let running = false
    let repeat = false
    let requested = false
    let timer = 0
    const saved = localSession()
    let expiresAt = saved?.owner === owner && saved.role === db.role ? saved.expires : 0
    let expiry = expiresAt ? window.setTimeout(endSession, expiresAt - Date.now()) : 0
    let misses = 0
    let retryAt = 0
    const schedule = (ms: number) => {
      clearTimeout(timer)
      if (active) timer = window.setTimeout(() => run(requested), Math.min(2147483647, Math.max(100, ms)))
    }
    const blocked = () => setConnection('storage')
    db.on('blocked', blocked)
    const sub = liveQuery(async () => db.transaction('r', db.tables, async () => {
      const rows = await db.queue.toArray()
      const list: Work[] = []
      for (const booking of await db.bookings.toArray()) {
        if (!booking.field || !booking.farmer || !Array.isArray(booking.resources)) throw new Error('Invalid booking')
        const detail = await db.details.get(booking.id)
        if (detail?.job && (!Array.isArray(detail.job.pauses) || !Array.isArray(detail.job.photos))) throw new Error('Invalid job')
        if (detail && !rows.some(e => e.booking === booking.id && ['NOT_FOUND','NOT_ALLOWED'].includes(e.code ?? ''))) list.push(project({ booking, ...detail }, rows.filter(e => e.booking === booking.id)))
      }
      return { rows, list, cache: db.role === 'operator' ? undefined : await db.portal.get('cache'), last: await db.meta.get('uploaded') ?? 0 }
    })).subscribe({
      next: value => {
        setData(value)
        if (value.rows.some(e => !e.after && e.state === 'pending' && !e.attempted)) {
          if (running) repeat = true
          else schedule(100)
        }
      },
      error: failed,
    })

    async function cycle(manual: boolean) {
      if (!active) return
      const limited = await db.meta.get('limited') ?? 0
      if (limited > Date.now()) {
        setConnection('down')
        schedule(limited - Date.now())
        return
      }
      expiresAt = await authenticate(db)
      if (!active) return
      remember(owner, expiresAt, db.role)
      clearTimeout(expiry)
      expiry = window.setTimeout(endSession, expiresAt - Date.now())
      if (manual) {
        await db.queue.filter(e => e.state === 'pending' || e.state === 'failed' ||
          (e.state === 'conflict' && !['INVALID_RECORD', 'IDEMPOTENCY_KEY_REUSED'].includes(e.code ?? '')))
          .modify({ state: 'pending', next: 0 })
      }
      const conflict = await drain(db, (done, total) => setProgress([done, total]), () => active)
      if (!active) return
      const last = await db.meta.get('refreshed') ?? 0
      const uploaded = await db.meta.get('uploaded') ?? 0
      if (manual || conflict || misses || Date.now() - last > 60000 || uploaded >= last) await refresh(db)
      misses = 0
      retryAt = 0
      setConnection('online')
      const queued = (await db.queue.toArray()).filter(e => !e.after && e.state === 'pending')
      if (queued.length) schedule(Math.min(...queued.map(e => e.next)) - Date.now())
      else if (document.visibilityState === 'visible') schedule(120000)
      const space = await navigator.storage?.estimate?.().catch(() => undefined)
      setLow(!!space?.quota && space.quota - (space.usage ?? 0) < 15 * 1024 * 1024)
    }

    async function run(manual = false) {
      if (!active) return
      if (running) {
        repeat = true
        requested ||= manual
        return
      }
      requested = false
      clearTimeout(timer)
      if (!manual && retryAt > Date.now()) { schedule(retryAt - Date.now()); return }
      running = true
      try {
        if (!navigator.locks) throw new Error('Web Locks unavailable')
        await navigator.locks.request(db.name, () => cycle(manual))
      } catch (error) {
        if (error instanceof ApiError) {
          if (needsLogin(error)) {
            setConnection('login')
            endSession()
          } else {
            setConnection(navigator.onLine ? 'down' : 'offline')
            retryAt = Math.max(error.retryAt, Date.now() + delay(++misses))
            if (error.retryAt || error.status === 429) await db.meta.put(retryAt, 'limited').catch(failed)
            if (document.visibilityState === 'visible') schedule(retryAt - Date.now())
          }
        } else failed(error)
      } finally {
        running = false
        setProgress(undefined)
        if (repeat) { repeat = false; schedule(200) }
      }
    }
    const reconnect = () => {
      if (expiresAt && expiresAt <= Date.now()) return endSession()
      retryAt = 0
      if (db.role !== 'operator' && navigator.onLine) void db.meta.delete('refreshed').then(() => run()).catch(failed)
      else void run()
    }
    const foreground = () => {
      if (document.visibilityState === 'visible') reconnect()
    }
    const offline = () => setConnection('offline')
    const background = (event: MessageEvent) => { if (event.data === 'field-sync') reconnect() }
    wake.current = manual => void run(manual)
    window.addEventListener('online', reconnect)
    window.addEventListener('offline', offline)
    window.addEventListener('pageshow', foreground)
    document.addEventListener('visibilitychange', foreground)
    navigator.serviceWorker?.addEventListener('message', background)
    if (import.meta.env.PROD && navigator.serviceWorker) {
      void navigator.serviceWorker.register('/sw.js').then(reg => {
        const worker = reg.installing
        worker?.addEventListener('statechange', () => {
          if (worker.state === 'redundant' && !reg.active) setShellFailed(true)
        })
      }).catch(() => setShellFailed(true))
    }
    reconnect()
    return () => {
      active = false
      clearTimeout(timer)
      clearTimeout(expiry)
      sub.unsubscribe()
      db.on('blocked').unsubscribe(blocked)
      window.removeEventListener('online', reconnect)
      window.removeEventListener('offline', offline)
      window.removeEventListener('pageshow', foreground)
      document.removeEventListener('visibilitychange', foreground)
      navigator.serviceWorker?.removeEventListener('message', background)
    }
  }, [db, owner])
  const state: FieldState = { ...data, db, progress, low: low || shellFailed || !navigator.serviceWorker, connection, wake: manual => wake.current(manual), failed }
  return <Field value={state}><SyncStatus state={state} />{children}</Field>
}

