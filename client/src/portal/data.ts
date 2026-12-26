import seed from '../../../docs/wireframes/seed-data.json' with { type: 'json' }

/** English and Hindi versions of the same text. */
export type Words = [english: string, hindi: string]

export type Farmer = { id: number; name: string; phone: string; village: string; district: string }
export type Field = { id: number; farmer_id: number; crop: string; input_area: number; unit: string; area_acres: number }
export type Season = { jobs: number; worked: number; available: number; income: number; diesel: number; repairs: number; wages: number }
export type Machine = { code: string; kind: string; meter: number; next_service: number; status: string; season: Season }
export type Operator = { code: string; name: string; phone: string; hours_june: number; status: string; paid?: boolean }
export type Rate = { service: string; rate: number; basis: string; source: string }
export type Group = { id: number; code: string; name: string; contact_farmer_id: number; families: number; service: string; agreed_rate: number; received_at: string }
export type Request = { id: number; channel: string; phone: string; received_at: string; who: string; need: string; status: string; reason?: string }

export type Slot = { date: string; start: number; end: number; tractor: string; drill?: string | null; operator: string }
export type Booking = Partial<Slot> & {
  id: number
  farmer_id: number
  field_id: number
  service: string
  rate: number
  group?: number
  received_at: string
  /** The booked day, or the day the farmer wants while the booking is queued. */
  date: string
  status: string
  requeued?: string
}

export type Job = {
  id: number
  booking_id: number
  meter_start: number
  meter_end?: number
  idle_hours?: number
  actual_acres?: number
  status: string
  reason?: string
  approved_by?: 'farmer' | 'manager'
}

export type Invoice = {
  id: number
  farmer_id: number
  job_id?: number
  date: string
  service: string
  quantity: number
  rate: number
  paid: number
  promise: string
}
export type Payment = { invoice_id: number; date: string; amount: number; method: string; reference: string }

export type ToolLoan = {
  id: number
  tool: string
  farmer_id: number
  out: string
  due: string
  returned: string | null
  late_days: number
  condition_in?: string
  damage?: number
  deposit: number
  refund?: number
  status: string
}

export type Fuel = { id: number; date: string; machine: string; job: string | null; litres: number; cost: number }
export type Loan = { machine: string; bank: string; emi: number; due: string; left: number; status: string }
export type Harvest = { farmer_id: number; harvested: string; acres: number; status: string; next: string }
export type Message = { id: number; farmer_id: number; kind: MessageKind; ref: string; sent: boolean }
export type MessageKind = 'confirmed' | 'rain' | 'breakdown' | 'bill' | 'reminder' | 'tool' | 'straw' | 'queue'
export type User = { name: string; role: string; login: string; active: boolean }
export type LogEntry = { time: string; user: string; action: Words; record: string; details: string }

export const demoNow = new Date(seed.demo_now)
export const today = '15 Jun'
export const nowText = '15 Jun 14:30'

