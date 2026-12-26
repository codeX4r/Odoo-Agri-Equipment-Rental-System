export type Loan = {
  id: number
  tool: { id: number; code: string; kind: string }
  farmer: { id: number; name: string; phone: string; village: string }
  out_on: string
  due_on: string
  returned_on: string | null
  days: number
  late_days: number
  status: 'out' | 'due_today' | 'overdue' | 'returned'
  condition_out: string
  condition_in: string | null
  late_rate: string
  deposit: string
  hire: string
  late_charge: string
  damage: string
  refund: string
  collected: string
  invoice_id: number | null // the bill, once the tool is back
}
export type Tool = { id: number; code: string; kind: string; status: 'in_store' | 'out' | 'in_repair'; loan: Loan | null }
