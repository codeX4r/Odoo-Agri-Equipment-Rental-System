import { todayInIndia, useLoad } from '../live'
import { startOf, type Period } from './period'

export type MachineMoney = { code: string; kind: string; jobs: number; hours: string; busy_percent: number; income: string; diesel: string; repairs: string; wages: string; cost: string; left: string }
/** `income` is approved work, billed or not. `available_hours` is for one machine. */
export type Money = {
  from: string
  to: string
  available_hours: number
  billed: string
  bills: number
  received_cash: string
  received_upi: string
  received_online: string
  tool_income: string
  tool_returns: number
  loan_payments: string
  jobs: number
  litres: string
  hours: string
  income: string
  diesel: string
  repairs: string
  wages: string
  cost: string
  left: string
  busy_percent: number
  machines: MachineMoney[]
}
export const useMoney = (period: Period) => useLoad<Money>(`/reports/money?from=${startOf(period, todayInIndia())}`)
export type Settings = { tool_day_rate: string; tool_late_rate: string; tool_deposit: string; operator_wage: string; work_day_hours: number; tractor_litres: string; harvester_litres: string; straw_reaper_litres: string; acre_discount_from: string; acre_discount_percent: number }
export type MachineBuffer = { kind: string; return_days: number; maintenance_days: number }
