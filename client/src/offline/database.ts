import Dexie, { type Table } from 'dexie'
import type { Booking, Job, Pause, Work } from '../portal/operator/work'
import { ApiError } from '../api'

export const actions = ['jobs', 'photos', 'pause', 'resume', 'finish', 'stop', 'fuel', 'breakdowns'] as const
export type Action = typeof actions[number]
type Payload = Record<string, string | number | boolean>
export type Entry = {
  seq?: number
  key: string
  owner: number
  booking: number
  action: Action
  body: Payload
  original: string
  expected?: string
  created: number
  attempts: number
  evidence?: string
  attempted?: number
  after?: string
  state: 'pending' | 'sending' | 'failed' | 'conflict' | 'invalid'
  next: number
  code?: string
  error?: string
  wire?: string
  current?: string
}
type Attachment = { key: string; booking: number; blob: Blob }
export class FieldDB extends Dexie {
  bookings!: Table<Booking, number>
  details!: Table<Omit<Work, 'booking'> & { id: number }, number>
  queue!: Table<Entry, number>
  photos!: Table<Attachment, string>
  meta!: Table<number, string>
  readonly owner: number
  constructor(owner: number) {
    super('dharti-field-' + owner)
    this.owner = owner
    this.version(1).stores({
      bookings: 'id, status', details: 'id', queue: '++seq, &key, booking, state', photos: 'key, booking', meta: '',
    })
  }

  async store(work: Work) {
    const { booking, job, broken } = work
    await this.bookings.put({ ...booking, farmer: { ...booking.farmer, phone: '' } })
    await this.details.put({ id: booking.id, job, broken, bill: null })
  }

  async read(id: number): Promise<Work | undefined> {
    const booking = await this.bookings.get(id)
    const detail = await this.details.get(id)
    if (booking && detail) return { ...detail, booking }
  }

  chain(id: number) {
    return this.queue.where('booking').equals(id).sortBy('seq')
  }

  async enqueue(booking: number, action: Action, payload: object, seen?: Work, photo?: Blob) {
    if (!actions.includes(action)) throw new ApiError('INVALID_INPUT')
    const key = crypto.randomUUID()
    const created = Date.now()
    const body: Payload = { ...payload }
    const evidence = photo && await fingerprint(photo)
    if (action === 'fuel') body.filled_at = new Date(created).toISOString()
    await this.transaction('rw', this.tables, async () => {
      const base = await this.read(booking)
      if (!base) throw new ApiError('NOT_FOUND')
      const chain = await this.chain(booking)
      const view = project(base, chain)
      if ((seen && snapshot(seen) !== snapshot(view)) || ended(chain)) throw new ApiError('STALE_VERSION')
      if (chain.some(e => e.state === 'conflict')) throw new ApiError('STALE_VERSION')
      if (action === 'jobs' && view.job) throw new ApiError('WRONG_STATUS')
      if (action === 'finish' && !view.job?.photos.some(photo => photo.id === body.photo_id)) throw new ApiError('STALE_VERSION')
      if (action === 'pause' && view.job?.pauses.some(p => !p.ended_at)) throw new ApiError('ALREADY_PAUSED')
      if (action === 'resume' && !view.job?.pauses.some(p => !p.ended_at)) throw new ApiError('NOT_PAUSED')
      if (action === 'fuel' && chain.some((e) => e.action === action && e.body.litres === body.litres &&
          e.body.cost === body.cost && e.body.equipment_id === body.equipment_id && created - e.created < 5000)) throw new ApiError('DUPLICATE_FILL')
      if (action === 'photos') {
        if ((view.job?.photos.length ?? 0) >= 10) throw new ApiError('TOO_MANY_PHOTOS')
        if (!photo || !photo.size || photo.type !== 'image/jpeg' || photo.size > 5 * 1024 * 1024) throw new ApiError('BAD_PHOTO')
        if (chain.some(e => e.evidence === evidence)) throw new ApiError('DUPLICATE_PHOTO')
        await this.photos.add({ key, booking, blob: photo })
      }
      await this.queue.add({ key, owner: this.owner, booking, action, body, evidence, original: snapshot(base),
        after: chain.at(-1)?.key, state: 'pending', created, next: 0, attempts: 0 })
    })
  }

