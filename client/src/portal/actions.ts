import { nowText, today, type Booking, type Data, type Farmer, type Field, type Job, type MessageKind, type Slot } from './data.ts'
import { billOf, bookingOf, dueOf, findConflicts, hoursBetween, lateDays, rateOf, settleTool, sum, toAcres, toolDeposit } from './rules.ts'

/* Each action returns new demo data and leaves the old data unchanged. The server will own these steps later. */

export const nextId = (items: { id: number }[]) => Math.max(0, ...items.map((item) => item.id)) + 1

const updateById = <Item extends { id: number }>(items: Item[], id: number, change: Partial<Item>) =>
  items.map((item) => (item.id === id ? { ...item, ...change } : item))

const addMessage = (data: Data, farmer_id: number, kind: MessageKind, ref: string): Data => ({
  ...data,
  messages: [{ id: nextId(data.messages), farmer_id, kind, ref, sent: false }, ...data.messages.filter((message) => message.sent || message.ref !== ref)],
})

export const addFarmer = (data: Data, farmer: Omit<Farmer, 'id'>): Data => ({
  ...data,
  farmers: [...data.farmers, { id: nextId(data.farmers), ...farmer }],
})

export function addField(data: Data, farmer_id: number, field: Pick<Field, 'crop' | 'input_area' | 'unit'>): Data {
  const { district } = data.farmers.find((farmer) => farmer.id === farmer_id)!
  const area_acres = toAcres(data, district, field.input_area, field.unit)
  return { ...data, fields: [...data.fields, { id: nextId(data.fields), farmer_id, ...field, area_acres }] }
}

type NewBooking = { farmer_id: number; field_id: number; service: string; date: string; group?: number; request_id?: number }

/** Adds a booking to the queue. It takes the time of its group or request when it has one. */
export function addBooking(data: Data, { request_id, ...booking }: NewBooking): Data {
  const group = data.groups.find(({ id }) => id === booking.group)
  const request = data.requests.find(({ id }) => id === request_id)

  return {
    ...data,
    bookings: [
      ...data.bookings,
      {
        ...booking,
        id: nextId(data.bookings),
        rate: group?.agreed_rate ?? rateOf(data, booking.service).rate,
        received_at: group?.received_at ?? request?.received_at ?? nowText,
        status: 'Queued',
      },
    ],
    requests: request ? updateById(data.requests, request.id, { status: 'Converted' }) : data.requests,
  }
}

/** Saves the machine, drill and operator together, or nothing at all. */
export function assignBooking(data: Data, id: number, slot: Slot): Data {
  if (slot.end <= slot.start) throw new Error('The end must be after the start')
  if (findConflicts(data, id, slot).length > 0) throw new Error('A resource is busy')

  const next = { ...data, bookings: updateById(data.bookings, id, { ...slot, status: 'Scheduled', requeued: undefined }) }
  return addMessage(next, bookingOf(data, id).farmer_id, 'confirmed', `BK-${id}`)
}

const noSlot: Partial<Booking> = { start: undefined, end: undefined, tractor: undefined, drill: undefined, operator: undefined }

export function requeueBookings(data: Data, ids: number[], reason: string, kind: MessageKind = 'rain'): Data {
  return ids.reduce((next, id) => {
    const bookings = updateById(next.bookings, id, { ...noSlot, status: 'Queued', requeued: reason })
    return addMessage({ ...next, bookings }, bookingOf(data, id).farmer_id, kind, `BK-${id}`)
  }, data)
}

export const cancelBooking = (data: Data, id: number): Data => ({
  ...data,
  bookings: updateById(data.bookings, id, { ...noSlot, status: 'Cancelled' }),
  messages: data.messages.filter((message) => message.sent || message.ref !== `BK-${id}`),
})

/** Marks the machine and operator of a booking as working or free. */
function setAtWork(data: Data, { tractor, operator }: Booking, atWork: boolean): Data {
  return {
    ...data,
    machines: data.machines.map((item) => (item.code === tractor ? { ...item, status: atWork ? 'Working' : 'Available' } : item)),
    operators: data.operators.map((item) => (item.code === operator ? { ...item, status: atWork ? 'On job' : 'Free' } : item)),
  }
}

