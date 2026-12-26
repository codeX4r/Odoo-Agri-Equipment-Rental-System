import type { Words } from '../data'

export type Loan = {
  id: number
  equipment: { id: number; code: string }
  bank: string
  emi: string
  next_due: string | null // null once every instalment is paid
  left: number
  status: 'due' | 'due_today' | 'overdue' | 'paid'
  payments: { id: number; due_on: string; paid_on: string; amount: string }[] // newest first
}
export type Subsidy = {
  id: number
  equipment: { id: number; code: string }
  price: string
  percent: number
  claim: string
  stage: string
  next_stage: string | null
  received: string | null
  steps: { stage: string; done_on: string; note: string | null }[]
}
export const stageNames: Record<string, Words> = {
  applied: ['Applied', 'आवेदन किया'],
  papers_checked: ['Papers checked', 'काग़ज़ जाँचे'],
  inspected: ['Inspection done', 'निरीक्षण हुआ'],
  approved: ['Approved', 'मंज़ूर'],
  received: ['Money received', 'पैसा मिला'],
  rejected: ['Rejected', 'नामंज़ूर'],
}
