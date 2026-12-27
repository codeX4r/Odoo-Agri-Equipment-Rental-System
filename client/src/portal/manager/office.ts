import type { Basis, Booking, Job, Page } from '../operator/work'

export type Service = 'tractor' | 'rotavator' | 'seed_drill' | 'harvester' | 'straw_reaper'
export const services: Service[] = ['tractor', 'rotavator', 'seed_drill', 'harvester', 'straw_reaper']
export type Price = { service: Service; basis: Basis; rate: string; confirmed: boolean }
/** The usual price of a service, and the prices of the other ways to book it. */
export type Rate = Price & { others: Price[] }

export type Request = {
  id: number
  channel: string
  phone: string
  name: string | null
  village: string | null
  district: string | null
  machine: string | null
  crop: string | null
  input_area: string | null
  unit: 'bigha' | 'acre' | null
  wanted_date: string | null
  is_group: boolean
  note: string | null
  status: 'new' | 'callback' | 'converted' | 'closed'
  close_reason: string | null
  received_at: string
  farmer: { id: number; name: string; village: string } | null
  field_id: number | null
  has_voice: boolean
  booking_ids: number[]
  group: { id: number; name: string } | null
}
export type RequestList = Page<Request> & { counts: Record<'open' | 'converted' | 'closed', number> }

export type Group = {
  id: number
  name: string
  contact: { id: number; name: string; phone: string }
  families: number
  service: Service
  agreed_rate: string
  received_at: string
  bookings: { id: number; status: string; farmer: string; area_acres: string; requested_date: string; start_at: string | null }[]
}

export type BookingDetails = {
  booking: Booking
  queue_place: number | null
  continued_by: number | null // the booking with the rest of this work
  travel_minutes: number
  travel_saved: boolean // false while the village has no time of its own
  job: Job | null
  invoice: { id: number; paid: boolean } | null
  events: { id: number; action: string; detail: string | null; by: string; at: string }[]
}

export type Resource = {
  id: number
  kind: string
  name: string
  reason: 'booked' | 'returning' | 'maintenance' | 'on_leave' | 'in_repair' | 'out_of_use' | 'stopped' | null
  booking: { id: number; farmer: string; busy_from: string; busy_until: string } | null
  service_hours_left: number | null // below 0 when the service is late
}
export type Options = { needs: string[]; waiting_longer: number; resources: Resource[] }
/** Words from labels.ts for why something cannot be used. */
export const reasonLabels = { booked: 'Booked', returning: 'Returning', maintenance: 'Maintenance', on_leave: 'On leave', in_repair: 'In workshop', out_of_use: 'Out of use', stopped: 'Stopped' }

export type OfficeJob = { id: number; booking: Booking; job: Job; invoice_id: number | null; invoice_total?: string | null; invoice_balance?: string | null; litres: string }
export type JobList = Page<OfficeJob> & { counts: Partial<Record<Job['status'], number>> }

export type InvoiceLine = { job_id: number; booking_id: number; service: Service; basis: Basis; quantity: string; rate: string; amount: string; done_at: string | null; meter_start: string; meter_end: string; earlier_hours: string; idle_hours: string; acres: string }
/** What a returned tool cost. Damage is only here when it was above the deposit. */
export type ToolCharge = { loan_id: number; code: string; kind: string; returned_at: string | null; days: number; day_rate: string; hire: string; late_days: number; late_rate: string; late_charge: string; extra_damage: string; amount: string }
export type Invoice = {
  id: number
  farmer: { id: number; name: string; phone: string; village: string; has_account: boolean }
  online_payment?: boolean // staff can open the payment page, because the farmer has no account
  created_at: string
  total: string
  paid: string
  balance: string
  status: 'paid' | 'partial' | 'unpaid' | 'cancelled'
  old_due: boolean // a balance from the paper khata, without lines
  note: string | null
  cancel_reason: string | null
  promised_on: string | null
  reminded_at: string | null
  lines: InvoiceLine[]
  tools: ToolCharge[]
  payments: { id: number; amount: string; method: 'cash' | 'upi' | 'online'; reference: string | null; received_at: string; received_by: string }[]
}
/** The kinds of work on a bill, for lists. */
export const workOn = ({ old_due, lines, tools }: Invoice, label: (value: string) => string) => (old_due ? label('Old khata') : [...new Set([...lines.map(({ service }) => label(service)), ...tools.map(({ kind }) => label(kind))])].join(', '))
export type Summary = {
  billed_today: string
  bills_today: number
  billed_week: string
  bills_week: number
  received_today: string
  owed: string
  open_bills: number
  farmers_owing: number
  late_tools: number
  late_tools_owed: string // so far, and not in `owed` until the tool is back
  owed_by_village: { village: string; owed: string }[]
}
export type Machine = { id: number; code: string; kind: string; meter_hours: string | null; next_service_hours: string | null; status: 'available' | 'working' | 'returning' | 'maintenance' | 'breakdown' | 'in_repair' | 'out_of_use'; issue: string | null; ready_at: string | null; booking_ids: number[] }

/** A booking's place among people waiting for the same work. `queue` is in the order requests came in. */
export const placeIn = (queue: Booking[], booking: Booking) => queue.filter((item) => item.service === booking.service).findIndex((item) => item.id === booking.id) + 1