export const startJob = (data: Data, booking_id: number, meter_start: number): Data => ({
  ...setAtWork(data, bookingOf(data, booking_id), true),
  bookings: updateById(data.bookings, booking_id, { status: 'In progress' }),
  jobs: [...data.jobs, { id: nextId(data.jobs), booking_id, meter_start, status: 'Running' }],
})

type Finish = Required<Pick<Job, 'meter_end' | 'idle_hours' | 'actual_acres'>>

export function finishJob(data: Data, id: number, finish: Finish): Data {
  const job = data.jobs.find((item) => item.id === id)!
  const worked = hoursBetween(job.meter_start, finish.meter_end)
  if (worked < 0 || finish.idle_hours > worked) throw new Error('Idle time cannot be more than the meter hours')

  const booking = bookingOf(data, job.booking_id)
  const next = setAtWork(data, booking, false)
  return {
    ...next,
    jobs: updateById(data.jobs, id, { ...finish, status: 'Awaiting approval' }),
    machines: next.machines.map((machine) => (machine.code === booking.tractor ? { ...machine, meter: finish.meter_end } : machine)),
  }
}

type Approval = { idle_hours: number; reason: string; approved_by: 'farmer' | 'manager' }

/** Locks the approved work and makes its only bill. */
export function billJob(data: Data, id: number, approval: Approval): Data {
  const job = data.jobs.find((item) => item.id === id)!
  const { meterHours, quantity, rate } = billOf(data, job, approval.idle_hours)
  if (job.status !== 'Awaiting approval') throw new Error('This job is not waiting for approval')
  if (approval.idle_hours < 0 || approval.idle_hours > meterHours) throw new Error('Idle time cannot be more than the meter hours')

  const { farmer_id, service } = bookingOf(data, job.booking_id)
  const invoiceId = nextId(data.invoices)
  const next = {
    ...data,
    jobs: updateById(data.jobs, id, { ...approval, status: 'Invoiced' }),
    bookings: updateById(data.bookings, job.booking_id, { status: 'Completed' }),
    invoices: [...data.invoices, { id: invoiceId, farmer_id, job_id: id, date: today, service, quantity, rate, paid: 0, promise: '-' }],
  }
  return addMessage(next, farmer_id, 'bill', `INV-${invoiceId}`)
}

export function payInvoice(data: Data, id: number, amount: number, method: string, reference: string): Data {
  const invoice = data.invoices.find((item) => item.id === id)!
  if (!(amount > 0 && amount <= dueOf(invoice))) throw new Error('The payment must be between zero and the balance')

  return {
    ...data,
    invoices: updateById(data.invoices, id, { paid: invoice.paid + amount }),
    payments: [...data.payments, { invoice_id: id, date: today, amount, method, reference }],
    // A paid bill must not get a reminder.
    messages: data.messages.filter(({ kind, ref }) => amount < dueOf(invoice) || kind !== 'reminder' || ref !== `INV-${id}`),
  }
}

export const setPromise = (data: Data, id: number, promise: string): Data => ({
  ...data,
  invoices: updateById(data.invoices, id, { promise }),
})

export const remindAll = (data: Data): Data =>
  data.invoices.filter((invoice) => dueOf(invoice) > 0).reduce((next, { id, farmer_id }) => addMessage(next, farmer_id, 'reminder', `INV-${id}`), data)

export const giveOutTool = (data: Data, tool: string, farmer_id: number, due: string): Data => ({
  ...data,
  toolLoans: [
    ...data.toolLoans,
    { id: nextId(data.toolLoans), tool, farmer_id, out: today, due, returned: null, late_days: 0, deposit: toolDeposit, status: 'Out' },
  ],
})

export function takeBackTool(data: Data, id: number, damage: number, condition_in: string): Data {
  const loan = data.toolLoans.find((item) => item.id === id)!
  const returned = { returned: today, damage, condition_in, late_days: lateDays(loan), refund: settleTool(loan, damage).refund, status: 'Returned' }

  return {
    ...data,
    toolLoans: updateById(data.toolLoans, id, returned),
    toolsInRepair: damage > 0 ? [...data.toolsInRepair, loan.tool] : data.toolsInRepair,
    messages: data.messages.filter((message) => message.sent || message.ref !== loan.tool),
  }
}

export const operatorPayDue = (data: Data) => sum(data.operators, (operator) => (operator.paid ? 0 : operator.hours_june * data.wage))