  // Replace only a definitively rejected payload. Ambiguous outcomes must replay byte for byte.
  async correct(entry: Entry, fields: Payload, photo?: Blob) {
    const evidence = photo && await fingerprint(photo)
    await this.transaction('rw', this.queue, this.photos, async () => {
      const current = await this.queue.get(entry.seq!)
      if (current?.key !== entry.key || current.state !== 'invalid') throw new ApiError('STALE_VERSION')
      const key = crypto.randomUUID()
      const body = { ...entry.body, ...fields }
      if (entry.action === 'photos' && !photo) throw new ApiError('BAD_PHOTO')
      if (photo) await this.photos.add({ key, booking: entry.booking, blob: photo })
      await this.queue.put({ key, seq: entry.seq, booking: entry.booking, action: entry.action, owner: this.owner,
        original: entry.original, expected: entry.expected, body, evidence, state: 'pending', attempts: 0, next: 0, created: Date.now() })
      for (const child of await this.chain(entry.booking)) {
        if (child.after === entry.key) await this.queue.update(child.seq!, { after: key })
      }
    })
  }
}

export async function fingerprint(blob: Blob) {
  const bytes = await crypto.subtle.digest('SHA-256', await blob.arrayBuffer())
  return Array.from(new Uint8Array(bytes), n => n.toString(16).padStart(2, '0')).join('')
}

export function snapshot({ booking: b, job }: Work) {
  return JSON.stringify([b.id, b.start_at, b.end_at, b.resources.map(r => r.id).sort((a,b) => a-b),
    b.field.id, b.field.area_acres, b.status, job?.id ?? null, job?.version ?? null, b.meter?.last_reading ?? null])
}

export const ended = (entries: Entry[]) => entries.some(e => ['finish', 'stop', 'breakdowns'].includes(e.action))

// Negative IDs are local references only. Only a server receipt can advance a confirmed version.
export function project(base: Work, entries: Entry[]) {
  if (!entries.length) return base
  const work = structuredClone(base)
  for (const e of entries) {
    if (!Number.isFinite(new Date(e.created).getTime())) continue
    const when = new Date(e.created).toISOString()
    const body = e.body
    if (!e.body || !actions.includes(e.action)) continue
    if (e.action === 'jobs') {
      work.job = {
        id: -work.booking.id, booking_id: work.booking.id, status: 'running', version: 0,
        meter_start: String(body.meter_start), meter_end: null, earlier_hours: '0', idle_hours: null,
        idle_reason: null, approved_idle_hours: null, actual_acres: null, note: null, photo_id: null,
        photos: [], pauses: [], dispute_reason: null, billing: null,
      }
      work.booking.status = 'in_progress'
    }
    const job = work.job
    if (!job) continue
    if (e.action === 'photos') job.photos.push({ id: -e.seq!, filename: 'field.jpg' })
    if (e.action === 'pause' && ['rain','wet_field','fuel','waiting','other'].includes(String(e.body.reason))) job.pauses.push({ id: -e.seq!, reason: body.reason as Pause['reason'],
      started_at: when, ended_at: null, hours: null, note: body.note ? String(body.note) : null })
    if (e.action === 'resume') {
      const pause = job.pauses.find(p => !p.ended_at)
      if (pause) Object.assign(pause, { ended_at: when, hours: body.hours })
    }
  }
  return work
}

export function confirm(work: Work, entry: Entry, result: Job & { job_id?: number; ticket_id?: number }) {
  const { action } = entry
  const job = work.job
  const id = action === 'breakdowns' ? result.ticket_id : result.id
  if (!id || !Number.isSafeInteger(id) || id < 1) throw new ApiError('UNREACHABLE')
  if (action === 'fuel') return
  if (action === 'breakdowns') {
    work.broken = true
    if (job?.status === 'running') job.version++
    return
  }
  if (result.version !== (job?.version ?? 0) + 1) throw new ApiError('UNREACHABLE')
  if (action === 'photos' && job && result.job_id === job.id) {
    job.photos.push({ id: result.id, filename: 'field.jpg' })
    job.version = result.version
    return
  }
  if (result.booking_id !== entry.booking || (job && job.id !== result.id)) throw new ApiError('UNREACHABLE')
  work.job = result
  if (action === 'stop') work.booking.status = 'cancelled'
  if (action === 'jobs') {
    work.booking.status = 'in_progress'
    if (work.booking.meter) work.booking.meter.last_reading = result.meter_start
  }
}
