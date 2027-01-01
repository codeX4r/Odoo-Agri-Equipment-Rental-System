import { api, ApiError, setCsrfToken, type Session } from '../api'
import type { Job, Work } from '../portal/operator/work'
import { account as headers, acknowledge, portalRequest, refreshPortal } from './portal'
import { type Action, actions, confirm, fingerprint, snapshot, type Entry, type FieldDB } from './database'

export function encodePhoto(blob: Blob) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(reader.error)
    reader.onload = () => resolve(String(reader.result).split(',')[1])
    reader.readAsDataURL(blob)
  })
}

export const delay = (attempt: number) =>
  [5000, 15000, 30000, 60000, 300000][Math.min(4, attempt - 1)] * (1 + Math.random() * 0.2)

export async function authenticate(db: FieldDB) {
  let expires = 0
  const session = await api<Session>('GET', '/auth/me', undefined, headers(db), response => {
    if (response.headers.get(db.role === 'operator' ? 'X-Operator-Sync' : 'X-Portal-Sync') === '1') expires = Date.parse(response.headers.get('X-Session-Expires') ?? '')
  })
  if (session.user?.id !== db.owner || session.user.role !== db.role || session.user.must_change_password) {
    throw new ApiError('ACCOUNT_CHANGED')
  }
  if (!(expires > Date.now())) throw new ApiError('UNREACHABLE')
  setCsrfToken(session.csrf_token)
  return expires
}

export function needsLogin(error: ApiError) {
  return error.status === 401 || ['ACCOUNT_CHANGED', 'PASSWORD_CHANGE_REQUIRED', 'NOT_SIGNED_IN'].includes(error.code)
}

export async function refresh(db: FieldDB) {
  if (db.role !== 'operator') return refreshPortal(db)
  const get = async (status: string, recent = false) => {
    const items: Work[] = []
    let cursor: number | null = null
    do {
      const path = '/bookings?field_work=1&status=' + status + (recent ? '&newest=true&limit=10' : '&limit=100') +
        (cursor ? '&cursor=' + cursor : '')
      const page: { items: Work[]; next_cursor: number | null } = await api('GET', path, undefined, headers(db), true)
      if (!Array.isArray(page?.items) || (page.next_cursor && page.next_cursor === cursor)) throw new ApiError('UNREACHABLE')
      items.push(...page.items)
      cursor = page.next_cursor
    } while (cursor && !recent)
    return items
  }
  const rows = [...await get('scheduled'), ...await get('in_progress'), ...await get('completed', true)]
  if (rows.some(work => !work?.booking?.id || !Array.isArray(work.booking.resources))) throw new ApiError('UNREACHABLE')
  const incoming = new Map(rows.map(w => [w.booking.id, w]))
  await db.transaction('rw', db.tables, async () => {
    const pending = await db.queue.toArray()
    for (const e of pending) {
      const work = incoming.get(e.booking)
      if (e.state === 'conflict' && work) await db.queue.update(e.seq!, { current: snapshot(work) })
      if (!work && e.state === 'conflict') await db.queue.update(e.seq!, { current: undefined })
    }
    for (const id of await db.bookings.toCollection().primaryKeys()) {
      if (!incoming.has(id) && !pending.some(e => e.booking === id)) {
        await db.bookings.delete(id)
        await db.details.delete(id)
      }
    }
    for (const work of incoming.values()) {
      if (!pending.some(e => e.booking === work.booking.id)) await db.store(work)
    }
    await db.meta.put(Date.now(), 'refreshed')
  })
}

function operatorRequest(entry: Entry, base: Work) {
  const { booking, action } = entry
  const { job } = base
  const body = entry.body
  if (!actions.includes(action as Action)) throw new ApiError('INVALID_RECORD')
  if (!job && !['jobs','breakdowns','fuel'].includes(action)) throw new ApiError('INVALID_RECORD')
  if (action === 'breakdowns' && body.booking_id !== booking) throw new ApiError('INVALID_RECORD')
  const path = action === 'jobs' ? '/bookings/' + booking + '/jobs' :
    action === 'fuel' || action === 'breakdowns' ? '/' + action : '/jobs/' + job?.id + '/' + action
  if (body.job_id && job) body.job_id = job.id
  if (action === 'finish' && !job?.photos.some(p => p.id === body.photo_id && p.id > 0)) throw new ApiError('INVALID_RECORD')
  const expected = snapshot(base)
  return { path, headers: { 'X-Work-Snapshot': expected, 'X-Booking-Id': String(booking),
    ...(job && { 'If-Match': '"' + job.version + '"' }) } }
}

