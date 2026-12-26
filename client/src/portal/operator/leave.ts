import { todayInIndia } from '../live'

export type Leave = { id: number; operator: string; from_date: string; to_date: string; reason: string; status: string }

/** Leave that is asked for or approved, and not over. */
export const canTakeBack = (leave: Leave) => (leave.status === 'pending' || leave.status === 'approved') && leave.to_date >= todayInIndia()
