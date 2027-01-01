import { api, ApiError } from '../api'
import type { FarmerProfile } from '../portal/farmer/farmer'
import type { Rentals } from '../portal/farmer/rentals'
import type { Ticket, TicketEvent, Part, Plan, List } from '../portal/mechanic/workshop'
import type { Job } from '../portal/operator/work'
import type { Entry, FieldDB } from './database'

export type Repair = Ticket & {
  assigned_at: string | null
  assigned_to_id: number
  events: TicketEvent[]
  plan: Plan
  photo_ids?: string[]
  parts: { part_id: number; quantity: number; unit_price: string; part: Part }[]
}
type Dashboard = { tickets: Repair[]; inventory: Part[]; broken_down: number; overdue: number; due_soon: number; service: Plan[]; to_buy: Part[]; purchase_total: string }
export type Portal = { farmer?: FarmerProfile; rentals?: Rentals; dashboard?: Dashboard; missing?: boolean }
export type PortalAction = 'request' | 'approve' | 'dispute' | 'repair' | 'evidence'

export function account(db: FieldDB): Record<string, string> {
  return db.role === 'operator' ? { 'X-Operator-Id': String(db.owner) } : { 'X-Portal-Account': db.role + ':' + db.owner }
}

export const repairVersion = (ticket: Repair) =>
  JSON.stringify([ticket.id, ticket.assigned_at, ticket.status, ticket.events.length])

export function progressRepair(ticket: Repair, entry: Entry): Repair {
  if (entry.action !== 'repair') return ticket
  const status = entry.body.status as Ticket['status']
  const event = { id: -entry.seq!, status, created_at: new Date(entry.created).toISOString(), needed_part_id: Number(entry.body.needed_part_id) || null }
  return { ...ticket, status, events: [...ticket.events, event], ready_at: String(entry.body.ready_at ?? '') || null }
}

export function portalVersion(cache: Portal, group: number, chain: Entry[] = []) {
  if (group < 0) {
    const field = cache.farmer?.fields.find(f => f.id === -group)
    return field && JSON.stringify([field.id, field.crop, field.area_acres])
  }
  const ticket = cache.dashboard?.tickets.find(t => t.id === group)
  if (ticket) return repairVersion(chain.reduce(progressRepair, ticket))
  const job = cache.rentals?.bookings.find(r => r.job?.id === group)?.job
  return job && JSON.stringify([job.id, job.version, job.status, job.billing?.amount])
}

export async function refreshPortal(db: FieldDB) {
  const get = <T>(path: string) => api<T>('GET', path, undefined, account(db), true)
  const cache: Portal = {}
  if (db.role === 'mechanic') {
    const dashboard = await get<Dashboard>('/mechanic/dashboard?offline=1')
    if (!Array.isArray(dashboard.inventory) || !Array.isArray(dashboard.tickets) ||
      dashboard.tickets.some(t => t.assigned_to_id !== db.owner || !Array.isArray(t.events) || !t.plan)) throw new ApiError('UNREACHABLE')
    cache.dashboard = dashboard
  } else {
    try {
      const farmer = await get<FarmerProfile>('/me/farmer')
      const rentals = await get<Rentals>('/me/rentals')
      if (!Array.isArray(farmer.fields) || !Array.isArray(rentals.bookings) || !Array.isArray(rentals.invoices)) throw new ApiError('UNREACHABLE')
      cache.farmer = farmer
      cache.rentals = rentals
    } catch (error) {
      if (!(error instanceof ApiError) || error.code !== 'PROFILE_MISSING') throw error
      cache.missing = true
    }
  }
  await db.transaction('rw', db.tables, async () => {
    const previous = await db.portal.get('cache')
    const rows = await db.queue.toArray()
    for (const entry of rows) {
      if (entry.after) continue
      const current = portalVersion(cache, entry.booking)
      if (entry.state === 'conflict') await db.queue.update(entry.seq!, { current: current || undefined })
      // Keep the base of a pending chain until its receipt arrives, even after a lost response.
      const ticket = previous?.dashboard?.tickets.find(t => t.id === entry.booking)
      const tickets = cache.dashboard?.tickets
      const index = tickets?.findIndex(t => t.id === entry.booking) ?? -1
      if (entry.state !== 'conflict' && ticket && tickets && index >= 0) tickets[index] = ticket
    }
    await db.portal.put(cache, 'cache')
    await db.meta.put(Date.now(), 'refreshed')
  })
}

export function portalRequest(db: FieldDB, entry: Entry) {
  const { booking: group, action, original, body } = entry
  const headers: Record<string, string> = {}
  if (!Number.isSafeInteger(group) || !group) throw new ApiError('INVALID_RECORD')
  if (db.role === 'farmer') {
    if (action === 'request' && body.field_id === -group && group < 0) return { path: '/me/rentals/requests', headers }
    if ((action === 'approve' || action === 'dispute') && group > 0) {
      const [id, version, status] = JSON.parse(original)
      if (id !== group || !Number.isSafeInteger(version) || status !== 'awaiting_approval') throw new ApiError('INVALID_RECORD')
      headers['If-Match'] = '"' + version + '"'
      return { path: '/jobs/' + group + '/' + action, headers }
    }
  }
  if (db.role === 'mechanic' && group > 0 && (action === 'repair' || action === 'evidence')) {
    headers['X-Ticket-Snapshot'] = original
    return { path: '/mechanic/tickets/' + group + (action === 'repair' ? '/status' : '/photos'), headers }
  }
  throw new ApiError('INVALID_RECORD')
}

export async function acknowledge(db: FieldDB, entry: Entry, result: Job) {
  const cache = await db.portal.get('cache')
  if (!Number.isSafeInteger(result.id) || result.id <= 0 || (entry.action !== 'request' && result.id !== entry.booking))
    throw new ApiError('UNREACHABLE')
  if (entry.action === 'evidence' && String(result.photo_id) !== entry.key) throw new ApiError('UNREACHABLE')
  if (!cache) return
  const tickets = cache.dashboard?.tickets
  const index = tickets?.findIndex(t => t.id === entry.booking) ?? -1
  if (tickets && index >= 0 && entry.action === 'repair') {
    if (String(result.status) !== entry.body.status) throw new ApiError('UNREACHABLE')
    if (entry.body.status === 'fixed') tickets.splice(index, 1)
    else tickets[index] = progressRepair(tickets[index], entry)
  }
  if (entry.action === 'request') {
    if (cache.rentals && !cache.rentals.requests.some(r => r.id === result.id))
      cache.rentals.requests.unshift(result as unknown as Rentals['requests'][number])
  } else {
    const rental = cache.rentals?.bookings.find(r => r.job?.id === entry.booking)
    if (rental?.job && result.version >= rental.job.version) rental.job = result
  }
  await db.portal.put(cache, 'cache')
}

export const inventoryOf = (cache?: Portal): List<Part> | undefined =>
  cache?.dashboard && { items: cache.dashboard.inventory, next_cursor: null }
