import { useCached, useDisconnected } from '../../offline/usePortal'
import type { Invoice } from '../manager/office'
import type { Loan } from '../manager/tools'
import type { Booking, Job } from '../operator/work'

export type Rental = { booking: Booking; job: Job | null; queue_place: number | null; ahead: { village: string; received_at: string }[] }
/** A finished harvest that still has no straw reaper. */
export type Harvest = { id: number; field: { id: number; name: string | null; crop: string }; harvested_at: string; acres: string; rate: string; estimate: string }
export type Rentals = { requests: { id: number; machine: string; wanted_date: string; received_at: string }[]; bookings: Rental[]; invoices: Invoice[]; tools: Loan[]; harvests: Harvest[]; online_payment: boolean }

/** Everything the signed-in farmer has with Dharti. */
export const useRentals = () => {
  const offline = useDisconnected()
  const result = useCached<Rentals>('/me/rentals', cache => cache.rentals)
  return offline && result.data ? { ...result, data: { ...result.data, online_payment: false } } : result
}
