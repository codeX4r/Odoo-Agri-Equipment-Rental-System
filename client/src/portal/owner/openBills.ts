import { api } from '../../api'
import type { Invoice } from '../manager/office'
import type { Page } from '../operator/work'

/** Every bill that is not fully paid, the largest balance first. */
export async function loadOpenBills() {
  const items: Invoice[] = []
  let next: number | null = null
  do {
    const answer: Page<Invoice> = await api('GET', `/invoices?status=open&limit=100${next ? `&cursor=${next}` : ''}`)
    items.push(...answer.items)
    next = answer.next_cursor
  } while (next)
  return items.sort((a, b) => Number(b.balance) - Number(a.balance))
}
