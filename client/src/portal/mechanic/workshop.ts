import type { Words } from '../data'

export type Plan = { machine_code: string; machine_type: string; meter_hours: string; next_service_hours: string; before_season: string | null; hours_left: string; due: 'overdue' | 'due_soon' | 'ok' }
export type Part = { id: number; name: string; fits: string; stock: number; minimum: number; unit_price: string; to_buy: number; purchase_cost: string; status: 'out_of_stock' | 'low' | 'ok' }
export type TicketStatus = 'reported' | 'in_repair' | 'waiting_for_part' | 'fixed'
export type Ticket = {
  id: number
  machine_code: string
  machine_type: string
  /** Where the work was, and the operator who reported it. */
  village: string | null
  district: string | null
  reported_by: string | null
  phone: string | null
  kind: 'breakdown' | 'service'
  issue: string
  location: string | null
  status: TicketStatus
  meter_hours: string
  reported_at: string
  ready_at: string | null
  fixed_at: string | null
  work_done: string | null
  hours_spent: string | null
  parts_cost: string
}
export type TicketEvent = { id: number; status: TicketStatus; needed_part_id: number | null; created_at: string }
export type List<Item> = { items: Item[]; next_cursor: number | null }

/** The values used for badges, named in labels.ts. */
export const dueNames = { overdue: 'Overdue', due_soon: 'Due soon', ok: 'OK' }
export const stockNames = { out_of_stock: 'Out of stock', low: 'Low', ok: 'OK' }
/** English and Hindi words for the hours to the next service. */
export function hoursLeft({ hours_left }: Plan): Words {
  const hours = Number(hours_left)
  return hours < 0 ? [`${-hours} hours late`, `${-hours} घंटे देर`] : [`in ${hours} hours`, `${hours} घंटे बाकी`]
}
