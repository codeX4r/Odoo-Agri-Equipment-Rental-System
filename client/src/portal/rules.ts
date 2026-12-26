import { parsePhone } from '../requestForm.ts'
import { daysBetween, today, toTime, type Booking, type Data, type Invoice, type Job, type Slot, type ToolLoan } from './data.ts'

/** Sample time to drive between two villages. Real values will be set per village. */
export const travelHours = 0.5
export const toolDayRate = 300
export const toolDeposit = 1000

export const farmerOf = (data: Data, id: number) => data.farmers.find((farmer) => farmer.id === id)!
export const fieldOf = (data: Data, id: number) => data.fields.find((field) => field.id === id)!
export const bookingOf = (data: Data, id: number) => data.bookings.find((booking) => booking.id === id)!
export const rateOf = (data: Data, service: string) => data.rates.find((rate) => rate.service === service)!
export const farmerByPhone = (data: Data, phone: string) => {
  const digits = parsePhone(phone)
  return digits ? data.farmers.find((farmer) => parsePhone(farmer.phone) === digits) : undefined
}

export const isOpen = (request: { status: string }) => ['New', 'Callback'].includes(request.status)

/** The earliest request goes first. A booking that comes back keeps its original time. */
export const queueOf = (data: Data) =>
  data.bookings
    .filter((booking) => booking.status === 'Queued')
    .sort((a, b) => toTime(a.received_at) - toTime(b.received_at) || a.id - b.id)

export function toAcres(data: Data, district: string, area: number, unit: string) {
  if (unit === 'acre') return area
  const factor = data.districts.find(({ name }) => name === district)?.acres_per_bigha
  if (!factor) throw new Error(`No bigha factor for ${district}`)
  return Math.round(area * factor * 100) / 100
}

// Scheduling

const kinds: Record<string, string> = { harvester: 'harvester', straw_reaper: 'straw reaper' }
const cannotWork = ['Breakdown', 'Out of use']

export function resourcesFor(data: Data, service: string) {
  const kind = kinds[service] ?? 'tractor'
  return {
    machines: data.machines.filter((machine) => machine.kind === kind && !cannotWork.includes(machine.status)),
    drills: service === 'seed_drill' ? data.drills : [],
    operators: data.operators.filter((operator) => operator.status !== 'On leave'),
  }
}

/** Bookings that already use one of these resources at that time, including travel. */
export function findConflicts(data: Data, bookingId: number, slot: Slot) {
  return data.bookings.filter(
    (other) =>
      other.id !== bookingId &&
      other.date === slot.date &&
      ['Scheduled', 'In progress'].includes(other.status) &&
      slot.start < other.end! + travelHours &&
      other.start! < slot.end + travelHours &&
      (other.tractor === slot.tractor || other.operator === slot.operator || (!!slot.drill && other.drill === slot.drill)),
  )
}

/** Complete sets of machine, drill and operator that are free at that time. */
export function freeOptions(data: Data, booking: Booking, { date, start, end }: Pick<Slot, 'date' | 'start' | 'end'>): Slot[] {
  const time = { date, start, end }
  const { machines, drills, operators } = resourcesFor(data, booking.service)
  const isFree = (part: Partial<Slot>) => findConflicts(data, booking.id, { tractor: '', operator: '', ...time, ...part }).length === 0
  const freeMachines = machines.filter(({ code }) => isFree({ tractor: code }))
  const freeDrills = drills.filter((drill) => isFree({ drill }))
  const freeOperators = operators.filter(({ code }) => isFree({ operator: code }))
  const count = Math.min(freeMachines.length, freeOperators.length, booking.service === 'seed_drill' ? freeDrills.length : Infinity)

  return freeMachines
    .slice(0, count)
    .map(({ code }, index) => ({ ...time, tractor: code, drill: freeDrills[index], operator: freeOperators[index].code }))
}

// Work and bills

/** Meters show tenths of an hour. */
export const hoursBetween = (start: number, end: number) => Math.round((end - start) * 10) / 10

export function billOf(data: Data, job: Job, idleHours = job.idle_hours ?? 0) {
  const booking = bookingOf(data, job.booking_id)
  const meterHours = hoursBetween(job.meter_start, job.meter_end ?? job.meter_start)
  const { basis } = rateOf(data, booking.service)
  const quantity = basis === 'hour' ? Math.round((meterHours - idleHours) * 10) / 10 : (job.actual_acres ?? 0)
  return { meterHours, basis, quantity, rate: booking.rate, total: Math.round(quantity * booking.rate * 100) / 100 }
}

export const totalOf = (invoice: Invoice) => invoice.quantity * invoice.rate
export const dueOf = (invoice: Invoice) => totalOf(invoice) - invoice.paid
export const invoiceStatus = (invoice: Invoice) => (dueOf(invoice) <= 0 ? 'Paid' : invoice.paid > 0 ? 'Partial' : 'Unpaid')
export const owing = (data: Data) => data.invoices.filter((invoice) => dueOf(invoice) > 0)

export const sum = <Item>(items: Item[], value: (item: Item) => number) => items.reduce((total, item) => total + value(item), 0)

export function duesByVillage(data: Data) {
  const villages = new Map<string, number>()
  for (const invoice of owing(data)) {
    const { village } = farmerOf(data, invoice.farmer_id)
    villages.set(village, (villages.get(village) ?? 0) + dueOf(invoice))
  }
  return [...villages].map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value)
}

// Tools

export const lateDays = (loan: ToolLoan) => Math.max(0, daysBetween(loan.due, loan.returned ?? today))

/** Late days are charged separately. Only damage comes out of the deposit. */
export function settleTool(loan: ToolLoan, damage: number) {
  const days = Math.max(1, daysBetween(loan.out, loan.due))
  const late = lateDays(loan)
  return {
    days,
    late,
    hire: days * toolDayRate,
    lateCharge: late * toolDayRate,
    collect: (days + late) * toolDayRate + Math.max(0, damage - loan.deposit),
    refund: Math.max(0, loan.deposit - damage),
  }
}

export const toolStatus = (loan: ToolLoan) =>
  loan.returned ? 'Returned' : lateDays(loan) > 0 ? 'Overdue' : loan.due === today ? 'Due today' : 'Out'

export function toolsInStore(data: Data) {
  const out = data.toolLoans.filter((loan) => !loan.returned).map((loan) => loan.tool)
  return [...data.tools.battery_sprayers, ...data.tools.water_pumps].filter((tool) => !out.includes(tool))
}

export const toolKind = (tool: string) => (tool.startsWith('BS') ? 'battery_sprayer' : 'water_pump')

// Season results

export const runningCost = ({ season }: Data['machines'][number]) => season.diesel + season.repairs + season.wages
export const leftOver = (machine: Data['machines'][number]) => machine.season.income - runningCost(machine)
export const busyShare = ({ season }: Data['machines'][number]) =>
  season.available ? Math.round((100 * season.worked) / season.available) : 0