/** Fictional records shared with the wireframes. They will come from the server later. */
export const demoData = {
  farmers: seed.farmers as Farmer[],
  fields: seed.fields as Field[],
  districts: seed.districts,
  rates: seed.rates as Rate[],
  machines: seed.machines as Machine[],
  drills: seed.seed_drills.map((drill) => drill.code),
  operators: seed.operators as Operator[],
  wage: seed.operator_rate_per_hour,
  groups: [{ ...seed.group, received_at: '11 Jun 07:30' }] as Group[],
  requests: seed.requests as Request[],
  bookings: seed.bookings as Booking[],
  jobs: seed.jobs as Job[],
  invoices: seed.invoices.map((invoice) => ({ ...invoice, job_id: { 70: 55, 71: 56 }[invoice.id] })) as Invoice[],
  tools: seed.tools,
  toolLoans: seed.tool_loans as ToolLoan[],
  toolsInRepair: ['BS-03'],
  fuel: seed.fuel as Fuel[],
  tickets: seed.tickets,
  loans: seed.loans as Loan[],
  subsidy: { ...seed.subsidy, stepsDone: 3 },

  // The records below appear only in wireframes M12 to M18, O9 and O11.
  payments: [{ invoice_id: 71, date: '15 Jun', amount: 1000, method: 'UPI', reference: 'DEMO-71' }] as Payment[],
  harvests: [
    { farmer_id: 6, harvested: '22 Mar', acres: 6, status: 'Not contacted', next: 'Call today' },
    { farmer_id: 2, harvested: '25 Mar', acres: 7.5, status: 'Callback', next: 'Call after 5 PM' },
    { farmer_id: 10, harvested: '02 Apr', acres: 5, status: 'Not contacted', next: 'Call today' },
    { farmer_id: 11, harvested: '28 Mar', acres: 5, status: 'Booked', next: '07 Apr, SR-01' },
    { farmer_id: 5, harvested: '20 Mar', acres: 4, status: 'Declined', next: 'Clearing by hand' },
    { farmer_id: 8, harvested: '03 Apr', acres: 5, status: 'Completed', next: 'INV-69' },
  ] as Harvest[],
  messages: [
    { id: 1, farmer_id: 5, kind: 'breakdown', ref: 'BK-52', sent: false },
    { id: 2, farmer_id: 10, kind: 'breakdown', ref: 'BK-51', sent: false },
    { id: 3, farmer_id: 12, kind: 'tool', ref: 'BS-05', sent: false },
    { id: 4, farmer_id: 2, kind: 'reminder', ref: 'INV-66', sent: false },
    { id: 5, farmer_id: 1, kind: 'bill', ref: 'INV-71', sent: true },
  ] as Message[],
  users: [
    { name: 'Demo Owner', role: 'Owner', login: 'owner@dharti.example', active: true },
    { name: 'Demo Manager', role: 'Manager', login: 'manager@dharti.example', active: true },
    { name: 'Demo Mechanic', role: 'Mechanic', login: 'mechanic@dharti.example', active: true },
    { name: 'Vikram Singh', role: 'Operator', login: '90000 00206', active: true },
    { name: 'Mukesh Yadav', role: 'Operator', login: '90000 00201', active: true },
  ] as User[],
  log: [
    { time: '15 Jun 10:06', user: 'OP-1 Mukesh', action: ['Finished job', 'काम पूरा किया'], record: 'J-57', details: 'Meter 1,846.0, idle 1.0 hour, 3.10 acres' },
    { time: '15 Jun 09:31', user: 'Demo Manager', action: ['Recorded payment', 'भुगतान दर्ज किया'], record: 'INV-71', details: '₹1,000 by UPI, reference DEMO-71' },
    { time: '15 Jun 09:15', user: 'Demo Manager', action: ['Made bill', 'बिल बनाया'], record: 'INV-71', details: '3 acres × ₹900 = ₹2,700' },
    { time: '15 Jun 09:12', user: 'Ramesh Patel', action: ['Approved work', 'काम मंज़ूर किया'], record: 'J-56', details: '3 acres, approved on operator phone' },
    { time: '15 Jun 07:52', user: 'Demo Manager', action: ['Returned to queue', 'कतार में वापस भेजा'], record: 'BK-52', details: 'Reason: T-05 breakdown' },
    { time: '15 Jun 07:40', user: 'Operator', action: ['Reported breakdown', 'ख़राबी बताई'], record: 'T-05', details: 'Hydraulic hose burst' },
    { time: '13 Jun 16:20', user: 'Demo Manager', action: ['Refunded deposit', 'जमा रकम लौटाई'], record: 'BS-03', details: '₹1,000 less ₹250 damage = ₹750' },
    { time: '11 Jun 07:45', user: 'Demo Manager', action: ['Set group rate', 'समूह की दर तय की'], record: 'GR-07', details: 'Seed drill ₹900 to ₹850' },
  ] as LogEntry[],
}

export type Data = typeof demoData

const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** Records store days as "15 Jun" in the demo year. Date inputs need "2027-06-15". */
export function toInputDate(day: string) {
  const [date, month] = day.split(' ')
  return `2027-${String(months.indexOf(month) + 1).padStart(2, '0')}-${date}`
}

export function fromInputDate(value: string) {
  const [, month, date] = value.split('-')
  return `${date} ${months[Number(month) - 1]}`
}

/** Reads "15 Jun" or "15 Jun 14:05" as UTC, so days can be compared and subtracted. */
export function toTime(text: string) {
  const [date, month, clock = '00:00'] = text.split(' ')
  return Date.parse(`${toInputDate(`${date} ${month}`)}T${clock}Z`)
}

export const daysBetween = (from: string, to: string) => Math.round((toTime(to) - toTime(from)) / 86_400_000)

export const addDays = (day: string, count: number) =>
  fromInputDate(new Date(toTime(day) + count * 86_400_000).toISOString().slice(0, 10))