async function submit(db: FieldDB, entry: Entry, base?: Work) {
  const { booking, action, key } = entry
  if (entry.owner !== db.owner || entry.after || !key || !entry.body) throw new ApiError('INVALID_RECORD')
  const body = { ...entry.body }
  if (entry.action === 'request' && db.role === 'farmer') {
    const [id, crop, area_acres] = JSON.parse(entry.original)
    if (body.field_id !== id || typeof crop !== 'string' || typeof area_acres !== 'string') throw new ApiError('INVALID_RECORD')
    Object.assign(body, { expected_field: { crop, area_acres } })
  }
  const request = base ? operatorRequest({ ...entry, body }, base) : portalRequest(db, entry)
  const { path } = request
  const wire = JSON.stringify([path, body, base ? snapshot(base) : request.headers, entry.evidence])
  if (entry.wire && wire !== entry.wire) throw new ApiError('INVALID_RECORD')
  await db.queue.update(entry.seq!, { wire })
  if (action === 'photos' || action === 'evidence') {
    const photo = await db.photos.get(key)
    if (!photo || photo.booking !== booking || !(photo.blob instanceof Blob) || entry.evidence !== await fingerprint(photo.blob)) throw new ApiError('INVALID_RECORD')
    body.content_base64 = await encodePhoto(photo.blob)
  }
  const send = () => api<Job>('POST', path, body, {
    ...headers(db), ...request.headers, 'Idempotency-Key': key,
  }, true)
  try {
    return await send()
  } catch (error) {
    if (!(error instanceof ApiError) || error.code !== 'BAD_CSRF_TOKEN') throw error
    await authenticate(db)
    return send()
  }
}

export async function drain(db: FieldDB, progress: (done: number, total: number) => void, active: () => boolean) {
  const rows = await db.queue.toArray()
  const blocked = new Set<number>()
  let done = 0
  let changed = false
  if (rows.some(e => !e.after && e.next <= Date.now() && ['pending','sending'].includes(e.state))) progress(0, rows.length)
  for (const row of rows) {
    if (!active()) return
    if (blocked.has(row.booking)) continue
    // Claim in the same transaction as the key check so an edit cannot race an upload.
    const entry = await db.transaction('rw', db.queue, async () => {
      const current = await db.queue.get(row.seq!)
      if (!current || current.key !== row.key || current.next > Date.now() || !['pending', 'sending'].includes(current.state)) return
      await db.queue.update(row.seq!, { state: 'sending', attempts: current.attempts + 1, attempted: Date.now() })
      return current
    })
    if (!entry) {
      blocked.add(row.booking)
      continue
    }
    const base = db.role === 'operator' ? await db.read(entry.booking) : undefined
    const attempts = entry.attempts + 1
    try {
      if (db.role === 'operator' && (!base || !Array.isArray(base.booking.resources) || !base.booking.field || base.booking.id !== entry.booking ||
          (base.job && base.job.booking_id !== entry.booking))) throw new ApiError('INVALID_RECORD')
      if (base && !entry.wire && snapshot(base) !== (entry.expected ?? entry.original)) throw new ApiError('INVALID_RECORD')
      const result = await submit(db, entry, base)
      if (base) confirm(base, entry, result)
      await db.transaction('rw', db.tables, async () => {
        if (base) await db.store(base)
        else await acknowledge(db, entry, result)
        await db.queue.delete(entry.seq!)
        // A second tab can add another photo before finish. Bind the exact one the operator chose.
        if (entry.action === 'photos') {
          await db.queue.where('booking').equals(entry.booking)
            .filter(e => e.action === 'finish' && e.body.photo_id === -entry.seq!)
            .modify({ 'body.photo_id': result.id })
        }
        const [child] = await db.chain(entry.booking)
        if (child) {
          if (child.after !== entry.key) throw new Error('Invalid dependency')
          const next = base ? snapshot(base) : child.original
          await db.queue.update(child.seq!, { after: undefined, expected: next })
        } else await db.photos.where('booking').equals(entry.booking).delete()
        await db.meta.put(Date.now(), 'uploaded')
      })
      if (db.role !== 'operator') db.receipts.dispatchEvent(new CustomEvent(entry.key, { detail: result }))
      progress(++done, rows.length)
    } catch (cause) {
      const error = cause instanceof SyntaxError ? new ApiError('INVALID_RECORD') : cause
      if (!(error instanceof ApiError)) throw error
      const { code, status, message } = error
      const conflict = [403, 404, 409, 412].includes(status) || code === 'INVALID_RECORD'
      if (conflict) changed = true
      const invalid = status === 413 || ([400, 422].includes(status) && code !== 'UNREACHABLE')
      const transient = !status || status >= 500 || status === 408 || status === 429 || (status < 300 && code === 'UNREACHABLE')
      const retry = needsLogin(error) || (transient && attempts <= 5)
      const next = Math.max(error.retryAt, Date.now() + delay(attempts))
      await db.queue.update(entry.seq!, {
        state: needsLogin(error) ? 'pending' : conflict ? 'conflict' : invalid ? 'invalid' : retry ? 'pending' : 'failed',
        code, error: message, next: retry && !needsLogin(error) ? next : 0,
      })
      blocked.add(entry.booking)
      if (needsLogin(error)) throw error
      if (status === 429 || error.retryAt) await db.meta.put(next, 'limited')
      if (status === 429 || error.retryAt || (!status && transient && !conflict && !navigator.onLine)) throw error
    }
  }
  return changed
}
