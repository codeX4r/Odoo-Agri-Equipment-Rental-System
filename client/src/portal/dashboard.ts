import { today, type Data } from './data.ts'
import { bookingOf, farmerOf, isOpen, lateDays } from './rules.ts'

export type Decision = {
  kind: 'downtime' | 'lateTool' | 'skipQueue' | 'fuel'
  ref: string
  who?: string
  amount?: number
}

/** Things only the manager can settle, in the order they block a farmer or a bill. */
export function decisionsFor(data: Data): Decision[] {
  const { jobs, toolLoans, requests, fuel } = data

  return [
    ...jobs
      .filter((job) => job.status === 'Awaiting approval' && job.idle_hours)
      .map((job) => ({
        kind: 'downtime' as const,
        ref: `J-${job.id}`,
        who: farmerOf(data, bookingOf(data, job.booking_id).farmer_id).name,
        amount: job.idle_hours,
      })),
    ...toolLoans
      .filter((loan) => !loan.returned && lateDays(loan) > 0)
      .map((loan) => ({ kind: 'lateTool' as const, ref: loan.tool, who: farmerOf(data, loan.farmer_id).name, amount: lateDays(loan) })),
    ...requests
      .filter((request) => isOpen(request) && request.need.includes('asks to go first'))
      .map((request) => ({ kind: 'skipQueue' as const, ref: `RQ-${request.id}`, who: request.who })),
    ...fuel.filter((entry) => !entry.job).map((entry) => ({ kind: 'fuel' as const, ref: entry.machine, amount: entry.litres })),
  ]
}

export const jobsToday = ({ bookings }: Data) =>
  bookings
    .filter((booking) => booking.date === today && ['Scheduled', 'In progress', 'Completed'].includes(booking.status))
    .sort((a, b) => a.start! - b.start! || a.id - b.id)

/** Broken machines, with the bookings that went back to the queue because of them. */
export const breakdownsOf = ({ machines, bookings }: Data) =>
  machines
    .filter((machine) => machine.status === 'Breakdown')
    .map(({ code }) => ({
      code,
      bookings: bookings.filter(({ status, requeued }) => status === 'Queued' && requeued?.startsWith(code)).map(({ id }) => `BK-${id}`),
    }))

/** Finds farmers by name, phone digits or booking number. */
export function searchFarmers({ farmers, bookings }: Data, query: string) {
  const text = query.trim().toLowerCase()
  if (text.length < 2) return []
  const digits = /^[\d\s+]+$/.test(text) ? text.replace(/\D/g, '') : ''

  return farmers
    .map((farmer) => ({
      ...farmer,
      bookings: bookings.filter((booking) => booking.farmer_id === farmer.id).map((booking) => `BK-${booking.id}`),
    }))
    .filter(
      (farmer) =>
        farmer.name.toLowerCase().includes(text) ||
        farmer.bookings.some((code) => code.toLowerCase() === text) ||
        (digits.length >= 2 && farmer.phone.replace(/\s/g, '').includes(digits)),
    )
}
