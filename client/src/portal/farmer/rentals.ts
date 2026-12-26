import { useLoad } from '../live'
import type { Invoice } from '../manager/office'
import type { Loan } from '../manager/tools'
import type { Booking, Job } from '../operator/work'

export type Rental = { booking: Booking; job: Job | null; queue_place: number | null; ahead: { village: string; received_at: string }[] }
export type Rentals = { requests: { id: number; machine: string; wanted_date: string; received_at: string }[]; bookings: Rental[]; invoices: Invoice[]; tools: Loan[]; online_payment: boolean }

/** Everything the signed-in farmer has with Dharti. */
export const useRentals = () => useLoad<Rentals>('/me/rentals')
